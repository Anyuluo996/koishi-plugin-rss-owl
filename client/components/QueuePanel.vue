<template>
  <div>
    <el-card shadow="never" class="roa-card">
      <div class="roa-stats">
        <div class="roa-stat">
          <div class="num">{{ stats.pending }}</div>
          <div class="lab">待发送</div>
        </div>
        <div class="roa-stat">
          <div class="num" :class="{ warn: stats.retry > 0 }">{{ stats.retry }}</div>
          <div class="lab">等待重试</div>
        </div>
        <div class="roa-stat">
          <div class="num" :class="{ err: stats.failed > 0 }">{{ stats.failed }}</div>
          <div class="lab">失败</div>
        </div>
        <div class="roa-stat">
          <div class="num">{{ stats.success }}</div>
          <div class="lab">成功</div>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="roa-card">
      <template #header>
        <div class="head">
          <el-radio-group v-model="activeStatus" size="small" @change="loadTasks">
            <el-radio-button value="PENDING">待发送</el-radio-button>
            <el-radio-button value="RETRY">重试中</el-radio-button>
            <el-radio-button value="FAILED">失败</el-radio-button>
            <el-radio-button value="SUCCESS">成功</el-radio-button>
          </el-radio-group>
          <span class="spacer" />
          <el-button size="small" :loading="retrying" @click="retryAll">重试全部失败</el-button>
          <el-button size="small" :loading="cleaning" @click="cleanup">清理成功任务</el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="tasks" size="small" empty-text="该状态下暂无任务">
        <el-table-column label="ID" width="70">
          <template #default="{ row }"><span class="mono">{{ row.id }}</span></template>
        </el-table-column>
        <el-table-column label="订阅" min-width="130">
          <template #default="{ row }"><span class="mono">{{ row.rssId || '-' }}</span></template>
        </el-table-column>
        <el-table-column label="目标" min-width="140">
          <template #default="{ row }"><span class="mono">{{ row.platform }}:{{ row.guildId }}</span></template>
        </el-table-column>
        <el-table-column label="标题" min-width="180">
          <template #default="{ row }">{{ row.title || '(无标题)' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="statusType(row.status)" effect="plain">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="重试" width="60">
          <template #default="{ row }"><span class="mono">{{ row.retryCount }}</span></template>
        </el-table-column>
        <el-table-column label="说明" min-width="180">
          <template #default="{ row }">
            <span class="reason" :title="row.failReason">{{ row.failReason || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="时间" min-width="130">
          <template #default="{ row }"><span class="mono">{{ formatTime(row.updatedAt || row.createdAt) }}</span></template>
        </el-table-column>
        <el-table-column label="" width="80" align="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'FAILED'" size="small" @click="retryOne(row)">重试</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { message, messageBox } from '@koishijs/client'
import { api, formatTime } from '../api'
import type { AdminQueueStats, AdminQueueTaskItem, AdminStatus } from '../../src/web/admin-meta'

// 与 OverviewPanel 一致：emit 完整 AdminStatus，父组件 onStatus 统一装配
const emit = defineEmits<{ status: [status: AdminStatus] }>()

const loading = ref(false)
const retrying = ref(false)
const cleaning = ref(false)
const activeStatus = ref('PENDING')
const tasks = ref<AdminQueueTaskItem[]>([])
const stats = computed<AdminQueueStats>(() => statsRaw.value || { pending: 0, retry: 0, failed: 0, success: 0 })

const statsRaw = ref<AdminQueueStats | null>(null)

function statusType(status: string): 'warning' | 'danger' | 'success' | 'info' {
  if (status === 'FAILED') return 'danger'
  if (status === 'SUCCESS') return 'success'
  if (status === 'PENDING' || status === 'RETRY') return 'warning'
  return 'info'
}

async function loadStats() {
  try {
    const data = await api.status()
    statsRaw.value = data.queue
    emit('status', data)
  } catch {
    // 状态加载失败时任务表仍可用
  }
}

async function loadTasks() {
  loading.value = true
  try {
    const data = await api.queueTasks(activeStatus.value, 100)
    tasks.value = data.items
  } catch (err: any) {
    message.error(err?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

function refreshAll() {
  loadStats()
  loadTasks()
}

async function retryOne(row: AdminQueueTaskItem) {
  try {
    await api.queueRetry({ id: row.id })
    message.success(`已重置任务 ${row.id}`)
    refreshAll()
  } catch (err: any) {
    message.error(err?.message || '重试失败')
  }
}

async function retryAll() {
  try {
    await messageBox.confirm('重试所有失败任务？', '重试全部失败', { type: 'warning' })
  } catch {
    return
  }
  retrying.value = true
  try {
    const res = await api.queueRetry({ all: true })
    message.success(`已重置 ${res.count} 个失败任务`)
    refreshAll()
  } catch (err: any) {
    message.error(err?.message || '重试失败')
  } finally {
    retrying.value = false
  }
}

async function cleanup() {
  try {
    await messageBox.confirm('清理 24 小时前的成功任务？', '清理成功任务', { type: 'warning' })
  } catch {
    return
  }
  cleaning.value = true
  try {
    const res = await api.queueCleanup(24)
    message.success(`已清理 ${res.count} 个任务`)
    refreshAll()
  } catch (err: any) {
    message.error(err?.message || '清理失败')
  } finally {
    cleaning.value = false
  }
}

onMounted(refreshAll)
</script>

<style lang="scss" scoped>
.roa-card {
  margin-bottom: 16px;
}
.roa-stats {
  display: flex;
  flex-wrap: wrap;
}
.roa-stat {
  flex: 1 1 120px;
  padding: 4px 20px;
  border-right: 1px solid var(--el-border-color-lighter);
  .num {
    font-size: 28px;
    font-weight: 700;
    line-height: 1.3;
    &.warn {
      color: var(--el-color-warning);
    }
    &.err {
      color: var(--el-color-danger);
    }
  }
  .lab {
    font-size: 12px;
    opacity: 0.65;
  }
  &:last-child {
    border-right: 0;
  }
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  .spacer {
    flex: 1;
  }
}
.mono {
  font-family: var(--el-font-family, monospace);
  font-size: 12px;
}
.reason {
  font-size: 12px;
  color: var(--el-color-danger);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
  max-width: 260px;
}
</style>
