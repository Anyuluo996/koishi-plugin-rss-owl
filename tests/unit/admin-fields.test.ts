import { describe, expect, it } from '@jest/globals'

import { ADMIN_SECTIONS, findField, findSection } from '../../src/web/admin-fields'
import { coerceSectionValues } from '../../src/web/admin-core'

describe('admin-fields 元数据', () => {
  it('分区 id 唯一', () => {
    const ids = ADMIN_SECTIONS.map(section => section.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('字段 key 全局唯一', () => {
    const keys = ADMIN_SECTIONS.flatMap(section => section.fields.map(field => field.key))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('字段 key 归属其所在分区（debug 分区为顶层键特例）', () => {
    for (const section of ADMIN_SECTIONS) {
      for (const field of section.fields) {
        const belongs = field.key === section.id || field.key.startsWith(section.id + '.')
        expect(`${section.id}/${field.key}: ${belongs}`).toBe(`${section.id}/${field.key}: true`)
      }
    }
  })

  it('select 字段必须提供选项，选项值唯一', () => {
    for (const section of ADMIN_SECTIONS) {
      for (const field of section.fields) {
        if (field.options) {
          expect(field.options.length).toBeGreaterThan(0)
          const values = field.options.map(option => option.value)
          expect(new Set(values).size).toBe(values.length)
        }
      }
    }
    const defaultTemplate = findField('basic.defaultTemplate')
    expect(defaultTemplate?.options?.length).toBeGreaterThan(5)
  })

  it('findSection / findField 正常工作', () => {
    expect(findSection('basic')?.label).toBe('基础设置')
    expect(findField('basic.timeout')?.type).toBe('number')
    expect(findField('no.such.key')).toBeUndefined()
  })

  it('关键密钥字段都是 secret 类型', () => {
    for (const key of ['ai.apiKey', 'search.tavilyApiKey', 'search.volcengineApiKey', 'net.proxyAgent.auth.password', 'admin.token']) {
      expect(findField(key)?.type).toBe('secret')
    }
  })
})

describe('coerceSectionValues', () => {
  it('数字字段转换并按 min/max 收敛', () => {
    const entries = coerceSectionValues('basic', {
      'basic.timeout': '120',
      'basic.authority': 0,
      'basic.forwardBatchSize': 999,
    })
    const map = new Map(entries)
    expect(map.get('basic.timeout')).toBe(120)
    // authority 定义了 min 1 / max 5
    expect(map.get('basic.authority')).toBe(1)
    // forwardBatchSize 只有下限 1，无上限
    expect(map.get('basic.forwardBatchSize')).toBe(999)
    expect(coerceSectionValues('basic', { 'basic.authority': 999 })[0][1]).toBe(5)
  })

  it('数字字段空值置 null，非法值抛错', () => {
    const entries = coerceSectionValues('basic', { 'basic.timeout': '' })
    expect(entries[0][1]).toBeNull()
    expect(() => coerceSectionValues('basic', { 'basic.timeout': 'abc' })).toThrow()
  })

  it('布尔字段强制转换', () => {
    const entries = coerceSectionValues('ai', { 'ai.enabled': 1 })
    expect(entries[0][1]).toBe(true)
  })

  it('列表字段接受数组或逗号分隔字符串，去除空项', () => {
    const entries = coerceSectionValues('msg', {
      'msg.keywordFilter': [' 广告 ', '', '抽奖'],
    })
    expect(entries[0][1]).toEqual(['广告', '抽奖'])

    const entries2 = coerceSectionValues('search', {
      'search.enginePriority': 'tavily, volcengine，searxng',
    })
    expect(entries2[0][1]).toEqual(['tavily', 'volcengine', 'searxng'])
  })

  it('掩码密钥值跳过不写，真实值正常写入', () => {
    const entries = coerceSectionValues('ai', {
      'ai.apiKey': '••••3456',
      'ai.model': 'gpt-4o',
    })
    const keys = entries.map(([key]) => key)
    expect(keys).not.toContain('ai.apiKey')
    expect(keys).toContain('ai.model')
    expect(new Map(entries).get('ai.model')).toBe('gpt-4o')
  })

  it('密钥字段空串表示保持不变，跳过不写', () => {
    const entries = coerceSectionValues('ai', {
      'ai.apiKey': '',
      'ai.model': 'gpt-4o',
    })
    const keys = entries.map(([key]) => key)
    expect(keys).not.toContain('ai.apiKey')
    expect(keys).toContain('ai.model')
  })

  // 原型污染防护：对象值一律拒绝，防止经 secret 字段进入 deepMerge
  it('对象/数组值一律拒绝（防原型污染跳板）', () => {
    expect(() => coerceSectionValues('admin', { 'admin.token': { steal: 'x' } as any })).toThrow('标量')
    expect(() => coerceSectionValues('ai', { 'ai.apiKey': ['a'] })).toThrow('标量')
    expect(() => coerceSectionValues('basic', { 'basic.timeout': { nested: 1 } as any })).toThrow('标量')
  })

  it('拒绝未知分区、未知字段与跨分区写入', () => {
    expect(() => coerceSectionValues('nope', { 'nope.x': 1 })).toThrow()
    expect(() => coerceSectionValues('basic', { 'made.up.key': 1 })).toThrow()
    expect(() => coerceSectionValues('basic', { 'ai.enabled': true })).toThrow()
  })

  it('debug 顶层键归属 debug 分区', () => {
    const entries = coerceSectionValues('debug', { debug: 'info' })
    expect(entries).toEqual([['debug', 'info']])
  })
})

// 缓存重推任务内容构造（管理页面「发送」功能）
import { buildCacheTaskContent } from '../../src/web/admin-core'

describe('buildCacheTaskContent', () => {
  it('由缓存行构造完整任务内容', () => {
    const content = buildCacheTaskContent({
      finalMessage: '<img src="https://example.com/a.png">',
      title: '标题',
      content: '正文',
      link: 'https://example.com/1',
      pubDate: '2026-12-28T10:00:00Z',
      imageUrl: 'https://example.com/a.png',
    })
    expect(content.message).toBe('<img src="https://example.com/a.png">')
    expect(content.title).toBe('标题')
    expect(content.description).toBe('正文')
    expect(content.link).toBe('https://example.com/1')
    expect(content.isDowngraded).toBe(false)
    expect(new Date(content.pubDate as any).toISOString()).toBe('2026-12-28T10:00:00.000Z')
  })

  it('空字段回退默认值', () => {
    const content = buildCacheTaskContent({})
    expect(content.message).toBe('')
    expect(content.title).toBe('')
    expect(content.link).toBe('')
    expect(content.imageUrl).toBeUndefined()
    expect(content.pubDate).toBeInstanceOf(Date)
  })
})

// 订阅修改：增量字段合并与目标格式校验
import { updateSubscription } from '../../src/web/admin-core'
import type { AdminCoreDeps } from '../../src/web/admin-core'

function makeDeps(row: any) {
  const updated: any = {}
  const deps = {
    ctx: { logger: undefined },
    config: {},
    store: {
      findById: async (id: number) => (id === row.id ? row : null),
      update: async (id: number, patch: any) => { Object.assign(updated, patch) },
    },
  } as unknown as AdminCoreDeps
  return { deps, updated }
}

describe('updateSubscription', () => {
  const row = {
    id: 3,
    title: '旧标题',
    url: 'https://example.com/rss',
    arg: { template: 'default' },
    platform: 'onebot',
    guildId: '111',
  }

  it('增量合并标题/模板/目标', async () => {
    const { deps, updated } = makeDeps(row)
    const res = await updateSubscription(deps, {
      id: 3, title: '新标题', template: 'content', target: 'telegram:222',
    })
    expect(res.changes.length).toBe(3)
    expect(updated.title).toBe('新标题')
    expect(updated.arg.template).toBe('content')
    expect(updated.arg.url).toBeUndefined()
    expect(updated.platform).toBe('telegram')
    expect(updated.guildId).toBe('222')
    // 原 row 未被就地修改
    expect(row.arg.template).toBe('default')
  })

  it('selector 空串清除、非空串写入', async () => {
    const { deps, updated } = makeDeps({ ...row, arg: { template: 'default', selector: '.a' } })
    await updateSubscription(deps, { id: 3, selector: '' })
    expect(updated.arg.selector).toBeUndefined()
    await updateSubscription(deps, { id: 3, selector: '.b' })
    expect(updated.arg.selector).toBe('.b')
  })

  it('URL 自动补协议', async () => {
    const { deps, updated } = makeDeps(row)
    await updateSubscription(deps, { id: 3, url: 'example.com/rss2' })
    expect(updated.url).toBe('https://example.com/rss2')
  })

  it('无修改字段时抛错', async () => {
    const { deps } = makeDeps(row)
    await expect(updateSubscription(deps, { id: 3 })).rejects.toThrow('没有需要修改的字段')
  })

  it('订阅不存在时抛错', async () => {
    const { deps } = makeDeps(row)
    await expect(updateSubscription(deps, { id: 999, title: 'x' })).rejects.toThrow('未找到订阅 #999')
  })

  it('非法目标格式抛错', async () => {
    const { deps } = makeDeps(row)
    await expect(updateSubscription(deps, { id: 3, target: 'just-a-guild' })).rejects.toThrow('platform:guildId')
  })

  it('非法模板抛错', async () => {
    const { deps } = makeDeps(row)
    await expect(updateSubscription(deps, { id: 3, template: 'no-such' })).rejects.toThrow('未知模板')
  })

  it('与现值相同的字段不记为变更（UI 总是回传全字段）', async () => {
    const { deps, updated } = makeDeps(row)
    // 全部字段与现值相同 → 无变更 → 抛错且不写库
    await expect(updateSubscription(deps, {
      id: 3,
      title: '旧标题',
      url: 'https://example.com/rss',
      target: 'onebot:111',
      template: 'default',
    })).rejects.toThrow('没有需要修改的字段')
    expect(Object.keys(updated).length).toBe(0)
  })

  it('变更清单只包含真实变化的字段', async () => {
    const { deps, updated } = makeDeps(row)
    const res = await updateSubscription(deps, {
      id: 3,
      title: '旧标题', // 与现值相同，不计入
      url: 'example.com/rss2', // 真实变更
      target: 'onebot:111', // 与现值相同，不计入
    })
    expect(res.changes).toEqual([`URL → https://example.com/rss2`])
    expect(updated.url).toBe('https://example.com/rss2')
    expect(updated.title).toBeUndefined()
    expect(updated.platform).toBeUndefined()
  })

  it('模板空串清除订阅级模板（回退跟随全局）', async () => {
    const { deps, updated } = makeDeps(row)
    const res = await updateSubscription(deps, { id: 3, template: '' })
    expect(res.changes.join('，')).toContain('已清除')
    expect(updated.arg.template).toBeUndefined()
    // 模板本就不存在时，空串不算变更
    const { deps: deps2, updated: updated2 } = makeDeps({ ...row, arg: {} })
    await expect(updateSubscription(deps2, { id: 3, template: '' })).rejects.toThrow('没有需要修改的字段')
    expect(updated2.arg).toBeUndefined()
  })

  it('selector 与现值相同时不记为变更', async () => {
    const { deps, updated } = makeDeps({ ...row, arg: { selector: '.a' } })
    await expect(updateSubscription(deps, { id: 3, selector: '.a' })).rejects.toThrow('没有需要修改的字段')
    expect(Object.keys(updated).length).toBe(0)
  })
})

// 群列表实时拉取：聚合 / 单 bot 失败隔离 / 分页 / 去重
import { listGuilds } from '../../src/web/admin-core'

function makeGuildDeps(bots: any[]) {
  const deps = {
    ctx: {
      bots: Object.fromEntries(bots.map((b, i) => [i, b])),
      logger: undefined,
    },
    config: {},
  } as unknown as AdminCoreDeps
  return deps
}

describe('listGuilds', () => {
  it('聚合多 bot 群列表', async () => {
    const deps = makeGuildDeps([
      { platform: 'onebot', selfId: '111', getGuildList: async () => ({ data: [{ id: 'g1', name: '群一' }, { id: 'g2', name: '群二' }] }) },
      { platform: 'telegram', selfId: '222', getGuildList: async () => ({ data: [{ id: 'c1', name: '频道' }] }) },
    ])
    const res = await listGuilds(deps)
    expect(res.botCount).toBe(2)
    expect(res.guilds).toEqual([
      { platform: 'onebot', id: 'g1', name: '群一' },
      { platform: 'onebot', id: 'g2', name: '群二' },
      { platform: 'telegram', id: 'c1', name: '频道' },
    ])
    expect(res.failedBots).toEqual([])
  })

  it('单个 bot 失败/缺接口不影响其他 bot', async () => {
    const deps = makeGuildDeps([
      { platform: 'onebot', selfId: '1', getGuildList: async () => { throw new Error('api down') } },
      { platform: 'other', selfId: '2' },
      { platform: 'telegram', selfId: '3', getGuildList: async () => ({ data: [{ id: 'c9', name: '正常' }] }) },
    ])
    const res = await listGuilds(deps)
    expect(res.guilds).toEqual([{ platform: 'telegram', id: 'c9', name: '正常' }])
    expect(res.failedBots).toEqual(['onebot:1'])
    expect(res.botCount).toBe(2)
  })

  it('跟随 next 分页且去重', async () => {
    let calls = 0
    const deps = makeGuildDeps([
      { platform: 'onebot', selfId: '1', getGuildList: async (next?: string) => {
        calls++
        if (!next) return { data: [{ id: 'g1', name: 'A' }], next: 'page2' }
        return { data: [{ id: 'g1', name: 'A-dup' }, { id: 'g2', name: 'B' }] }
      } },
    ])
    const res = await listGuilds(deps)
    expect(calls).toBe(2)
    expect(res.guilds).toEqual([
      { platform: 'onebot', id: 'g1', name: 'A' },
      { platform: 'onebot', id: 'g2', name: 'B' },
    ])
  })

  it('数组返回形态兼容', async () => {
    const deps = makeGuildDeps([
      { platform: 'onebot', selfId: '1', getGuildList: async () => [{ id: 'g1', name: '直接数组' }] },
    ])
    const res = await listGuilds(deps)
    expect(res.guilds).toEqual([{ platform: 'onebot', id: 'g1', name: '直接数组' }])
  })

  it('无 bot 时返回空列表', async () => {
    const res = await listGuilds(makeGuildDeps([]))
    expect(res.guilds).toEqual([])
    expect(res.botCount).toBe(0)
  })
})
