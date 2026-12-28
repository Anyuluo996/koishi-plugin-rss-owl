<template>
  <div>
    <el-card shadow="never" class="roa-card">
      <template #header>
        <div class="head">
          <el-input v-model="keyword" placeholder="搜索标题 / URL / 群组…" clearable style="max-width: 260px" />
          <span class="hint">{{ countText }}</span>
          <span class="spacer" />
          <el-button size="small" type="primary" @click="openCreate">添加订阅</el-button>
          <el-button size="small" :loading="loading" @click="load">刷新</el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="filtered" size="small" empty-text="暂无订阅（在群里用 rsso 命令添加后可在此管理）">
        <el-table-column label="标题" min-width="240">
          <template #default="{ row }">
            <div class="cell-main">{{ row.title || '(未命名)' }}</div>
            <div class="cell-sub" :title="row.url">{{ row.url }}</div>
          </template>
        </el-table-column>
        <el-table-column label="订阅源" min-width="130">
          <template #default="{ row }"><span class="mono">{{ row.rssId || '-' }}</span></template>
        </el-table-column>
        <el-table-column label="目标" min-width="140">
          <template #default="{ row }">{{ row.platform }}:{{ row.guildId }}</template>
        </el-table-column>
        <el-table-column label="模板" min-width="110">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ row.template || '默认' }}{{ row.type === 'html' ? ' · HTML' : '' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最近更新" min-width="140">
          <template #default="{ row }"><span class="mono">{{ formatTime(row.lastPubDate) }}</span></template>
        </el-table-column>
        <el-table-column label="" width="220" align="right">
          <template #default="{ row }">
            <el-button
              size="small"
              type="primary"
              plain
              :loading="testingId === row.id"
              @click="sendTest(row)"
            >
              发送测试
            </el-button>
            <el-button size="small" @click="openEdit(row)">编辑</el-button>
            <el-button size="small" type="danger" plain @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <SubscriptionEditor
      v-model:visible="editorVisible"
      :mode="editorMode"
      :edit-id="editorId"
      @saved="load"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { message, messageBox } from '@koishijs/client'
import { api, formatTime } from '../api'
import SubscriptionEditor from './SubscriptionEditor.vue'
import type { AdminSubscriptionItem } from '../../src/web/admin-meta'

const loading = ref(false)
const keyword = ref('')
const rows = ref<AdminSubscriptionItem[]>([])
const total = ref(0)
const truncated = ref(false)

const filtered = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return rows.value
  return rows.value.filter(row =>
    [row.title, row.url, row.guildId, row.rssId, row.platform].some(v => String(v || '').toLowerCase().includes(text)),
  )
})

const countText = computed(() => {
  if (!rows.value.length) return ''
  const base = filtered.value.length === rows.value.length
    ? `共 ${rows.value.length} 条`
    : `${filtered.value.length} / ${rows.value.length} 条`
  return truncated.value ? `${base}（已显示前 ${rows.value.length} 条）` : base
})

async function load() {
  loading.value = true
  try {
    const data = await api.subscriptions()
    rows.value = data.items
    total.value = data.total
    truncated.value = !!data.truncated
  } catch (err: any) {
    message.error(err?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

const testingId = ref<number | null>(null)

// 添加 / 编辑订阅对话框
const editorVisible = ref(false)
const editorMode = ref<'create' | 'edit'>('create')
const editorId = ref<number | undefined>(undefined)

function openCreate() {
  editorMode.value = 'create'
  editorId.value = undefined
  editorVisible.value = true
}

function openEdit(row: AdminSubscriptionItem) {
  editorMode.value = 'edit'
  editorId.value = row.id
  editorVisible.value = true
}

async function sendTest(row: AdminSubscriptionItem) {
  try {
    await messageBox.confirm(
      `拉取「${row.title || row.url}」最新一条内容，经完整渲染后推送到 ${row.platform}:${row.guildId}？`,
      '发送测试',
      { type: 'info', confirmButtonText: '发送', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  testingId.value = row.id
  try {
    const res = await api.testSubscription(row.id)
    message.success(`已加入发送队列：「${res.title}」 → ${res.target}`)
  } catch (err: any) {
    message.error(err?.message || '发送测试失败')
  } finally {
    testingId.value = null
  }
}

async function remove(row: AdminSubscriptionItem) {
  try {
    await messageBox.confirm(
      `确定删除订阅「${row.title || row.url}」（${row.platform}:${row.guildId}）吗？`,
      '删除订阅',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await api.deleteSubscription(row.id)
    message.success('已删除订阅')
    await load()
  } catch (err: any) {
    message.error(err?.message || '删除失败')
  }
}

onMounted(load)
</script>

<style lang="scss" scoped>
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  .hint {
    font-size: 12px;
    opacity: 0.65;
  }
  .spacer {
    flex: 1;
  }
}
.cell-main {
  font-weight: 600;
  font-size: 13px;
}
.cell-sub {
  font-size: 12px;
  opacity: 0.65;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 320px;
}
.mono {
  font-family: var(--el-font-family, monospace);
  font-size: 12px;
}
</style>
