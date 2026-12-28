// 控制台页面内联 SVG 图标（描边风格，currentColor 自适应主题）
// 与独立页面 src/web/admin-client.ts 的图标保持同一套视觉语言

const ICONS: Record<string, string> = {
  // RSS 标识（广播波纹 + 圆点）
  rss: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.6" fill="currentColor" stroke="none"/>',
  // 猫头鹰品牌标识
  owl: '<path d="M4.5 4.5C4.5 4.5 7 3 12 3s7.5 1.5 7.5 1.5L21 8l-2.5-1v4.5c0 4-2.9 8.5-6.5 9.5-3.6-1-6.5-5.5-6.5-9.5V7L3 8l1.5-3.5z"/><circle cx="9.2" cy="10" r="1.4"/><circle cx="14.8" cy="10" r="1.4"/><path d="M12 13.5l-1 1.8h2l-1-1.8z"/>',
  home: '<path d="M3 9.5 10 3l7 6.5"/><path d="M5 9v8h10V9"/>',
  queue: '<path d="M4 6h16"/><path d="M4 12h10"/><path d="M4 18h13"/><path d="m17 16 2.5 2L17 20"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
  filter: '<path d="M4 5h16l-6.5 7.5V19l-3-2v-4.5L4 5z"/>',
  sparkles: '<path d="M12 4l1.7 4.3L18 10l-4.3 1.7L12 16l-1.7-4.3L6 10l4.3-1.7L12 4z"/><path d="M18.5 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/>',
  database: '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5V18.5c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8V5.5"/><path d="M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6L12 3z"/>',
  logs: '<path d="M5 4h14v16H5z"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  sliders: '<path d="M4 8h10M18 8h2M4 16h4M12 16h8"/><circle cx="16" cy="8" r="2"/><circle cx="10" cy="16" r="2"/>',
  send: '<path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4 18-7z"/>',
  eye: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v4h-4"/>',
  trash: '<path d="M4 6h16M9 6V4h6v2M6.5 6l1 14h9l1-14"/><path d="M10 10v6M14 10v6"/>',
  zap: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/>',
}

/** 生成内联 SVG 图标字符串 */
export function icon(name: string, size = 16): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`
}

/** 控制台页面导航：运行状态 + 设置分区的图标映射 */
export const NAV_ICONS: Record<string, string> = {
  overview: 'home',
  subs: 'rss',
  queue: 'queue',
  cache: 'archive',
  basic: 'gear',
  template: 'layout',
  net: 'globe',
  msg: 'filter',
  ai: 'sparkles',
  search: 'search',
  security: 'shield',
  logging: 'logs',
  debug: 'logs',
  tdl: 'video',
  admin: 'sliders',
}
