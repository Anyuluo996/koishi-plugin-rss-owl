import { readFileSync } from 'fs'
import path from 'path'

import { Context } from 'koishi'

import type { Config } from '../types'
import { NotificationQueueManager } from '../core/notification-queue'
import { getQueueRuntimeConfig } from '../core/notification-queue-retry'
import type { QueueTaskContent } from '../core/notification-queue-types'
import { createCommandRuntimeDeps } from '../commands/runtime'
import { SubscriptionStore } from '../core/subscription-store'
import { getMessageCache } from '../utils/message-cache'
import { startFeeder, stopFeeder } from '../core/feeder'
import type { RssItemProcessor } from '../core/item-processor'
import { createHttpFunction } from '../utils/fetcher'
import { ensureUrlProtocol } from '../utils/common'
import { applyDebugLevel } from '../utils/logger'
import { ADMIN_SECTIONS, findField } from './admin-fields'
import { templateList } from './admin-meta'
import {
  AdminOverrideStore,
  deepClone,
  getPath,
  isMaskedValue,
  maskSecret,
} from './admin-overrides'
import type {
  AdminCacheMessageItem,
  AdminCacheStats,
  AdminConfigView,
  AdminQueueTaskItem,
  AdminStatus,
  AdminSubscriptionItem,
} from './admin-meta'

// 管理页面共享业务层：独立 HTTP 页面（admin-service.ts）与 Koishi 控制台
// 页面（src/console/index.ts）共同调用，保证两种入口行为一致。

const MAX_SUBSCRIPTION_ROWS = 500

/** HTTP 请求函数类型（与 createHttpFunction 的返回一致） */
type HttpFn = ReturnType<typeof createHttpFunction>

export interface AdminCoreDeps {
  ctx: Context
  config: Config
  store: SubscriptionStore
  queueManager: NotificationQueueManager
  overrides: AdminOverrideStore
  /** 调度器重启需要用到的运行时依赖 */
  httpFn: HttpFn
  processor: RssItemProcessor
}

let cachedVersion: string | null = null

/** 读取插件版本号（读取不到时降级为 unknown；结果缓存，避免每次状态请求同步读盘） */
export function getPluginVersion(): string {
  if (cachedVersion) return cachedVersion
  try {
    const pkgPath = path.resolve(__dirname, '..', '..', 'package.json')
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    cachedVersion = pkg?.version || 'unknown'
  } catch {
    cachedVersion = 'unknown'
  }
  return cachedVersion
}

/** 逐字段读取运行时配置，密钥类字段脱敏后返回（按分区组织） */
export function buildConfigView(config: Config): AdminConfigView {
  const view: AdminConfigView = {}
  for (const section of ADMIN_SECTIONS) {
    view[section.id] = {}
    for (const field of section.fields) {
      const raw = getPath(config, field.key)
      view[section.id][field.key] = field.type === 'secret' ? maskSecret(raw) : raw == null ? null : raw
    }
  }
  return view
}

/** 校验并归一化一次写入：返回 [完整路径, 值] 列表，非法项抛错（导出供单元测试） */
export function coerceSectionValues(sectionId: string, values: Record<string, any>): Array<[string, any]> {
  const section = ADMIN_SECTIONS.find(s => s.id === sectionId)
  if (!section) {
    throw new Error(`未知分区: ${sectionId}`)
  }
  const result: Array<[string, any]> = []
  for (const [key, rawValue] of Object.entries(values)) {
    const field = findField(key)
    if (!field) {
      throw new Error(`未知配置项: ${key}`)
    }
    const belongs = key === sectionId || key.startsWith(sectionId + '.')
    if (!belongs) {
      throw new Error(`配置项 ${key} 不属于分区 ${sectionId}`)
    }
    // 所有字段均为标量：对象值一律拒绝（防嵌套对象经 secret 等字段
    // 进入 deepMerge，构成原型污染跳板）；列表字段的数组值例外
    if (rawValue !== null && typeof rawValue === 'object'
      && !(field.type === 'list' && Array.isArray(rawValue))) {
      throw new Error(`${field.label} 需要为标量值`)
    }
    // 掩码值：用户未修改的密钥字段，跳过不写
    if (field.type === 'secret' && isMaskedValue(rawValue)) {
      continue
    }
    // 密钥字段空串 = 保持不变（UI 显示为空 + 「留空保持不变」提示）
    if (field.type === 'secret' && rawValue === '') {
      continue
    }
    let value: any = rawValue
    if (field.type === 'number') {
      if (rawValue === null || rawValue === '') {
        value = null
      } else {
        const num = Number(rawValue)
        if (!Number.isFinite(num)) {
          throw new Error(`${field.label} 需要为数字`)
        }
        value = field.min != null && num < field.min ? field.min
          : field.max != null && num > field.max ? field.max
            : num
      }
    } else if (field.type === 'boolean') {
      value = Boolean(rawValue)
    } else if (field.type === 'list') {
      if (Array.isArray(rawValue)) {
        value = rawValue.map(item => String(item).trim()).filter(Boolean)
      } else if (typeof rawValue === 'string') {
        value = rawValue.split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
      } else {
        value = []
      }
    } else if (rawValue != null && field.type !== 'secret') {
      value = String(rawValue)
    }
    result.push([key, value])
  }
  return result
}

/** 写入运行时 config 的点分路径（顶层键直接赋值） */
function applyConfigPath(config: Config, key: string, value: any): void {
  const parts = key.split('.')
  if (parts.length === 1) {
    (config as any)[parts[0]] = value
    return
  }
  const head = parts[0]
  if (config[head as keyof Config] == null || typeof config[head as keyof Config] !== 'object') {
    (config as any)[head] = {}
  }
  let cur: any = config[head as keyof Config]
  for (let i = 1; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') {
      cur[parts[i]] = {}
    }
    cur = cur[parts[i]]
  }
  cur[parts[parts.length - 1]] = value
}

// ----------------------------------------------------------------
// 状态与配置
// ----------------------------------------------------------------

export async function getStatus(deps: AdminCoreDeps): Promise<AdminStatus> {
  const { ctx, config, store, queueManager, overrides } = deps
  const cache = getMessageCache()
  let cacheCount: number | null = null
  try {
    if (cache) {
      cacheCount = (await cache.getStats({})).totalMessages
    }
  } catch {
    cacheCount = null
  }

  const platformCount: Record<string, number> = {}
  let subscriptionCount = 0
  try {
    const rows = await store.findAll()
    for (const row of rows) {
      platformCount[row.platform] = (platformCount[row.platform] || 0) + 1
    }
    subscriptionCount = rows.length
  } catch {
    subscriptionCount = 0
  }

  let queueStats = { pending: 0, retry: 0, failed: 0, success: 0 }
  try {
    queueStats = await queueManager.getStats()
  } catch {
    // 数据库异常时保持零值
  }

  let queueRuntime = { batchSize: 10, maxRetries: 5, processIntervalSeconds: 30, cleanupHours: 24 }
  try {
    queueRuntime = getQueueRuntimeConfig(config)
  } catch {
    // 理论上不抛，容错保底
  }

  return {
    version: getPluginVersion(),
    subscriptions: subscriptionCount,
    platformCount,
    queue: queueStats,
    cacheCount,
    services: {
      puppeteer: !!ctx.puppeteer,
      assets: !!ctx.assets,
      ffmpeg: !!ctx.ffmpeg,
      server: !!ctx.server,
      // censor 不是 ctx 服务（消息体内 <censor> 标签由 @koishijs/censor 处理），
      // 只能反映配置开关而非服务可用性
      censor: !!config.msg?.censor,
      ai: !!config.ai?.enabled,
      search: !!config.search?.enabled,
      tdl: !!config.tdl?.enabled,
      cache: !!cache,
    },
    schedule: {
      refresh: getPath(config, 'basic.refresh') ?? null,
      processInterval: queueRuntime.processIntervalSeconds,
      cleanupHours: queueRuntime.cleanupHours,
    },
    overrides: overrides.countOverrideKeys(),
  }
}

export function getConfig(deps: AdminCoreDeps): AdminConfigView {
  return buildConfigView(deps.config)
}

export async function saveConfig(deps: AdminCoreDeps, sectionId: string, values: Record<string, any>): Promise<AdminConfigView> {
  const { ctx, config, overrides } = deps
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('请求体需要包含 section 与 values')
  }

  const entries = coerceSectionValues(sectionId, values)

  // 写入运行时 config（就地合并，所有模块共享同一引用，立即生效）
  for (const [key, value] of entries) {
    applyConfigPath(config, key, value)
  }
  // debug 分区：同步 Koishi 原生日志分级，改动即时生效（否则只在重载插件时生效）
  if (sectionId === 'debug') {
    applyDebugLevel(config)
  }
  // 持久化覆盖项（按分区组织，重载插件后自动回放）
  const relative: Record<string, any> = {}
  for (const [key, value] of entries) {
    const relativeKey = key === sectionId ? key : key.slice(sectionId.length + 1)
    relative[relativeKey] = value
  }
  await overrides.setSection(sectionId, relative)

  ctx.logger?.info?.('rss-owl 管理页面更新了「%s」分区的 %d 项配置', sectionId, entries.length)
  return buildConfigView(config)
}

export async function resetConfig(deps: AdminCoreDeps, sectionId: string): Promise<AdminConfigView> {
  const { ctx, config, overrides } = deps
  const section = ADMIN_SECTIONS.find(s => s.id === sectionId)
  if (!section) {
    throw new Error(`未知分区: ${sectionId}`)
  }

  const restored = await overrides.resetSection(sectionId)
  // 以启动快照回写运行时 config，再回放其余分区的覆盖项
  if (restored != null && typeof restored === 'object' && !Array.isArray(restored)) {
    const target = getPath(config, sectionId)
    if (target != null && typeof target === 'object' && !Array.isArray(target)) {
      for (const key of Object.keys(target)) {
        delete (target as Record<string, any>)[key]
      }
      Object.assign(target, deepClone(restored))
    } else {
      applyConfigPath(config, sectionId, deepClone(restored))
    }
  } else {
    applyConfigPath(config, sectionId, restored == null ? undefined : restored)
  }
  overrides.applyTo(config)
  if (sectionId === 'debug') {
    applyDebugLevel(config)
  }

  ctx.logger?.info?.('rss-owl 管理页面还原了「%s」分区配置', sectionId)
  return buildConfigView(config)
}

// ----------------------------------------------------------------
// 调度器
// ----------------------------------------------------------------

export function restartScheduler(deps: AdminCoreDeps): { refresh: number | null; processInterval: number } {
  const { ctx, config, queueManager } = deps
  stopFeeder(config)
  startFeeder(ctx, config, deps.httpFn, deps.processor, queueManager)
  let processInterval = 30
  try {
    processInterval = getQueueRuntimeConfig(config).processIntervalSeconds
  } catch {
    // 保底默认值
  }
  ctx.logger?.info?.('rss-owl 管理页面重启了调度器')
  return {
    refresh: getPath(config, 'basic.refresh') ?? null,
    processInterval,
  }
}

// ----------------------------------------------------------------
// 订阅管理
// ----------------------------------------------------------------

export async function listSubscriptions(deps: AdminCoreDeps): Promise<{ total: number; truncated: boolean; items: AdminSubscriptionItem[] }> {
  const rows = await deps.store.findAll()
  const items = rows.slice(0, MAX_SUBSCRIPTION_ROWS).map(row => ({
    id: row.id,
    title: row.title,
    url: row.url,
    rssId: row.rssId,
    platform: row.platform,
    guildId: row.guildId,
    template: row.arg?.template,
    type: row.arg?.type || 'rss',
    followers: Array.isArray(row.followers) ? row.followers.length : 0,
    lastPubDate: row.lastPubDate,
  }))
  return { total: rows.length, truncated: rows.length > items.length, items }
}

export async function deleteSubscription(deps: AdminCoreDeps, id: number): Promise<{ id: number }> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('缺少有效的订阅 id')
  }
  await deps.store.remove(id)
  deps.ctx.logger?.info?.('rss-owl 管理页面删除了订阅 #%d', id)
  return { id }
}

// ----------------------------------------------------------------
// 发送队列
// ----------------------------------------------------------------

const QUEUE_STATUSES = ['PENDING', 'RETRY', 'FAILED', 'SUCCESS']

export async function listQueueTasks(deps: AdminCoreDeps, status?: string, limit?: number): Promise<{ items: AdminQueueTaskItem[] }> {
  const normalized = typeof status === 'string' && QUEUE_STATUSES.includes(status.toUpperCase())
    ? status.toUpperCase()
    : undefined
  const normalizedLimit = Math.min(Math.max(Number(limit) || 100, 1), 500)
  const tasks = await deps.queueManager.getTasks(normalized, normalizedLimit)
  return {
    items: tasks.map(task => ({
      id: task.id,
      rssId: task.rssId,
      platform: task.platform,
      guildId: task.guildId,
      title: task.content?.title,
      status: task.status,
      retryCount: task.retryCount,
      failReason: task.failReason || '',
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      nextRetryTime: task.nextRetryTime,
    })),
  }
}

export async function retryQueue(deps: AdminCoreDeps, payload: { id?: number; all?: boolean } = {}): Promise<{ count: number; id?: number }> {
  if (payload.all) {
    const count = await deps.queueManager.retryFailedTasks()
    return { count }
  }
  const id = Number(payload.id)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('需要提供任务 id 或 all: true')
  }
  const count = await deps.queueManager.retryFailedTasks(id)
  if (!count) {
    throw new Error(`未找到失败任务 ${id}`)
  }
  return { count: 1, id }
}

export async function cleanupQueue(deps: AdminCoreDeps, hours?: number): Promise<{ count: number }> {
  // 收敛 hours：非法/越界值（NaN、负数、1e308、Infinity）钳制到 [24, 87600]
  const hoursNum = typeof hours === 'number' && Number.isFinite(hours) && hours > 0
    ? Math.min(Math.floor(hours), 87600)
    : undefined
  const count = await deps.queueManager.cleanupSuccessTasks(hoursNum)
  return { count }
}

// ----------------------------------------------------------------
// 消息缓存
// ----------------------------------------------------------------

function requireCache(): NonNullable<ReturnType<typeof getMessageCache>> {
  const cache = getMessageCache()
  if (!cache) {
    throw new Error('消息缓存未启用（cache.enabled）')
  }
  return cache
}

export async function getCacheStats(): Promise<{ stats: AdminCacheStats; maxSize: number }> {
  const cache = requireCache()
  const stats = await cache.getStats({})
  return {
    stats: {
      totalMessages: stats.totalMessages,
      oldestMessage: stats.oldestMessage ?? null,
      newestMessage: stats.newestMessage ?? null,
    },
    maxSize: cache.getMaxCacheSize(),
  }
}

export async function listCacheMessages(limit?: number): Promise<{ items: AdminCacheMessageItem[] }> {
  const cache = requireCache()
  const normalized = Math.min(Math.max(Number(limit) || 20, 1), 100)
  const messages = await cache.getMessages({ limit: normalized, offset: 0 })
  return { items: messages as AdminCacheMessageItem[] }
}

export async function cleanupCache(keepLatest?: number): Promise<{ count: number }> {
  const cache = requireCache()
  const count = await cache.cleanup({
    keepLatest: typeof keepLatest === 'number' && keepLatest > 0 ? keepLatest : undefined,
  })
  return { count }
}

export async function clearCache(deps: AdminCoreDeps): Promise<{ count: number }> {
  const cache = requireCache()
  const count = await cache.clearAll({})
  deps.ctx.logger?.warn?.('rss-owl 管理页面清空了全部消息缓存（%d 条）', count)
  return { count }
}

// ----------------------------------------------------------------
// 发送测试 / 缓存重推 / 缓存预览
// ----------------------------------------------------------------

/** 由缓存行构造队列任务内容（与 rsso.cache pull 的路径保持一致） */
export function buildCacheTaskContent(message: {
  finalMessage?: string | null
  title?: string | null
  content?: string | null
  link?: string | null
  pubDate?: Date | string | null
  imageUrl?: string | null
}): QueueTaskContent {
  return {
    message: message.finalMessage || '',
    originalItem: undefined,
    isDowngraded: false,
    title: message.title || '',
    description: message.content || '',
    link: message.link || '',
    pubDate: message.pubDate ? new Date(message.pubDate) : new Date(),
    imageUrl: message.imageUrl || undefined,
  }
}

/**
 * 订阅发送测试：拉取该订阅最新一条内容，经完整渲染管线后作为测试任务
 * 加入发送队列（推送到订阅自身的 platform:guildId，带重试/降级保护）。
 */
export async function testSubscription(deps: AdminCoreDeps, id: number): Promise<{ title: string; target: string }> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('缺少有效的订阅 id')
  }
  const row = await deps.store.findById(id)
  if (!row) {
    throw new Error(`未找到订阅 #${id}`)
  }

  const runtime = createCommandRuntimeDeps(deps.ctx, deps.config, deps.httpFn, deps.processor)
  const arg = runtime.mixinArg(row.arg || {})
  const items = (await Promise.all(
    String(row.url).split('|')
      .map(url => runtime.parseQuickUrl(url))
      .map(url => runtime.getRssData(url, arg)),
  )).flat(1)

  if (!items.length) {
    throw new Error('未获取到任何内容，请检查订阅源是否可用')
  }

  let itemArray = items.sort(
    (a, b) => runtime.parsePubDate(b.pubDate).getTime() - runtime.parsePubDate(a.pubDate).getTime(),
  )
  if (arg.reverse) itemArray = itemArray.reverse()

  const latest = itemArray[0]
  const message = await runtime.parseRssItem(latest, { ...row, ...arg }, row.author)

  await deps.queueManager.addTask({
    // 测试任务使用独立 subscribeId + 时间戳 uid，避免与 feeder 的 uid 去重冲突
    subscribeId: `test:${row.id}`,
    rssId: String(row.rssId || row.title || row.url),
    uid: `test:${row.id}:${Date.now()}`,
    guildId: row.guildId,
    platform: row.platform,
    content: {
      message,
      originalItem: undefined,
      isDowngraded: false,
      title: latest.title || '',
      description: latest.description || '',
      link: latest.link || '',
      pubDate: runtime.parsePubDate(latest.pubDate),
      imageUrl: latest.enclosure?.url,
    },
  })

  deps.ctx.logger?.info?.('rss-owl 管理页面对订阅 #%d 执行发送测试（%s:%s）', id, row.platform, row.guildId)
  return {
    title: latest.title || '(无标题)',
    target: `${row.platform}:${row.guildId}`,
  }
}

/**
 * 重推一条缓存消息（复用 rsso.cache pull 管线：走发送队列，带重试/降级保护）。
 */
export async function sendCacheMessage(deps: AdminCoreDeps, id: number): Promise<{ id: number }> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('缺少有效的消息 id')
  }
  const cache = requireCache()
  const message = await cache.getMessage(id)
  if (!message) {
    throw new Error(`未找到消息 #${id}`)
  }
  if (!message.finalMessage) {
    throw new Error('该消息没有缓存的最终消息，无法重推')
  }

  // 与 rsso.cache pull 一致：独立 subscribeId + 时间戳 uid，避免与原任务去重冲突
  await deps.queueManager.addTask({
    subscribeId: `cache-pull:${message.id}`,
    rssId: message.rssId,
    uid: `cache-pull:${message.id}:${Date.now()}`,
    guildId: message.guildId,
    platform: message.platform,
    content: buildCacheTaskContent(message),
  })

  deps.ctx.logger?.info?.('rss-owl 管理页面重推缓存消息 #%d（%s:%s）', id, message.platform, message.guildId)
  return { id }
}

/** 读取一条缓存消息的完整内容（预览用） */
export async function getCacheMessageDetail(deps: AdminCoreDeps, id: number) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('缺少有效的消息 id')
  }
  const cache = requireCache()
  const message = await cache.getMessage(id)
  if (!message) return null
  return {
    id: message.id,
    title: message.title,
    link: message.link,
    rssId: message.rssId,
    platform: message.platform,
    guildId: message.guildId,
    pubDate: message.pubDate,
    createdAt: message.createdAt,
    content: message.content,
    imageUrl: message.imageUrl,
    videoUrl: message.videoUrl,
    finalMessage: message.finalMessage,
  }
}

// ----------------------------------------------------------------
// 订阅创建 / 修改 / 详情
// ----------------------------------------------------------------

export interface AdminCreatePayload {
  url: string
  /** 推送目标，格式 platform:guildId */
  target: string
  template?: string
  title?: string
  type?: 'rss' | 'html'
  selector?: string
  /** 创建后立即推送最新一条内容 */
  firstLoad?: boolean
}

export interface AdminUpdatePayload {
  id: number
  title?: string
  url?: string
  template?: string
  /** 传空字符串表示清除选择器 */
  selector?: string
  /** 推送目标，格式 platform:guildId */
  target?: string
}

/** 解析 platform:guildId 目标格式 */
function parseTarget(target: string): { platform: string; guildId: string } {
  const match = String(target || '').trim().match(/^([\w-]+)[:：]([\w-]+)$/)
  if (!match) {
    throw new Error(`推送目标格式应为 platform:guildId，收到: ${target || '(空)'}`)
  }
  return { platform: match[1], guildId: match[2] }
}

/** 校验模板名 */
function validateTemplate(template?: string): void {
  if (template && !templateList.includes(template as any)) {
    throw new Error(`未知模板: ${template}（可选: ${templateList.join(', ')}）`)
  }
}

/** 获取首个在线 bot 的 selfId（订阅 author 字段，与命令行为一致） */
function getBotSelfId(deps: AdminCoreDeps): string {
  const bots = (deps.ctx as any).bots
  const first = bots && Object.values(bots)[0] as any
  return first?.selfId || 'admin'
}

/**
 * 创建订阅：校验 URL 可拉取后写入 rssOwl 表。
 * 可选 firstLoad 在创建后推送最新一条（经完整渲染管线入发送队列）。
 */
export async function createSubscription(
  deps: AdminCoreDeps,
  payload: AdminCreatePayload,
): Promise<{ id: number; title: string; target: string; pushed: boolean }> {
  const { platform, guildId } = parseTarget(payload.target)
  if (!payload.url || !String(payload.url).trim()) {
    throw new Error('URL 不能为空')
  }
  validateTemplate(payload.template)

  const runtime = createCommandRuntimeDeps(deps.ctx, deps.config, deps.httpFn, deps.processor)

  // 订阅级原始参数（存储进 arg 字段；运行时与全局配置合并）
  const rawArg: Record<string, any> = {}
  if (payload.template) rawArg.template = payload.template
  if (payload.type === 'html') {
    rawArg.type = 'html'
    if (payload.selector) rawArg.selector = payload.selector
  }

  const url = ensureUrlProtocol(runtime.parseQuickUrl(String(payload.url).trim()))
  const fetchArg = runtime.mixinArg(rawArg)
  const items = await runtime.getRssData(url, fetchArg)
  if (!items.length) {
    throw new Error('未获取到任何内容，请检查订阅源是否可用')
  }

  let title = String(payload.title || '').trim()
  if (!title) {
    title = items[0]?.rss?.channel?.title
  }
  if (!title) {
    throw new Error('无法从订阅源获取标题，请手动填写标题')
  }

  // 去重：目标群内相同 URL 或相同 rssId 已存在时报错
  if (deps.config.basic?.urlDeduplication !== false) {
    const existing = await deps.store.findByGuildAndUrl(platform, guildId, url)
    const rssId = items[0]?.rss?.channel?.title || title
    const sameRssId = (await deps.store.findByGuild(platform, guildId))
      .find(row => row.rssId === rssId)
    if (existing.length > 0 || sameRssId) {
      throw new Error(`订阅已存在: ${existing.length > 0 ? url : rssId}`)
    }
  }

  const row = {
    url,
    platform,
    guildId,
    author: getBotSelfId(deps),
    rssId: items[0]?.rss?.channel?.title || title,
    arg: rawArg,
    title,
    lastPubDate: runtime.parsePubDate(items[0]?.pubDate),
    lastContent: [] as any[],
    followers: [] as string[],
  }
  const created = await deps.store.create(row)

  let pushed = false
  if (payload.firstLoad) {
    let itemArray = items.slice().sort(
      (a, b) => runtime.parsePubDate(b.pubDate).getTime() - runtime.parsePubDate(a.pubDate).getTime(),
    )
    if (rawArg.reverse) itemArray = itemArray.reverse()
    const latest = itemArray[0]
    const message = await runtime.parseRssItem(latest, { ...row, ...fetchArg }, row.author)
    await deps.queueManager.addTask({
      subscribeId: `first:${created.id}`,
      rssId: String(row.rssId),
      uid: `first:${created.id}:${Date.now()}`,
      guildId: row.guildId,
      platform: row.platform,
      content: {
        message,
        originalItem: undefined,
        isDowngraded: false,
        title: latest.title || '',
        description: latest.description || '',
        link: latest.link || '',
        pubDate: runtime.parsePubDate(latest.pubDate),
        imageUrl: latest.enclosure?.url,
      },
    })
    pushed = true
  }

  deps.ctx.logger?.info?.(
    'rss-owl 管理页面创建了订阅 #%d「%s」（%s:%s%s）',
    created.id, title, platform, guildId, pushed ? '，已推送最新一条' : '',
  )
  return { id: created.id, title, target: `${platform}:${guildId}`, pushed }
}

/**
 * 修改订阅：支持标题/URL/模板/选择器/推送目标的增量修改。
 */
export async function updateSubscription(
  deps: AdminCoreDeps,
  payload: AdminUpdatePayload,
): Promise<{ id: number; changes: string[] }> {
  const id = Number(payload.id)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('缺少有效的订阅 id')
  }
  const row = await deps.store.findById(id)
  if (!row) {
    throw new Error(`未找到订阅 #${id}`)
  }

  const updates: Record<string, any> = {}
  const changes: string[] = []

  // 与现值比较后才记为变更：UI 总是回传全部字段，避免把未修改字段
  // 误报成「变更」并产生无效写库
  if (payload.title) {
    const title = payload.title.trim()
    if (title !== row.title) {
      updates.title = title
      changes.push(`标题 → ${title}`)
    }
  }
  if (payload.url && String(payload.url).trim()) {
    const url = ensureUrlProtocol(String(payload.url).trim())
    if (url !== row.url) {
      updates.url = url
      changes.push(`URL → ${url}`)
    }
  }

  const arg: Record<string, any> = { ...(row.arg || {}) }
  let argChanged = false
  if (payload.template !== undefined && payload.template !== '') {
    validateTemplate(payload.template)
    if (arg.template !== payload.template) {
      arg.template = payload.template
      argChanged = true
      changes.push(`模板 → ${payload.template}`)
    }
  } else if (payload.template === '') {
    // 空串 = 清除订阅级模板，回退跟随全局（与 selector 的空串清除语义一致）
    if (arg.template !== undefined) {
      delete arg.template
      argChanged = true
      changes.push('模板 → 已清除（跟随全局）')
    }
  }
  if (payload.selector !== undefined) {
    if (payload.selector === '') {
      if (arg.selector !== undefined) {
        delete arg.selector
        changes.push('选择器 → 已清除')
        argChanged = true
      }
    } else if (arg.selector !== payload.selector) {
      arg.selector = payload.selector
      changes.push(`选择器 → ${payload.selector}`)
      argChanged = true
    }
  }
  if (argChanged) updates.arg = arg

  if (payload.target) {
    const { platform, guildId } = parseTarget(payload.target)
    if (platform !== row.platform || guildId !== String(row.guildId)) {
      updates.platform = platform
      updates.guildId = guildId
      changes.push(`推送目标 → ${platform}:${guildId}`)
    }
  }

  if (!Object.keys(updates).length) {
    throw new Error('没有需要修改的字段')
  }

  await deps.store.update(id, updates as any)
  deps.ctx.logger?.info?.('rss-owl 管理页面修改了订阅 #%d：%s', id, changes.join('，'))
  return { id, changes }
}

/** 读取单条订阅完整信息（编辑对话框预填用） */
export async function getSubscriptionDetail(deps: AdminCoreDeps, id: number) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('缺少有效的订阅 id')
  }
  const row = await deps.store.findById(id)
  if (!row) return null
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    rssId: row.rssId,
    platform: row.platform,
    guildId: row.guildId,
    template: row.arg?.template,
    selector: row.arg?.selector,
    type: row.arg?.type || 'rss',
    lastPubDate: row.lastPubDate,
  }
}

// ----------------------------------------------------------------
// 群聊列表（实时拉取，不缓存）
// ----------------------------------------------------------------

const GUILD_MAX_PAGES = 40
const GUILD_MAX_TOTAL = 5000

/**
 * 实时拉取所有在线 bot 的群聊列表（bot.getGuildList，含分页跟随）。
 * 单个 bot 缺少接口或调用失败只跳过该 bot（降级），不阻塞其他 bot。
 */
export async function listGuilds(deps: AdminCoreDeps): Promise<{
  guilds: Array<{ platform: string; id: string; name: string }>
  botCount: number
  failedBots: string[]
}> {
  const bots = Object.values((deps.ctx as any).bots || {}) as any[]
  const guilds: Array<{ platform: string; id: string; name: string }> = []
  const failedBots: string[] = []
  let botCount = 0

  for (const bot of bots) {
    if (!bot || typeof bot.getGuildList !== 'function') continue
    botCount++
    const label = `${bot.platform}:${bot.selfId || '?'}`
    try {
      let next: string | undefined
      let pages = 0
      do {
        const res: any = await bot.getGuildList(next)
        const data: any[] = Array.isArray(res) ? res : (res?.data || [])
        for (const g of data) {
          if (g?.id == null) continue
          const id = String(g.id)
          if (guilds.some(x => x.platform === bot.platform && x.id === id)) continue
          guilds.push({ platform: bot.platform, id, name: String(g.name || g.id) })
          if (guilds.length >= GUILD_MAX_TOTAL) break
        }
        next = Array.isArray(res) ? undefined : (res?.next || undefined)
        pages++
      } while (next && pages < GUILD_MAX_PAGES && guilds.length < GUILD_MAX_TOTAL)
    } catch (err: any) {
      failedBots.push(label)
      deps.ctx.logger?.warn?.('rss-owl 管理页面拉取群列表失败（%s）: %s', label, err?.message)
    }
  }

  return { guilds, botCount, failedBots }
}
