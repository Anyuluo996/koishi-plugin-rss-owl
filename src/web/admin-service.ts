import { timingSafeEqual } from 'crypto'

import { renderAdminPage } from './admin-html'
import type { AdminBoot, AdminKoaContext, AdminServerLike } from './admin-types'
import type { AdminCoreDeps } from './admin-core'
import * as core from './admin-core'
import { ADMIN_SECTIONS } from './admin-fields'

// 独立管理页面服务：/rss-owl/admin（控制台页面的轻量替代入口）。
//
// 业务逻辑统一在 admin-core.ts；本文件只负责 HTTP 路由、鉴权与页面本体。
// 鉴权：配置 admin.token 后所有 API 要求 x-admin-token 头；留空则不鉴权
// （与既有 /rss/cache/* 端点一致，面向内网环境）。控制台页面不走本服务，
// 使用 Koishi 控制台登录态鉴权（见 src/console/index.ts）。

export type { AdminCoreDeps } from './admin-core'

/**
 * 注册独立管理页面与 API 路由
 */
export function registerAdminService(deps: AdminCoreDeps): void {
  const { ctx, config } = deps

  if (config.admin?.enabled === false) {
    return
  }
  if (!ctx.server) {
    ctx.logger?.warn?.('server 插件未启用，管理页面不可用（/rss-owl/admin）')
    return
  }
  // 见 admin-types.ts 说明：handler 实际收到 koa Context，经此断言获得正确类型
  const server = ctx.server as unknown as AdminServerLike

  const token = () => config.admin?.token || ''
  // 仅接受请求头传递令牌：URL 查询参数会进入访问日志，存在泄露风险。
  // 比较用常量时间函数，避免令牌逐字符比较的时序侧信道。
  const checkAuth = (c: AdminKoaContext): boolean => {
    const expected = token()
    if (!expected) return true
    const provided = c.headers['x-admin-token']
    if (typeof provided !== 'string' || provided.length !== expected.length) return false
    try {
      return timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
    } catch {
      return false
    }
  }

  // 默认开放告警：管理 API 可控全部配置与订阅推送，未设令牌时明确提示风险
  if (token()) {
    ctx.logger?.info?.('rss-owl 管理页面已启用（/rss-owl/admin，令牌鉴权已开启）')
  } else {
    ctx.logger?.warn?.(
      'rss-owl 管理页面已启用（/rss-owl/admin），但未设置 admin.token：'
      + '同网络内任何主机均可修改配置/删订阅/推送消息。建议在插件设置中配置令牌。',
    )
  }

  const json = (c: AdminKoaContext, data?: any, status = 200) => {
    c.status = status
    c.body = data === undefined ? { success: true } : { success: true, data }
  }
  const fail = (c: AdminKoaContext, message: string, status = 400) => {
    c.status = status
    c.body = { success: false, error: message }
  }

  /** 统一的 API 包装：鉴权 + 异常兜底 */
  const wrap = (handler: (c: AdminKoaContext) => Promise<void>) =>
    async (c: AdminKoaContext) => {
      if (!checkAuth(c)) {
        fail(c, '未授权：访问令牌缺失或不正确', 401)
        return
      }
      try {
        await handler(c)
      } catch (err: any) {
        ctx.logger?.warn?.('rss-owl 管理页面 API 异常 [%s]: %s', c.path, err?.message)
        fail(c, err?.message || '内部错误', 500)
      }
    }

  // ----------------------------------------------------------------
  // 管理页面本体
  // ----------------------------------------------------------------

  server.get('/rss-owl/admin', async (c) => {
    // 页面本体不做令牌校验：令牌由前端经 API 验证后保存在 localStorage。
    const boot: AdminBoot = {
      version: core.getPluginVersion(),
      tokenRequired: !!token(),
      sections: ADMIN_SECTIONS.map(section => ({
        ...section,
        fields: section.fields.map(field => ({ ...field })),
      })),
    }
    c.type = 'html'
    c.body = renderAdminPage(boot)
  })

  // ----------------------------------------------------------------
  // 状态与配置
  // ----------------------------------------------------------------

  server.get('/rss-owl/admin/api/status', wrap(async (c) => {
    json(c, await core.getStatus(deps))
  }))

  server.get('/rss-owl/admin/api/config', wrap(async (c) => {
    json(c, core.getConfig(deps))
  }))

  server.post('/rss-owl/admin/api/config', wrap(async (c) => {
    const body = c.request?.body || {}
    json(c, await core.saveConfig(deps, String(body.section || ''), body.values))
  }))

  server.post('/rss-owl/admin/api/config/reset', wrap(async (c) => {
    const body = c.request?.body || {}
    json(c, await core.resetConfig(deps, String(body.section || '')))
  }))

  // ----------------------------------------------------------------
  // 调度器
  // ----------------------------------------------------------------

  server.post('/rss-owl/admin/api/scheduler/restart', wrap(async (c) => {
    json(c, core.restartScheduler(deps))
  }))

  // ----------------------------------------------------------------
  // 订阅管理
  // ----------------------------------------------------------------

  server.get('/rss-owl/admin/api/subscriptions', wrap(async (c) => {
    json(c, await core.listSubscriptions(deps))
  }))

  server.get('/rss-owl/admin/api/subscription', wrap(async (c) => {
    json(c, await core.getSubscriptionDetail(deps, Number(c.query?.id)))
  }))

  server.post('/rss-owl/admin/api/subscriptions/create', wrap(async (c) => {
    json(c, await core.createSubscription(deps, c.request?.body || {}))
  }))

  server.post('/rss-owl/admin/api/subscriptions/update', wrap(async (c) => {
    json(c, await core.updateSubscription(deps, c.request?.body || {}))
  }))

  server.get('/rss-owl/admin/api/guilds', wrap(async (c) => {
    json(c, await core.listGuilds(deps))
  }))

  server.post('/rss-owl/admin/api/subscriptions/delete', wrap(async (c) => {
    const id = Number(c.request?.body?.id)
    json(c, await core.deleteSubscription(deps, id))
  }))

  server.post('/rss-owl/admin/api/subscriptions/test', wrap(async (c) => {
    const id = Number(c.request?.body?.id)
    json(c, await core.testSubscription(deps, id))
  }))

  // ----------------------------------------------------------------
  // 发送队列
  // ----------------------------------------------------------------

  server.get('/rss-owl/admin/api/queue/tasks', wrap(async (c) => {
    json(c, await core.listQueueTasks(deps, c.query?.status, parseInt(c.query?.limit, 10) || undefined))
  }))

  server.post('/rss-owl/admin/api/queue/retry', wrap(async (c) => {
    json(c, await core.retryQueue(deps, c.request?.body || {}))
  }))

  server.post('/rss-owl/admin/api/queue/cleanup', wrap(async (c) => {
    const hours = Number(c.request?.body?.hours)
    json(c, await core.cleanupQueue(deps, Number.isFinite(hours) ? hours : undefined))
  }))

  // ----------------------------------------------------------------
  // 消息缓存
  // ----------------------------------------------------------------

  server.get('/rss-owl/admin/api/cache/stats', wrap(async (c) => {
    json(c, await core.getCacheStats())
  }))

  server.get('/rss-owl/admin/api/cache/messages', wrap(async (c) => {
    json(c, await core.listCacheMessages(parseInt(c.query?.limit, 10) || undefined))
  }))

  server.get('/rss-owl/admin/api/cache/message', wrap(async (c) => {
    json(c, await core.getCacheMessageDetail(deps, Number(c.query?.id)))
  }))

  server.post('/rss-owl/admin/api/cache/send', wrap(async (c) => {
    const id = Number(c.request?.body?.id)
    json(c, await core.sendCacheMessage(deps, id))
  }))

  server.post('/rss-owl/admin/api/cache/cleanup', wrap(async (c) => {
    const keepLatest = Number(c.request?.body?.keepLatest)
    json(c, await core.cleanupCache(Number.isFinite(keepLatest) ? keepLatest : undefined))
  }))

  server.post('/rss-owl/admin/api/cache/clear', wrap(async (c) => {
    json(c, await core.clearCache(deps))
  }))
}
