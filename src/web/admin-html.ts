import { ADMIN_CSS } from './admin-css'
import { ADMIN_CLIENT_JS } from './admin-client'
import type { AdminBoot } from './admin-types'

// 管理页面 HTML 骨架：把样式、脚本与启动数据（BOOT）拼成完整页面。
// BOOT 经 JSON 序列化内嵌，其中的 < 转义为 \u003c 防止提前闭合 script 标签。

function serializeBoot(boot: AdminBoot): string {
  return JSON.stringify(boot).replace(/</g, '\\u003c')
}

/**
 * 渲染完整的管理页面 HTML
 */
export function renderAdminPage(boot: AdminBoot): string {
  return '<!DOCTYPE html>\n'
    + '<html lang="zh-CN">\n<head>\n'
    + '<meta charset="utf-8">\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    + '<meta name="robots" content="noindex, nofollow">\n'
    + '<title>RSS Owl 管理面板</title>\n'
    + '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\'%3E%3Ctext y=\'19\' font-size=\'19\'%3E%F0%9F%A6%89%3C/text%3E%3C/svg%3E">\n'
    + '<style>' + ADMIN_CSS + '</style>\n'
    + '</head>\n<body>\n'
    + '<div id="app">\n'
    + '<aside>\n'
    + '<div class="brand">'
    + '<svg class="logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + '<path d="M4.5 4.5C4.5 4.5 7 3 12 3s7.5 1.5 7.5 1.5L21 8l-2.5-1v4.5c0 4-2.9 8.5-6.5 9.5-3.6-1-6.5-5.5-6.5-9.5V7L3 8l1.5-3.5z"/><circle cx="9.2" cy="10" r="1.4"/><circle cx="14.8" cy="10" r="1.4"/><path d="M12 13.5l-1 1.8h2l-1-1.8z"/>' + '</svg>'
    + '<div><div class="name">RSS Owl</div><div class="sub">管理面板</div></div>'
    + '</div>\n'
    + '<nav id="nav"></nav>\n'
    + '<div class="side-foot"><div>管理页面地址</div><div class="mono">/rss-owl/admin</div></div>\n'
    + '</aside>\n'
    + '<main>\n'
    + '<header class="topbar"><div><h1 id="top-title">概览</h1><p class="desc" id="top-desc"></p></div>'
    + '<div class="top-state" id="top-state"></div></header>\n'
    + '<div id="view"></div>\n'
    + '</main>\n'
    + '</div>\n'
    + '<div class="savebar" id="savebar">'
    + '<span class="msg" id="savebar-msg"></span><span class="spacer"></span>'
    + '<button class="btn btn-ghost" id="savebar-discard">' + '放弃更改</button>'
    + '<button class="btn btn-primary" id="savebar-save">' + '保存更改</button>'
    + '</div>\n'
    + '<div id="toasts"></div>\n'
    + '<script>window.__BOOT__ = ' + serializeBoot(boot) + ';</script>\n'
    + '<script>' + ADMIN_CLIENT_JS + '</script>\n'
    + '</body>\n</html>'
}
