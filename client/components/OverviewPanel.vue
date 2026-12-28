<template>
  <div>
    <el-card shadow="never" class="roa-card">
      <div class="roa-stats">
        <div class="roa-stat">
          <div class="num">{{ status ? status.subscriptions : '-' }}</div>
          <div class="lab">订阅总数</div>
        </div>
        <div class="roa-stat">
          <div class="num">{{ q.pending }}</div>
          <div class="lab">待发送</div>
        </div>
        <div class="roa-stat">
          <div class="num" :class="{ warn: q.retry > 0 }">{{ q.retry }}</div>
          <div class="lab">等待重试</div>
        </div>
        <div class="roa-stat">
          <div class="num" :class="{ err: q.failed > 0 }">{{ q.failed }}</div>
          <div class="lab">发送失败</div>
        </div>
        <div class="roa-stat">
          <div class="num">{{ status ? (status.cacheCount ?? '-') : '-' }}</div>
          <div class="lab">缓存消息</div>
        </div>
        <div class="roa-stat">
          <div class="num">{{ total }}</div>
          <div class="lab">队列任务总计</div>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="roa-card">
      <template #header>服务与功能</template>
      <div class="roa-chips">
        <el-tag v-for="chip in serviceChips" :key="chip.label" :type="chip.on ? 'success' : 'info'" effect="plain" round>
          {{ chip.label }}
        </el-tag>
      </div>
      <div class="roa-chips" style="margin-top: 12px">
        <el-tag effect="plain" round>刷新间隔 {{ schedule.refresh != null ? schedule.refresh + 's' : '-' }}</el-tag>
        <el-tag effect="plain" round>队列轮询 {{ schedule.processInterval != null ? schedule.processInterval + 's' : '-' }}</el-tag>
        <el-tag v-if="status && status.overrides > 0" type="warning" effect="plain" round>已覆盖 {{ status.overrides }} 项配置</el-tag>
      </div>
    </el-card>

    <el-card shadow="never" class="roa-card">
      <template #header>快捷操作</template>
      <div v-for="op in visibleOps" :key="op.title" class="roa-op">
        <div class="info">
          <div class="t">{{ op.title }}</div>
          <div class="d">{{ op.desc }}</div>
        </div>
        <el-button size="small" :loading="op.loading" @click="run(op)">{{ op.action }}</el-button>
      </div>
    </el-card>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { message } from '@koishijs/client'
import { api } from '../api'
import type { AdminStatus } from '../../src/web/admin-meta'

const emit = defineEmits<{ status: [status: AdminStatus | null] }>()

const status = ref<AdminStatus | null>(null)

const q = computed(() => status.value?.queue || { pending: 0, retry: 0, failed: 0, success: 0 })
const total = computed(() => q.value.pending + q.value.retry + q.value.failed + q.value.success)
const schedule = computed(() => status.value?.schedule || { refresh: null, processInterval: null, cleanupHours: 24 })

const serviceChips = computed(() => {
  const s = status.value?.services || {}
  return [
    { label: 'Puppeteer', on: !!s.puppeteer },
    { label: 'Assets', on: !!s.assets },
    { label: 'FFmpeg', on: !!s.ffmpeg },
    { label: 'Censor', on: !!s.censor },
    { label: 'AI 摘要', on: !!s.ai },
    { label: '联网搜索', on: !!s.search },
    { label: 'TDL 兜底', on: !!s.tdl },
    { label: '消息缓存', on: !!s.cache },
  ]
})

const ops = reactive([
  {
    title: '重启调度器',
    desc: '按当前配置重新拉起抓取与发送定时器（refresh / processInterval 改动后需执行）',
    action: '重启',
    visible: true,
    loading: false,
    run: async () => {
      await api.restartScheduler()
      message.success('调度器已重启')
    },
  },
  {
    title: '清理队列成功任务',
    desc: '删除已发送成功的旧任务，按配置的保留时长清理',
    action: '清理',
    visible: true,
    loading: false,
    run: async () => {
      const res = await api.queueCleanup()
      message.success(`已清理 ${res.count} 个成功任务`)
    },
  },
  {
    title: '清理消息缓存',
    desc: '按缓存上限保留最新消息，删除更早记录',
    action: '清理',
    visible: false,
    loading: false,
    run: async () => {
      const res = await api.cacheCleanup()
      message.success(`已清理 ${res.count} 条缓存`)
    },
  },
])

const visibleOps = computed(() => ops.filter(op =>
  op.title !== '清理消息缓存' || !!status.value?.services?.cache,
))

async function run(op: typeof ops[number]) {
  op.loading = true
  try {
    await op.run()
    await load()
  } catch (err: any) {
    message.error(err?.message || '操作失败')
  } finally {
    op.loading = false
  }
}

async function load() {
  try {
    const data = await api.status()
    status.value = data
    emit('status', data)
  } catch (err: any) {
    message.error(err?.message || '无法获取状态')
  }
}

onMounted(load)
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
.roa-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.roa-op {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 0;
  & + .roa-op {
    border-top: 1px solid var(--el-border-color-lighter);
  }
  .info {
    flex: 1;
    min-width: 0;
  }
  .t {
    font-weight: 600;
    font-size: 13.5px;
  }
  .d {
    font-size: 12px;
    opacity: 0.65;
    margin-top: 2px;
  }
}
</style>
