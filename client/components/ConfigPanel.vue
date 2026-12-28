<template>
  <div>
    <el-card shadow="never" class="roa-card">
      <template #header>
        <div class="roa-section-head">
          <div>
            {{ section.label }}
            <span class="hint">共 {{ section.fields.length }} 项 · {{ section.description }}</span>
          </div>
          <div class="head-actions">
            <el-button v-if="sectionId === 'template'" size="small" type="primary" plain @click="openTemplatePreview">预览效果</el-button>
            <el-button size="small" type="danger" plain :loading="resetting" @click="reset">还原默认</el-button>
          </div>
        </div>
      </template>

      <div v-if="loaded" class="roa-grid">
        <div v-for="field in section.fields" :key="field.key" :class="['roa-field', { full: field.type === 'textarea' || field.type === 'list' }]">
          <div class="label">
            <span>{{ field.label }}</span>
            <el-tag v-if="field.reload === 'plugin'" size="small" type="warning" effect="plain">需重载插件</el-tag>
            <el-tag v-else-if="field.reload === 'scheduler'" size="small" type="warning" effect="plain">重启调度器</el-tag>
          </div>
          <div v-if="field.description" class="desc">{{ field.description }}</div>

          <!-- 布尔开关 -->
          <el-switch
            v-if="field.type === 'boolean'"
            :model-value="!!values[field.key]"
            @update:model-value="setValue(field, $event)"
          />

          <!-- 下拉选择 -->
          <el-select
            v-else-if="field.options"
            :model-value="values[field.key] ?? ''"
            style="width: 100%"
            @update:model-value="setValue(field, field.type === 'number' ? Number($event) : $event)"
          >
            <el-option
              v-for="opt in field.options"
              :key="opt.value"
              :value="field.type === 'number' ? Number(opt.value) : opt.value"
              :label="opt.label"
            />
          </el-select>

          <!-- 多行文本 -->
          <el-input
            v-else-if="field.type === 'textarea'"
            :model-value="values[field.key] ?? ''"
            type="textarea"
            :rows="5"
            @update:model-value="setValue(field, $event)"
          />

          <!-- 列表编辑器 -->
          <template v-else-if="field.type === 'list'">
            <div v-if="listItems(field.key).length" class="roa-chips">
              <el-tag
                v-for="(item, index) in listItems(field.key)"
                :key="item + index"
                closable
                @close="removeListItem(field, index)"
              >
                {{ item }}
              </el-tag>
            </div>
            <el-input
              :placeholder="'输入后回车添加'"
              @keydown.enter.prevent="addListItem(field, $event)"
            />
          </template>

          <!-- 文本 / 数字 / 密钥 -->
          <el-input
            v-else
            :model-value="field.type === 'secret' ? secretDisplay(field.key) : (values[field.key] == null ? '' : String(values[field.key]))"
            :type="field.type === 'number' ? 'number' : (field.type === 'secret' ? 'password' : 'text')"
            :show-password="field.type === 'secret'"
            :min="field.min"
            :max="field.max"
            :placeholder="field.placeholder || (field.type === 'secret' ? '已设置，留空保持不变' : '')"
            @update:model-value="setValue(field, parseInput(field, $event))"
          />
        </div>
      </div>
      <el-skeleton v-else :rows="4" animated />
    </el-card>

    <transition name="el-fade-in-linear">
      <div v-if="dirtyCount > 0" class="roa-savebar">
        <span>有 {{ dirtyCount }} 项修改未保存</span>
        <span class="spacer" />
        <el-button size="small" @click="discard">放弃更改</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="save">保存更改</el-button>
      </div>
    </transition>

    <!-- 模板预览：当前编辑值 + 样例数据插值 -->
    <el-dialog v-model="tplPreviewVisible" title="模板预览（样例数据）" width="680px" destroy-on-close>
      <div class="tpl-preview">
        <el-alert type="info" :closable="false" style="margin-bottom: 14px">
          使用当前编辑器中的模板内容与样例数据插值渲染，仅供排版参考；实际效果以 Puppeteer 渲染推送为准。
        </el-alert>

        <div class="tpl-block">
          <div class="tpl-title">content 模板（纯文本）</div>
          <pre class="tpl-pre">{{ interpolate(values['template.content']) }}</pre>
        </div>

        <div class="tpl-block">
          <div class="tpl-title">custom 模板（Puppeteer HTML 渲染）</div>
          <iframe class="tpl-frame" sandbox="" :srcdoc="customDoc" />
        </div>

        <div class="tpl-block">
          <div class="tpl-title">custom 文字补充（以渲染图为 description 再插值）</div>
          <pre class="tpl-pre">{{ interpolate(values['template.customRemark'], { description: '[custom 模板渲染图]' }) }}</pre>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { message, messageBox } from '@koishijs/client'
import { api } from '../api'
import { findSection } from '../../src/web/admin-meta'
import type { AdminField, AdminConfigView } from '../../src/web/admin-meta'

const props = defineProps<{ sectionId: string }>()

const section = findSection(props.sectionId)!

const loaded = ref(false)
const saving = ref(false)
const resetting = ref(false)
const values = reactive<Record<string, any>>({})
const dirty = reactive<Record<string, boolean>>({})
const listCache = reactive<Record<string, string[]>>({})
const dirtyCount = computed(() => Object.keys(dirty).length)

function setValue(field: AdminField, value: any) {
  values[field.key] = value
  if (field.type === 'list') {
    dirty[field.key] = JSON.stringify(listCache[field.key]) !== JSON.stringify(value)
  } else {
    dirty[field.key] = true
  }
}

function parseInput(field: AdminField, raw: string | number) {
  if (field.type === 'number') {
    return raw === '' || raw == null ? null : Number(raw)
  }
  return raw
}

function listItems(key: string): string[] {
  return listCache[key] || []
}

function addListItem(field: AdminField, event: Event) {
  const input = event.target as HTMLInputElement
  const text = input.value.trim()
  if (!text) return
  const items = [...listItems(field.key), text]
  listCache[field.key] = items
  setValue(field, items)
  input.value = ''
}

function removeListItem(field: AdminField, index: number) {
  const items = listItems(field.key).filter((_, i) => i !== index)
  listCache[field.key] = items
  setValue(field, items)
}

let initialValues: Record<string, any> = {}

/** 密钥字段显示：掩码值（••••后4位）显示为空，配合「留空保持不变」语义 */
function secretDisplay(key: string): string {
  const value = values[key]
  if (typeof value === 'string' && value.startsWith('••••')) return ''
  return value == null ? '' : String(value)
}

async function load() {
  const data: AdminConfigView = await api.config()
  const sectionData = data[props.sectionId] || {}
  for (const field of section.fields) {
    const raw = sectionData[field.key]
    if (field.type === 'list') {
      const items = Array.isArray(raw) ? raw.map(String) : []
      listCache[field.key] = items
      values[field.key] = items
    } else {
      values[field.key] = raw
    }
  }
  initialValues = JSON.parse(JSON.stringify(values))
  Object.keys(dirty).forEach(key => delete dirty[key])
  loaded.value = true
}

function discard() {
  for (const key of Object.keys(dirty)) {
    const field = section.fields.find(f => f.key === key)
    if (!field) continue
    values[key] = JSON.parse(JSON.stringify(initialValues[key] ?? null))
    if (field.type === 'list') listCache[key] = Array.isArray(initialValues[key]) ? [...initialValues[key]] : []
  }
  Object.keys(dirty).forEach(key => delete dirty[key])
}

async function save() {
  const changed = Object.keys(dirty).filter(key => dirty[key])
  if (!changed.length) return
  // 以完整配置路径为键发送；未修改的密钥（等于掩码初始值）不会被标记脏，天然跳过
  const payloadValues: Record<string, any> = {}
  for (const key of changed) {
    payloadValues[key] = values[key]
  }
  saving.value = true
  try {
    const view = await api.saveConfig(props.sectionId, payloadValues)
    // 以服务端回传为准刷新本地视图（服务端做过类型收敛与掩码过滤）
    const sectionData = view[props.sectionId] || {}
    for (const key of changed) {
      values[key] = sectionData[key]
      if (Array.isArray(values[key])) listCache[key] = [...values[key]]
    }
    initialValues = JSON.parse(JSON.stringify(values))
    Object.keys(dirty).forEach(key => delete dirty[key])
    message.success('已保存并实时生效')
    if (props.sectionId === 'admin') {
      message.info('管理页面分区的开关/令牌改动需重载插件后完全生效')
    }
  } catch (err: any) {
    message.error(err?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function reset() {
  try {
    await messageBox.confirm(`确定将「${section.label}」的所有设置还原为本插件启动时的值吗？`, '还原默认', { type: 'warning' })
  } catch {
    return
  }
  resetting.value = true
  try {
    await api.resetConfig(props.sectionId)
    message.success('已还原，正在刷新')
    loaded.value = false
    await load()
  } catch (err: any) {
    message.error(err?.message || '还原失败')
  } finally {
    resetting.value = false
  }
}

onMounted(() => load().catch((err: any) => message.error(err?.message || '加载失败')))

// ------------------------------------------------------------------
// 模板预览：{{path}} 插值 + iframe 渲染
// ------------------------------------------------------------------

const tplPreviewVisible = ref(false)

// 样例数据（键为模板插值路径）
const SAMPLE_DATA: Record<string, string> = {
  title: '示例推送标题：这是一条用于预览的样例推送',
  description: '这里是推送的正文内容（description），用于预览模板的排版效果。\n支持多行文本，实际内容由订阅源返回。',
  link: 'https://example.com/post/12345',
  pubDate: new Date().toLocaleString('zh-CN', { hour12: false }),
  author: '示例作者',
  aiSummary: '**AI 摘要示例**：这是一段由 AI 生成的核心内容摘要，用于预览摘要与正文的拼接效果。',
  'rss.channel.title': '示例订阅源',
  'rss.channel.description': '这是一个用于预览的示例订阅源',
  'rss.channel.image.url': 'data:image/svg+xml;charset=utf-8,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Crect width="24" height="24" rx="4" fill="%23b8620f"/%3E%3Ctext x="12" y="17" font-size="11" text-anchor="middle" fill="white"%3ERSS%3C/text%3E%3C/svg%3E',
}

/** 将模板中的 {{path}} 用样例数据替换（未命中的插值保留原样便于发现） */
function interpolate(template: any, extra: Record<string, string> = {}): string {
  const source = template == null ? '' : String(template)
  const data = { ...SAMPLE_DATA, ...extra }
  return source.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, path: string) => {
    const value = data[path]
    return value === undefined ? match : value
  })
}

function openTemplatePreview() {
  tplPreviewVisible.value = true
}

// custom 模板是完整 HTML，用当前编辑值 + 样例数据插值后放入沙盒 iframe
const customDoc = computed(() => {
  const html = interpolate(values['template.custom'] ?? '')
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"></head><body style="margin:0">' + html + '</body></html>'
})
</script>

<style lang="scss" scoped>
.roa-card {
  margin-bottom: 16px;
}
.roa-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  .hint {
    font-size: 12px;
    opacity: 0.65;
    margin-left: 8px;
  }
  .head-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}
.tpl-preview {
  .tpl-block {
    margin-bottom: 18px;
  }
  .tpl-title {
    font-size: 12px;
    font-weight: 600;
    opacity: 0.7;
    margin-bottom: 6px;
  }
  .tpl-pre {
    margin: 0;
    padding: 10px 12px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
    font-size: 12.5px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-all;
    max-height: 160px;
    overflow: auto;
  }
  .tpl-frame {
    width: 100%;
    height: 280px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background: #fff;
  }
}
.roa-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 18px 28px;
}
.roa-field {
  min-width: 0;
  &.full {
    grid-column: 1 / -1;
  }
  .label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 13px;
    margin-bottom: 2px;
  }
  .desc {
    font-size: 12px;
    opacity: 0.65;
    margin-bottom: 6px;
  }
}
.roa-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.roa-savebar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 18px;
  border-radius: 8px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  box-shadow: var(--el-box-shadow-light);
  font-size: 13px;
  .spacer {
    flex: 1;
  }
}
</style>
