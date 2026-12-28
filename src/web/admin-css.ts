// 管理页面样式（纸墨 + 琥珀 的暖色编辑风）。
// 注意：本文件内容会被拼进 <style> 标签，禁止出现反引号与 "${"。

export const ADMIN_CSS = `
:root {
  --bg: #f4f1e9;
  --panel: #fffdf8;
  --panel-2: #faf7ef;
  --ink: #2a251b;
  --ink-2: #55503f;
  --muted: #8d8571;
  --line: #e2dccd;
  --line-2: #d3ccb9;
  --accent: #b8620f;
  --accent-hover: #a1540b;
  --accent-soft: #f6e7d2;
  --accent-ink: #fffaf3;
  --ok: #33734a;
  --ok-soft: #e2efe3;
  --warn: #9a7414;
  --warn-soft: #f4ecd4;
  --err: #b04036;
  --err-soft: #f4dfdc;
  --shadow: 0 1px 2px rgba(58, 48, 26, 0.05), 0 6px 24px -12px rgba(58, 48, 26, 0.18);
  --radius: 10px;
  --serif: Georgia, "Times New Roman", "Noto Serif SC", "Source Han Serif SC", "SimSun", serif;
  --sans: -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif;
  --mono: "Cascadia Mono", Consolas, "JetBrains Mono", monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #16130e;
    --panel: #201c15;
    --panel-2: #262117;
    --ink: #ece5d5;
    --ink-2: #c8c0ac;
    --muted: #958c78;
    --line: #363024;
    --line-2: #453d2e;
    --accent: #e0913a;
    --accent-hover: #eba052;
    --accent-soft: #38290f;
    --accent-ink: #1d1508;
    --ok: #6fb283;
    --ok-soft: #1d2b1f;
    --warn: #d3a737;
    --warn-soft: #302813;
    --err: #d47a70;
    --err-soft: #351d19;
    --shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 28px -14px rgba(0, 0, 0, 0.5);
  }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.55;
}
::selection { background: var(--accent-soft); }
#app { min-height: 100vh; }

/* ---------- 侧栏 ---------- */
aside {
  position: fixed; z-index: 10; top: 0; bottom: 0; left: 0;
  width: 236px;
  border-right: 1px solid var(--line);
  background: var(--bg);
  display: flex; flex-direction: column;
  overflow-y: auto;
  scrollbar-width: thin;
}
.brand { padding: 22px 20px 16px; display: flex; align-items: center; gap: 10px; }
.brand .logo { width: 34px; height: 34px; flex: none; color: var(--accent); }
.brand .name { font-family: var(--serif); font-size: 19px; font-weight: 700; letter-spacing: 0.2px; }
.brand .sub { font-size: 11px; color: var(--muted); letter-spacing: 2.5px; }
nav { padding: 4px 12px 28px; flex: 1; }
.nav-group { margin-top: 18px; }
.nav-group:first-child { margin-top: 4px; }
.nav-title {
  font-size: 11px; color: var(--muted); letter-spacing: 1.5px;
  padding: 0 10px 6px; font-weight: 600;
}
.nav-item {
  display: flex; align-items: center; gap: 10px;
  width: 100%; border: 0; background: none; cursor: pointer;
  padding: 7px 10px; border-radius: 8px;
  color: var(--ink-2); font: inherit; text-align: left;
  transition: background 0.15s ease-out, color 0.15s ease-out;
}
.nav-item svg { width: 16px; height: 16px; flex: none; opacity: 0.75; }
.nav-item:hover { background: var(--panel-2); color: var(--ink); }
.nav-item.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.nav-item.active svg { opacity: 1; }
.nav-item .badge {
  margin-left: auto; font-size: 11px; font-weight: 600;
  background: var(--err-soft); color: var(--err);
  padding: 1px 7px; border-radius: 99px;
}
.side-foot { padding: 14px 20px 18px; border-top: 1px solid var(--line); font-size: 12px; color: var(--muted); }
.side-foot .mono { font-family: var(--mono); font-size: 11px; word-break: break-all; }

/* ---------- 主区 ---------- */
main { margin-left: 236px; min-width: 0; }
.topbar {
  padding: 30px 40px 0;
  display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
}
.topbar h1 {
  margin: 0; font-family: var(--serif); font-weight: 700;
  font-size: clamp(22px, 3vw, 28px); letter-spacing: 0.3px;
}
.topbar .desc { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
.top-state { display: flex; align-items: center; gap: 8px; padding-bottom: 4px; flex: none; }
#view { padding: 22px 40px 140px; max-width: 1120px; }

/* ---------- 通用控件 ---------- */
.card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
.section-block { margin-bottom: 26px; }
.section-head {
  padding: 16px 22px 12px;
  display: flex; align-items: baseline; gap: 10px;
  border-bottom: 1px solid var(--line);
}
.section-head h2 { margin: 0; font-size: 15px; font-weight: 700; }
.section-head .hint { font-size: 12px; color: var(--muted); }
.section-body { padding: 20px 22px 22px; }

.field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 16px 30px;
}
.field { min-width: 0; }
.field.full { grid-column: 1 / -1; }
.field-label { display: flex; align-items: center; gap: 8px; margin-bottom: 3px; }
.field-label label { font-weight: 600; font-size: 13px; }
.reload-badge {
  font-size: 10px; font-weight: 600; letter-spacing: 0.5px;
  color: var(--warn); background: var(--warn-soft);
  padding: 1px 7px; border-radius: 99px; white-space: nowrap;
}
.field-desc { font-size: 12px; color: var(--muted); margin-bottom: 7px; }
input[type="text"], input[type="number"], input[type="password"], select, textarea {
  width: 100%;
  background: var(--panel-2);
  color: var(--ink);
  border: 1px solid var(--line-2);
  border-radius: 8px;
  padding: 7px 11px;
  font: inherit;
  transition: border-color 0.15s ease-out, box-shadow 0.15s ease-out;
}
textarea { resize: vertical; min-height: 88px; font-family: var(--mono); font-size: 12.5px; line-height: 1.6; }
input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
select { appearance: none; background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%); background-position: calc(100% - 16px) 55%, calc(100% - 11px) 55%; background-size: 5px 5px; background-repeat: no-repeat; padding-right: 30px; }

/* 开关 */
.switch { position: relative; display: inline-flex; }
.switch input { position: absolute; opacity: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
.switch .track {
  width: 38px; height: 22px; border-radius: 99px;
  background: var(--line-2); transition: background 0.18s ease-out;
  position: relative; flex: none;
}
.switch .track::after {
  content: ""; position: absolute; top: 3px; left: 3px;
  width: 16px; height: 16px; border-radius: 50%;
  background: var(--panel); box-shadow: 0 1px 2px rgba(0,0,0,0.25);
  transition: transform 0.18s cubic-bezier(0.25, 1, 0.5, 1);
}
.switch input:checked + .track { background: var(--accent); }
.switch input:checked + .track::after { transform: translateX(16px); }
.switch input:focus-visible + .track { box-shadow: 0 0 0 3px var(--accent-soft); }

/* 列表编辑器 */
.list-editor .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 7px; }
.list-editor .chips:empty { margin-bottom: 0; }
.chip {
  display: inline-flex; align-items: center; gap: 6px;
  background: var(--accent-soft); color: var(--accent);
  border-radius: 99px; padding: 3px 10px; font-size: 12.5px; font-weight: 600;
  font-family: var(--mono); max-width: 100%;
}
.chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chip button {
  border: 0; background: none; cursor: pointer; padding: 0;
  color: inherit; font-size: 13px; line-height: 1; opacity: 0.7;
}
.chip button:hover { opacity: 1; }
.list-editor .row { display: flex; gap: 8px; }

/* 按钮 */
.btn {
  display: inline-flex; align-items: center; gap: 7px;
  border-radius: 8px; border: 1px solid transparent;
  padding: 7px 15px; font: inherit; font-weight: 600; font-size: 13px;
  cursor: pointer; transition: background 0.15s ease-out, border-color 0.15s ease-out, color 0.15s ease-out;
  white-space: nowrap;
}
.btn svg { width: 14px; height: 14px; }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary { background: var(--accent); color: var(--accent-ink); }
.btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
.btn-ghost { background: transparent; color: var(--ink-2); border-color: var(--line-2); }
.btn-ghost:hover:not(:disabled) { color: var(--ink); border-color: var(--muted); }
.btn-danger { background: transparent; color: var(--err); border-color: var(--line-2); }
.btn-danger:hover:not(:disabled) { background: var(--err-soft); border-color: var(--err); }
.btn-sm { padding: 4px 11px; font-size: 12px; border-radius: 7px; }

/* 保存条 */
.savebar {
  position: fixed; z-index: 20;
  left: 236px; right: 0; bottom: 0;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  backdrop-filter: blur(8px);
  border-top: 1px solid var(--line);
  padding: 12px 40px;
  display: flex; align-items: center; gap: 12px;
  transform: translateY(100%);
  transition: transform 0.25s cubic-bezier(0.25, 1, 0.5, 1);
}
.savebar.show { transform: translateY(0); }
.savebar .msg { color: var(--ink-2); font-size: 13px; }
.savebar .spacer { flex: 1; }

/* ---------- 概览 ---------- */
.stat-strip { display: flex; flex-wrap: wrap; }
.stat {
  flex: 1 1 150px; padding: 18px 22px 16px;
  border-right: 1px solid var(--line);
}
.stat:last-child { border-right: 0; }
.stat .num { font-family: var(--serif); font-size: 34px; font-weight: 700; line-height: 1.1; }
.stat .num.err { color: var(--err); }
.stat .num.warn { color: var(--warn); }
.stat .lab { font-size: 12px; color: var(--muted); margin-top: 3px; }
.chips-row { display: flex; flex-wrap: wrap; gap: 8px; }
.svc {
  display: inline-flex; align-items: center; gap: 7px;
  font-size: 12.5px; font-weight: 600;
  border: 1px solid var(--line); border-radius: 99px;
  padding: 4px 12px; color: var(--ink-2);
}
.dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.dot.ok { background: var(--ok); }
.dot.off { background: var(--line-2); }
.dot.warn { background: var(--warn); }
.dot.err { background: var(--err); }
.op-list { display: flex; flex-direction: column; }
.op-row {
  display: flex; align-items: center; gap: 14px;
  padding: 12px 22px; border-top: 1px solid var(--line);
}
.op-row:first-child { border-top: 0; }
.op-row .info { flex: 1; min-width: 0; }
.op-row .t { font-weight: 600; font-size: 13.5px; }
.op-row .d { font-size: 12px; color: var(--muted); margin-top: 1px; }

/* ---------- 表格 ---------- */
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th {
  text-align: left; font-size: 11px; letter-spacing: 1px; color: var(--muted);
  padding: 10px 14px; border-bottom: 1px solid var(--line);
  white-space: nowrap; font-weight: 600;
}
td { padding: 10px 14px; border-bottom: 1px solid var(--line); vertical-align: top; }
tbody tr { transition: background 0.12s ease-out; }
tbody tr:hover { background: var(--panel-2); }
tbody tr:last-child td { border-bottom: 0; }
.mono { font-family: var(--mono); font-size: 12px; }
.cell-main { font-weight: 600; }
.cell-sub { font-size: 12px; color: var(--muted); max-width: 340px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tag {
  display: inline-block; font-size: 11px; font-weight: 600;
  border-radius: 6px; padding: 1px 7px;
  background: var(--panel-2); border: 1px solid var(--line); color: var(--ink-2);
}
.tag.st-pending { color: var(--warn); background: var(--warn-soft); border-color: transparent; }
.tag.st-retry { color: var(--warn); background: var(--warn-soft); border-color: transparent; }
.tag.st-failed { color: var(--err); background: var(--err-soft); border-color: transparent; }
.tag.st-success { color: var(--ok); background: var(--ok-soft); border-color: transparent; }
.fail-reason { font-size: 12px; color: var(--err); max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 工具条 */
.toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
.toolbar .grow { flex: 1; }
.toolbar input[type="text"] { max-width: 260px; }
.seg { display: inline-flex; border: 1px solid var(--line-2); border-radius: 8px; overflow: hidden; }
.seg button {
  border: 0; background: none; font: inherit; font-size: 12.5px;
  padding: 5px 13px; cursor: pointer; color: var(--ink-2);
  border-right: 1px solid var(--line-2);
}
.seg button:last-child { border-right: 0; }
.seg button.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }

/* 空状态 */
.empty { padding: 34px 22px; text-align: center; color: var(--muted); font-size: 13px; }
.empty b { display: block; color: var(--ink-2); font-size: 14px; margin-bottom: 4px; }

/* 令牌遮罩 */
.token-gate {
  position: fixed; inset: 0; z-index: 100;
  background: var(--bg);
  display: flex; align-items: center; justify-content: center;
}
.token-gate .box { width: min(380px, 90vw); padding: 34px 32px; text-align: left; }
.token-gate h2 { font-family: var(--serif); margin: 12px 0 4px; }
.token-gate p { color: var(--muted); font-size: 13px; margin: 0 0 16px; }
.token-gate .row { display: flex; gap: 8px; }
.token-gate .err-text { color: var(--err); font-size: 12.5px; margin-top: 10px; min-height: 18px; }
.brand.gate { padding: 0; }

/* Toast */
#toasts { position: fixed; right: 20px; bottom: 20px; z-index: 200; display: flex; flex-direction: column; gap: 8px; }
.toast {
  background: var(--panel); color: var(--ink);
  border: 1px solid var(--line); border-left: 3px solid var(--accent);
  border-radius: 8px; box-shadow: var(--shadow);
  padding: 10px 16px; font-size: 13px; max-width: 360px;
  animation: toast-in 0.3s cubic-bezier(0.25, 1, 0.5, 1);
}
.toast.err { border-left-color: var(--err); }
.toast.ok { border-left-color: var(--ok); }
.toast.out { opacity: 0; transform: translateY(6px); transition: opacity 0.25s ease-out, transform 0.25s ease-out; }
@keyframes toast-in { from { opacity: 0; transform: translateY(10px); } }

/* 视图切换 */
.view-anim { animation: view-in 0.28s cubic-bezier(0.25, 1, 0.5, 1); }
@keyframes view-in { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) {
  * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}

/* ---------- 响应式 ---------- */
@media (max-width: 960px) {
  aside {
    position: static; width: auto;
    border-right: 0; border-bottom: 1px solid var(--line);
    flex-direction: row; align-items: center; gap: 4px;
    overflow-x: auto;
  }
  .brand { padding: 12px 16px; }
  .brand .sub { display: none; }
  nav { display: flex; padding: 8px 12px; align-items: center; }
  .nav-group { margin: 0; display: flex; align-items: center; }
  .nav-title { display: none; }
  .nav-item { white-space: nowrap; padding: 6px 10px; }
  .side-foot { display: none; }
  main { margin-left: 0; }
  .topbar { padding: 22px 20px 0; flex-wrap: wrap; }
  #view { padding: 18px 20px 140px; }
  .field-grid { grid-template-columns: 1fr; }
  .savebar { left: 0; padding: 12px 20px; }
  .stat { flex-basis: 46%; border-bottom: 1px solid var(--line); }
}
` 
