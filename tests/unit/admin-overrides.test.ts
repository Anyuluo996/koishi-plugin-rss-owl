import { describe, expect, it, beforeEach, afterEach } from '@jest/globals'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import path from 'path'

import {
  getPath,
  setPath,
  deepMerge,
  deepClone,
  maskSecret,
  isMaskedValue,
  AdminOverrideStore,
} from '../../src/web/admin-overrides'
import type { Config } from '../../src/types'

describe('getPath / setPath', () => {
  it('按点分路径读取嵌套属性', () => {
    const obj = { net: { proxyAgent: { host: '127.0.0.1' } } }
    expect(getPath(obj, 'net.proxyAgent.host')).toBe('127.0.0.1')
    expect(getPath(obj, 'net.userAgent')).toBeUndefined()
    expect(getPath(null, 'a.b')).toBeUndefined()
    expect(getPath(obj, '')).toBeUndefined()
  })

  it('按点分路径写入嵌套属性，中间层级自动创建', () => {
    const obj: any = {}
    setPath(obj, 'basic.timeout', 90)
    expect(obj.basic.timeout).toBe(90)

    setPath(obj, 'net.proxyAgent.auth.username', 'user')
    expect(obj.net.proxyAgent.auth.username).toBe('user')
  })

  it('中间层级为原始值时不覆盖原值以外的层级', () => {
    const obj: any = { net: 'not-an-object' }
    setPath(obj, 'net.userAgent', 'UA')
    expect(obj.net.userAgent).toBe('UA')
  })
})

describe('deepMerge', () => {
  it('递归合并嵌套对象且就地修改 target', () => {
    const target: any = { basic: { timeout: 60, firstLoad: true }, debug: 'disable' }
    const result = deepMerge(target, { basic: { timeout: 90 } })
    expect(result).toBe(target)
    expect(target.basic.timeout).toBe(90)
    expect(target.basic.firstLoad).toBe(true)
    expect(target.debug).toBe('disable')
  })

  it('数组整体替换而非下标合并', () => {
    const target: any = { msg: { keywordFilter: ['a', 'b'] } }
    deepMerge(target, { msg: { keywordFilter: ['c'] } })
    expect(target.msg.keywordFilter).toEqual(['c'])
  })

  it('patch 中 undefined 的键跳过', () => {
    const target: any = { ai: { apiKey: 'sk-real' } }
    deepMerge(target, { ai: { apiKey: undefined } })
    expect(target.ai.apiKey).toBe('sk-real')
  })

  it('patch 为原始值时直接返回；null 视为空补丁', () => {
    const target = { a: 1 }
    expect(deepMerge(target, 5)).toBe(5)
    // null/undefined 补丁不应清空目标，原样返回
    expect(deepMerge(target, null)).toBe(target)
    expect(deepMerge(target, undefined)).toBe(target)
  })

  it('target 不是对象时返回 patch 的深拷贝', () => {
    const patch = { basic: { timeout: 30 } }
    const result = deepMerge('not-object', patch)
    expect(result).toEqual(patch)
    expect(result).not.toBe(patch)
  })

  it('深拷贝合并进 target 的引用类型值（避免共享引用）', () => {
    const arr = ['x']
    const target: any = {}
    deepMerge(target, { list: arr })
    target.list.push('y')
    expect(arr).toEqual(['x'])
  })

  // 原型污染防护：HTTP body 经 JSON.parse 会产生名为 __proto__ 的自有键，
  // deepMerge 递归时读 target['__proto__'] 会触发 getter 拿到 Object.prototype
  it('deepMerge 跳过 __proto__/constructor/prototype 键（原型污染防护）', () => {
    // 模拟 JSON.parse 产生的自有 __proto__ 键（字面量写法无法创建自有键）
    const patch = JSON.parse('{"__proto__":{"polluted":"PWN"},"basic":{"timeout":90}}')
    const target: any = { basic: { timeout: 60 } }
    deepMerge(target, patch)
    expect(({} as any).polluted).toBeUndefined()
    expect((target as any).polluted).toBeUndefined()
    expect(Object.prototype).not.toHaveProperty('polluted')
    // 正常键继续合并
    expect(target.basic.timeout).toBe(90)
  })

  it('deepMerge 嵌套层级的原型键同样被跳过', () => {
    const patch = JSON.parse('{"net":{"proxyAgent":{"constructor":{"prototype":{"polluted":1}}}}}')
    const target: any = { net: { proxyAgent: { host: 'x' } } }
    deepMerge(target, patch)
    expect(({} as any).polluted).toBeUndefined()
    // constructor 未成为自有属性（读取到的只是原型链上的 Object 构造器）
    expect(Object.prototype.hasOwnProperty.call(target.net.proxyAgent, 'constructor')).toBe(false)
    expect(target.net.proxyAgent.host).toBe('x')
  })

  it('setPath 拒绝写入原型键', () => {
    const obj: any = {}
    setPath(obj, 'admin.token', JSON.parse('{"__proto__":{"polluted":1}}'))
    // token 值里的自有 __proto__ 键已在 deepMerge 层被挡；
    // 路径本身指向原型键时直接忽略
    setPath(obj, '__proto__.polluted', 'x')
    expect(({} as any).polluted).toBeUndefined()
  })

  it('setSection 经完整路径注入原型键时不污染 Object.prototype', async () => {
    const baseDir = path.join(tmpdir(), `rss-owl-admin-proto-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    await fs.mkdir(baseDir, { recursive: true })
    try {
      const ctx: any = { baseDir, logger: undefined }
      const store = new AdminOverrideStore(ctx, {} as Config)
      // 模拟两次保存的污染链（原 PoC 路径）：先让覆盖项里出现普通对象，
      // 再对该对象注入自有 __proto__ 键
      await store.setSection('admin', { token: { steal: 'x' } as any })
      await store.setSection('admin', { token: JSON.parse('{"__proto__":{"polluted":"PWN"}}') })
      expect(({} as any).polluted).toBeUndefined()
      expect(Object.prototype).not.toHaveProperty('polluted')
    } finally {
      await fs.rm(baseDir, { recursive: true, force: true })
    }
  })
})

describe('deepClone / maskSecret / isMaskedValue', () => {
  it('deepClone 深拷贝且切断引用', () => {
    const source = { a: { b: [1, 2] } }
    const cloned = deepClone(source)
    cloned.a.b.push(3)
    expect(source.a.b).toEqual([1, 2])
  })

  it('maskSecret 只保留末 4 位', () => {
    expect(maskSecret('sk-abcdef123456')).toBe('••••3456')
    expect(maskSecret('')).toBe('')
    expect(maskSecret(null)).toBe('')
    expect(maskSecret('ab')).toBe('••••ab')
  })

  it('isMaskedValue 识别脱敏值', () => {
    expect(isMaskedValue('••••3456')).toBe(true)
    expect(isMaskedValue('••••')).toBe(false)
    expect(isMaskedValue('sk-real-key')).toBe(false)
    expect(isMaskedValue(null)).toBe(false)
    expect(isMaskedValue(123)).toBe(false)
  })
})

describe('AdminOverrideStore', () => {
  let baseDir: string

  beforeEach(async () => {
    baseDir = path.join(tmpdir(), `rss-owl-admin-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    await fs.mkdir(baseDir, { recursive: true })
  })

  afterEach(async () => {
    await fs.rm(baseDir, { recursive: true, force: true })
  })

  function makeStore(original: Record<string, any>) {
    const ctx: any = { baseDir, logger: undefined }
    return new AdminOverrideStore(ctx, original as Config)
  }

  it('文件不存在时 load 静默降级为空', async () => {
    const store = makeStore({ basic: { timeout: 60 } })
    await store.load()
    expect(store.getOverrides()).toEqual({})
    expect(store.countOverrideKeys()).toBe(0)
  })

  it('setSection 持久化后新实例可加载并 applyTo 生效', async () => {
    const original = {
      basic: { timeout: 60, refresh: 600 },
      net: { proxyAgent: { enabled: false, host: '127.0.0.1' } },
    }

    const writer = makeStore(original)
    await writer.setSection('basic', { timeout: 90 })

    // 覆盖文件应落在 baseDir/data 下
    const raw = JSON.parse(await fs.readFile(path.join(baseDir, 'data', 'rss-owl-admin-overrides.json'), 'utf8'))
    expect(raw.basic.timeout).toBe(90)

    const reader = makeStore(original)
    await reader.load()
    const config = deepClone(original) as Config
    reader.applyTo(config)
    expect(config.basic?.timeout).toBe(90)
    expect(config.basic?.refresh).toBe(600)
    expect(config.net?.proxyAgent?.host).toBe('127.0.0.1')
  })

  it('setSection 合并同分区已覆盖项而不是整体替换', async () => {
    const store = makeStore({})
    await store.setSection('basic', { timeout: 90 })
    await store.setSection('basic', { refresh: 300 })
    expect(store.getOverrides()).toEqual({ basic: { timeout: 90, refresh: 300 } })
    expect(store.countOverrideKeys()).toBe(2)
  })

  it('resetSection 以启动快照还原分区', async () => {
    const original = { basic: { timeout: 60, refresh: 600 } }
    const store = makeStore(original)
    await store.setSection('basic', { timeout: 90, refresh: 300 })

    const restored = await store.resetSection('basic')
    expect(restored).toEqual({ timeout: 60, refresh: 600 })
    expect(store.getOverrides()).toEqual({ basic: { timeout: 60, refresh: 600 } })
    // 其余分区覆盖不受影响
    await store.setSection('msg', { blockString: '#' })
    expect(store.getOverrides().msg).toEqual({ blockString: '#' })
  })

  it('损坏的覆盖文件加载后降级为空', async () => {
    await fs.mkdir(path.join(baseDir, 'data'), { recursive: true })
    await fs.writeFile(path.join(baseDir, 'data', 'rss-owl-admin-overrides.json'), '{broken json', 'utf8')
    const store = makeStore({})
    await store.load()
    expect(store.getOverrides()).toEqual({})
  })

  it('顶层标量分区（debug）覆盖项存标量，重载回放后 config.debug 仍为字符串', async () => {
    const original = { debug: 'disable', basic: { timeout: 60 } }
    const writer = makeStore(original)
    await writer.setSection('debug', { debug: 'details' })

    // 持久化形状：直接是标量，而非 { debug: { debug: 'details' } } 双重嵌套
    const raw = JSON.parse(await fs.readFile(path.join(baseDir, 'data', 'rss-owl-admin-overrides.json'), 'utf8'))
    expect(raw.debug).toBe('details')

    const reader = makeStore(original)
    await reader.load()
    const config = deepClone(original) as Config
    reader.applyTo(config)
    expect(config.debug).toBe('details')
    expect(typeof config.debug).toBe('string')
  })

  it('saveChain 一次写盘失败后后续保存仍可成功', async () => {
    const store = makeStore({})
    // 让第一次写盘失败：把 data 目录占成普通文件，mkdir 会报错
    const dataPath = path.join(baseDir, 'data')
    await fs.writeFile(dataPath, 'block', 'utf8')
    await expect(store.setSection('basic', { timeout: 90 })).rejects.toThrow()
    // 清理阻塞后再次保存应成功（链未死亡）
    await fs.rm(dataPath, { force: true })
    await store.setSection('basic', { timeout: 120 })
    const raw = JSON.parse(await fs.readFile(path.join(dataPath, 'rss-owl-admin-overrides.json'), 'utf8'))
    expect(raw.basic.timeout).toBe(120)
  })
})
