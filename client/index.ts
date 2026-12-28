import { Context, icons } from '@koishijs/client'
import App from './App.vue'
import RssIcon from './components/rss-icon.vue'

// RSS Owl 控制台页面入口：koishi-console build 构建到 ../dist，
// 服务端经 src/console/index.ts 的 addEntry 注册。

// 向控制台 k-icon 注册表注册 RSS 波纹图标，
// Koishi 侧边栏的活动入口（ctx.page 的 icon 字段）按注册名取用
icons.register('rss', RssIcon)

export default (ctx: Context) => {
  ctx.page({
    name: 'RSS Owl',
    path: '/rss-owl',
    desc: 'RSS 订阅管理面板',
    icon: 'rss',
    // 侧边栏活动过多时低 order 的入口会被收进溢出菜单（theme/activity/index.vue
    // 从低 order 起裁剪），设高 order 保证 RSS 波纹图标常驻侧边栏；
    // 用户仍可在控制台里拖拽调整顺序（写入用户设置持久化）
    order: 99,
    component: App,
  })
}
