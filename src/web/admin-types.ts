// 内嵌管理页面共享类型
//
// 关于 ctx.server：@cordisjs/plugin-server 的 ctx.server 实际是 @koa/router
// 实例，handler 第一参数是 koa Context（body 已被 koa-body 解析进
// c.request.body）。services/message-cache-service.ts 中已有一份较旧的
// (query, body) 形态声明；由于接口属性声明不能按重载合并，这里不再重复
// 声明 server，而是提供 AdminServerLike，使用处经类型断言获得正确形态。

/** 管理页面用到的 koa Context 形态（窄化声明，避免引入完整 koa 类型） */
export interface AdminKoaContext {
  status: number
  type: string
  body: any
  path: string
  query: Record<string, string>
  headers: Record<string, string | string[] | undefined>
  request: {
    body: any
  }
}

export type AdminRouteHandler = (
  c: AdminKoaContext,
  next: () => Promise<void>,
) => Promise<unknown> | unknown

/** ctx.server 的真实形态（koa-router 子集） */
export interface AdminServerLike {
  get(path: string, handler: AdminRouteHandler): void
  post(path: string, handler: AdminRouteHandler): void
}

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

/** 注入页面的启动数据 */
export interface AdminBoot {
  version: string
  tokenRequired: boolean
  sections: AdminSection[]
}
