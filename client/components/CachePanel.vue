<template>
  <div>
    <el-card shadow="never" class="roa-card">
      <div class="roa-stats">
        <div class="roa-stat">
          <div class="num">{{ stats ? stats.totalMessages : '-' }}</div>
          <div class="lab">缓存条数</div>
        </div>
        <div class="roa-stat">
          <div class="num">{{ maxSize ?? '-' }}</div>
          <div class="lab">上限</div>
        </div>
        <div class="roa-stat">
          <div class="num small">{{ formatTime(stats?.oldestMessage) }}</div>
          <div class="lab">最早消息</div>
        </div>
        <div class="roa-stat">
          <div class="num small">{{ formatTime(stats?.newestMessage) }}</div>
          <div class="lab">最新消息</div>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="roa-card">
      <template #header>
        <div class="head">
          <span class="hint">最近缓存的消息</span>
          <span class="spacer" />
          <el-button size="small" :loading="cleaning" @click="cleanup">按上限清理</el-button>
          <el-button size="small" type="danger" plain :loading="clearing" @click="clearAll">清空全部</el-button>
        </div>
      </template>

      <div v-if="!enabled" class="empty">
        缓存未启用：在「插件设置 → 消息缓存」开启后需重载插件生效
      </div>
      <el-table v-else v-loading="loading" :data="messages" size="small" empty-text="暂无缓存消息">
        <el-table-column label="ID" width="70">
          <template #default="{ row }"><span class="mono">{{ row.id }}</span></template>
        </el-table-column>
        <el-table-column label="标题" min-width="220">
          <template #default="{ row }">
            <div class="cell-main">{{ row.title || '(无标题)' }}</div>
            <div class="cell-sub" :title="row.link">{{ row.link }}</div>
          </template>
        </el-table-column>
        <el-table-column label="订阅" min-width="120">
          <template #default="{ row }"><span class="mono">{{ row.rssId || '-' }}</span></template>
        </el-table-column>
        <el-table-column label="目标" min-width="140">
          <template #default="{ row }"><span class="mono">{{ row.platform }}:{{ row.guildId }}</span></template>
        </el-table-column>
        <el-table-column label="发布时间" min-width="130">
          <template #default="{ row }"><span class="mono">{{ formatTime(row.pubDate) }}</span></template>
        </el-table-column>
        <el-table-column label="缓存时间" min-width="130">
          <template #default="{ row }"><span class="mono">{{ formatTime(row.createdAt) }}</span></template>
        </el-table-column>
        <el-table-column label="" width="170" align="right">
          <template #default="{ row }">
            <el-button size="small" @click="preview(row)">预览</el-button>
            <el-button
              size="small"
              type="primary"
              plain
              :loading="sendingId === row.id"
              @click="send(row)"
            >
              发送
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 缓存消息预览 -->
    <el-dialog v-model="previewVisible" :title="detail?.title || '消息预览'" width="640px" destroy-on-close>
      <div v-loading="previewLoading" class="roa-preview">
        <template v-if="detail">
          <div class="meta">
            <el-tag size="small" effect="plain">{{ detail.rssId || '-' }}</el-tag>
            <el-tag size="small" effect="plain" type="info">{{ detail.platform }}:{{ detail.guildId }}</el-tag>
            <span class="mono">{{ formatTime(detail.pubDate) }}</span>
          </div>
          <div v-if="detail.link" class="link">
            <!-- 仅 http(s) 链接渲染为可点击 <a>：feed 内容可携带 javascript: 等
                 危险协议，Vue 不消毒动态 href，其余协议一律降级为纯文本 -->
            <a v-if="safeLink" :href="safeLink" target="_blank" rel="noopener">{{ detail.link }}</a>
            <span v-else class="mono">{{ detail.link }}</span>
          </div>
          <div v-if="detail.imageUrl" class="media">
            <el-tag size="small" effect="plain" type="success">图片</el-tag>
            <span class="mono media-url">{{ detail.imageUrl }}</span>
          </div>
          <div v-if="detail.videoUrl" class="media">
            <el-tag size="small" effect="plain" type="warning">视频</el-tag>
            <span class="mono media-url">{{ detail.videoUrl }}</span>
          </div>
          <div v-if="detail.content" class="block">
            <div class="block-title">原始内容</div>
            <pre class="pre">{{ detail.content }}</pre>
          </div>
          <div v-if="detail.finalMessage" class="block">
            <div class="block-title">最终渲染结果（实际发送内容）</div>
            <iframe
              class="render-frame"
              sandbox=""
              :srcdoc="previewDoc"
            />
          </div>
        </template>
      </div>
    </el-dialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { message, messageBox } from '@koishijs/client'
import { api, formatTime } from '../api'
import type { AdminCacheMessageDetail, AdminCacheMessageItem, AdminCacheStats } from '../../src/web/admin-meta'

const loading = ref(false)
const cleaning = ref(false)
const clearing = ref(false)
const enabled = ref(true)
const stats = ref<AdminCacheStats | null>(null)
const maxSize = ref<number | null>(null)
const messages = ref<AdminCacheMessageItem[]>([])

const sendingId = ref<number | null>(null)
const previewVisible = ref(false)
const previewLoading = ref(false)
const detail = ref<AdminCacheMessageDetail | null>(null)

// 仅放行 http(s) 协议的详情链接（防 javascript: 等危险协议 XSS）
const safeLink = computed(() => {
  const link = detail.value?.link || ''
  return /^https?:\/\//i.test(link) ? link : ''
})

// 预览请求序号：快速连点两条消息时只允许最后一次响应写入 detail
let previewSeq = 0

// 最终渲染结果包裹成完整 HTML 后放入沙盒 iframe 预览
const previewDoc = computed(() => {
  const body = detail.value?.finalMessage || ''
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank">'
    + '<style>body{font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;'
    + 'font-size:14px;line-height:1.6;color:#333;margin:12px;}'
    + 'img{max-width:100%;height:auto;}a{color:#409eff;}</style></head>'
    + '<body>' + body + '</body></html>'
})

async function preview(row: AdminCacheMessageItem) {
  previewVisible.value = true
  previewLoading.value = true
  detail.value = null
  const seq = ++previewSeq
  try {
    const result = await api.cacheMessage(row.id)
    if (seq !== previewSeq) return // 已有更新的预览请求，丢弃过期响应
    detail.value = result
    if (!detail.value) message.warning('未找到该消息')
  } catch (err: any) {
    if (seq === previewSeq) message.error(err?.message || '加载详情失败')
  } finally {
    if (seq === previewSeq) previewLoading.value = false
  }
}

async function send(row: AdminCacheMessageItem) {
  try {
    await messageBox.confirm(
      `将「${row.title || 'ID:' + row.id}」重新推送到 ${row.platform}:${row.guildId}？`,
      '重新发送',
      { type: 'info', confirmButtonText: '发送', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  sendingId.value = row.id
  try {
    await api.sendCache(row.id)
    message.success('已加入发送队列，即将重新推送')
  } catch (err: any) {
    message.error(err?.message || '发送失败')
  } finally {
    sendingId.value = null
  }
}

async function load() {
  loading.value = true
  try {
    const data = await api.cacheStats()
    stats.value = data.stats
    maxSize.value = data.maxSize
    enabled.value = true
  } catch (err: any) {
    if (/未启用/.test(err?.message || '')) {
      enabled.value = false
    } else {
      message.error(err?.message || '加载统计失败')
    }
  } finally {
    loading.value = false
  }
  try {
    const data = await api.cacheMessages(20)
    messages.value = data.items
  } catch {
    // 消息列表失败不阻塞统计展示
  }
}

async function cleanup() {
  cleaning.value = true
  try {
    const res = await api.cacheCleanup()
    message.success(`已清理 ${res.count} 条缓存`)
    await load()
  } catch (err: any) {
    message.error(err?.message || '清理失败')
  } finally {
    cleaning.value = false
  }
}

async function clearAll() {
  try {
    await messageBox.confirm('确定清空全部消息缓存？此操作不可恢复。', '清空缓存', { type: 'warning', confirmButtonText: '清空', cancelButtonText: '取消' })
  } catch {
    return
  }
  clearing.value = true
  try {
    const res = await api.cacheClear()
    message.success(`已清空 ${res.count} 条缓存`)
    await load()
  } catch (err: any) {
    message.error(err?.message || '清空失败')
  } finally {
    clearing.value = false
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
  flex: 1 1 150px;
  padding: 4px 20px;
  border-right: 1px solid var(--el-border-color-lighter);
  .num {
    font-size: 28px;
    font-weight: 700;
    line-height: 1.3;
    &.small {
      font-size: 15px;
      padding-top: 8px;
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
  .hint {
    font-size: 13px;
    font-weight: 600;
  }
  .spacer {
    flex: 1;
  }
}
.empty {
  padding: 24px;
  text-align: center;
  font-size: 13px;
  opacity: 0.7;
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
  max-width: 280px;
}
.mono {
  font-family: var(--el-font-family, monospace);
  font-size: 12px;
}
.roa-preview {
  min-height: 80px;
  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 12px;
    opacity: 0.8;
  }
  .link {
    font-size: 12.5px;
    margin-bottom: 8px;
    word-break: break-all;
  }
  .media {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
    .media-url {
      word-break: break-all;
      opacity: 0.8;
    }
  }
  .block {
    margin-top: 12px;
    .block-title {
      font-size: 12px;
      font-weight: 600;
      opacity: 0.7;
      margin-bottom: 6px;
    }
    .pre {
      margin: 0;
      padding: 10px 12px;
      background: var(--el-fill-color-light);
      border-radius: 6px;
      font-size: 12.5px;
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 200px;
      overflow: auto;
    }
  }
  .render-frame {
    width: 100%;
    height: 320px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background: #fff;
  }
}
</style>
