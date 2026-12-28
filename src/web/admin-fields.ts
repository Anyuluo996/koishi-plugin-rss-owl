// 字段元数据入口：分区与字段定义已迁移到 admin-meta.ts（纯模块，
// 控制台客户端 bundle 也会引用）。本文件保留服务端使用的查询 helper 与
// 兼容导出，请勿在这里新增含 koishi 运行时依赖的代码。

export { ADMIN_SECTIONS, findSection, findField } from './admin-meta'
export type { AdminSection, AdminField, AdminFieldType, AdminFieldOption } from './admin-meta'
