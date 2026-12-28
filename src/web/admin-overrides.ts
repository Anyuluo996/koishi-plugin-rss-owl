import { promises as fs } from 'fs'
import path from 'path'

import { Context } from 'koishi'

import type { Config } from '../types'

/**
 * 危险原型键：即使以 own property 形态出现（如 HTTP body 经 JSON.parse 解析
 * 产生的 `__proto__` 自有键）也一律跳过，防止原型链污染。
 */
const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isProtoKey(key: string): boolean {
  return PROTO_KEYS.has(key)
}

/**
 * 按点分路径读取对象属性（getPath(config, 'net.proxyAgent.host')）。
 * 路径不存在时返回 undefined。
 */
export function getPath(obj: any, key: string): any {
  if (!obj || !key) return undefined
  let cur = obj
  for (const part of key.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = cur[part]
  }
  return cur
}

/**
 * 按点分路径写入对象属性，中间层级不存在时自动创建普通对象。
 */
export function setPath(obj: any, key: string, value: any): void {
  if (!obj || !key) return
  const parts = key.split('.')
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]
    // 中间层级也不允许是原型键（如 '__proto__.x' 会经 getter 走进 Object.prototype）
    if (isProtoKey(part)) return
    if (cur[part] == null || typeof cur[part] !== 'object') {
      cur[part] = {}
    }
    cur = cur[part]
  }
  if (isProtoKey(parts[parts.length - 1])) return
  cur[parts[parts.length - 1]] = value
}

/**
 * 深度合并 patch 到 target（target 被就地修改）。
 * - 普通对象递归合并；数组与其他类型直接替换（数组是整体值，不做下标合并）。
 * - patch 中值为 undefined 的键跳过，不抹掉 target 上的已有值。
 * - `__proto__` / `constructor` / `prototype` 键一律跳过（原型污染防护，
 *   见 isProtoKey）。
 */
export function deepMerge(target: any, patch: any): any {
  if (patch == null) return target
  if (Array.isArray(patch) || typeof patch !== 'object') {
    return patch
  }
  if (target == null || typeof target !== 'object' || Array.isArray(target)) {
    // target 不是可合并对象时，深拷贝 patch 作为新值返回
    return deepClone(patch)
  }
  for (const key of Object.keys(patch)) {
    if (isProtoKey(key)) continue
    const value = patch[key]
    if (value === undefined) continue
    if (value != null && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = deepMerge(target[key], value)
    } else {
      target[key] = deepClone(value)
    }
  }
  return target
}

/**
 * 深拷贝（纯数据对象；config 均为 JSON 兼容结构，用 JSON 实现即可）。
 */
export function deepClone<T>(value: T): T {
  if (value == null) return value
  return JSON.parse(JSON.stringify(value))
}

const MASK_PREFIX = '••••'

/**
 * 脱敏一个密钥值：仅保留末 4 位，其余以 • 代替。空值返回空字符串。
 */
export function maskSecret(value: any): string {
  const str = value == null ? '' : String(value)
  if (!str) return ''
  const tail = str.slice(-4)
  return MASK_PREFIX + tail
}

/** 判断值是否是页面返回的脱敏值（避免把掩码写回真实配置） */
export function isMaskedValue(value: any): boolean {
  return typeof value === 'string' && value.startsWith(MASK_PREFIX) && value.length > MASK_PREFIX.length
}

/**
 * 管理页面配置覆盖存储。
 *
 * 职责：
 * - 保存用户在管理页面修改过的配置（按 config 根路径组织的深层对象），
 *   持久化到 data/rss-owl-admin-overrides.json，插件重载后自动回放。
 * - applyTo() 把覆盖项就地合并进运行中的 config 对象——所有运行时模块
 *   持有同一个 config 引用，合并后立即生效（个别启动期读取的参数除外，
 *   见 admin-fields 中 reload 标记）。
 * - original 为 apply 时的配置快照，resetSection 依据它还原分区。
 */
export class AdminOverrideStore {
  private overrides: Record<string, any> = {}
  readonly filePath: string

  constructor(
    private ctx: Context,
    original: Config,
  ) {
    // 深拷贝启动快照：config 是运行中共用的可变对象，若存引用，
    // 「还原默认」会把运行时已被修改的值当作原始值还原回去
    this.original = deepClone(original)
    const baseDir = (ctx as any).baseDir || process.cwd()
    this.filePath = path.resolve(baseDir, 'data', 'rss-owl-admin-overrides.json')
  }

  private original: Config

  // 非 ENOENT 的加载失败（如文件被占用）：此时 overrides 为空，若允许保存
  // 会把空状态写盘覆盖掉既有覆盖项，故标记后拒绝写盘
  private loadFailed = false

  /** 从磁盘加载覆盖项（文件不存在或损坏时静默降级为空） */
  async load(): Promise<void> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        this.overrides = parsed
      }
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        this.ctx.logger?.warn?.('rss-owl 管理页面覆盖配置加载失败，已忽略: %s', err?.message)
        this.overrides = {}
        this.loadFailed = true
      }
    }
  }

  /** 把覆盖项合并进运行时 config（就地修改） */
  applyTo(config: Config): void {
    deepMerge(config, this.overrides)
  }

  /** 当前覆盖项（只读视图） */
  getOverrides(): Record<string, any> {
    return this.overrides
  }

  /** 覆盖项总数（统计用） */
  countOverrideKeys(): number {
    let count = 0
    const walk = (obj: any) => {
      if (obj == null || typeof obj !== 'object') return
      for (const key of Object.keys(obj)) {
        const value = obj[key]
        if (value != null && typeof value === 'object' && !Array.isArray(value)) {
          walk(value)
        } else {
          count++
        }
      }
    }
    walk(this.overrides)
    return count
  }

  /**
   * 写入一个分区的覆盖项并持久化。
   * @param section 分区 id（如 'basic'），也支持点分根路径如 'net.proxyAgent.host'
   * @param values  该分区下的键值（键为相对 section 的路径，如 'timeout'）
   */
  async setSection(section: string, values: Record<string, any>): Promise<void> {
    // 顶层标量分区（如 debug：字段 key 与分区 id 同名、值为标量）：
    // 覆盖项直接存标量，避免写成 { debug: { debug: 'x' } } 双重嵌套，
    // 否则重载回放后 config.debug 会变成对象导致日志分级失效
    const entries = Object.entries(values).filter(([, value]) => value !== undefined)
    if (entries.length === 1 && entries[0][0] === section && (entries[0][1] === null || typeof entries[0][1] !== 'object')) {
      setPath(this.overrides, section, entries[0][1])
      await this.save()
      return
    }
    const patch: Record<string, any> = {}
    for (const [key, value] of entries) {
      setPath(patch, key, value)
    }
    const existing = getPath(this.overrides, section)
    const merged = deepMerge(existing != null && typeof existing === 'object' ? existing : {}, patch)
    setPath(this.overrides, section, merged)
    await this.save()
  }

  /**
   * 还原一个分区：以启动快照为准回写覆盖项（其余分区的覆盖保持不变）。
   * 返回还原后的分区值（供调用方回写运行时 config）。
   */
  async resetSection(section: string): Promise<Record<string, any>> {
    const snapshot = getPath(this.original, section)
    const restored = snapshot != null && typeof snapshot === 'object' && !Array.isArray(snapshot)
      ? deepClone(snapshot)
      : snapshot
    setPath(this.overrides, section, restored != null && typeof restored === 'object' ? deepClone(restored) : restored)
    await this.save()
    return restored
  }

  // 写盘串行化：并发 save 按 Promise 链依次执行，避免两次 writeFile 交错。
  // 链上先吞掉上一次失败再接续，否则一次失败会让后续所有 save 永久复抛旧错误。
  private saveChain: Promise<void> = Promise.resolve()

  private save(): Promise<void> {
    const next = this.saveChain.catch(() => {}).then(() => this.saveNow())
    this.saveChain = next
    return next
  }

  /**
   * 原子写盘：先写同目录 .tmp 再 rename，避免并发/崩溃留下半截 JSON
   * （load 对损坏文件会静默清空全部覆盖项，损坏代价高）。
   */
  private async saveNow(): Promise<void> {
    if (this.loadFailed) {
      // 加载失败时先重试读盘：成功则把磁盘既有覆盖项合并回内存（内存值优先），
      // 避免把空状态写盘覆盖掉既有覆盖项；仍失败则拒绝写盘
      try {
        const raw = await fs.readFile(this.filePath, 'utf8')
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          this.overrides = deepMerge(parsed, this.overrides)
        }
        this.loadFailed = false
      } catch (err: any) {
        if (err?.code === 'ENOENT') {
          this.loadFailed = false
        } else {
          throw new Error('覆盖配置加载失败（文件可能被占用），已拒绝写盘以免覆盖既有覆盖项')
        }
      }
    }
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    const tmpPath = this.filePath + '.tmp'
    try {
      await fs.writeFile(tmpPath, JSON.stringify(this.overrides, null, 2), 'utf8')
      await fs.rename(tmpPath, this.filePath)
    } catch (err) {
      // 失败时清理孤儿 .tmp 文件（rename 失败如 Windows 文件占用）
      await fs.unlink(tmpPath).catch(() => {})
      throw err
    }
  }
}
