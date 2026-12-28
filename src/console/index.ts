import { existsSync } from 'fs'
import { readFileSync } from 'fs'
import { resolve } from 'path'

import { Context } from 'koishi'

import {} from '@koishijs/plugin-console'

import type { AdminCoreDeps } from '../web/admin-core'
import * as core from '../web/admin-core'

// Koishi 控制台页面服务：把管理页面注册进官方网页控制台（@koishijs/plugin-console）。
//
// - 客户端入口：client/index.ts，koishi-console build 构建到 dist/（发布随 lib 一起）
// - 数据通道：控制台 WebSocket（addListener/send），鉴权走控制台登录态，
//   与独立页面 /rss-owl/admin 的令牌鉴权互不影响
// - 业务逻辑复用 admin-core.ts，与独立页面行为一致

/**
 * 解析控制台客户端 bundle 的 prod 路径。
 *
 * console 的静态服务有防目录穿越守卫：仅允许 console 自身 dist 或路径中
 * 含 node_modules 的目录（plugin-console/src/node/index.ts serveAssets）。
 * 本插件常以「external/ 符号链接进 node_modules」的方式开发（koishi 工作区
 * 惯例），此时 __dirname 会解析到符号链接的真实路径（external/...），不含
 * node_modules 而被 403。这里优先取 node_modules 视角的路径（真实安装时
 * 二者同目录，恒成立），不存在时回退 __dirname。
 */
function resolveProdPath(ctx: Context): string {
  const fallback = resolve(__dirname, '../dist')
  try {
    const pkg: { name?: string } = JSON.parse(
      readFileSync(resolve(__dirname, '..', '..', 'package.json'), 'utf8'),
    )
    if (!pkg.name) return fallback
    const viaModules = resolve(ctx.baseDir || process.cwd(), 'node_modules', pkg.name, 'dist')
    return existsSync(viaModules) ? viaModules : fallback
  } catch {
    return fallback
  }
}

export function registerConsoleService(deps: AdminCoreDeps): void {
  const { ctx } = deps

  // console 服务不可用时静默跳过（inject 已声明 optional，不产生警告）
  if (!ctx.console) return

  ctx.console.addEntry({
    dev: resolve(__dirname, '../client/index.ts'),
    prod: resolveProdPath(ctx),
  })

  ctx.console.addListener('rss-owl/status', () => core.getStatus(deps))
  ctx.console.addListener('rss-owl/config', async () => core.getConfig(deps))
  ctx.console.addListener('rss-owl/save-config', payload => core.saveConfig(deps, payload.section, payload.values))
  ctx.console.addListener('rss-owl/reset-config', section => core.resetConfig(deps, section))
  ctx.console.addListener('rss-owl/restart-scheduler', async () => core.restartScheduler(deps))
  ctx.console.addListener('rss-owl/subscriptions', () => core.listSubscriptions(deps))
  ctx.console.addListener('rss-owl/subscription', id => core.getSubscriptionDetail(deps, id))
  ctx.console.addListener('rss-owl/delete-subscription', id => core.deleteSubscription(deps, id))
  ctx.console.addListener('rss-owl/test-subscription', id => core.testSubscription(deps, id))
  ctx.console.addListener('rss-owl/create-subscription', payload => core.createSubscription(deps, payload))
  ctx.console.addListener('rss-owl/update-subscription', payload => core.updateSubscription(deps, payload))
  ctx.console.addListener('rss-owl/guilds', () => core.listGuilds(deps))
  ctx.console.addListener('rss-owl/queue-tasks', (status, limit) => core.listQueueTasks(deps, status, limit))
  ctx.console.addListener('rss-owl/queue-retry', payload => core.retryQueue(deps, payload))
  ctx.console.addListener('rss-owl/queue-cleanup', hours => core.cleanupQueue(deps, hours))
  ctx.console.addListener('rss-owl/cache-stats', () => core.getCacheStats())
  ctx.console.addListener('rss-owl/cache-messages', limit => core.listCacheMessages(limit))
  ctx.console.addListener('rss-owl/cache-message', id => core.getCacheMessageDetail(deps, id))
  ctx.console.addListener('rss-owl/send-cache', id => core.sendCacheMessage(deps, id))
  ctx.console.addListener('rss-owl/cache-cleanup', keepLatest => core.cleanupCache(keepLatest))
  ctx.console.addListener('rss-owl/cache-clear', () => core.clearCache(deps))

  ctx.logger?.info?.('rss-owl 控制台页面已注册（/rss-owl）')
}
