<template>
  <el-dialog
    :model-value="visible"
    :title="mode === 'create' ? '添加订阅' : '修改订阅'"
    width="560px"
    destroy-on-close
    @update:model-value="emit('update:visible', $event)"
    @open="open"
  >
    <div v-loading="loading">
      <el-form label-width="92px" label-position="left">
        <el-form-item label="推送目标" required>
          <div class="target-row">
            <el-select
              v-model="form.target"
              filterable
              allow-create
              default-first-option
              :loading="guildsLoading"
              placeholder="实时拉取群聊列表，或手动输入 platform:guildId"
              style="flex: 1; min-width: 0"
            >
              <el-option
                v-for="g in guilds"
                :key="g.platform + ':' + g.id"
                :value="g.platform + ':' + g.id"
                :label="g.name && g.name !== g.id ? `${g.name}（${g.platform}:${g.id}）` : `${g.platform}:${g.id}`"
              />
            </el-select>
            <el-button :loading="guildsLoading" @click="loadGuilds" title="重新拉取群列表">
              <el-icon><Refresh /></el-icon>
            </el-button>
          </div>
          <div class="hint">{{ guildsHint }}</div>
        </el-form-item>

        <el-form-item label="订阅地址" required>
          <el-input v-model="form.url" placeholder="RSS/Atom 链接，或 RSSHub 路由（如 bilibili:user:2267571）" />
          <div v-if="mode === 'create'" class="hint">创建时会拉取一次校验订阅源可用性</div>
        </el-form-item>

        <el-form-item v-if="mode === 'create'" label="类型">
          <el-radio-group v-model="form.type">
            <el-radio-button value="rss">RSS 订阅</el-radio-button>
            <el-radio-button value="html">网页监控</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item v-if="form.type === 'html'" label="选择器">
          <el-input v-model="form.selector" placeholder="CSS 选择器，如 .article-title" />
          <div class="hint">{{ mode === 'edit' ? '清空后提交表示清除选择器' : '网页监控按选择器提取内容' }}</div>
        </el-form-item>

        <el-form-item label="标题">
          <el-input v-model="form.title" :placeholder="mode === 'create' ? '留空则自动取订阅源标题' : ''" />
        </el-form-item>

        <el-form-item label="模板">
          <el-select v-model="form.template" clearable placeholder="默认（跟随全局配置）" style="width: 100%">
            <el-option v-for="t in templateList" :key="t" :value="t" :label="t" />
          </el-select>
        </el-form-item>

        <el-form-item v-if="mode === 'create'" label="推送最新">
          <el-switch v-model="form.firstLoad" />
          <span class="hint" style="margin-left: 10px">创建后立即推送最新一条内容</span>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="emit('update:visible', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">
        {{ mode === 'create' ? '创建订阅' : '保存修改' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from 'vue'
import { message } from '@koishijs/client'
import { Refresh } from '@element-plus/icons-vue'
import { api } from '../api'
import { templateList } from '../../src/web/admin-meta'
import type { AdminGuild } from '../../src/web/admin-meta'

const props = defineProps<{
  visible: boolean
  mode: 'create' | 'edit'
  editId?: number
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  saved: []
}>()

const loading = ref(false)
const submitting = ref(false)

// 群聊列表实时拉取（失败降级为手动输入）
const guilds = ref<AdminGuild[]>([])
const guildsLoading = ref(false)
const guildsFailed = ref(false)

const guildsHint = computed(() => {
  if (guildsLoading.value) return '正在拉取群聊列表…'
  if (guildsFailed.value) return '群列表拉取失败，可手动输入 platform:guildId'
  if (guilds.value.length) return `已拉取 ${guilds.value.length} 个群聊，可搜索选择或手动输入`
  return '消息将推送到该平台群组'
})

async function loadGuilds() {
  guildsLoading.value = true
  guildsFailed.value = false
  try {
    const res = await api.guilds()
    guilds.value = res.guilds || []
    if (res.failedBots?.length) {
      guildsFailed.value = guilds.value.length === 0
    }
  } catch {
    guilds.value = []
    guildsFailed.value = true
  } finally {
    guildsLoading.value = false
  }
}

const form = reactive({
  target: '',
  url: '',
  type: 'rss',
  selector: '',
  title: '',
  template: '',
  firstLoad: false,
})

async function open() {
  Object.assign(form, {
    target: '', url: '', type: 'rss', selector: '', title: '', template: '', firstLoad: false,
  })
  loadGuilds()
  if (props.mode === 'edit' && props.editId) {
    loading.value = true
    try {
      const detail = await api.subscription(props.editId)
      if (detail) {
        form.target = detail.platform + ':' + detail.guildId
        form.url = detail.url
        form.type = detail.type || 'rss'
        form.selector = detail.selector || ''
        form.title = detail.title || ''
        form.template = detail.template || ''
      }
    } catch (err: any) {
      message.error(err?.message || '加载订阅详情失败')
    } finally {
      loading.value = false
    }
  }
}

async function submit() {
  if (!form.target.trim()) { message.warning('请填写推送目标'); return }
  if (!form.url.trim()) { message.warning('请填写订阅地址'); return }
  submitting.value = true
  try {
    if (props.mode === 'create') {
      const res = await api.createSubscription({
        target: form.target.trim(),
        url: form.url.trim(),
        type: form.type,
        selector: form.type === 'html' ? form.selector.trim() : undefined,
        title: form.title.trim() || undefined,
        template: form.template || undefined,
        firstLoad: form.firstLoad,
      })
      message.success(`订阅创建成功：「${res.title}」 → ${res.target}${res.pushed ? '（已推送最新一条）' : ''}`)
    } else {
      // 编辑模式：提交全部字段，服务端与现值比较后只记录真实变更
      // （template/selector 传空串表示清除，回退跟随全局）
      const res = await api.updateSubscription({
        id: props.editId,
        target: form.target.trim(),
        url: form.url.trim(),
        title: form.title.trim(),
        template: form.template,
        selector: form.type === 'html' ? form.selector.trim() : undefined,
      })
      message.success(`订阅已修改：${(res.changes || []).join('，') || '无变更'}`)
    }
    emit('update:visible', false)
    emit('saved')
  } catch (err: any) {
    // 无实际变更时服务端抛「没有需要修改的字段」：按提示处理并关闭对话框
    if (props.mode === 'edit' && /没有需要修改的字段/.test(err?.message || '')) {
      message.info('未检测到修改')
      emit('update:visible', false)
      return
    }
    message.error(err?.message || '操作失败')
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.target-row {
  display: flex;
  gap: 8px;
  width: 100%;
  align-items: center;
}
.hint {
  font-size: 12px;
  opacity: 0.65;
  line-height: 1.4;
  margin-top: 3px;
}
</style>
