/* =====================================================================
 * dashboard.js — 首页（仿 WaytoGWY v1.8 布局）
 * 今日 Todo + 智能批量录入 + 实时时钟 + 多考试倒计时 + 8快捷入口宫格
 * + 学习日历（日/周/月视图） + 3步快捷任务排期向导（含休息日跳过）
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  let clockTimer = null;
  let todoFilter = 'all'; // all | pending | done | <module>
  let todoGroup = 'none'; // none | module | priority
  let todoSort = 'default'; // default | priority | duration
  let todoSearch = '';
  let calMode = 'month'; // day | week | month
  let calAnchor = new Date();

  const PRIORITY_META = {
    high: { label: '高优', cls: 'badge-danger', weight: 3 },
    medium: { label: '常规', cls: 'badge-warm', weight: 2 },
    low: { label: '低优', cls: 'badge-muted', weight: 1 }
  };

  function detectModule(text) {
    if (/政治|时政|马哲|二十大|新质/.test(text)) return '政治理论';
    if (/常识|法律|民法|历史|地理|科技/.test(text)) return '常识判断';
    if (/言语|成语|逻辑填空|片段|语句|排序/.test(text)) return '言语理解';
    if (/数量|工程|行程|排列|容斥|利润|数学/.test(text)) return '数量关系';
    if (/判断|图推|图形|逻辑|削弱|加强|类比|定义/.test(text)) return '判断推理';
    if (/资料|速算|百化分|增长|比重|截位|415/.test(text)) return '资料分析';
    if (/申论|公文|倡议|调研|大作文|综应|概括|范文/.test(text)) return '申论综应';
    return '资料分析';
  }

  // 智能多行任务解析（支持导出纯逻辑供单元测试）
  function parseBatchTasks(rawText, defaultDate) {
    const lines = String(rawText || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    return lines.map((line) => {
      const clean = line.replace(/^[-*•\d.、\s]+/, '').trim();
      const mod = detectModule(clean);
      const minMatch = clean.match(/(\d+)\s*(?:分钟|分|min|m\b)/i);
      const hourMatch = clean.match(/(\d+(?:\.\d+)?)\s*(?:小时|h\b)/i);
      let duration = 30;
      if (minMatch) duration = Math.max(5, Math.min(360, parseInt(minMatch[1], 10)));
      else if (hourMatch) duration = Math.max(10, Math.min(360, Math.round(parseFloat(hourMatch[1]) * 60)));
      const timeMatch = clean.match(/(\d{1,2}:\d{2})/);
      const priority = /重要|紧急|必做|高优|!|！/.test(clean) ? 'high' : (/选做|低优/.test(clean) ? 'low' : 'medium');
      return {
        title: clean,
        module: mod,
        date: defaultDate,
        time: timeMatch ? timeMatch[1].padStart(5, '0') : '09:00',
        duration,
        priority
      };
    }).filter((t) => t.title.length > 0);
  }

  // 3步排期向导日期生成器（跳过指定休息日，支持课程编号递增）
  function generateScheduleItems(opts) {
    const {
      baseTitle,
      module,
      startDate,
      startTime = '09:00',
      duration = 45,
      priority = 'medium',
      count = 7,
      restDays = [], // 0=周日, 1=周一 ... 6=周六
      numbering = true,
      customTitles = null,
      note = ''
    } = opts;
    const total = Math.max(1, Math.min(120, Number(count) || 1));
    const safeRest = Array.isArray(restDays) && restDays.length < 7 ? restDays.map(Number) : [];
    const items = [];
    let curDate = startDate || Antu.Utils.toDateStr();
    let guard = 0;
    while (items.length < total && guard < 400) {
      guard++;
      const [y, m, d] = curDate.split('-').map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      if (!safeRest.includes(dow)) {
        const idx = items.length + 1;
        let title = baseTitle || '学习任务';
        if (customTitles && customTitles[items.length]) {
          title = customTitles[items.length];
        } else if (numbering) {
          title = `${baseTitle}（第${idx}节）`;
        }
        items.push({
          title,
          module: module || '资料分析',
          date: curDate,
          time: startTime,
          duration: Number(duration) || 45,
          priority,
          note,
          done: false,
          repeat: 'none'
        });
      }
      curDate = Antu.Utils.addDaysStr(curDate, 1);
    }
    return items;
  }

  function formatClock() {
    const now = new Date();
    const h = now.getHours();
    const hh = String(h).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const wk = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
    const greeting = h < 6 ? '夜深了，注意休息' : h < 12 ? '早安 · 保持专注' : h < 14 ? '午间 · 适度小憩' : h < 18 ? '下午 · 稳步推进' : '晚间 · 复盘沉淀';
    return {
      time: `${hh}:${mm}:${ss}`,
      date: `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 · 星期${wk}`,
      greeting
    };
  }

  function getFilteredTodos(state) {
    const today = Antu.Utils.toDateStr();
    let list = state.todos.filter((t) => t.date === today);
    if (todoFilter === 'pending') list = list.filter((t) => !t.done);
    else if (todoFilter === 'done') list = list.filter((t) => t.done);
    else if (todoFilter !== 'all') list = list.filter((t) => t.module === todoFilter);

    if (todoSearch.trim()) {
      const q = todoSearch.trim().toLowerCase();
      list = list.filter((t) => (t.title || '').toLowerCase().includes(q) || (t.module || '').toLowerCase().includes(q));
    }

    list = [...list];
    if (todoSort === 'priority') {
      list.sort((a, b) => (PRIORITY_META[b.priority]?.weight || 0) - (PRIORITY_META[a.priority]?.weight || 0));
    } else if (todoSort === 'duration') {
      list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    } else {
      list.sort((a, b) => (a.done - b.done) || String(a.time || '').localeCompare(String(b.time || '')));
    }
    return list;
  }

  function renderTodoRows(list) {
    const esc = Antu.Utils.esc;
    if (!list.length) {
      return `<div class="empty-state">
        <div class="empty-ico">📝</div>
        <p>今日暂无匹配任务，点上方“批量添加”或在下方快速新建吧。</p>
      </div>`;
    }

    const rowHtml = (t) => {
      const pm = PRIORITY_META[t.priority] || PRIORITY_META.medium;
      return `
        <div class="todo-row ${t.done ? 'done' : ''}" data-todo-id="${esc(t.id)}">
          <button class="todo-check" data-action="toggle-todo" data-id="${esc(t.id)}" title="${t.done ? '标记未完成' : '标记完成'}">${t.done ? '✓' : ''}</button>
          <div class="todo-main">
            <div class="todo-title">${esc(t.title)}</div>
            <div class="todo-meta">
              ${Antu.Utils.modBadge(t.module)}
              <span class="badge ${pm.cls}">${pm.label}</span>
              ${t.time ? `<span class="num">${esc(t.time)}</span>` : ''}
              ${t.duration ? `<span class="num">· ${t.duration}m</span>` : ''}
            </div>
          </div>
          <div class="todo-actions">
            <button class="icon-btn btn-xs" data-action="focus-todo" data-id="${esc(t.id)}" title="开始专注计时">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 1.5"/><path d="M9 2h6"/></svg>
            </button>
            <button class="icon-btn btn-xs" data-action="edit-todo" data-id="${esc(t.id)}" title="编辑任务">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="icon-btn btn-xs" data-action="del-todo" data-id="${esc(t.id)}" title="删除任务">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </div>
      `;
    };

    if (todoGroup === 'none') {
      return list.map(rowHtml).join('');
    }
    const groups = {};
    list.forEach((t) => {
      const key = todoGroup === 'module' ? t.module : (PRIORITY_META[t.priority]?.label || '常规');
      (groups[key] = groups[key] || []).push(t);
    });
    return Object.entries(groups).map(([k, items]) => `
      <div class="todo-group-title">${esc(k)} <span class="badge badge-muted">${items.length}</span></div>
      ${items.map(rowHtml).join('')}
    `).join('');
  }

  function renderCalendarInner(state) {
    const esc = Antu.Utils.esc;
    const todayStr = Antu.Utils.toDateStr();
    const colorMap = Antu.Knowledge.MODULE_COLOR_MAP;
    const byDate = {};
    state.todos.forEach((t) => {
      if (!t.date) return;
      (byDate[t.date] = byDate[t.date] || []).push(t);
    });

    if (calMode === 'day') {
      const dateStr = Antu.Utils.toDateStr(calAnchor);
      const dayItems = (byDate[dateStr] || []).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      return `
        <div class="flex items-center justify-between mb-3">
          <div class="font-bold">${dateStr} ${dateStr === todayStr ? '<span class="badge badge-warm">今天</span>' : ''} · 共 ${dayItems.length} 项任务</div>
          <button class="btn btn-sm btn-primary" data-action="add-todo-date" data-date="${dateStr}">+ 在此日添加任务</button>
        </div>
        <div class="todo-list">${dayItems.length ? dayItems.map((t) => `
          <div class="todo-row ${t.done ? 'done' : ''}">
            <button class="todo-check" data-action="toggle-todo" data-id="${esc(t.id)}">${t.done ? '✓' : ''}</button>
            <div class="todo-main">
              <div class="todo-title">${esc(t.title)}</div>
              <div class="todo-meta">${Antu.Utils.modBadge(t.module)} <span class="num">${esc(t.time || '09:00')}</span> <span class="num">${t.duration || 30}分钟</span></div>
            </div>
            <button class="icon-btn btn-xs" data-action="del-todo" data-id="${esc(t.id)}">🗑</button>
          </div>`).join('') : '<div class="empty-state"><p>该日暂无安排任务</p></div>'}
        </div>
      `;
    }

    if (calMode === 'week') {
      const cur = new Date(calAnchor);
      const dow = cur.getDay();
      const monDiff = dow === 0 ? -6 : 1 - dow;
      const mon = new Date(cur);
      mon.setDate(cur.getDate() + monDiff);
      const wkNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
      let cols = '';
      for (let i = 0; i < 7; i++) {
        const dt = new Date(mon);
        dt.setDate(mon.getDate() + i);
        const ds = Antu.Utils.toDateStr(dt);
        const list = byDate[ds] || [];
        cols += `
          <div class="cal-week-col ${ds === todayStr ? 'today' : ''}" data-action="open-day" data-date="${ds}">
            <div class="cal-week-head">
              <span>${wkNames[i]}</span>
              <span class="num">${dt.getMonth() + 1}/${dt.getDate()}</span>
            </div>
            ${list.slice(0, 6).map((t) => `<div class="cal-pill ${t.done ? 'done' : ''}" style="border-left-color:${colorMap[t.module] || '#8B7765'}" title="${esc(t.title)}">${esc(t.title)}</div>`).join('')}
            ${list.length > 6 ? `<div class="cal-pill-more">+ 还有 ${list.length - 6} 项</div>` : ''}
            ${!list.length ? `<div class="text-xs text-muted" style="margin-top:8px">点击排期</div>` : ''}
          </div>
        `;
      }
      return `<div class="cal-week-grid">${cols}</div>`;
    }

    // 月视图
    const y = calAnchor.getFullYear();
    const m = calAnchor.getMonth();
    const firstDay = new Date(y, m, 1);
    const startDow = firstDay.getDay();
    const startOffset = startDow === 0 ? 6 : startDow - 1;
    const gridStart = new Date(y, m, 1 - startOffset);

    let html = '<div class="cal-grid-month">';
    ['一', '二', '三', '四', '五', '六', '日'].forEach((w) => {
      html += `<div class="cal-weekday">${w}</div>`;
    });
    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart);
      dt.setDate(gridStart.getDate() + i);
      const ds = Antu.Utils.toDateStr(dt);
      const isOther = dt.getMonth() !== m;
      const isToday = ds === todayStr;
      const list = byDate[ds] || [];
      const doneCnt = list.filter((x) => x.done).length;
      html += `
        <div class="cal-cell ${isOther ? 'other-month' : ''} ${isToday ? 'today' : ''}" data-action="open-day" data-date="${ds}">
          <div class="cal-day-num">
            <span class="num-circle">${dt.getDate()}</span>
            ${list.length ? `<span class="text-xs text-muted">${doneCnt}/${list.length}</span>` : ''}
          </div>
          ${list.slice(0, 3).map((t) => `<div class="cal-pill ${t.done ? 'done' : ''}" style="border-left-color:${colorMap[t.module] || '#8B7765'}" title="${esc(t.title)}">${esc(t.title)}</div>`).join('')}
          ${list.length > 3 ? `<div class="cal-pill-more">+${list.length - 3} 项</div>` : ''}
        </div>
      `;
    }
    html += '</div>';
    return html;
  }

  function openBatchAddModal() {
    const today = Antu.Utils.toDateStr();
    Antu.openModal({
      title: '文本智能批量录入任务',
      body: `
        <div class="form-field mb-3">
          <label class="form-label">每行一条任务，自动识别模块（行测/申论关键词）、时间与时长：</label>
          <textarea id="batch-todo-input" class="textarea" rows="6" placeholder="示例：\n资料分析2篇限时训练 30分钟 重要\n逻辑填空易混成语复盘25题 25分钟\n申论归纳概括动笔练1题 45分钟\n政治理论新质生产力背诵 20分钟"></textarea>
        </div>
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label">排入日期</label>
            <input type="date" id="batch-todo-date" class="input" value="${today}">
          </div>
          <div class="form-field">
            <label class="form-label">预览</label>
            <div id="batch-preview" class="text-sm text-muted" style="padding-top:8px">输入后自动识别条数</div>
          </div>
        </div>
      `,
      footer: `
        <button class="btn" data-close-modal>取消</button>
        <button class="btn btn-primary" id="btn-confirm-batch">解析并添加</button>
      `,
      onMount(el) {
        const ta = el.querySelector('#batch-todo-input');
        const dateEl = el.querySelector('#batch-todo-date');
        const prev = el.querySelector('#batch-preview');
        ta.addEventListener('input', () => {
          const parsed = parseBatchTasks(ta.value, dateEl.value);
          prev.textContent = parsed.length ? `已识别 ${parsed.length} 条任务` : '输入后自动识别条数';
        });
        el.querySelector('#btn-confirm-batch').addEventListener('click', () => {
          const parsed = parseBatchTasks(ta.value, dateEl.value || today);
          if (!parsed.length) {
            Antu.toast('请输入至少一条任务', 'warning');
            return;
          }
          parsed.forEach((p) => {
            Antu.state.todos.push({ id: Antu.Utils.uid('td'), ...p, done: false, repeat: 'none' });
          });
          Antu.saveState();
          Antu.closeModal();
          Antu.toast(`已批量添加 ${parsed.length} 条任务`, 'success');
          Antu.renderCurrentView();
        });
      }
    });
  }

  function openTodoFormModal(todoObj, defaultDate) {
    const esc = Antu.Utils.esc;
    const isEdit = Boolean(todoObj && todoObj.id);
    const t = todoObj || {
      title: '',
      module: '资料分析',
      date: defaultDate || Antu.Utils.toDateStr(),
      time: '09:00',
      duration: 30,
      priority: 'medium'
    };
    const subjects = Antu.Knowledge.ALL_SUBJECTS;
    Antu.openModal({
      title: isEdit ? '编辑任务' : '新建学习任务',
      body: `
        <div class="form-grid">
          <div class="form-field full">
            <label class="form-label">任务名称</label>
            <input id="tf-title" class="input" value="${esc(t.title)}" placeholder="例如：资料分析截位直除专项20题">
          </div>
          <div class="form-field">
            <label class="form-label">所属板块</label>
            <select id="tf-module" class="select">
              ${subjects.map((s) => `<option value="${s}" ${s === t.module ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">优先级</label>
            <select id="tf-priority" class="select">
              <option value="high" ${t.priority === 'high' ? 'selected' : ''}>高优（必做）</option>
              <option value="medium" ${t.priority === 'medium' ? 'selected' : ''}>常规</option>
              <option value="low" ${t.priority === 'low' ? 'selected' : ''}>低优（选做）</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">日期</label>
            <input id="tf-date" type="date" class="input" value="${esc(t.date)}">
          </div>
          <div class="form-field">
            <label class="form-label">开始时间 / 预计时长（分钟）</label>
            <div class="flex gap-2">
              <input id="tf-time" type="time" class="input" value="${esc(t.time || '09:00')}">
              <input id="tf-duration" type="number" class="input" min="5" max="360" value="${t.duration || 30}">
            </div>
          </div>
        </div>
      `,
      footer: `
        <button class="btn" data-close-modal>取消</button>
        <button class="btn btn-primary" id="btn-save-todo">${isEdit ? '保存修改' : '添加任务'}</button>
      `,
      onMount(el) {
        el.querySelector('#btn-save-todo').addEventListener('click', () => {
          const title = el.querySelector('#tf-title').value.trim();
          if (!title) return Antu.toast('请输入任务名称', 'warning');
          const payload = {
            title,
            module: el.querySelector('#tf-module').value,
            priority: el.querySelector('#tf-priority').value,
            date: el.querySelector('#tf-date').value || Antu.Utils.toDateStr(),
            time: el.querySelector('#tf-time').value || '09:00',
            duration: Math.max(5, Number(el.querySelector('#tf-duration').value) || 30)
          };
          if (isEdit) {
            Object.assign(todoObj, payload);
          } else {
            Antu.state.todos.push({ id: Antu.Utils.uid('td'), ...payload, done: false, repeat: 'none' });
          }
          Antu.saveState();
          Antu.closeModal();
          Antu.toast(isEdit ? '任务已更新' : '任务已添加', 'success');
          Antu.renderCurrentView();
        });
      }
    });
  }

  // 3步快捷任务排期向导（仿截图 5 右侧面板）
  function openScheduleWizard(preset = {}) {
    const esc = Antu.Utils.esc;
    let step = 1;
    const draft = {
      baseTitle: preset.baseTitle || '练习资料分析',
      module: preset.module || '资料分析',
      startDate: preset.startDate || Antu.Utils.toDateStr(),
      startTime: preset.startTime || '09:00',
      duration: preset.duration || 45,
      priority: preset.priority || 'medium',
      count: preset.count || (preset.customTitles ? preset.customTitles.length : 10),
      restDays: [0], // 默认周日休息
      numbering: preset.numbering !== undefined ? preset.numbering : true,
      customTitles: preset.customTitles || null,
      note: preset.note || ''
    };
    const subjects = Antu.Knowledge.ALL_SUBJECTS;
    const wkLabels = [['1', '一'], ['2', '二'], ['3', '三'], ['4', '四'], ['5', '五'], ['6', '六'], ['0', '日']];

    Antu.openModal({
      title: '快捷任务排期向导（3步批量生成日历任务）',
      wide: true,
      body: `<div id="wiz-content"></div>`,
      footer: `<div id="wiz-footer" class="flex gap-2 w-full justify-between"></div>`,
      onMount(el) {
        const content = el.querySelector('#wiz-content');
        const footer = el.querySelector('#wiz-footer');

        function renderStep() {
          const stepBar = `
            <div class="wizard-steps">
              <div class="w-step ${step === 1 ? 'active' : (step > 1 ? 'done' : '')}"><span class="w-step-num">1</span>任务信息</div>
              <div class="w-step ${step === 2 ? 'active' : (step > 2 ? 'done' : '')}"><span class="w-step-num">2</span>安排规则</div>
              <div class="w-step ${step === 3 ? 'active' : ''}"><span class="w-step-num">3</span>预览创建</div>
            </div>
          `;
          if (step === 1) {
            content.innerHTML = stepBar + `
              <div class="form-grid">
                <div class="form-field full">
                  <label class="form-label">任务名称（批量时可自动追加“第1节、第2节...”）</label>
                  <input id="wz-title" class="input" value="${esc(draft.baseTitle)}" placeholder="例如：高照资料分析精讲">
                </div>
                <div class="form-field">
                  <label class="form-label">任务类型 / 板块</label>
                  <select id="wz-module" class="select">
                    ${subjects.map((s) => `<option value="${s}" ${s === draft.module ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label class="form-label">每天开始时间</label>
                  <input id="wz-time" type="time" class="input" value="${esc(draft.startTime)}">
                </div>
                <div class="form-field">
                  <label class="form-label">单次时长（分钟）</label>
                  <input id="wz-duration" type="number" class="input" min="10" max="240" value="${draft.duration}">
                </div>
                <div class="form-field">
                  <label class="form-label">优先级</label>
                  <select id="wz-priority" class="select">
                    <option value="high" ${draft.priority === 'high' ? 'selected' : ''}>高优</option>
                    <option value="medium" ${draft.priority === 'medium' ? 'selected' : ''}>常规</option>
                    <option value="low" ${draft.priority === 'low' ? 'selected' : ''}>低优</option>
                  </select>
                </div>
                <div class="form-field full">
                  <label class="form-label">备注（可选）</label>
                  <textarea id="wz-note" class="textarea" rows="2" placeholder="如：先看方法课，做完立刻总结错题">${esc(draft.note)}</textarea>
                </div>
              </div>
              ${draft.customTitles ? `<div class="badge badge-info mt-2">已载入课程章节列表（共 ${draft.customTitles.length} 节未完成课程）</div>` : ''}
            `;
            footer.innerHTML = `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="wz-next">下一步 →</button>`;
            el.querySelector('#wz-next').onclick = () => {
              draft.baseTitle = el.querySelector('#wz-title').value.trim() || '学习任务';
              draft.module = el.querySelector('#wz-module').value;
              draft.startTime = el.querySelector('#wz-time').value || '09:00';
              draft.duration = Number(el.querySelector('#wz-duration').value) || 45;
              draft.priority = el.querySelector('#wz-priority').value;
              draft.note = el.querySelector('#wz-note').value.trim();
              step = 2;
              renderStep();
            };
          } else if (step === 2) {
            content.innerHTML = stepBar + `
              <div class="form-grid">
                <div class="form-field">
                  <label class="form-label">起始日期</label>
                  <input id="wz-start" type="date" class="input" value="${esc(draft.startDate)}">
                </div>
                <div class="form-field">
                  <label class="form-label">生成任务总数（天 / 课节）</label>
                  <input id="wz-count" type="number" class="input" min="1" max="60" value="${draft.count}">
                </div>
                <div class="form-field full">
                  <label class="form-label">自动跳过休息日（点击选中表示该星期不排任务）</label>
                  <div class="weekday-picker mt-2">
                    ${wkLabels.map(([val, lbl]) => `
                      <button type="button" class="day-toggle ${draft.restDays.includes(Number(val)) ? 'active' : ''}" data-day="${val}">${lbl}</button>
                    `).join('')}
                  </div>
                </div>
                ${!draft.customTitles ? `
                  <div class="form-field full">
                    <label class="flex items-center gap-2" style="cursor:pointer">
                      <input type="checkbox" id="wz-numbering" ${draft.numbering ? 'checked' : ''}>
                      <span>自动递增编号（如：${esc(draft.baseTitle)}（第1节）、（第2节）...）</span>
                    </label>
                  </div>` : ''}
              </div>
            `;
            el.querySelectorAll('.day-toggle').forEach((btn) => {
              btn.onclick = () => {
                const dv = Number(btn.getAttribute('data-day'));
                if (draft.restDays.includes(dv)) {
                  draft.restDays = draft.restDays.filter((x) => x !== dv);
                  btn.classList.remove('active');
                } else if (draft.restDays.length < 6) {
                  draft.restDays.push(dv);
                  btn.classList.add('active');
                } else {
                  Antu.toast('至少保留一个学习日', 'warning');
                }
              };
            });
            footer.innerHTML = `<button class="btn" id="wz-prev">← 上一步</button><button class="btn btn-primary" id="wz-next">预览排期 →</button>`;
            el.querySelector('#wz-prev').onclick = () => { step = 1; renderStep(); };
            el.querySelector('#wz-next').onclick = () => {
              draft.startDate = el.querySelector('#wz-start').value || Antu.Utils.toDateStr();
              draft.count = Math.max(1, Math.min(60, Number(el.querySelector('#wz-count').value) || 7));
              const numEl = el.querySelector('#wz-numbering');
              if (numEl) draft.numbering = numEl.checked;
              step = 3;
              renderStep();
            };
          } else {
            const generated = generateScheduleItems(draft);
            content.innerHTML = stepBar + `
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-bold">即将向日历写入 ${generated.length} 条任务</span>
                ${Antu.Utils.modBadge(draft.module)}
              </div>
              <div class="wizard-preview-list">
                ${generated.map((g, i) => `
                  <div class="flex items-center justify-between text-sm" style="padding:5px 8px;border-radius:6px;background:var(--surface-muted)">
                    <span><span class="num text-muted" style="margin-right:8px">${String(i + 1).padStart(2, '0')}</span>${esc(g.title)}</span>
                    <span class="num text-xs text-muted">${g.date} ${g.time} · ${g.duration}m</span>
                  </div>
                `).join('')}
              </div>
            `;
            footer.innerHTML = `<button class="btn" id="wz-prev">← 调整规则</button><button class="btn btn-primary" id="wz-commit">确认写入日历 (${generated.length}条)</button>`;
            el.querySelector('#wz-prev').onclick = () => { step = 2; renderStep(); };
            el.querySelector('#wz-commit').onclick = () => {
              generated.forEach((g) => Antu.state.todos.push({ id: Antu.Utils.uid('td'), ...g }));
              Antu.saveState();
              Antu.closeModal();
              Antu.toast(`已成功排入 ${generated.length} 条日历任务`, 'success');
              Antu.renderCurrentView();
            };
          }
        }
        renderStep();
      }
    });
  }

  function openDayModal(dateStr) {
    const esc = Antu.Utils.esc;
    const list = Antu.state.todos.filter((t) => t.date === dateStr);
    Antu.openModal({
      title: `${dateStr} · 学习安排`,
      body: `
        <div class="flex items-center justify-between mb-3">
          <span class="text-sm text-muted">共 ${list.length} 项任务，已完成 ${list.filter((x) => x.done).length} 项</span>
          <button class="btn btn-sm btn-primary" id="dm-add">+ 新增此日任务</button>
        </div>
        <div class="todo-list">
          ${list.length ? list.map((t) => `
            <div class="todo-row ${t.done ? 'done' : ''}">
              <button class="todo-check" data-dm-toggle="${esc(t.id)}">${t.done ? '✓' : ''}</button>
              <div class="todo-main">
                <div class="todo-title">${esc(t.title)}</div>
                <div class="todo-meta">${Antu.Utils.modBadge(t.module)} <span class="num">${esc(t.time || '09:00')}</span> <span class="num">${t.duration || 30}m</span></div>
              </div>
              <button class="icon-btn btn-xs" data-dm-del="${esc(t.id)}">🗑</button>
            </div>`).join('') : '<div class="empty-state"><p>该日暂时空闲，点右上角添加任务吧</p></div>'}
        </div>
      `,
      footer: `<button class="btn" data-close-modal>关闭</button>`,
      onMount(el) {
        el.querySelector('#dm-add').onclick = () => {
          Antu.closeModal();
          openTodoFormModal(null, dateStr);
        };
        el.querySelectorAll('[data-dm-toggle]').forEach((b) => {
          b.onclick = () => {
            const item = Antu.state.todos.find((x) => x.id === b.getAttribute('data-dm-toggle'));
            if (item) { item.done = !item.done; Antu.saveState(); openDayModal(dateStr); Antu.renderCurrentView(); }
          };
        });
        el.querySelectorAll('[data-dm-del]').forEach((b) => {
          b.onclick = () => {
            const id = b.getAttribute('data-dm-del');
            Antu.state.todos = Antu.state.todos.filter((x) => x.id !== id);
            Antu.saveState();
            openDayModal(dateStr);
            Antu.renderCurrentView();
          };
        });
      }
    });
  }

  function openExamsModal() {
    const esc = Antu.Utils.esc;
    const renderBody = () => {
      const exams = Antu.state.exams;
      return `
        <div class="flex flex-col gap-2 mb-4" style="display:flex;flex-direction:column;gap:8px">
          ${exams.map((ex) => {
            const days = Antu.Utils.daysBetween(ex.date);
            return `
              <div class="todo-row">
                <div class="todo-main">
                  <div class="todo-title">${esc(ex.name)} ${ex.isPrimary ? '<span class="badge badge-warm">主倒计时</span>' : ''}</div>
                  <div class="todo-meta num">目标日: ${esc(ex.date)} · 目标分: ${ex.targetScore || 70}分 · ${days >= 0 ? `剩余 ${days} 天` : `已过 ${-days} 天`}</div>
                </div>
                <div class="flex gap-2">
                  ${!ex.isPrimary ? `<button class="btn btn-xs" data-ex-primary="${esc(ex.id)}">设为主目标</button>` : ''}
                  <button class="btn btn-xs btn-danger" data-ex-del="${esc(ex.id)}">删除</button>
                </div>
              </div>
            `;
          }).join('') || '<p class="text-muted text-sm">暂无考试倒计时</p>'}
        </div>
        <div class="form-grid" style="padding-top:12px;border-top:1px dashed var(--border)">
          <div class="form-field">
            <label class="form-label">新增考试名称</label>
            <input id="ex-name" class="input" placeholder="如：2027山东省考">
          </div>
          <div class="form-field">
            <label class="form-label">考试日期</label>
            <input id="ex-date" type="date" class="input" value="${Antu.Utils.addDaysStr(Antu.Utils.toDateStr(), 120)}">
          </div>
          <div class="form-field">
            <label class="form-label">目标行测分数</label>
            <input id="ex-score" type="number" class="input" min="40" max="100" value="72">
          </div>
          <div class="form-field" style="justify-content:flex-end">
            <button class="btn btn-primary" id="ex-add-btn">+ 添加考试倒计时</button>
          </div>
        </div>
      `;
    };
    Antu.openModal({
      title: '管理多考试倒计时',
      body: `<div id="ex-mgr">${renderBody()}</div>`,
      footer: `<button class="btn" data-close-modal>完成</button>`,
      onMount(el) {
        function bind() {
          el.querySelectorAll('[data-ex-primary]').forEach((b) => {
            b.onclick = () => {
              const id = b.getAttribute('data-ex-primary');
              Antu.state.exams.forEach((x) => { x.isPrimary = x.id === id; });
              Antu.saveState();
              Antu.updateHeaderStatus();
              el.querySelector('#ex-mgr').innerHTML = renderBody();
              bind();
              Antu.renderCurrentView();
            };
          });
          el.querySelectorAll('[data-ex-del]').forEach((b) => {
            b.onclick = () => {
              const id = b.getAttribute('data-ex-del');
              Antu.state.exams = Antu.state.exams.filter((x) => x.id !== id);
              if (Antu.state.exams.length && !Antu.state.exams.some((x) => x.isPrimary)) {
                Antu.state.exams[0].isPrimary = true;
              }
              Antu.saveState();
              Antu.updateHeaderStatus();
              el.querySelector('#ex-mgr').innerHTML = renderBody();
              bind();
              Antu.renderCurrentView();
            };
          });
          el.querySelector('#ex-add-btn').onclick = () => {
            const name = el.querySelector('#ex-name').value.trim();
            const date = el.querySelector('#ex-date').value;
            const targetScore = Number(el.querySelector('#ex-score').value) || 70;
            if (!name || !date) return Antu.toast('请填写名称和日期', 'warning');
            Antu.state.exams.push({ id: Antu.Utils.uid('ex'), name, date, isPrimary: !Antu.state.exams.length, targetScore });
            Antu.saveState();
            Antu.updateHeaderStatus();
            el.querySelector('#ex-mgr').innerHTML = renderBody();
            bind();
            Antu.renderCurrentView();
          };
        }
        bind();
      }
    });
  }

  function render(root) {
    const state = Antu.state;
    const esc = Antu.Utils.esc;
    const today = Antu.Utils.toDateStr();
    const clk = formatClock();
    const primaryExam = state.exams.find((e) => e.isPrimary) || state.exams[0];
    const cdDays = primaryExam ? Antu.Utils.daysBetween(primaryExam.date) : null;
    const todayTodos = state.todos.filter((t) => t.date === today);
    const doneToday = todayTodos.filter((t) => t.done).length;
    const todayMin = state.studyLogs.filter((l) => l.date === today).reduce((s, l) => s + (l.minutes || 0), 0);
    const goalMin = state.settings.dailyGoalMin || 240;
    const dueMistakes = state.mistakes.filter((m) => m.reviewStage < 3 && m.dueDate <= today).length;
    const filtered = getFilteredTodos(state);
    const subjects = Antu.Knowledge.ALL_SUBJECTS;

    const calTitle = calMode === 'month'
      ? `${calAnchor.getFullYear()}年 ${calAnchor.getMonth() + 1}月`
      : calMode === 'week'
        ? `${calAnchor.getFullYear()}年 第${Math.ceil(calAnchor.getDate() / 7)}周`
        : Antu.Utils.toDateStr(calAnchor);

    root.innerHTML = `
      <!-- 顶部主工作区：左 Todo，右 时钟+倒计时+8快捷入口 -->
      <div class="dash-top-grid">
        <section class="card todo-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Todo List（今日任务） <span class="badge badge-warm num">${doneToday}/${todayTodos.length}</span></h2>
              <div class="card-subtitle">今日已专注 ${todayMin} / ${goalMin} 分钟 · 待复盘错题 ${dueMistakes} 道</div>
            </div>
            <div class="flex gap-2">
              <button class="btn btn-sm btn-primary" id="btn-batch-add">＋ 批量添加任务</button>
              <button class="btn btn-sm" id="btn-new-todo">新建</button>
            </div>
          </div>

          <div class="todo-toolbar">
            <select id="todo-filter" class="select select-sm" title="筛选">
              <option value="all" ${todoFilter === 'all' ? 'selected' : ''}>筛选：全部</option>
              <option value="pending" ${todoFilter === 'pending' ? 'selected' : ''}>未完成</option>
              <option value="done" ${todoFilter === 'done' ? 'selected' : ''}>已完成</option>
              ${subjects.map((s) => `<option value="${s}" ${todoFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <select id="todo-group" class="select select-sm" title="分组">
              <option value="none" ${todoGroup === 'none' ? 'selected' : ''}>分组：无</option>
              <option value="module" ${todoGroup === 'module' ? 'selected' : ''}>按板块</option>
              <option value="priority" ${todoGroup === 'priority' ? 'selected' : ''}>按优先级</option>
            </select>
            <select id="todo-sort" class="select select-sm" title="排序">
              <option value="default" ${todoSort === 'default' ? 'selected' : ''}>排序：默认</option>
              <option value="priority" ${todoSort === 'priority' ? 'selected' : ''}>按优先级</option>
              <option value="duration" ${todoSort === 'duration' ? 'selected' : ''}>按时长</option>
            </select>
            <input id="todo-search" class="input input-sm" style="flex:1;min-width:120px" placeholder="搜索今日任务..." value="${esc(todoSearch)}">
          </div>

          <div class="todo-list" id="todo-list-container">${renderTodoRows(filtered)}</div>

          <div class="todo-quick-add">
            <input id="quick-todo-input" class="input" placeholder="快速添加一行任务，回车保存（自动识别模块）...">
            <button class="btn btn-primary" id="btn-quick-todo">添加</button>
          </div>
        </section>

        <div class="dash-right-stack">
          <div class="clock-countdown-row">
            <div class="card clock-card">
              <div class="clock-head">
                <span class="clock-greeting"><span class="live-dot"></span><span id="live-clock-greeting">${clk.greeting}</span></span>
                <span class="badge badge-muted">离线</span>
              </div>
              <div class="clock-body">
                <div>
                  <div class="clock-time" id="live-clock-time">${clk.time}</div>
                  <div class="clock-date" id="live-clock-date">${clk.date}</div>
                </div>
                <div class="goal-mini-ring" title="今日学习目标达成率">
                  <svg width="56" height="56" viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r="23" fill="none" stroke="var(--surface-muted)" stroke-width="5"/>
                    <circle cx="28" cy="28" r="23" fill="none" stroke="var(--primary)" stroke-width="5" stroke-linecap="round"
                      stroke-dasharray="${(2 * Math.PI * 23).toFixed(2)}"
                      stroke-dashoffset="${(2 * Math.PI * 23 * (1 - Math.min(1, todayMin / goalMin))).toFixed(2)}"/>
                  </svg>
                  <span>${Math.min(100, Math.round((todayMin / goalMin) * 100))}%</span>
                </div>
              </div>
            </div>

            <div class="card countdown-card" id="dash-cd-card" role="button" tabindex="0" title="点击切换或管理倒计时">
              <div class="cd-head">
                <span class="cd-name">${primaryExam ? esc(primaryExam.name) : '设置目标考试'}</span>
                <span class="cd-manage-link">管理 ▸</span>
              </div>
              <div class="cd-days-wrap">
                <span class="cd-days">${cdDays !== null ? Math.max(0, cdDays) : '--'}</span>
                <span class="cd-unit">天</span>
              </div>
              <div class="cd-meta">${primaryExam ? `${esc(primaryExam.date)} · 目标 ${primaryExam.targetScore || 70}分` : '点击添加国考/省考日期'}</div>
              ${primaryExam ? `<div class="progress-track mt-2"><div class="progress-fill" style="width:${Math.max(6, Math.min(100, Math.round(100 - (Math.max(0, cdDays) / 180) * 100)))}%"></div></div>` : ''}
            </div>
          </div>

          <!-- 8大快捷入口（柔和微彩圆角方块图标） -->
          <section class="card quick-grid-card">
            <div class="card-header" style="margin-bottom:10px">
              <h2 class="card-title">快捷工作台</h2>
              <span class="card-subtitle">高频录入一键直达</span>
            </div>
            <div class="quick-grid">
              <button class="quick-item" data-quick="batch">
                <div class="quick-circle qt-bronze"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M5 3v3M3.5 4.5h3"/></svg></div><span>文本智能录入</span>
              </button>
              <button class="quick-item" data-quick="wizard">
                <div class="quick-circle qt-blue"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></div><span>重复任务向导</span>
              </button>
              <button class="quick-item" data-quick="drill">
                <div class="quick-circle qt-emerald"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="8"/><line x1="18" y1="20" x2="18" y2="4"/></svg></div><span>录入刷题数据</span>
              </button>
              <button class="quick-item" data-quick="mistake">
                <div class="quick-circle qt-rose"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></div><span>上传行测错题</span>
              </button>
              <button class="quick-item" data-quick="mock">
                <div class="quick-circle qt-violet"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg></div><span>录入行测套卷</span>
              </button>
              <button class="quick-item" data-quick="exam">
                <div class="quick-circle qt-teal"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/></svg></div><span>设置倒计时</span>
              </button>
              <button class="quick-item" data-quick="math">
                <div class="quick-circle qt-amber"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div><span>速算热身5分</span>
              </button>
              <button class="quick-item" data-quick="shenlun">
                <div class="quick-circle qt-orange"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></div><span>新建申论练笔</span>
              </button>
            </div>
          </section>

          <!-- 进度速览条 -->
          <section class="card" style="padding:15px 18px">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-bold">今日学习目标达成</span>
              <span class="num text-xs text-muted">${todayMin} / ${goalMin} 分钟 (${Math.min(100, Math.round((todayMin / goalMin) * 100))}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.min(100, Math.round((todayMin / goalMin) * 100))}%"></div>
            </div>
            <div class="flex items-center justify-between mt-3 text-xs text-muted">
              <span>最新模考：<strong style="color:var(--text)">${state.mockPapers.length ? state.mockPapers[state.mockPapers.length - 1].totalScore + ' 分' : '暂无'}</strong></span>
              <span>待复盘错题：<strong style="color:var(--danger)">${dueMistakes} 道</strong></span>
              <span>申论练笔：<strong style="color:var(--text)">${state.shenlunPractices.length} 篇</strong></span>
            </div>
          </section>
        </div>
      </div>

      <!-- 下方：学习日历 -->
      <section class="card">
        <div class="calendar-header">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="card-title">学习日历</h2>
            <button class="btn btn-sm" id="cal-prev">‹</button>
            <button class="btn btn-sm" id="cal-today">今天</button>
            <button class="btn btn-sm" id="cal-next">›</button>
            <span class="font-bold num" style="margin-left:4px">${calTitle}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button class="btn btn-sm btn-primary" id="cal-wizard-btn">✦ 3步排期向导</button>
            <div class="subtabs" style="margin:0;padding:3px">
              <button class="subtab ${calMode === 'day' ? 'active' : ''}" data-cal-mode="day" style="padding:4px 10px;font-size:12px">日</button>
              <button class="subtab ${calMode === 'week' ? 'active' : ''}" data-cal-mode="week" style="padding:4px 10px;font-size:12px">周</button>
              <button class="subtab ${calMode === 'month' ? 'active' : ''}" data-cal-mode="month" style="padding:4px 10px;font-size:12px">月</button>
            </div>
          </div>
        </div>
        <div id="calendar-body">${renderCalendarInner(state)}</div>
      </section>
    `;

    // 响应式：窗口缩回窄屏时自动关闭桌面固定侧栏状态
    if (!Antu._resizeBound) {
      Antu._resizeBound = true;
      window.addEventListener('resize', () => {
        if (window.innerWidth <= 900) {
          document.getElementById('app').classList.remove('sidebar-collapsed');
        }
      });
    }
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(() => {
      const tEl = document.getElementById('live-clock-time');
      const dEl = document.getElementById('live-clock-date');
      const gEl = document.getElementById('live-clock-greeting');
      if (!tEl) { clearInterval(clockTimer); clockTimer = null; return; }
      const c = formatClock();
      tEl.textContent = c.time;
      dEl.textContent = c.date;
      if (gEl) gEl.textContent = c.greeting;
    }, 1000);

    // 绑定事件
    root.querySelector('#btn-batch-add').onclick = openBatchAddModal;
    root.querySelector('#btn-new-todo').onclick = () => openTodoFormModal();
    root.querySelector('#dash-cd-card').onclick = openExamsModal;
    root.querySelector('#cal-wizard-btn').onclick = () => openScheduleWizard();

    const doQuickAdd = () => {
      const inp = root.querySelector('#quick-todo-input');
      const txt = inp.value.trim();
      if (!txt) return;
      const parsed = parseBatchTasks(txt, today);
      parsed.forEach((p) => Antu.state.todos.push({ id: Antu.Utils.uid('td'), ...p, done: false, repeat: 'none' }));
      Antu.saveState();
      inp.value = '';
      Antu.toast('已添加今日任务', 'success');
      Antu.renderCurrentView();
    };
    root.querySelector('#btn-quick-todo').onclick = doQuickAdd;
    root.querySelector('#quick-todo-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doQuickAdd();
    });

    root.querySelector('#todo-filter').onchange = (e) => { todoFilter = e.target.value; root.querySelector('#todo-list-container').innerHTML = renderTodoRows(getFilteredTodos(Antu.state)); bindTodoActions(root); };
    root.querySelector('#todo-group').onchange = (e) => { todoGroup = e.target.value; root.querySelector('#todo-list-container').innerHTML = renderTodoRows(getFilteredTodos(Antu.state)); bindTodoActions(root); };
    root.querySelector('#todo-sort').onchange = (e) => { todoSort = e.target.value; root.querySelector('#todo-list-container').innerHTML = renderTodoRows(getFilteredTodos(Antu.state)); bindTodoActions(root); };
    root.querySelector('#todo-search').oninput = (e) => { todoSearch = e.target.value; root.querySelector('#todo-list-container').innerHTML = renderTodoRows(getFilteredTodos(Antu.state)); bindTodoActions(root); };

    bindTodoActions(root);

    // 快捷宫格
    root.querySelectorAll('[data-quick]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.getAttribute('data-quick');
        if (k === 'batch') openBatchAddModal();
        else if (k === 'wizard') openScheduleWizard();
        else if (k === 'drill') Antu.navigate('xingce', 'table', () => Antu.Modules.xingce.openDrillModal && Antu.Modules.xingce.openDrillModal());
        else if (k === 'mistake') Antu.navigate('xingce', 'mistakes', () => Antu.Modules.xingce.openMistakeModal && Antu.Modules.xingce.openMistakeModal());
        else if (k === 'mock') Antu.navigate('xingce', 'table', () => Antu.Modules.xingce.openMockModal && Antu.Modules.xingce.openMockModal());
        else if (k === 'exam') openExamsModal();
        else if (k === 'math') Antu.navigate('xingce', 'math');
        else if (k === 'shenlun') Antu.navigate('shenlun', 'practice');
      };
    });

    // 日历控制
    root.querySelector('#cal-prev').onclick = () => {
      if (calMode === 'month') calAnchor.setMonth(calAnchor.getMonth() - 1);
      else if (calMode === 'week') calAnchor.setDate(calAnchor.getDate() - 7);
      else calAnchor.setDate(calAnchor.getDate() - 1);
      render(root);
    };
    root.querySelector('#cal-next').onclick = () => {
      if (calMode === 'month') calAnchor.setMonth(calAnchor.getMonth() + 1);
      else if (calMode === 'week') calAnchor.setDate(calAnchor.getDate() + 7);
      else calAnchor.setDate(calAnchor.getDate() + 1);
      render(root);
    };
    root.querySelector('#cal-today').onclick = () => { calAnchor = new Date(); render(root); };
    root.querySelectorAll('[data-cal-mode]').forEach((b) => {
      b.onclick = () => { calMode = b.getAttribute('data-cal-mode'); render(root); };
    });
    root.querySelectorAll('[data-action="open-day"]').forEach((el) => {
      el.onclick = () => openDayModal(el.getAttribute('data-date'));
    });
    root.querySelectorAll('[data-action="add-todo-date"]').forEach((el) => {
      el.onclick = () => openTodoFormModal(null, el.getAttribute('data-date'));
    });
  }

  function bindTodoActions(root) {
    root.querySelectorAll('[data-action="toggle-todo"]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const t = Antu.state.todos.find((x) => x.id === b.getAttribute('data-id'));
        if (t) {
          t.done = !t.done;
          Antu.saveState();
          Antu.renderCurrentView();
        }
      };
    });
    root.querySelectorAll('[data-action="edit-todo"]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const t = Antu.state.todos.find((x) => x.id === b.getAttribute('data-id'));
        if (t) openTodoFormModal(t);
      };
    });
    root.querySelectorAll('[data-action="del-todo"]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.getAttribute('data-id');
        Antu.state.todos = Antu.state.todos.filter((x) => x.id !== id);
        Antu.saveState();
        Antu.toast('已删除任务');
        Antu.renderCurrentView();
      };
    });
    root.querySelectorAll('[data-action="focus-todo"]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const t = Antu.state.todos.find((x) => x.id === b.getAttribute('data-id'));
        if (t && Antu.Modules.focus && Antu.Modules.focus.bindTodo) {
          Antu.Modules.focus.bindTodo(t);
          Antu.navigate('focus');
        }
      };
    });
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.dashboard = {
    render,
    parseBatchTasks,
    generateScheduleItems,
    openScheduleWizard,
    openExamsModal,
    openBatchAddModal,
    openTodoFormModal
  };
})(window);
