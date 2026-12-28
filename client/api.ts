import { send } from '@koishijs/client'
import type { AdminConfigView, AdminCreatePayload, AdminSavePayload, AdminUpdatePayload } from '../src/web/admin-meta'

// 控制台 WebSocket 数据通道封装（服务端见 src/console/index.ts 的 addListener）
// 事件类型由 src/web/admin-meta.ts 的 Events 接口增强提供。
//
// 服务端监听器抛出的错误经 koishi coerce 序列化为纯字符串
// （形如 "Error: 原因\n    at ..."），客户端直接 reject 字符串而非 Error；
// 这里统一归一化为 Error 并提取首行原因，保证各组件 message.error
// 能显示服务端真实错误（如「未找到订阅 #999」「消息缓存未启用」）。

function normalizeError(err: unknown): Error {
  if (err instanceof Error) return err
  const text = typeof err === 'string' ? err : (err as any)?.message || String(err)
  const firstLine = text.split('\n')[0].replace(/^[A-Za-z]*Error:\s*/, '').trim()
  return new Error(firstLine || '操作失败')
}

async function call<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise
  } catch (err) {
    throw normalizeError(err)
  }
}

export const api = {
  status: () => call(send('rss-owl/status')),
  config: () => call(send('rss-owl/config')),
  saveConfig: (section: string, values: Record<string, unknown>) => call(send('rss-owl/save-config', { section, values } satisfies AdminSavePayload)),
  resetConfig: (section: string) => call(send('rss-owl/reset-config', section)),
  restartScheduler: () => call(send('rss-owl/restart-scheduler')),
  subscriptions: () => call(send('rss-owl/subscriptions')),
  subscription: (id: number) => call(send('rss-owl/subscription', id)),
  deleteSubscription: (id: number) => call(send('rss-owl/delete-subscription', id)),
  testSubscription: (id: number) => call(send('rss-owl/test-subscription', id)),
  createSubscription: (payload: AdminCreatePayload) => call(send('rss-owl/create-subscription', payload)),
  updateSubscription: (payload: AdminUpdatePayload) => call(send('rss-owl/update-subscription', payload)),
  guilds: () => call(send('rss-owl/guilds')),
  queueTasks: (status?: string, limit?: number) => call(send('rss-owl/queue-tasks', status, limit)),
  queueRetry: (payload: { id?: number; all?: boolean }) => call(send('rss-owl/queue-retry', payload)),
  queueCleanup: (hours?: number) => call(send('rss-owl/queue-cleanup', hours)),
  cacheStats: () => call(send('rss-owl/cache-stats')),
  cacheMessages: (limit?: number) => call(send('rss-owl/cache-messages', limit)),
  cacheMessage: (id: number) => call(send('rss-owl/cache-message', id)),
  sendCache: (id: number) => call(send('rss-owl/send-cache', id)),
  cacheCleanup: (keepLatest?: number) => call(send('rss-owl/cache-cleanup', keepLatest)),
  cacheClear: () => call(send('rss-owl/cache-clear')),
}

export function formatTime(value: unknown): string {
  if (!value) return '-'
  const date = new Date(value)
  if (isNaN(date.getTime())) return '-'
  const pad = (n: number) => (n < 10 ? '0' + n : '' + n)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
