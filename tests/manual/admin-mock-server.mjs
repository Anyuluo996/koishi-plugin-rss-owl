// 管理页面端到端联调用的 mock 服务器（手工验证用，不作为自动化回归信号）。
// 复用编译后的页面资源（lib/web/admin-html.js 纯字符串模块 + lib/web/admin-fields.js
// 字段元数据，后者经父目录 node_modules 解析 koishi），API 以内存态模拟真实
// admin-service 的响应形状。
//
// 启动: node tests/manual/admin-mock-server.mjs [port]
// 访问: http://127.0.0.1:<port>/rss-owl/admin

import { createServer } from 'http'
import { createRequire } from 'module'

import { renderAdminPage } from '../../lib/web/admin-html.js'

const require = createRequire(import.meta.url)
const { ADMIN_SECTIONS } = require('../../lib/web/admin-fields.js')

const port = Number(process.argv[2]) || 18655
// 设置 ADMIN_TOKEN 环境变量可联调令牌鉴权流程（页面会出现令牌遮罩）
const adminToken = process.env.ADMIN_TOKEN || ''

// ---- 内存态模拟数据（形状与真实 admin-service 响应一致）----

const config = {
  basic: {
    defaultTemplate: 'content', timeout: 60, refresh: 600, authority: 1, advancedAuthority: 4,
    merge: '有多条更新时合并', maxRssItem: 10, firstLoad: true, urlDeduplication: true,
    resendUpdatedContent: 'disable', imageMode: 'base64', videoMode: 'href', mergeVideo: false,
    usePoster: false, autoSplitImage: true, cacheDir: 'data/cache/rssOwl', replaceDir: '',
    maxImageSize: 30, maxVideoSize: 30, forwardBatchSize: 4,
  },
  template: { bodyWidth: 600, bodyPadding: 20, bodyFontSize: 0, deviceScaleFactor: 1 },
  net: { proxyAgent: { enabled: true, protocol: 'http', host: '127.0.0.1', port: 7890, auth: { enabled: false } }, userAgent: '' },
  msg: { rssHubUrl: 'https://hub.slarker.me', keywordFilter: ['广告', '推广'], keywordBlock: [], blockString: '*', censor: false },
  ai: { enabled: true, baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-abcdef123456', model: 'gpt-4o-mini', placement: 'top', separator: '----------------', prompt: '你是新闻编辑…', maxInputLength: 2000, timeout: 30000 },
  search: { enabled: false, engine: 'tavily', maxResults: 5, enginePriority: ['tavily', 'volcengine', 'searxng'], tavilyApiKey: '', tavilySearchDepth: 'basic', tavilyIncludeAnswer: true, searxngInstanceUrl: '', searxngLanguage: 'all', volcengineApiKey: '', volcengineModels: '', volcengineUseAiModel: true },
  cache: { enabled: true, maxSize: 100 },
  queue: { batchSize: 10, maxRetries: 5, processInterval: 30, cleanupHours: 24 },
  security: { enabled: false, allowInternalAccess: false, whitelist: [], blacklist: [], allowHttp: true, allowHttps: true, sanitizeHtml: true, maxCacheSize: 1000 },
  debug: 'disable',
  logging: { structured: false, includeTimestamp: true, includeLevel: true, includeModule: true, includeContext: false, contextFields: [], sanitizeLogs: true },
  tdl: { enabled: true, binPath: '', storage: '', proxy: '', timeout: 180, compressThreshold: 30, crf: 30, proxyByEnv: true, maxDownloadSize: 200 },
  admin: { enabled: true, token: '' },
}

const SECRET_KEYS = new Set(['ai.apiKey', 'admin.token', 'net.proxyAgent.auth.password', 'search.tavilyApiKey', 'search.volcengineApiKey'])

function getPath(obj, key) {
  let cur = obj
  for (const part of key.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = cur[part]
  }
  return cur
}

function buildConfigView() {
  const view = {}
  for (const section of ADMIN_SECTIONS) {
    view[section.id] = {}
    for (const field of section.fields) {
      const raw = getPath(config, field.key)
      view[section.id][field.key] = SECRET_KEYS.has(field.key)
        ? (raw ? '••••' + String(raw).slice(-4) : '')
        : (raw == null ? null : raw)
    }
  }
  return view
}

const subscriptions = [
  { id: 1, title: '阮一峰的网络日志', url: 'https://www.ruanyifeng.com/blog/atom.xml', rssId: 'ruanyifeng', platform: 'onebot', guildId: '123456', template: 'custom', type: 'rss', lastPubDate: '2026-12-27T10:00:00Z' },
  { id: 2, title: 'GitHub Trending', url: 'https://hub.slarker.me/github/trending/daily/any', rssId: 'github-trending', platform: 'onebot', guildId: '123456', template: 'default', type: 'rss', lastPubDate: '2026-12-28T02:30:00Z' },
  { id: 3, title: 'arXiv cs.AI', url: 'https://hub.slarker.me/arxiv/cs/ai', rssId: 'arxiv-cs-ai', platform: 'onebot', guildId: '654321', template: 'only text', type: 'rss', lastPubDate: '2026-12-28T08:00:00Z' },
  { id: 4, title: '示例页面监控', url: 'https://example.com/status', rssId: 'example-html', platform: 'onebot', guildId: '654321', template: undefined, type: 'html', lastPubDate: '2026-12-28T09:15:00Z' },
]

const queueTasks = [
  { id: 12, rssId: 'github-trending', platform: 'onebot', guildId: '123456', title: 'Electron 39 发布', status: 'FAILED', retryCount: 5, failReason: '超过最大重试次数(5): OneBot retcode 1200', createdAt: '2026-12-28T06:00:00Z', updatedAt: '2026-12-28T07:40:00Z' },
  { id: 11, rssId: 'ruanyifeng', platform: 'onebot', guildId: '123456', title: '科技爱好者周刊（第 382 期）', status: 'RETRY', retryCount: 2, failReason: '连接超时，将在 8 分钟后重试', createdAt: '2026-12-28T05:00:00Z', updatedAt: '2026-12-28T08:20:00Z', nextRetryTime: '2026-12-28T08:28:00Z' },
  { id: 10, rssId: 'arxiv-cs-ai', platform: 'onebot', guildId: '654321', title: 'Scaling Laws Revisited', status: 'PENDING', retryCount: 0, failReason: '', createdAt: '2026-12-28T08:50:00Z', updatedAt: '2026-12-28T08:50:00Z' },
  { id: 9, rssId: 'github-trending', platform: 'onebot', guildId: '123456', title: 'TypeScript 6.0 Beta', status: 'SUCCESS', retryCount: 0, failReason: '', createdAt: '2026-12-28T04:00:00Z', updatedAt: '2026-12-28T04:01:00Z' },
]

const cacheStats = { totalMessages: 86, oldestMessage: '2026-12-20T09:00:00Z', newestMessage: '2026-12-28T09:30:00Z' }

const cacheMessages = [
  { id: 101, title: '科技爱好者周刊（第 382 期）', link: 'https://www.ruanyifeng.com/blog/2026/12/weekly-issue-382.html', rssId: 'ruanyifeng', platform: 'onebot', guildId: '123456', pubDate: '2026-12-27T10:00:00Z', createdAt: '2026-12-27T10:05:00Z' },
  { id: 100, title: 'Electron 39 发布', link: 'https://www.electronjs.org/blog/electron-39', rssId: 'github-trending', platform: 'onebot', guildId: '123456', pubDate: '2026-12-28T02:00:00Z', createdAt: '2026-12-28T02:10:00Z' },
]

function ok(data) { return JSON.stringify({ success: true, data }) }

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const route = url.pathname
  const sendJson = (body, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(body)
  }
  const readBody = () => new Promise((resolve) => {
    let raw = ''
    req.on('data', chunk => { raw += chunk })
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')) } catch { resolve({}) } })
  })

  if (req.method === 'GET' && route === '/rss-owl/admin') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(renderAdminPage({ version: '5.6.0-mock', tokenRequired: !!adminToken, sections: ADMIN_SECTIONS }))
    return
  }

  // API 鉴权：与真实 admin-service 一致，校验 x-admin-token 头
  if (route.startsWith('/rss-owl/admin/api/')) {
    if (adminToken && req.headers['x-admin-token'] !== adminToken) {
      sendJson(JSON.stringify({ success: false, error: '未授权：访问令牌缺失或不正确' }), 401)
      return
    }
  }

  if (route === '/rss-owl/admin/api/status') {
    sendJson(ok({
      version: '5.6.0-mock',
      subscriptions: subscriptions.length,
      platformCount: { onebot: subscriptions.length },
      queue: { pending: 1, retry: 1, failed: 1, success: 42 },
      cacheCount: cacheStats.totalMessages,
      services: { puppeteer: true, assets: true, ffmpeg: false, server: true, censor: false, ai: true, search: false, tdl: true, cache: true },
      schedule: { refresh: config.basic.refresh, processInterval: config.queue.processInterval, cleanupHours: config.queue.cleanupHours },
      overrides: 3,
    }))
    return
  }

  if (route === '/rss-owl/admin/api/config' && req.method === 'GET') {
    sendJson(ok(buildConfigView()))
    return
  }

  if (route === '/rss-owl/admin/api/config' && req.method === 'POST') {
    readBody().then(({ section, values }) => {
      for (const [key, value] of Object.entries(values || {})) {
        if (typeof value === 'string' && value.startsWith('••••')) continue
        const parts = key.split('.')
        let cur = config
        for (let i = 0; i < parts.length - 1; i++) {
          if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {}
          cur = cur[parts[i]]
        }
        cur[parts[parts.length - 1]] = value
      }
      sendJson(ok(buildConfigView()))
    })
    return
  }

  if (route === '/rss-owl/admin/api/config/reset' && req.method === 'POST') {
    sendJson(ok(buildConfigView()))
    return
  }

  if (route === '/rss-owl/admin/api/scheduler/restart') {
    sendJson(ok({ refresh: config.basic.refresh, processInterval: config.queue.processInterval }))
    return
  }

  if (route === '/rss-owl/admin/api/subscriptions') {
    sendJson(ok({ total: subscriptions.length, truncated: false, items: subscriptions }))
    return
  }

  if (route === '/rss-owl/admin/api/subscriptions/delete' && req.method === 'POST') {
    readBody().then(({ id }) => {
      const index = subscriptions.findIndex(item => item.id === id)
      if (index >= 0) subscriptions.splice(index, 1)
      sendJson(ok({ id }))
    })
    return
  }

  if (route === '/rss-owl/admin/api/queue/tasks') {
    const status = url.searchParams.get('status')
    const items = status ? queueTasks.filter(task => task.status === status) : queueTasks
    sendJson(ok({ items }))
    return
  }

  if (route === '/rss-owl/admin/api/queue/retry') {
    readBody().then((body) => {
      let count = 0
      if (body.all) {
        queueTasks.forEach((task) => {
          if (task.status === 'FAILED') { task.status = 'PENDING'; task.failReason = ''; count++ }
        })
      } else {
        const task = queueTasks.find(item => item.id === Number(body.id))
        if (task) { task.status = 'PENDING'; task.failReason = ''; count = 1 }
      }
      sendJson(ok({ count }))
    })
    return
  }

  if (route === '/rss-owl/admin/api/queue/cleanup') {
    sendJson(ok({ count: 15 }))
    return
  }

  if (route === '/rss-owl/admin/api/cache/stats') {
    sendJson(ok({ stats: cacheStats, maxSize: 100 }))
    return
  }

  if (route === '/rss-owl/admin/api/cache/messages') {
    sendJson(ok({ items: cacheMessages }))
    return
  }

  if (route === '/rss-owl/admin/api/cache/cleanup' || route === '/rss-owl/admin/api/cache/clear') {
    sendJson(ok({ count: route.endsWith('clear') ? cacheStats.totalMessages : 12 }))
    return
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('not found')
})

server.listen(port, '127.0.0.1', () => {
  console.log(`admin mock server: http://127.0.0.1:${port}/rss-owl/admin`)
})
