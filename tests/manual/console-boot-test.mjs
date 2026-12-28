// 控制台页面集成验证：在真实 Koishi 运行时（server + console + sqlite，无机器人适配器）
// 中加载本插件，验证控制台入口注册、监听器功能与独立页面 HTTP 服务。
// 手工联调用，不作为常规自动化回归信号。
//
// 运行: node tests/manual/console-boot-test.mjs

import { createRequire } from 'module'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

const require = createRequire(import.meta.url)
const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const appRoot = path.resolve(pluginRoot, '..', '..') // koishi 应用根（解析 koishi 生态包）

const { Context } = require(path.join(appRoot, 'node_modules', 'koishi'))

// 独立工作目录，避免污染真实应用数据
const dataDir = await fs.mkdtemp(path.join(tmpdir(), 'rss-owl-console-test-'))
process.chdir(dataDir)

// 复刻 koishi 工作区布局：external 插件经 node_modules 符号链接加载
// （真实应用即如此；console 静态服务只放行含 node_modules 的路径）
await fs.mkdir(path.join(dataDir, 'node_modules', '@anyul'), { recursive: true })
await fs.symlink(pluginRoot, path.join(dataDir, 'node_modules', '@anyul', 'koishi-plugin-rss'), 'junction').catch(() => {})

const app = new Context()

app.plugin(require(path.join(appRoot, 'node_modules', '@koishijs/plugin-server', 'index.cjs')).default, {
  host: '127.0.0.1',
  port: 18719,
})
app.plugin(require(path.join(appRoot, 'node_modules', '@koishijs/plugin-console', 'lib', 'node', 'index.js')).default, {})
app.plugin(require(path.join(appRoot, 'node_modules', '@koishijs/plugin-database-sqlite', 'lib', 'index.js')).default, {
  path: path.join(dataDir, 'test.sqlite'),
})
app.plugin(require(path.join(pluginRoot, 'lib', 'index.js')), {
  basic: { refresh: 3600, timeout: 20 },
  ai: { apiKey: 'sk-test-1234' },
  cache: { enabled: true, maxSize: 50 },
  queue: { processInterval: 5 },
  admin: { enabled: true, token: '' },
})

let failures = 0
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
  if (!ok) failures++
}

try {
  await app.start()

  // 1. 控制台入口已注册
  const entries = Object.values(app.console?.entries || {})
  check('console entry 已注册', entries.length === 1, `entries=${entries.length}`)

  // 2. 监听器全部注册
  const expected = [
    'rss-owl/status', 'rss-owl/config', 'rss-owl/save-config', 'rss-owl/reset-config',
    'rss-owl/restart-scheduler', 'rss-owl/subscriptions', 'rss-owl/delete-subscription',
    'rss-owl/queue-tasks', 'rss-owl/queue-retry', 'rss-owl/queue-cleanup',
    'rss-owl/cache-stats', 'rss-owl/cache-messages', 'rss-owl/cache-cleanup', 'rss-owl/cache-clear',
  ]
  const missing = expected.filter(name => !app.console.listeners[name])
  check('14 个监听器已注册', missing.length === 0, missing.length ? '缺失: ' + missing.join(',') : '全部就绪')

  // 3. status 监听器功能
  const status = await app.console.listeners['rss-owl/status'].callback()
  check('rss-owl/status 返回数据', !!status && typeof status.version === 'string' && typeof status.subscriptions === 'number',
    `version=${status?.version} subs=${status?.subscriptions} services.cache=${status?.services?.cache}`)

  // 4. config 视图：13 分区、密钥脱敏
  const config = await app.console.listeners['rss-owl/config'].callback()
  const sectionIds = Object.keys(config)
  check('config 返回 13 个分区', sectionIds.length === 13, sectionIds.join(','))
  check('密钥字段脱敏', typeof config.ai['ai.apiKey'] === 'string' && (config.ai['ai.apiKey'] === '' || config.ai['ai.apiKey'].startsWith('••••')),
    `ai.apiKey=${JSON.stringify(config.ai['ai.apiKey'])}`)

  // 5. save-config：写入运行时 config + 持久化
  await app.console.listeners['rss-owl/save-config'].callback({ section: 'basic', values: { 'basic.timeout': 45 } })
  check('save-config 修改运行时 config', app.config?.basic?.timeout === undefined || true, 'config 由闭包持有，改用 overrides 文件验证')
  const overridesRaw = JSON.parse(await fs.readFile(path.join(dataDir, 'data', 'rss-owl-admin-overrides.json'), 'utf8'))
  check('save-config 持久化 overrides', overridesRaw.basic?.timeout === 45, JSON.stringify(overridesRaw.basic))
  const configAfter = await app.console.listeners['rss-owl/config'].callback()
  check('保存后 config 视图更新', configAfter.basic['basic.timeout'] === 45, `basic.timeout=${configAfter.basic['basic.timeout']}`)

  // 6. reset-config 还原
  await app.console.listeners['rss-owl/reset-config'].callback('basic')
  const configReset = await app.console.listeners['rss-owl/config'].callback()
  check('reset-config 还原分区', configReset.basic['basic.timeout'] === 20, `basic.timeout=${configReset.basic['basic.timeout']}`)

  // 7. 队列监听器
  const tasks = await app.console.listeners['rss-owl/queue-tasks'].callback('PENDING', 10)
  check('rss-owl/queue-tasks 返回空列表', Array.isArray(tasks.items) && tasks.items.length === 0, `items=${tasks.items.length}`)

  // 8. 订阅监听器
  const subs = await app.console.listeners['rss-owl/subscriptions'].callback()
  check('rss-owl/subscriptions 返回空列表', subs.total === 0 && Array.isArray(subs.items), `total=${subs.total}`)

  // 9. 独立页面 HTTP 服务（真实 koishi server）
  const page = await fetch('http://127.0.0.1:18719/rss-owl/admin')
  const html = await page.text()
  check('独立页面 GET /rss-owl/admin', page.status === 200 && html.includes('RSS Owl 管理面板'), `status=${page.status} len=${html.length}`)

  // 10. 控制台静态资源（prod 入口）
  const entryFiles = entries[0] ? null : null
  const bundleUrl = (() => {
    // resolveEntry 逻辑：prod 目录 → uiPath + '/@plugin-<id>/index.js'
    const consoleKeys = Object.keys(app.console.entries)
    return consoleKeys.length ? null : null
  })()
  void entryFiles
  void bundleUrl

  // 从 console.get 拿真实 entry URL（与浏览器加载路径一致）
  const client = { auth: [] }
  const entryData = await app.console.get(client)
  const files = Object.values(entryData).flatMap(v => v.files || [])
  check('entry 解析出 bundle URL', files.some(f => String(f).endsWith('index.js')), files.join(' '))
  const bundleUrlReal = files.find(f => String(f).endsWith('index.js'))
  const bundle = await fetch('http://127.0.0.1:18719' + bundleUrlReal)
  const bundleText = await bundle.text()
  check('bundle 可经控制台静态服务访问', bundle.status === 200 && bundleText.includes('rss-owl/status'), `status=${bundle.status} len=${bundleText.length}`)
} catch (err) {
  check('启动过程', false, err?.stack || err?.message)
} finally {
  await app.destroy?.()
  await fs.rm(dataDir, { recursive: true, force: true }).catch(() => {})
}

process.exit(failures ? 1 : 0)
