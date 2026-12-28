// 管理页面客户端脚本（原生 JS，无外部依赖）。
// 注意：本文件会被拼进 <script> 标签，禁止出现反引号与 "${"，字符串一律用单引号拼接。

export const ADMIN_CLIENT_JS = `
;(function () {
  'use strict'

  var BOOT = window.__BOOT__ || {}
  var SECTIONS = BOOT.sections || []
  var TOKEN_KEY = 'rss-owl-admin-token'

  // ------------------------------------------------------------------
  // 基础工具
  // ------------------------------------------------------------------

  function $(sel, root) { return (root || document).querySelector(sel) }

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }

  function el(tag, attrs, html) {
    var node = document.createElement(tag)
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key]
        if (key === 'class') node.className = value
        else if (key === 'text') node.textContent = value
        else if (key === 'html') node.innerHTML = value
        else if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), value)
        else if (value != null) node.setAttribute(key, value)
      })
    }
    if (html != null) node.innerHTML = html
    return node
  }

  function fmtTime(value) {
    if (!value) return '-'
    var date = new Date(value)
    if (isNaN(date.getTime())) return '-'
    function pad(n) { return n < 10 ? '0' + n : '' + n }
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || '' } catch (e) { return '' } }
  function setToken(token) { try { localStorage.setItem(TOKEN_KEY, token) } catch (e) { /* ignore */ } }

  function toast(message, type) {
    var box = $('#toasts')
    var item = el('div', { class: 'toast ' + (type || ''), text: message })
    box.appendChild(item)
    setTimeout(function () {
      item.classList.add('out')
      setTimeout(function () { item.remove() }, 300)
    }, 2600)
  }

  // ------------------------------------------------------------------
  // 图标（内联 SVG，描边风格）
  // ------------------------------------------------------------------

  var ICONS = {
    home: '<path d="M3 9.5 10 3l7 6.5"/><path d="M5 9v8h10V9"/>',
    rss: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.6"/>',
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
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v4h-4"/>',
    save: '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 1 1 0 12h-3"/>',
    trash: '<path d="M4 6h16M9 6V4h6v2M6.5 6l1 14h9l1-14"/><path d="M10 10v6M14 10v6"/>',
    send: '<path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4 18-7z"/>',
    eye: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    owl: '<path d="M4.5 4.5C4.5 4.5 7 3 12 3s7.5 1.5 7.5 1.5L21 8l-2.5-1v4.5c0 4-2.9 8.5-6.5 9.5-3.6-1-6.5-5.5-6.5-9.5V7L3 8l1.5-3.5z"/><circle cx="9.2" cy="10" r="1.4"/><circle cx="14.8" cy="10" r="1.4"/><path d="M12 13.5l-1 1.8h2l-1-1.8z"/>'
  }

  function icon(name, size) {
    var s = size || 16
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" ' +
      'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || '') + '</svg>'
  }

  // ------------------------------------------------------------------
  // API
  // ------------------------------------------------------------------

  // API 基址：页面位于 /rss-owl/admin（无尾斜杠），直接用相对路径
  // 'api/x' 会被浏览器解析成 /rss-owl/api/x。这里以页面路径为基址拼接。
  var API_BASE = location.pathname.replace(/\\/*$/, '') + '/'

  function api(method, path, body) {
    var headers = {}
    var token = getToken()
    if (token) headers['x-admin-token'] = token
    var init = { method: method, headers: headers }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    return fetch(API_BASE + path, init).then(function (res) {
      if (res.status === 401) {
        showTokenGate('令牌无效或已变更，请重新输入')
        throw new Error('unauthorized')
      }
      return res.json().catch(function () { return {} })
    }).then(function (data) {
      if (data && data.success === false) throw new Error(data.error || '请求失败')
      return data
    })
  }

  // ------------------------------------------------------------------
  // 令牌校验遮罩
  // ------------------------------------------------------------------

  var gateKey = 0

  function showTokenGate(message) {
    var existing = $('#token-gate')
    if (existing) existing.remove()
    gateKey++
    var box = el('div', { class: 'token-gate', id: 'token-gate' })
    var card = el('div', { class: 'box card' })
    card.appendChild(el('div', { class: 'brand gate', html: icon('owl', 36) }))
    card.appendChild(el('h2', { text: 'RSS Owl 管理面板' }))
    card.appendChild(el('p', { text: message || '此页面已启用访问令牌，请输入令牌继续' }))
    var row = el('div', { class: 'row' })
    var input = el('input', { type: 'password', placeholder: '访问令牌', autocomplete: 'current-password' })
    var btn = el('button', { class: 'btn btn-primary', text: '进入' })
    row.appendChild(input)
    row.appendChild(btn)
    card.appendChild(row)
    var errText = el('div', { class: 'err-text', text: '' })
    card.appendChild(errText)
    box.appendChild(card)
    document.body.appendChild(box)

    function attempt() {
      var value = input.value.trim()
      if (!value) { errText.textContent = '请输入令牌'; return }
      btn.disabled = true
      var headers = { 'x-admin-token': value }
      fetch(location.pathname.replace(/\\/*$/, '') + '/api/status', { headers: headers })
        .then(function (res) { return res.status })
        .then(function (status) {
          btn.disabled = false
          if (status === 401) {
            errText.textContent = '令牌不正确，请重试'
            return
          }
          setToken(value)
          box.remove()
          route()
        })
        .catch(function () {
          btn.disabled = false
          errText.textContent = '网络错误，请重试'
        })
    }
    btn.addEventListener('click', attempt)
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') attempt()
    })
    input.focus()
  }

  // ------------------------------------------------------------------
  // 侧栏与路由
  // ------------------------------------------------------------------

  var OPS = [
    { id: 'dashboard', label: '概览', icon: 'home', group: '运行状态' },
    { id: 'subs', label: '订阅管理', icon: 'rss', group: '运行状态' },
    { id: 'queue', label: '发送队列', icon: 'queue', group: '运行状态' },
    { id: 'cache', label: '消息缓存', icon: 'archive', group: '运行状态' }
  ]

  var currentRoute = 'dashboard'
  var queueBadge = 0

  function buildNav() {
    var nav = $('#nav')
    nav.innerHTML = ''
    var groups = {}
    OPS.forEach(function (op) {
      (groups[op.group] = groups[op.group] || []).push(op)
    })
    SECTIONS.forEach(function (section) {
      (groups['插件设置'] = groups['插件设置'] || []).push({
        id: 'section-' + section.id, label: section.label, icon: section.icon
      })
    })
    Object.keys(groups).forEach(function (groupName) {
      var groupEl = el('div', { class: 'nav-group' })
      groupEl.appendChild(el('div', { class: 'nav-title', text: groupName }))
      groups[groupName].forEach(function (item) {
        var btn = el('button', {
          class: 'nav-item', 'data-route': item.id,
          html: icon(item.icon) + '<span>' + esc(item.label) + '</span>'
        })
        if (item.id === 'queue') {
          var badge = el('span', { class: 'badge', text: '', style: 'display:none' })
          badge.id = 'queue-badge'
          btn.appendChild(badge)
        }
        btn.addEventListener('click', function () {
          location.hash = '#/' + item.id
        })
        groupEl.appendChild(btn)
      })
      nav.appendChild(groupEl)
    })
  }

  function setQueueBadge(count) {
    queueBadge = count
    var badge = $('#queue-badge')
    if (!badge) return
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count)
      badge.style.display = ''
    } else {
      badge.style.display = 'none'
    }
  }

  function setActiveNav() {
    document.querySelectorAll('.nav-item').forEach(function (node) {
      node.classList.toggle('active', node.getAttribute('data-route') === currentRoute)
    })
  }

  function route() {
    var hash = location.hash.replace(/^#\\/?/, '')
    currentRoute = hash || 'dashboard'
    if (currentRoute.indexOf('section-') === 0) {
      var sectionId = currentRoute.slice(8)
      var section = SECTIONS.filter(function (s) { return s.id === sectionId })[0]
      if (section) { renderSectionPage(section); setActiveNav(); return }
      currentRoute = 'dashboard'
    }
    if (currentRoute === 'subs') renderSubsPage()
    else if (currentRoute === 'queue') renderQueuePage()
    else if (currentRoute === 'cache') renderCachePage()
    else { currentRoute = 'dashboard'; renderDashboardPage() }
    setActiveNav()
  }

  function setTopbar(title, desc) {
    $('#top-title').textContent = title
    $('#top-desc').textContent = desc || ''
  }

  function viewRoot() {
    var view = $('#view')
    view.innerHTML = ''
    return view
  }

  // ------------------------------------------------------------------
  // 概览
  // ------------------------------------------------------------------

  function statCell(num, label, cls) {
    return el('div', { class: 'stat', html:
      '<div class="num ' + (cls || '') + '">' + esc(num) + '</div>' +
      '<div class="lab">' + esc(label) + '</div>'
    })
  }

  function svcChip(label, on, warnState) {
    var dotCls = warnState ? 'warn' : (on ? 'ok' : 'off')
    return el('span', { class: 'svc', html:
      '<span class="dot ' + dotCls + '"></span>' + esc(label)
    })
  }

  function renderDashboardPage() {
    setTopbar('概览', '插件运行状态与快捷操作')
    var view = viewRoot()
    view.classList.add('view-anim')
    var status = null

    function render(data) {
      status = data
      view.innerHTML = ''
      var queue = data.queue || {}
      var total = (queue.pending || 0) + (queue.retry || 0) + (queue.failed || 0) + (queue.success || 0)

      var strip = el('div', { class: 'card section-block' })
      var stripInner = el('div', { class: 'stat-strip' })
      stripInner.appendChild(statCell(data.subscriptions || 0, '订阅总数'))
      stripInner.appendChild(statCell(queue.pending || 0, '待发送'))
      stripInner.appendChild(statCell(queue.retry || 0, '等待重试', (queue.retry || 0) > 0 ? 'warn' : ''))
      stripInner.appendChild(statCell(queue.failed || 0, '发送失败', (queue.failed || 0) > 0 ? 'err' : ''))
      stripInner.appendChild(statCell(data.cacheCount != null ? data.cacheCount : '-', '缓存消息'))
      stripInner.appendChild(statCell(total, '队列任务总计'))
      strip.appendChild(stripInner)
      view.appendChild(strip)

      var svc = el('div', { class: 'card section-block' })
      var svcHead = el('div', { class: 'section-head' })
      svcHead.appendChild(el('h2', { text: '服务与功能' }))
      svcHead.appendChild(el('span', { class: 'hint', text: '版本 ' + data.version }))
      var svcBody = el('div', { class: 'section-body' })
      var chipsRow = el('div', { class: 'chips-row' })
      var services = data.services || {}
      chipsRow.appendChild(svcChip('Puppeteer', services.puppeteer))
      chipsRow.appendChild(svcChip('Assets', services.assets))
      chipsRow.appendChild(svcChip('FFmpeg', services.ffmpeg))
      chipsRow.appendChild(svcChip('Censor', services.censor))
      chipsRow.appendChild(svcChip('AI 摘要', services.ai))
      chipsRow.appendChild(svcChip('联网搜索', services.search))
      chipsRow.appendChild(svcChip('TDL 兜底', services.tdl))
      chipsRow.appendChild(svcChip('消息缓存', services.cache))
      svcBody.appendChild(chipsRow)
      var sched = el('div', { class: 'chips-row', style: 'margin-top:14px' })
      var schedule = data.schedule || {}
      sched.appendChild(el('span', { class: 'svc', text: '刷新间隔 ' + (schedule.refresh != null ? schedule.refresh + 's' : '-') }))
      sched.appendChild(el('span', { class: 'svc', text: '队列轮询 ' + (schedule.processInterval != null ? schedule.processInterval + 's' : '-') }))
      if ((data.overrides || 0) > 0) {
        sched.appendChild(el('span', { class: 'svc', html: '<span class="dot warn"></span>已覆盖 ' + data.overrides + ' 项配置' }))
      }
      svcBody.appendChild(sched)
      svc.appendChild(svcBody)
      view.appendChild(svc)

      var ops = el('div', { class: 'card' })
      var opsHead = el('div', { class: 'section-head' })
      opsHead.appendChild(el('h2', { text: '快捷操作' }))
      ops.appendChild(opsHead)
      var opsBody = el('div', { class: 'op-list' })

      opsBody.appendChild(opRow('重启调度器', '按当前配置重新拉起抓取与发送定时器（refresh / processInterval 改动后需执行）',
        '重启', function (btn) {
          btn.disabled = true
          api('POST', 'api/scheduler/restart').then(function (res) {
            toast('调度器已重启', 'ok')
            loadStatus()
          }).catch(function (err) { toast(err.message, 'err') }).finally(function () { btn.disabled = false })
        }))

      opsBody.appendChild(opRow('清理队列成功任务', '删除已发送成功的旧任务，默认保留 ' + (schedule.cleanupHours || 24) + ' 小时内记录',
        '清理', function (btn) {
          btn.disabled = true
          api('POST', 'api/queue/cleanup', {}).then(function (res) {
            toast('已清理 ' + (res.data && res.data.count != null ? res.data.count : 0) + ' 个成功任务', 'ok')
            loadStatus()
          }).catch(function (err) { toast(err.message, 'err') }).finally(function () { btn.disabled = false })
        }))

      if (services.cache) {
        opsBody.appendChild(opRow('清理消息缓存', '按缓存上限保留最新消息，删除更早记录',
          '清理', function (btn) {
            btn.disabled = true
            api('POST', 'api/cache/cleanup', {}).then(function (res) {
              toast('已清理 ' + (res.data && res.data.count != null ? res.data.count : 0) + ' 条缓存', 'ok')
              loadStatus()
            }).catch(function (err) { toast(err.message, 'err') }).finally(function () { btn.disabled = false })
          }))
      }

      ops.appendChild(opsBody)
      view.appendChild(ops)
    }

    function opRow(title, desc, btnText, onClick) {
      var row = el('div', { class: 'op-row' })
      var info = el('div', { class: 'info' })
      info.appendChild(el('div', { class: 't', text: title }))
      info.appendChild(el('div', { class: 'd', text: desc }))
      row.appendChild(info)
      row.appendChild(el('button', { class: 'btn btn-ghost btn-sm', text: btnText, onclick: function (e) { onClick(e.currentTarget) } }))
      return row
    }

    function loadStatus() {
      api('GET', 'api/status').then(function (res) {
        render(res.data || {})
        if (res.data && res.data.queue) setQueueBadge((res.data.queue.pending || 0) + (res.data.queue.retry || 0))
      }).catch(function (err) {
        if (err.message !== 'unauthorized') {
          view.innerHTML = ''
          view.appendChild(el('div', { class: 'card empty', html: '<b>无法获取状态</b>' + esc(err.message) }))
        }
      })
    }
    loadStatus()
  }

  // ------------------------------------------------------------------
  // 配置分区
  // ------------------------------------------------------------------

  var dirty = {}     // sectionId -> Set(fieldKey)
  var sectionValues = {}  // sectionId -> { key: value }

  function markDirty(sectionId, key, isDirty) {
    if (!dirty[sectionId]) dirty[sectionId] = new Set()
    if (isDirty) dirty[sectionId].add(key)
    else dirty[sectionId].delete(key)
    updateSavebar(sectionId)
  }

  function updateSavebar(sectionId) {
    var bar = $('#savebar')
    var count = dirty[sectionId] ? dirty[sectionId].size : 0
    if (currentRoute !== 'section-' + sectionId) count = 0
    if (count > 0) {
      bar.classList.add('show')
      $('#savebar-msg').textContent = '有 ' + count + ' 项修改未保存'
      $('#savebar-save').disabled = false
      $('#savebar-discard').disabled = false
    } else {
      bar.classList.remove('show')
    }
  }

  function hideSavebar() {
    $('#savebar').classList.remove('show')
  }

  function fieldValueToInput(field, value) {
    if (value == null) return field.type === 'boolean' ? false : ''
    if (field.type === 'list') {
      return Array.isArray(value) ? value.map(String) : (String(value).split(',').map(function (s) { return s.trim() }).filter(Boolean))
    }
    return value
  }

  function renderField(sectionId, field, container) {
    var value = sectionValues[sectionId] ? sectionValues[sectionId][field.key] : undefined
    var wrap = el('div', { class: 'field' + (field.type === 'textarea' || field.type === 'list' ? ' full' : '') })
    var labelRow = el('div', { class: 'field-label' })
    var label = el('label', { text: field.label })
    label.setAttribute('for', 'f-' + field.key)
    labelRow.appendChild(label)
    if (field.reload) {
      labelRow.appendChild(el('span', { class: 'reload-badge', text: field.reload === 'plugin' ? '需重载插件' : '重启调度器' }))
    }
    wrap.appendChild(labelRow)
    if (field.description) {
      wrap.appendChild(el('div', { class: 'field-desc', text: field.description }))
    }

    var controlId = 'f-' + field.key

    if (field.type === 'boolean') {
      var sw = el('label', { class: 'switch' })
      var input = el('input', { type: 'checkbox', id: controlId })
      input.checked = !!value
      input.addEventListener('change', function () {
        sectionValues[sectionId][field.key] = input.checked
        markDirty(sectionId, field.key, true)
      })
      sw.appendChild(input)
      sw.appendChild(el('span', { class: 'track' }))
      wrap.appendChild(sw)
    } else if (field.options && field.type !== 'list') {
      // 带选项的字段渲染为下拉框（select 或带选项的 number）
      var select = el('select', { id: controlId })
      var current = String(value == null ? '' : value)
      var hasValue = false
      field.options.forEach(function (opt) {
        var option = el('option', { value: opt.value, text: opt.label })
        if (opt.value === current) { option.selected = true; hasValue = true }
        select.appendChild(option)
      })
      if (!hasValue && current !== '') {
        var extra = el('option', { value: current, text: current })
        extra.selected = true
        select.appendChild(extra)
      }
      select.addEventListener('change', function () {
        var next = field.type === 'number' ? Number(select.value) : select.value
        sectionValues[sectionId][field.key] = next
        markDirty(sectionId, field.key, true)
      })
      wrap.appendChild(select)
    } else if (field.type === 'textarea') {
      var area = el('textarea', { id: controlId, rows: '5' })
      area.value = value == null ? '' : String(value)
      area.addEventListener('input', function () {
        sectionValues[sectionId][field.key] = area.value
        markDirty(sectionId, field.key, true)
      })
      wrap.appendChild(area)
    } else if (field.type === 'list') {
      var editor = el('div', { class: 'list-editor' })
      var chips = el('div', { class: 'chips' })
      var items = fieldValueToInput(field, value)
      function renderChips() {
        chips.innerHTML = ''
        items.forEach(function (item, index) {
          var chip = el('span', { class: 'chip' })
          chip.appendChild(el('span', { text: item }))
          chip.appendChild(el('button', { type: 'button', text: '×', title: '删除', onclick: function () {
            items.splice(index, 1)
            sectionValues[sectionId][field.key] = items.slice()
            renderChips()
            markDirty(sectionId, field.key, true)
          } }))
          chips.appendChild(chip)
        })
      }
      renderChips()
      editor.appendChild(chips)
      var row = el('div', { class: 'row' })
      var input = el('input', { type: 'text', placeholder: '输入后回车添加' })
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault()
          var text = input.value.trim()
          if (!text) return
          items.push(text)
          input.value = ''
          sectionValues[sectionId][field.key] = items.slice()
          renderChips()
          markDirty(sectionId, field.key, true)
        }
      })
      row.appendChild(input)
      editor.appendChild(row)
      wrap.appendChild(editor)
    } else {
      var isSecret = field.type === 'secret'
      var isNumber = field.type === 'number'
      var textInput = el('input', {
        type: isSecret ? 'password' : (isNumber ? 'number' : 'text'),
        id: controlId
      })
      if (isNumber && field.min != null) textInput.min = field.min
      if (isNumber && field.max != null) textInput.max = field.max
      if (field.placeholder) textInput.placeholder = field.placeholder
      var initial = value == null ? '' : String(value)
      textInput.value = initial
      // 脏判定：与初始显示值不同即脏。secret 字段显示的是掩码，
      // 未触碰时保持等于初始值不会被保存，服务端还会再次过滤掩码值。
      var changed = function () {
        var next = isNumber ? (textInput.value === '' ? null : Number(textInput.value)) : textInput.value
        sectionValues[sectionId][field.key] = next
        markDirty(sectionId, field.key, textInput.value !== initial)
      }
      textInput.addEventListener('input', changed)
      wrap.appendChild(textInput)
      if (isSecret) {
        var eyeBtn = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', title: '显示/隐藏', html: icon('eye', 13), style: 'margin-top:6px' })
        eyeBtn.addEventListener('click', function () {
          textInput.type = textInput.type === 'password' ? 'text' : 'password'
        })
        wrap.appendChild(eyeBtn)
      }
    }
    container.appendChild(wrap)
  }

  function renderSectionPage(section) {
    setTopbar(section.label, section.description || '')
    hideSavebar()
    var view = viewRoot()
    view.classList.add('view-anim')

    var card = el('div', { class: 'card' })
    var head = el('div', { class: 'section-head' })
    head.appendChild(el('h2', { text: section.label }))
    head.appendChild(el('span', { class: 'hint', text: '共 ' + section.fields.length + ' 项' }))
    var headSpacer = el('span', { class: 'hint', style: 'flex:1' })
    head.appendChild(headSpacer)
    head.appendChild(el('button', { class: 'btn btn-danger btn-sm', text: '还原默认', onclick: function () { resetSection(section) } }))
    card.appendChild(head)

    var body = el('div', { class: 'section-body' })
    var grid = el('div', { class: 'field-grid' })
    body.appendChild(grid)
    card.appendChild(body)
    view.appendChild(card)

    api('GET', 'api/config').then(function (res) {
      sectionValues = res.data || {}
      if (!sectionValues[section.id]) sectionValues[section.id] = {}
      dirty[section.id] = new Set()
      section.fields.forEach(function (field) {
        renderField(section.id, field, grid)
      })
      updateSavebar(section.id)
    }).catch(function (err) {
      if (err.message !== 'unauthorized') toast(err.message, 'err')
    })
  }

  function saveSection(sectionId) {
    var changed = Array.from(dirty[sectionId] || [])
    if (!changed.length) return
    // 以完整配置路径为键发送，服务端按字段元数据校验归属后写入
    var values = {}
    changed.forEach(function (key) {
      values[key] = sectionValues[sectionId][key]
    })
    $('#savebar-save').disabled = true
    api('POST', 'api/config', { section: sectionId, values: values }).then(function () {
      dirty[sectionId] = new Set()
      toast('已保存并实时生效', 'ok')
      updateSavebar(sectionId)
      if (sectionId === 'admin') toast('管理页面分区修改后建议刷新页面核对令牌状态', '')
    }).catch(function (err) {
      if (err.message !== 'unauthorized') toast('保存失败: ' + err.message, 'err')
      $('#savebar-save').disabled = false
    })
  }

  function resetSection(section) {
    if (!window.confirm('确定将「' + section.label + '」的所有设置还原为本插件启动时的值吗？')) return
    api('POST', 'api/config/reset', { section: section.id }).then(function () {
      dirty[section.id] = new Set()
      toast('已还原，正在刷新', 'ok')
      renderSectionPage(section)
    }).catch(function (err) {
      if (err.message !== 'unauthorized') toast('还原失败: ' + err.message, 'err')
    })
  }

  // ------------------------------------------------------------------
  // 订阅管理
  // ------------------------------------------------------------------

  function renderSubsPage() {
    setTopbar('订阅管理', '查看与删除所有群组的订阅')
    hideSavebar()
    var view = viewRoot()
    view.classList.add('view-anim')

    var toolbar = el('div', { class: 'toolbar' })
    var search = el('input', { type: 'text', placeholder: '搜索标题 / URL / 群组…' })
    var countLabel = el('span', { class: 'hint', text: '' })
    var spacer = el('span', { class: 'grow' })
    var refreshBtn = el('button', { class: 'btn btn-ghost btn-sm', html: icon('refresh', 13) + ' 刷新' })
    toolbar.appendChild(search)
    toolbar.appendChild(countLabel)
    toolbar.appendChild(spacer)
    toolbar.appendChild(refreshBtn)
    view.appendChild(toolbar)

    var card = el('div', { class: 'card' })
    var wrap = el('div', { class: 'table-wrap' })
    card.appendChild(wrap)
    view.appendChild(card)

    var rows = []

    function renderTable() {
      var keyword = search.value.trim().toLowerCase()
      var filtered = rows.filter(function (row) {
        if (!keyword) return true
        return ['title', 'url', 'guildId', 'rssId', 'platform'].some(function (key) {
          return String(row[key] || '').toLowerCase().indexOf(keyword) >= 0
        })
      })
      countLabel.textContent = rows.length ? (filtered.length === rows.length ? '共 ' + rows.length + ' 条' : filtered.length + ' / ' + rows.length + ' 条') : ''
      wrap.innerHTML = ''
      if (!filtered.length) {
        wrap.appendChild(el('div', { class: 'empty', html: rows.length ? '<b>没有匹配的订阅</b>换个关键词试试' : '<b>暂无订阅</b>在群里用 rsso 命令添加订阅后即可在此管理' }))
        return
      }
      var table = el('table', {}, '<thead><tr>' +
        '<th>标题</th><th>订阅源</th><th>目标</th><th>模板</th><th>最近更新</th><th></th>' +
        '</tr></thead>')
      var tbody = el('tbody')
      filtered.forEach(function (row) {
        var tr = el('tr')
        var titleTd = el('td', {}, '<div class="cell-main">' + esc(row.title || '(未命名)') + '</div>' +
          '<div class="cell-sub" title="' + esc(row.url) + '">' + esc(row.url) + '</div>')
        tr.appendChild(titleTd)
        tr.appendChild(el('td', { class: 'mono', text: row.rssId || '-' }))
        tr.appendChild(el('td', { text: row.platform + ':' + row.guildId }))
        tr.appendChild(el('td', {}, '<span class="tag">' + esc(row.template || '默认') + (row.type === 'html' ? ' · HTML' : '') + '</span>'))
        tr.appendChild(el('td', { class: 'mono', text: fmtTime(row.lastPubDate) }))
        var actionTd = el('td')
        actionTd.appendChild(el('button', { class: 'btn btn-danger btn-sm', html: icon('trash', 13) + ' 删除', onclick: function () {
          if (!window.confirm('确定删除订阅「' + (row.title || row.url) + '」（' + row.platform + ':' + row.guildId + '）吗？')) return
          api('POST', 'api/subscriptions/delete', { id: row.id }).then(function () {
            toast('已删除订阅', 'ok')
            load()
          }).catch(function (err) { if (err.message !== 'unauthorized') toast('删除失败: ' + err.message, 'err') })
        } }))
        tr.appendChild(actionTd)
        tbody.appendChild(tr)
      })
      table.appendChild(tbody)
      wrap.appendChild(table)
    }

    function load() {
      api('GET', 'api/subscriptions').then(function (res) {
        rows = (res.data && res.data.items) || []
        renderTable()
      }).catch(function (err) {
        if (err.message !== 'unauthorized') {
          wrap.innerHTML = ''
          wrap.appendChild(el('div', { class: 'empty', html: '<b>加载失败</b>' + esc(err.message) }))
        }
      })
    }

    search.addEventListener('input', renderTable)
    refreshBtn.addEventListener('click', load)
    load()
  }

  // ------------------------------------------------------------------
  // 发送队列
  // ------------------------------------------------------------------

  var queueStatusTabs = [
    { id: 'PENDING', label: '待发送' },
    { id: 'RETRY', label: '重试中' },
    { id: 'FAILED', label: '失败' },
    { id: 'SUCCESS', label: '成功' }
  ]

  function renderQueuePage() {
    setTopbar('发送队列', '消息发送任务的重试与清理')
    hideSavebar()
    var view = viewRoot()
    view.classList.add('view-anim')

    var statsCard = el('div', { class: 'card section-block' })
    var strip = el('div', { class: 'stat-strip', id: 'queue-strip' })
    statsCard.appendChild(strip)
    view.appendChild(statsCard)

    var toolbar = el('div', { class: 'toolbar' })
    var seg = el('div', { class: 'seg' })
    var activeTab = 'PENDING'
    queueStatusTabs.forEach(function (tab) {
      var btn = el('button', { text: tab.label, 'data-status': tab.id })
      if (tab.id === activeTab) btn.classList.add('active')
      btn.addEventListener('click', function () {
        activeTab = tab.id
        seg.querySelectorAll('button').forEach(function (node) {
          node.classList.toggle('active', node.getAttribute('data-status') === activeTab)
        })
        loadTasks()
      })
      seg.appendChild(btn)
    })
    var spacer = el('span', { class: 'grow' })
    var retryAllBtn = el('button', { class: 'btn btn-ghost btn-sm', html: icon('undo', 13) + ' 重试全部失败' })
    var cleanupBtn = el('button', { class: 'btn btn-ghost btn-sm', html: icon('trash', 13) + ' 清理成功任务' })
    toolbar.appendChild(seg)
    toolbar.appendChild(spacer)
    toolbar.appendChild(retryAllBtn)
    toolbar.appendChild(cleanupBtn)
    view.appendChild(toolbar)

    var card = el('div', { class: 'card' })
    var wrap = el('div', { class: 'table-wrap' })
    card.appendChild(wrap)
    view.appendChild(card)

    function renderStats(queue) {
      strip.innerHTML = ''
      strip.appendChild(statCell(queue.pending || 0, '待发送'))
      strip.appendChild(statCell(queue.retry || 0, '等待重试', (queue.retry || 0) > 0 ? 'warn' : ''))
      strip.appendChild(statCell(queue.failed || 0, '失败', (queue.failed || 0) > 0 ? 'err' : ''))
      strip.appendChild(statCell(queue.success || 0, '成功'))
    }

    function loadStats() {
      api('GET', 'api/status').then(function (res) {
        var queue = (res.data || {}).queue || {}
        renderStats(queue)
        setQueueBadge((queue.pending || 0) + (queue.retry || 0))
      }).catch(function () { /* 忽略，任务表仍可加载 */ })
    }

    function loadTasks() {
      api('GET', 'api/queue/tasks?status=' + activeTab + '&limit=100').then(function (res) {
        var items = (res.data && res.data.items) || []
        wrap.innerHTML = ''
        if (!items.length) {
          var hint = activeTab === 'PENDING' ? '当前没有待发送任务' : '该状态下暂无任务'
          wrap.appendChild(el('div', { class: 'empty', text: hint }))
          return
        }
        var table = el('table', {}, '<thead><tr><th>ID</th><th>订阅</th><th>目标</th><th>标题</th><th>状态</th><th>重试</th><th>说明</th><th>时间</th><th></th></tr></thead>')
        var tbody = el('tbody')
        items.forEach(function (task) {
          var tr = el('tr')
          tr.appendChild(el('td', { class: 'mono', text: task.id }))
          tr.appendChild(el('td', { class: 'mono', text: task.rssId || '-' }))
          tr.appendChild(el('td', { class: 'mono', text: task.platform + ':' + task.guildId }))
          var titleTd = el('td', {}, '<div class="cell-main">' + esc(task.title || '(无标题)') + '</div>')
          tr.appendChild(titleTd)
          tr.appendChild(el('td', {}, '<span class="tag st-' + esc(task.status || '').toLowerCase() + '">' + esc(task.status) + '</span>'))
          tr.appendChild(el('td', { class: 'mono', text: task.retryCount || 0 }))
          tr.appendChild(el('td', {}, '<div class="fail-reason" title="' + esc(task.failReason || '') + '">' + esc(task.failReason || '-') + '</div>'))
          tr.appendChild(el('td', { class: 'mono', text: fmtTime(task.updatedAt || task.createdAt) }))
          var actionTd = el('td')
          if (task.status === 'FAILED') {
            actionTd.appendChild(el('button', { class: 'btn btn-ghost btn-sm', text: '重试', onclick: function () {
              api('POST', 'api/queue/retry', { id: task.id }).then(function () {
                toast('已重置任务 ' + task.id, 'ok')
                loadStats(); loadTasks()
              }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message, 'err') })
            } }))
          }
          tr.appendChild(actionTd)
          tbody.appendChild(tr)
        })
        table.appendChild(tbody)
        wrap.appendChild(table)
      }).catch(function (err) {
        if (err.message !== 'unauthorized') {
          wrap.innerHTML = ''
          wrap.appendChild(el('div', { class: 'empty', html: '<b>加载失败</b>' + esc(err.message) }))
        }
      })
    }

    retryAllBtn.addEventListener('click', function () {
      if (!window.confirm('重试所有失败任务？')) return
      api('POST', 'api/queue/retry', { all: true }).then(function (res) {
        toast('已重置 ' + ((res.data || {}).count || 0) + ' 个失败任务', 'ok')
        loadStats(); loadTasks()
      }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message, 'err') })
    })

    cleanupBtn.addEventListener('click', function () {
      if (!window.confirm('清理 24 小时前的成功任务？')) return
      api('POST', 'api/queue/cleanup', { hours: 24 }).then(function (res) {
        toast('已清理 ' + ((res.data || {}).count || 0) + ' 个任务', 'ok')
        loadStats()
      }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message, 'err') })
    })

    loadStats()
    loadTasks()
  }

  // ------------------------------------------------------------------
  // 消息缓存
  // ------------------------------------------------------------------

  function renderCachePage() {
    setTopbar('消息缓存', '已推送消息的本地缓存管理')
    hideSavebar()
    var view = viewRoot()
    view.classList.add('view-anim')

    var statsCard = el('div', { class: 'card section-block' })
    var strip = el('div', { class: 'stat-strip', id: 'cache-strip' })
    statsCard.appendChild(strip)
    view.appendChild(statsCard)

    var toolbar = el('div', { class: 'toolbar' })
    var spacer = el('span', { class: 'grow' })
    var cleanupBtn = el('button', { class: 'btn btn-ghost btn-sm', html: icon('trash', 13) + ' 按上限清理' })
    var clearBtn = el('button', { class: 'btn btn-danger btn-sm', html: icon('trash', 13) + ' 清空全部' })
    toolbar.appendChild(spacer)
    toolbar.appendChild(cleanupBtn)
    toolbar.appendChild(clearBtn)
    view.appendChild(toolbar)

    var card = el('div', { class: 'card' })
    var wrap = el('div', { class: 'table-wrap' })
    card.appendChild(wrap)
    view.appendChild(card)

    function renderStats(stats, maxSize) {
      strip.innerHTML = ''
      strip.appendChild(statCell(stats.totalMessages != null ? stats.totalMessages : '-', '缓存条数'))
      strip.appendChild(statCell(maxSize != null ? maxSize : '-', '上限'))
      strip.appendChild(el('div', { class: 'stat', html:
        '<div class="num" style="font-size:17px;padding-top:8px">' + esc(fmtTime(stats.oldestMessage)) + '</div><div class="lab">最早消息</div>' }))
      strip.appendChild(el('div', { class: 'stat', html:
        '<div class="num" style="font-size:17px;padding-top:8px">' + esc(fmtTime(stats.newestMessage)) + '</div><div class="lab">最新消息</div>' }))
    }

    function loadStats() {
      api('GET', 'api/cache/stats').then(function (res) {
        var data = res.data || {}
        renderStats(data.stats || {}, data.maxSize)
      }).catch(function (err) {
        if (err.message !== 'unauthorized') {
          strip.innerHTML = ''
          strip.appendChild(el('div', { class: 'empty', html: '<b>缓存未启用</b>在「插件设置 → 消息缓存」开启后需重载插件' }))
        }
      })
    }

    function loadMessages() {
      api('GET', 'api/cache/messages?limit=20').then(function (res) {
        var items = (res.data && res.data.items) || []
        wrap.innerHTML = ''
        if (!items.length) {
          wrap.appendChild(el('div', { class: 'empty', text: '暂无缓存消息' }))
          return
        }
        var table = el('table', {}, '<thead><tr><th>ID</th><th>标题</th><th>订阅</th><th>目标</th><th>发布时间</th><th>缓存时间</th></tr></thead>')
        var tbody = el('tbody')
        items.forEach(function (msg) {
          var tr = el('tr')
          tr.appendChild(el('td', { class: 'mono', text: msg.id }))
          var titleTd = el('td', {}, '<div class="cell-main">' + esc(msg.title || '(无标题)') + '</div>' +
            '<div class="cell-sub" title="' + esc(msg.link) + '">' + esc(msg.link) + '</div>')
          tr.appendChild(titleTd)
          tr.appendChild(el('td', { class: 'mono', text: msg.rssId || '-' }))
          tr.appendChild(el('td', { class: 'mono', text: msg.platform + ':' + msg.guildId }))
          tr.appendChild(el('td', { class: 'mono', text: fmtTime(msg.pubDate) }))
          tr.appendChild(el('td', { class: 'mono', text: fmtTime(msg.createdAt) }))
          tbody.appendChild(tr)
        })
        table.appendChild(tbody)
        wrap.appendChild(table)
      }).catch(function (err) {
        if (err.message !== 'unauthorized') {
          wrap.innerHTML = ''
          wrap.appendChild(el('div', { class: 'empty', html: '<b>加载失败</b>' + esc(err.message) }))
        }
      })
    }

    cleanupBtn.addEventListener('click', function () {
      api('POST', 'api/cache/cleanup', {}).then(function (res) {
        toast('已清理 ' + ((res.data || {}).count || 0) + ' 条缓存', 'ok')
        loadStats(); loadMessages()
      }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message, 'err') })
    })

    clearBtn.addEventListener('click', function () {
      if (!window.confirm('确定清空全部消息缓存？此操作不可恢复。')) return
      api('POST', 'api/cache/clear', {}).then(function (res) {
        toast('已清空 ' + ((res.data || {}).count || 0) + ' 条缓存', 'ok')
        loadStats(); loadMessages()
      }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message, 'err') })
    })

    loadStats()
    loadMessages()
  }

  // ------------------------------------------------------------------
  // 启动
  // ------------------------------------------------------------------

  function init() {
    buildNav()
    window.addEventListener('hashchange', route)

    $('#savebar-save').addEventListener('click', function () {
      var sectionId = currentRoute.indexOf('section-') === 0 ? currentRoute.slice(8) : ''
      if (sectionId) saveSection(sectionId)
    })
    $('#savebar-discard').addEventListener('click', function () {
      var sectionId = currentRoute.indexOf('section-') === 0 ? currentRoute.slice(8) : ''
      if (!sectionId) return
      var section = SECTIONS.filter(function (s) { return s.id === sectionId })[0]
      if (section) renderSectionPage(section)
    })

    if (BOOT.tokenRequired && !getToken()) {
      showTokenGate()
      return
    }
    route()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
`
