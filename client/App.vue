<template>
  <k-layout class="rss-owl-admin">
    <template #header>
      <span class="roa-brand">
        <span class="roa-brand-icon" v-html="icon('rss', 22)" />
        RSS Owl 管理面板
      </span>
      <span v-if="version" class="version">v{{ version }}</span>
    </template>

    <div class="roa-shell">
      <nav class="roa-nav">
        <div class="roa-nav-title">运行状态</div>
        <button
          v-for="item in ops"
          :key="item.id"
          class="roa-nav-item"
          :class="{ active: active === item.id }"
          @click="active = item.id"
        >
          <span class="roa-nav-icon" v-html="icon(NAV_ICONS[item.id] || 'rss')" />
          {{ item.label }}
          <span v-if="item.id === 'queue' && queueBadge > 0" class="roa-badge">{{ queueBadge > 99 ? '99+' : queueBadge }}</span>
        </button>
        <div class="roa-nav-title">插件设置</div>
        <button
          v-for="section in sections"
          :key="section.id"
          class="roa-nav-item"
          :class="{ active: active === 'config:' + section.id }"
          @click="active = 'config:' + section.id"
        >
          <span class="roa-nav-icon" v-html="icon(NAV_ICONS[section.id] || 'sliders')" />
          {{ section.label }}
        </button>
      </nav>

      <main class="roa-content">
        <OverviewPanel v-if="active === 'overview'" @status="onStatus" />
        <SubsPanel v-else-if="active === 'subs'" />
        <QueuePanel v-else-if="active === 'queue'" @status="onStatus" />
        <CachePanel v-else-if="active === 'cache'" />
        <!-- 分区导航 id 加 config: 前缀，避免与运行面板（queue/cache）的 active id 冲突 -->
        <ConfigPanel v-else-if="active.startsWith('config:')" :key="active" :section-id="active.slice(7)" />
      </main>
    </div>
  </k-layout>
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { ADMIN_SECTIONS } from '../src/web/admin-meta'
import { api } from './api'
import { icon, NAV_ICONS } from './icons'
import type { AdminStatus } from '../src/web/admin-meta'
import OverviewPanel from './components/OverviewPanel.vue'
import SubsPanel from './components/SubsPanel.vue'
import QueuePanel from './components/QueuePanel.vue'
import CachePanel from './components/CachePanel.vue'
import ConfigPanel from './components/ConfigPanel.vue'

const ops = [
  { id: 'overview', label: '概览' },
  { id: 'subs', label: '订阅管理' },
  { id: 'queue', label: '发送队列' },
  { id: 'cache', label: '消息缓存' },
]

const sections = ADMIN_SECTIONS
const active = ref('overview')
const version = ref('')
const queueBadge = ref(0)

function onStatus(status: AdminStatus | null) {
  if (!status) return
  version.value = status.version
  queueBadge.value = (status.queue?.pending || 0) + (status.queue?.retry || 0)
}

// 初始加载版本与队列徽标
api.status().then((data) => onStatus(data)).catch(() => {})
</script>

<style lang="scss">
.rss-owl-admin {
  .roa-brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .roa-brand-icon {
    display: inline-flex;
    color: var(--el-color-primary);
  }
  .roa-nav-item .roa-nav-icon {
    display: inline-flex;
    flex: none;
    opacity: 0.75;
  }
  .roa-nav-item.active .roa-nav-icon {
    opacity: 1;
  }
  .roa-shell {
    display: flex;
    gap: 20px;
    align-items: flex-start;
    min-height: 60vh;
  }
  .roa-nav {
    flex: none;
    width: 170px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .roa-nav-title {
    font-size: 12px;
    font-weight: 600;
    opacity: 0.6;
    letter-spacing: 1px;
    padding: 14px 10px 6px;
  }
  .roa-nav-item {
    position: relative;
    border: 0;
    background: none;
    text-align: left;
    font: inherit;
    font-size: 13.5px;
    padding: 7px 12px;
    border-radius: 6px;
    cursor: pointer;
    color: inherit;
    opacity: 0.8;
    display: flex;
    align-items: center;
    gap: 8px;
    &:hover {
      background: var(--el-fill-color-light);
      opacity: 1;
    }
    &.active {
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
      font-weight: 600;
      opacity: 1;
    }
  }
  .roa-badge {
    margin-left: auto;
    font-size: 11px;
    font-weight: 600;
    background: var(--el-color-danger-light-8);
    color: var(--el-color-danger);
    padding: 1px 7px;
    border-radius: 99px;
  }
  .roa-content {
    flex: 1;
    min-width: 0;
  }
  .version {
    font-size: 12px;
    opacity: 0.6;
    margin-left: 8px;
  }
}
</style>
