// 管理页面共享元数据（纯模块：禁止 import koishi / node 侧运行时，
// 因为该文件会同时被服务端与控制台客户端 bundle 引用）。

/** 管理页面字段类型 */
export type AdminFieldType = 'text' | 'number' | 'boolean' | 'select' | 'textarea' | 'list' | 'secret'

export interface AdminFieldOption {
  value: string
  label: string
}

/** 单个配置字段的元数据（驱动页面渲染与服务端写入校验） */
export interface AdminField {
  /** 配置路径，相对 config 根，如 'basic.timeout'、'net.proxyAgent.host' */
  key: string
  label: string
  type: AdminFieldType
  description?: string
  options?: AdminFieldOption[]
  min?: number
  max?: number
  step?: number
  placeholder?: string
  /** 生效条件：scheduler=重启调度器即可，plugin=需重载插件 */
  reload?: 'scheduler' | 'plugin'
}

/** 配置分区元数据 */
export interface AdminSection {
  id: string
  label: string
  icon: string
  description?: string
  fields: AdminField[]
}

/** 消息模板列表（config.ts 与管理页面共用） */
export const templateList = ['auto', 'content', 'only text', 'only media', 'only image', 'only video', 'proto', 'default', 'only description', 'custom', 'link'] as const

// 管理页面的分区与字段元数据。
// 与 src/config.ts 的 Schema 一一对应（不含已弃用的 margeVideo /
// resendUpdataContent），新增配置项时需同步维护此清单。
// key 为相对 config 根的点分路径，服务端据此读写运行时 config。

const templateOptions = templateList.map(value => ({ value, label: value }))

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    id: 'basic',
    label: '基础设置',
    icon: 'gear',
    description: '订阅调度、消息发送与媒体处理的全局行为',
    fields: [
      { key: 'basic.defaultTemplate', label: '默认模板', type: 'select', options: templateOptions, description: '订阅时未指定模板时使用的默认模板' },
      { key: 'basic.refresh', label: '刷新间隔（秒）', type: 'number', min: 10, placeholder: '600', reload: 'scheduler', description: '定时抓取所有订阅源的时间间隔' },
      { key: 'basic.timeout', label: '请求超时（秒）', type: 'number', min: 1, placeholder: '60', description: '抓取 RSS 数据的最长等待时间' },
      { key: 'basic.authority', label: '基础指令权限', type: 'number', min: 1, max: 5, description: '添加/删除订阅等 * 级行为的最低权限等级' },
      { key: 'basic.advancedAuthority', label: '高级指令权限', type: 'number', min: 1, max: 5, description: '跨群添加、全员提醒等 ** 级行为的最低权限等级' },
      { key: 'basic.merge', label: '合并消息规则', type: 'select', options: [
        { value: '不合并', label: '不合并' },
        { value: '有多条更新时合并', label: '有多条更新时合并' },
        { value: '一直合并', label: '一直合并' },
      ], description: '多条更新时的消息合并策略' },
      { key: 'basic.maxRssItem', label: '单次推送上限', type: 'number', min: 1, description: '单次更新最多推送的条目数，超出部分忽略较早的更新' },
      { key: 'basic.firstLoad', label: '首次订阅发送最新内容', type: 'boolean', description: '新订阅时是否立即推送最新一条内容' },
      { key: 'basic.urlDeduplication', label: '订阅去重', type: 'boolean', description: '同群组中不允许重复添加相同订阅' },
      { key: 'basic.resendUpdatedContent', label: '内容更新重发', type: 'select', options: [
        { value: 'disable', label: '关闭' },
        { value: 'latest', label: '仅最新一条' },
        { value: 'all', label: '全部重发' },
      ], description: '检测到内容更新（pubDate 未变）时的重发策略' },
      { key: 'basic.imageMode', label: '图片发送模式', type: 'select', options: [
        { value: 'base64', label: 'base64（兼容性好）' },
        { value: 'File', label: '本地文件' },
        { value: 'assets', label: 'assets 服务（推荐）' },
      ], description: 'File 模式不支持沙盒；assets 需安装 assets-xxx 插件' },
      { key: 'basic.videoMode', label: '视频发送模式', type: 'select', options: [
        { value: 'filter', label: '过滤视频' },
        { value: 'href', label: '链接直发' },
        { value: 'base64', label: '下载后 base64' },
        { value: 'File', label: '下载后文件' },
        { value: 'assets', label: 'assets 服务' },
      ], description: 'iframe 内嵌视频无法处理' },
      { key: 'basic.mergeVideo', label: '合并转发视频', type: 'boolean', description: '视频以合并消息发送' },
      { key: 'basic.forwardBatchSize', label: '合并转发分批大小', type: 'number', min: 1, description: '单个转发消息内最多包含的子消息数，超出拆分多次发送' },
      { key: 'basic.usePoster', label: '加载视频封面', type: 'boolean', description: '推送视频时附带封面图' },
      { key: 'basic.autoSplitImage', label: '垂直拆分长图', type: 'boolean', description: '大尺寸图片自动拆分，解决部分适配器发不出长图的问题' },
      { key: 'basic.maxImageSize', label: '图片大小上限（MB）', type: 'number', min: 1, description: '超出限制的图片将被跳过' },
      { key: 'basic.maxVideoSize', label: '视频大小上限（MB）', type: 'number', min: 1, description: '超出限制的视频将被跳过' },
      { key: 'basic.cacheDir', label: '文件缓存路径', type: 'text', description: 'File 模式使用的缓存目录' },
      { key: 'basic.replaceDir', label: '缓存替换路径', type: 'text', description: '仅 Docker 部署时需要设置' },
    ],
  },
  {
    id: 'template',
    label: '模板设置',
    icon: 'layout',
    description: 'Puppeteer 渲染参数与自定义模板内容',
    fields: [
      { key: 'template.bodyWidth', label: '渲染宽度（px）', type: 'number', min: 200, description: 'Puppeteer 图片宽度，过低可能导致排版错误' },
      { key: 'template.bodyPadding', label: '内边距（px）', type: 'number', min: 0, description: '渲染图片内边距' },
      { key: 'template.bodyFontSize', label: '字号（px）', type: 'number', min: 0, description: '0 为默认值' },
      { key: 'template.deviceScaleFactor', label: '截图清晰度', type: 'number', options: [
        { value: '0.5', label: '0.5x' },
        { value: '1', label: '1x' },
        { value: '1.5', label: '1.5x' },
        { value: '2', label: '2x' },
        { value: '3', label: '3x' },
      ], description: '倍数越高越清晰，文件也越大' },
      { key: 'template.content', label: 'content 模板', type: 'textarea', description: '无头渲染的基础模板，支持 {{title}} {{description}} 等插值' },
      { key: 'template.custom', label: 'custom 模板', type: 'textarea', description: '完整的 Puppeteer HTML 模板' },
      { key: 'template.customRemark', label: 'custom 文字补充', type: 'textarea', description: '以 custom 图片作为 description 再次插值的文字部分' },
    ],
  },
  {
    id: 'net',
    label: '网络设置',
    icon: 'globe',
    description: '请求代理与浏览器标识',
    fields: [
      { key: 'net.proxyAgent.enabled', label: '使用代理', type: 'boolean', description: '为 RSS 抓取配置代理' },
      { key: 'net.proxyAgent.autoUseProxy', label: '新订阅自动判断代理', type: 'boolean', description: '按订阅域名自动决定是否走代理' },
      { key: 'net.proxyAgent.protocol', label: '代理协议', type: 'select', options: [
        { value: 'http', label: 'HTTP' },
        { value: 'https', label: 'HTTPS' },
        { value: 'socks5', label: 'SOCKS5' },
      ] },
      { key: 'net.proxyAgent.host', label: '代理地址', type: 'text', placeholder: '127.0.0.1' },
      { key: 'net.proxyAgent.port', label: '代理端口', type: 'number', min: 1, max: 65535, placeholder: '7890' },
      { key: 'net.proxyAgent.auth.enabled', label: '代理鉴权', type: 'boolean', description: '代理服务器需要用户名密码时开启' },
      { key: 'net.proxyAgent.auth.username', label: '代理用户名', type: 'text' },
      { key: 'net.proxyAgent.auth.password', label: '代理密码', type: 'secret' },
      { key: 'net.userAgent', label: 'User-Agent', type: 'text', description: '留空使用默认标识' },
    ],
  },
  {
    id: 'msg',
    label: '消息处理',
    icon: 'filter',
    description: '关键字过滤、屏蔽与快速订阅',
    fields: [
      { key: 'msg.rssHubUrl', label: 'RSSHub 地址', type: 'text', placeholder: 'https://hub.slarker.me', description: '快速订阅（rsso -q）使用的 RSSHub 实例' },
      { key: 'msg.keywordFilter', label: '关键字过滤', type: 'list', description: '正则匹配 title/description，命中的推送不发出（不区分大小写）' },
      { key: 'msg.keywordBlock', label: '关键字屏蔽', type: 'list', description: '命中的正则关键字会从内容中删除' },
      { key: 'msg.blockString', label: '屏蔽替换内容', type: 'text', placeholder: '*' },
      { key: 'msg.censor', label: '消息审查', type: 'boolean', description: '需要 censor 服务' },
    ],
  },
  {
    id: 'ai',
    label: 'AI 摘要',
    icon: 'sparkles',
    description: 'OpenAI 兼容接口生成内容摘要',
    fields: [
      { key: 'ai.enabled', label: '启用 AI 摘要', type: 'boolean' },
      { key: 'ai.baseUrl', label: 'API Base URL', type: 'text', placeholder: 'https://api.openai.com/v1' },
      { key: 'ai.apiKey', label: 'API Key', type: 'secret' },
      { key: 'ai.model', label: '模型名称', type: 'text', placeholder: 'gpt-3.5-turbo' },
      { key: 'ai.placement', label: '摘要位置', type: 'select', options: [
        { value: 'top', label: '正文之前' },
        { value: 'bottom', label: '正文之后' },
      ], description: '仅在模板未显式包含 {{aiSummary}} 时生效' },
      { key: 'ai.separator', label: '分割线', type: 'text', description: '摘要与正文之间的分隔文本' },
      { key: 'ai.maxInputLength', label: '最大输入字数', type: 'number', min: 100, description: '发送给 AI 的内容长度上限' },
      { key: 'ai.timeout', label: '请求超时（毫秒）', type: 'number', min: 1000, description: 'AI 接口超时时间' },
      { key: 'ai.prompt', label: '提示词', type: 'textarea', description: '支持 {{title}} 与 {{content}} 插值' },
    ],
  },
  {
    id: 'search',
    label: '联网搜索',
    icon: 'search',
    description: '为 AI 摘要补充联网搜索上下文',
    fields: [
      { key: 'search.enabled', label: '启用联网搜索', type: 'boolean', description: '开启后 AI 摘要生成前先联网搜索' },
      { key: 'search.engine', label: '搜索引擎', type: 'select', options: [
        { value: 'tavily', label: 'Tavily' },
        { value: 'searxng', label: 'SearXNG' },
        { value: 'volcengine', label: '火山引擎' },
        { value: 'auto', label: '自动（按优先级）' },
      ] },
      { key: 'search.maxResults', label: '最大结果数', type: 'number', min: 1, max: 10 },
      { key: 'search.enginePriority', label: '引擎优先级', type: 'list', description: 'engine 为 auto 时按此顺序尝试，如 tavily → volcengine → searxng' },
      { key: 'search.tavilyApiKey', label: 'Tavily API Key', type: 'secret', description: 'tavily.com 获取' },
      { key: 'search.tavilySearchDepth', label: 'Tavily 搜索深度', type: 'select', options: [
        { value: 'basic', label: '基础' },
        { value: 'advanced', label: '高级' },
      ] },
      { key: 'search.tavilyIncludeAnswer', label: 'Tavily 包含 AI 答案', type: 'boolean' },
      { key: 'search.searxngInstanceUrl', label: 'SearXNG 实例地址', type: 'text', description: '自建或公共实例 URL' },
      { key: 'search.searxngLanguage', label: 'SearXNG 语言', type: 'text', placeholder: 'all' },
      { key: 'search.volcengineApiKey', label: '火山引擎 API Key', type: 'secret' },
      { key: 'search.volcengineModels', label: '火山引擎模型列表', type: 'text', description: '逗号分隔，用于轮询' },
      { key: 'search.volcengineUseAiModel', label: '火山引擎使用 AI 模型', type: 'boolean', description: '复用 AI 设置中的模型名' },
    ],
  },
  {
    id: 'cache',
    label: '消息缓存',
    icon: 'database',
    description: '已推送消息的本地缓存',
    fields: [
      { key: 'cache.enabled', label: '启用消息缓存', type: 'boolean', reload: 'plugin', description: '开启/关闭需重载插件生效' },
      { key: 'cache.maxSize', label: '最大缓存条数', type: 'number', min: 1, description: '超出后自动清理最早的缓存' },
    ],
  },
  {
    id: 'queue',
    label: '发送队列',
    icon: 'queue',
    description: '消息发送的重试与批量控制',
    fields: [
      { key: 'queue.batchSize', label: '单批处理任务数', type: 'number', min: 1, max: 50, reload: 'plugin', description: '每轮队列处理的最大任务数，改动需重载插件' },
      { key: 'queue.maxRetries', label: '最大重试次数', type: 'number', min: 0, max: 20, reload: 'plugin', description: '临时错误重试上限，超过后转为失败' },
      { key: 'queue.processInterval', label: '处理间隔（秒）', type: 'number', min: 5, max: 3600, reload: 'scheduler', description: '发送队列的轮询间隔，改动后点「重启调度器」生效' },
      { key: 'queue.cleanupHours', label: '清理保留时长（小时）', type: 'number', min: 1, max: 720, reload: 'plugin', description: '成功任务默认保留时长' },
    ],
  },
  {
    id: 'security',
    label: '安全设置',
    icon: 'shield',
    description: 'SSRF 防护与内容清理',
    fields: [
      { key: 'security.enabled', label: '启用安全检查', type: 'boolean', description: '订阅 URL 的 SSRF 校验总开关（建议开启）' },
      { key: 'security.allowInternalAccess', label: '允许访问内网地址', type: 'boolean', description: '本地部署 RSSHub 时需要开启' },
      { key: 'security.whitelist', label: 'URL 白名单', type: 'list', description: '仅允许这些域名（留空不限制）' },
      { key: 'security.blacklist', label: 'URL 黑名单', type: 'list', description: '禁止订阅的域名' },
      { key: 'security.allowHttp', label: '允许 HTTP', type: 'boolean' },
      { key: 'security.allowHttps', label: '允许 HTTPS', type: 'boolean' },
      { key: 'security.sanitizeHtml', label: '清理原始 HTML', type: 'boolean', description: '对 RSS 原始内容做 XSS 清理' },
      { key: 'security.maxCacheSize', label: 'AI 摘要缓存上限', type: 'number', min: 1, description: 'AI 摘要缓存的最大条数' },
    ],
  },
  {
    id: 'logging',
    label: '日志设置',
    icon: 'logs',
    description: '日志格式与脱敏',
    fields: [
      { key: 'logging.structured', label: '结构化日志', type: 'boolean', description: '以 JSON 格式输出日志' },
      { key: 'logging.includeTimestamp', label: '包含时间戳', type: 'boolean' },
      { key: 'logging.includeLevel', label: '包含日志级别', type: 'boolean' },
      { key: 'logging.includeModule', label: '包含模块名', type: 'boolean' },
      { key: 'logging.includeContext', label: '包含上下文信息', type: 'boolean' },
      { key: 'logging.contextFields', label: '上下文字段', type: 'list', description: '如 guildId、platform 等' },
      { key: 'logging.sanitizeLogs', label: '日志自动脱敏', type: 'boolean', description: '自动隐藏日志中的密钥/代理等敏感信息' },
    ],
  },
  {
    id: 'debug',
    label: '调试级别',
    icon: 'logs',
    description: '插件日志详细程度',
    fields: [
      { key: 'debug', label: '调试级别', type: 'select', options: [
        { value: 'disable', label: '关闭' },
        { value: 'error', label: '错误' },
        { value: 'info', label: '信息' },
        { value: 'details', label: '详细' },
      ], description: '同步到 Koishi 日志分级，可在日志插件中联动控制' },
    ],
  },
  {
    id: 'tdl',
    label: 'Telegram 大视频',
    icon: 'video',
    description: 'tdl 兜底下载（需宿主机安装 tdl / ffmpeg）',
    fields: [
      { key: 'tdl.enabled', label: '启用 tdl 兜底下载', type: 'boolean', description: 'RSSHub 返回 "Video is too big" 时直接从 Telegram 拉取原始视频' },
      { key: 'tdl.binPath', label: 'tdl 二进制路径', type: 'text', description: '留空从 PATH 探测；容器场景可指定持久卷路径' },
      { key: 'tdl.storage', label: 'tdl 会话存储路径', type: 'text', description: '登录与下载必须指向同一路径' },
      { key: 'tdl.proxy', label: '子进程专用代理', type: 'text', description: '形如 http://host:port，为空回退到订阅级代理' },
      { key: 'tdl.timeout', label: '下载超时（秒）', type: 'number', min: 30, max: 1800 },
      { key: 'tdl.compressThreshold', label: '压缩阈值（MB）', type: 'number', min: 1, description: '超过此体积触发 ffmpeg 压缩' },
      { key: 'tdl.crf', label: '压缩质量 CRF', type: 'number', min: 18, max: 32, description: '18 接近无损但体积大，32 体积小质量差' },
      { key: 'tdl.proxyByEnv', label: '透传订阅代理', type: 'boolean', description: '专用代理为空时把订阅级代理传给 tdl' },
      { key: 'tdl.maxDownloadSize', label: '预查体积上限（MB）', type: 'number', min: 0, description: '超过则跳过整条不下载；0 表示不限制' },
    ],
  },
  {
    id: 'admin',
    label: '管理页面',
    icon: 'sliders',
    description: '本页面的开关与鉴权',
    fields: [
      { key: 'admin.enabled', label: '启用独立管理页面', type: 'boolean', reload: 'plugin', description: '/rss-owl/admin 独立页面开关（控制台页面不受影响），改动需重载插件' },
      { key: 'admin.token', label: '独立页面访问令牌', type: 'secret', description: '仅作用于 /rss-owl/admin 独立页面；控制台页面使用登录态鉴权' },
    ],
  },
]

/** 按 id 快速查找分区 */
export function findSection(id: string): AdminSection | undefined {
  return ADMIN_SECTIONS.find(section => section.id === id)
}

/** 按 key 快速查找字段定义 */
export function findField(key: string) {
  for (const section of ADMIN_SECTIONS) {
    const field = section.fields.find(f => f.key === key)
    if (field) return field
  }
  return undefined
}

// ------------------------------------------------------------------
// 控制台事件与数据形状
// ------------------------------------------------------------------

export interface AdminQueueStats {
  pending: number
  retry: number
  failed: number
  success: number
}

export interface AdminStatus {
  version: string
  subscriptions: number
  platformCount: Record<string, number>
  queue: AdminQueueStats
  cacheCount: number | null
  services: {
    puppeteer: boolean
    assets: boolean
    ffmpeg: boolean
    server: boolean
    censor: boolean
    ai: boolean
    search: boolean
    tdl: boolean
    cache: boolean
  }
  schedule: {
    refresh: number | null
    processInterval: number
    cleanupHours: number
  }
  overrides: number
}

/** 按分区组织的配置视图（密钥字段已脱敏） */
export type AdminConfigView = Record<string, Record<string, any>>

export interface AdminSavePayload {
  section: string
  values: Record<string, any>
}

export interface AdminSubscriptionItem {
  id: number
  title: string
  url: string
  rssId: string
  platform: string
  guildId: string
  template?: string
  type: string
  followers: number
  lastPubDate: Date | string | null
}

export interface AdminQueueTaskItem {
  id?: number
  rssId: string
  platform: string
  guildId: string
  title?: string
  status: string
  retryCount: number
  failReason: string
  createdAt: Date | string
  updatedAt: Date | string
  nextRetryTime?: Date | string | null
}

export interface AdminCacheStats {
  totalMessages: number
  oldestMessage?: Date | string | null
  newestMessage?: Date | string | null
}

export interface AdminCacheMessageItem {
  id: number
  title?: string
  link?: string
  rssId?: string
  platform?: string
  guildId?: string
  pubDate?: Date | string
  createdAt?: Date | string
}

/** 缓存消息详情（预览用，含完整渲染结果） */
export interface AdminCacheMessageDetail extends AdminCacheMessageItem {
  content?: string
  imageUrl?: string
  videoUrl?: string
  finalMessage?: string
}

/** 订阅发送测试结果 */
export interface AdminTestSendResult {
  title: string
  target: string
}

/** 订阅创建载荷 */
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

/** 订阅修改载荷（服务端与现值比较后只记录真实变更） */
export interface AdminUpdatePayload {
  id: number
  title?: string
  url?: string
  /** 传空字符串表示清除订阅级模板（回退跟随全局） */
  template?: string
  /** 传空字符串表示清除选择器 */
  selector?: string
  /** 推送目标，格式 platform:guildId */
  target?: string
}

/** 订阅完整详情（编辑对话框预填用） */
export interface AdminSubscriptionDetail {
  id: number
  title: string
  url: string
  rssId: string
  platform: string
  guildId: string
  template?: string
  selector?: string
  type: string
  lastPubDate: Date | string | null
}

/** 在线 bot 的群聊（实时拉取） */
export interface AdminGuild {
  platform: string
  id: string
  name: string
}

/** 群列表拉取结果（失败降级：guilds 为空 + fallback 提示） */
export interface AdminGuildListResult {
  guilds: AdminGuild[]
  botCount: number
  failedBots: string[]
}

// 控制台 WebSocket 事件（服务端 addListener / 客户端 send 共用类型）
declare module '@koishijs/plugin-console' {
  interface Events {
    'rss-owl/status'(): Promise<AdminStatus>
    'rss-owl/config'(): Promise<AdminConfigView>
    'rss-owl/save-config'(payload: AdminSavePayload): Promise<AdminConfigView>
    'rss-owl/reset-config'(section: string): Promise<AdminConfigView>
    'rss-owl/restart-scheduler'(): Promise<{ refresh: number | null; processInterval: number }>
    'rss-owl/subscriptions'(): Promise<{ total: number; truncated: boolean; items: AdminSubscriptionItem[] }>
    'rss-owl/subscription'(id: number): Promise<AdminSubscriptionDetail | null>
    'rss-owl/delete-subscription'(id: number): Promise<{ id: number }>
    'rss-owl/test-subscription'(id: number): Promise<AdminTestSendResult>
    'rss-owl/create-subscription'(payload: AdminCreatePayload): Promise<{ id: number; title: string; target: string; pushed: boolean }>
    'rss-owl/update-subscription'(payload: AdminUpdatePayload): Promise<{ id: number; changes: string[] }>
    'rss-owl/guilds'(): Promise<AdminGuildListResult>
    'rss-owl/queue-tasks'(status?: string, limit?: number): Promise<{ items: AdminQueueTaskItem[] }>
    'rss-owl/queue-retry'(payload: { id?: number; all?: boolean }): Promise<{ count: number; id?: number }>
    'rss-owl/queue-cleanup'(hours?: number): Promise<{ count: number }>
    'rss-owl/cache-stats'(): Promise<{ stats: AdminCacheStats; maxSize: number }>
    'rss-owl/cache-messages'(limit?: number): Promise<{ items: AdminCacheMessageItem[] }>
    'rss-owl/cache-message'(id: number): Promise<AdminCacheMessageDetail | null>
    'rss-owl/send-cache'(id: number): Promise<{ id: number }>
    'rss-owl/cache-cleanup'(keepLatest?: number): Promise<{ count: number }>
    'rss-owl/cache-clear'(): Promise<{ count: number }>
  }
}
