/* =====================================================================
 * app.js — 全局路由、侧栏导航、主题切换、弹窗系统、设置备份与快捷键
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  const SVG_MOON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const SVG_SUN = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

  const NAV_DEF = [
    { id: 'dashboard', label: '首页', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>', subtitle: '今日任务、时钟倒计时与学习日历' },
    { id: 'focus', label: '专注时钟', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/></svg>', subtitle: '番茄钟、行测/申论全真限时与离线白噪音' },
    { id: 'records', label: '学习记录', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>', subtitle: '36周热力图、科目投入与每日复盘手记' },
    {
      id: 'plan', label: '计划和课程', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>', subtitle: '课程进度追踪、三阶段攻略与公式方法卡',
      subs: [
        { id: 'courses', label: '课程进度追踪' },
        { id: 'strategy', label: '备考攻略路线' },
        { id: 'methods', label: '方法卡与公式' }
      ]
    },
    {
      id: 'xingce', label: '行测 · 职测', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>', subtitle: '模考可视化、错题间隔复盘与速算训练',
      subs: [
        { id: 'table', label: '数据总表' },
        { id: 'mockviz', label: '套卷数据可视化' },
        { id: 'dailyviz', label: '日常数据可视化' },
        { id: 'mistakes', label: '错题复盘' },
        { id: 'math', label: '速算实验室' }
      ]
    },
    {
      id: 'shenlun', label: '申论 · 综应', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>', subtitle: '方格字数计数、采分点核对与离线诊断',
      subs: [
        { id: 'practice', label: '练笔与答案对比' },
        { id: 'grade', label: '智能批改与诊断' },
        { id: 'history', label: '作答历史与进度' }
      ]
    },
    {
      id: 'accumulate', label: '积累板块', icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>', subtitle: '高频成语闪卡、申论素材、公文模板与政治理论',
      subs: [
        { id: 'idioms', label: '高频成语辨析' },
        { id: 'materials', label: '申论素材公文' },
        { id: 'politics', label: '政治理论记忆' }
      ]
    }
  ];

  Antu.currentView = 'dashboard';
  Antu.currentSub = {};
  Antu.state = null;

  function toast(msg, type = 'info') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2900);
  }

  function openModal({ title, body, footer = '', wide = false, onMount }) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = `
      <div class="modal-dialog ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">${Antu.Utils.esc(title)}</h3>
          <button class="icon-btn btn-xs" data-close-modal aria-label="关闭">✕</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>
    `;
    root.classList.add('open');
    root.setAttribute('aria-hidden', 'false');
    root.querySelectorAll('[data-close-modal]').forEach((b) => { b.onclick = closeModal; });
    root.onclick = (e) => { if (e.target === root) closeModal(); };
    if (typeof onMount === 'function') onMount(root.querySelector('.modal-dialog'));
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.classList.remove('open');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const icon = document.getElementById('theme-icon');
    if (icon) icon.innerHTML = t === 'dark' ? SVG_SUN : SVG_MOON;
  }

  const AI_PRESETS = [
    { id: 'custom', label: '自定义接口', endpoint: '', model: '' },
    { id: 'deepseek', label: 'DeepSeek 官方', endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { id: 'kimi', label: 'Kimi (Moonshot)', endpoint: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    { id: 'qwen', label: '通义千问 (DashScope)', endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    { id: 'zhipu', label: '智谱 GLM', endpoint: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    { id: 'openai', label: 'OpenAI 官方', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }
  ];

  // 纯逻辑：判断是否需要显示“超过7天未备份”提醒
  function needsBackupReminder(state, nowMs = Date.now()) {
    if (!state || !state.meta || state.meta.isDemo) return false;
    const activity = (state.todos?.length || 0) + (state.studyLogs?.length || 0) + (state.mistakes?.length || 0) + (state.mockPapers?.length || 0);
    if (activity < 3) return false;
    const dismissedAt = state.meta.backupBannerDismissedAt ? Date.parse(state.meta.backupBannerDismissedAt) : 0;
    if (dismissedAt && (nowMs - dismissedAt) < 86400000) return false;
    const refStr = state.meta.lastBackupAt || state.meta.createdAt;
    const refMs = refStr ? Date.parse(refStr) : 0;
    if (!refMs || isNaN(refMs)) return false;
    return (nowMs - refMs) >= 7 * 86400000;
  }

  function isInAppBrowser() {
    try {
      return /MicroMessenger|XiaoHongShu|Weibo|QQ\//i.test(navigator.userAgent || '');
    } catch (_) {
      return false;
    }
  }

  function printSheet(html) {
    const sheet = document.getElementById('print-sheet');
    if (!sheet) return;
    sheet.innerHTML = html;
    document.body.classList.add('printing-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-sheet');
      sheet.innerHTML = '';
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
    } catch (_) {}
    // 兜底：部分环境不触发 afterprint（留足时间供打印预览渲染）
    setTimeout(cleanup, 15000);
  }

  function syncMobileTabbar() {
    const bar = document.getElementById('mobile-tabbar');
    if (!bar) return;
    const v = Antu.currentView;
    const mapped = ['dashboard', 'focus', 'xingce', 'shenlun'].includes(v) ? v : 'more';
    bar.querySelectorAll('[data-mtab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mtab') === mapped);
    });
  }

  function updateHeaderStatus() {
    const state = Antu.state;
    const primary = state.exams.find((e) => e.isPrimary) || state.exams[0];
    const cdText = document.getElementById('topbar-cd-text');
    const sbName = document.getElementById('sidebar-cd-name');
    const sbDays = document.getElementById('sidebar-cd-days');
    if (primary) {
      const days = Math.max(0, Antu.Utils.daysBetween(primary.date));
      if (cdText) cdText.textContent = `${primary.name} · 剩 ${days} 天`;
      if (sbName) sbName.textContent = primary.name;
      if (sbDays) sbDays.textContent = String(days);
    } else {
      if (cdText) cdText.textContent = '设置考试倒计时';
      if (sbName) sbName.textContent = '未设倒计时';
      if (sbDays) sbDays.textContent = '--';
    }
    const banner = document.getElementById('demo-banner');
    if (banner) {
      banner.hidden = !(state.meta && state.meta.isDemo && !state.meta.demoBannerDismissed);
    }
    const alertBanner = document.getElementById('backup-alert-banner');
    const alertBadge = document.getElementById('backup-alert-badge');
    const alertText = document.getElementById('backup-alert-text');
    const backupNowBtn = document.getElementById('btn-backup-now');
    if (alertBanner && alertBadge && alertText && backupNowBtn) {
      const inAppDismissed = state.meta && state.meta.inAppBannerDismissed;
      if (isInAppBrowser() && !inAppDismissed) {
        alertBanner.hidden = false;
        alertBadge.textContent = '浏览器提示';
        alertText.textContent = '检测到当前为微信/App内置浏览器，清理缓存可能导致本地备考数据丢失，建议点击右上角用系统浏览器（Chrome/Safari）打开。';
        backupNowBtn.hidden = true;
      } else if (needsBackupReminder(state)) {
        const last = state.meta.lastBackupAt ? state.meta.lastBackupAt.slice(0, 10) : '从未备份';
        alertBanner.hidden = false;
        alertBadge.textContent = '防丢提醒';
        alertText.textContent = `距离上次离线备份已超过 7 天（上次：${last}）。数据仅存在本机浏览器，建议及时导出一份 JSON 备份防丢失。`;
        backupNowBtn.hidden = false;
      } else {
        alertBanner.hidden = true;
      }
    }
    if (Antu.Modules.focus && Antu.Modules.focus.updateTopbarPill) {
      Antu.Modules.focus.updateTopbarPill();
    }
    syncMobileTabbar();
  }

  function renderSidebar() {
    const nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    const today = Antu.Utils.toDateStr();
    const dueMistakes = Antu.state.mistakes.filter((m) => m.reviewStage < 3 && m.dueDate <= today).length;
    nav.innerHTML = NAV_DEF.map((item) => {
      const isActive = Antu.currentView === item.id;
      const curSub = Antu.currentSub[item.id] || (item.subs && item.subs[0].id);
      return `
        <div class="nav-group">
          <button class="nav-item ${isActive ? 'active' : ''}" data-nav="${item.id}">
            <span class="nav-ico">${item.icon}</span>
            <span>${item.label}</span>
            ${item.id === 'xingce' && dueMistakes > 0 ? `<span class="nav-badge" title="今日到期错题">${dueMistakes}</span>` : ''}
          </button>
          ${item.subs && isActive ? `
            <div class="nav-sub-list">
              ${item.subs.map((s) => `
                <button class="nav-sub-item ${curSub === s.id ? 'active' : ''}" data-nav="${item.id}" data-sub="${s.id}">
                  <span>${s.label}</span>
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    nav.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => {
        const view = btn.getAttribute('data-nav');
        const sub = btn.getAttribute('data-sub') || undefined;
        navigate(view, sub);
        document.getElementById('app').classList.remove('sidebar-mobile-open');
      };
    });
    syncMobileTabbar();
  }

  function syncSubTab(view, sub) {
    Antu.currentSub[view] = sub;
    renderSidebar();
  }

  function renderCurrentView() {
    const root = document.getElementById('view-root');
    if (!root) return;
    const def = NAV_DEF.find((n) => n.id === Antu.currentView) || NAV_DEF[0];
    document.getElementById('page-title').textContent = def.label;
    document.getElementById('page-subtitle').textContent = def.subtitle;
    renderSidebar();
    updateHeaderStatus();
    const mod = Antu.Modules[Antu.currentView];
    if (mod && typeof mod.render === 'function') {
      mod.render(root, Antu.currentSub[Antu.currentView]);
    }
  }

  function navigate(viewId, subId, afterRender) {
    Antu.currentView = NAV_DEF.some((n) => n.id === viewId) ? viewId : 'dashboard';
    if (subId) Antu.currentSub[Antu.currentView] = subId;
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (typeof afterRender === 'function') setTimeout(afterRender, 0);
  }

  async function quickExport(includeImages = true) {
    try {
      const json = await Antu.Storage.exportBackup(Antu.state, includeImages);
      const name = `岸途公考备份_${Antu.Utils.toDateStr()}.json`;
      Antu.Storage.downloadFile(name, json);
      Antu.state.meta = Antu.state.meta || {};
      Antu.state.meta.lastBackupAt = new Date().toISOString();
      Antu.state.meta.backupBannerDismissedAt = null;
      Antu.saveState();
      updateHeaderStatus();
      toast(`已导出离线备份：${name}`, 'success');
    } catch (e) {
      toast('导出失败：' + e.message, 'error');
    }
  }

  function openOnboardingModal() {
    const today = Antu.Utils.toDateStr();
    const defaultDate = Antu.Utils.addDaysStr(today, 95);
    openModal({
      title: '欢迎来到岸途 · 15秒开启你的备考工作台',
      body: `
        <p class="text-sm text-muted mb-3">所有数据均 <strong>100% 保存在本机浏览器</strong>，无需注册账号，支持离线使用与一键导出备份。</p>
        <div class="form-grid mb-3">
          <div class="form-field full">
            <label class="form-label">目标考试类型</label>
            <div class="flex gap-2 flex-wrap mb-2" id="ob-presets">
              <button type="button" class="chip active" data-ob-name="2027国考笔试" data-ob-score="72" data-ob-days="95">国考笔试</button>
              <button type="button" class="chip" data-ob-name="2027省考联考" data-ob-score="74" data-ob-days="150">省考联考</button>
              <button type="button" class="chip" data-ob-name="事业单位统考" data-ob-score="76" data-ob-days="60">事业单位</button>
            </div>
            <input id="ob-name" class="input" value="2027国考笔试" placeholder="输入自定义考试名称">
          </div>
          <div class="form-field">
            <label class="form-label">预计考试日期</label>
            <input id="ob-date" type="date" class="input" value="${defaultDate}">
          </div>
          <div class="form-field">
            <label class="form-label">行测目标分数</label>
            <input id="ob-score" type="number" class="input" min="40" max="100" value="72">
          </div>
        </div>
        <div class="review-q-box text-xs">
          提示：点击下方「创建我的空白工作台」将直接开始记录你的真实数据；也可以先浏览背景里的完整示范数据。
        </div>
      `,
      footer: `
        <button class="btn" id="ob-keep-demo">先体验示范数据</button>
        <button class="btn btn-primary" id="ob-start-fresh">立即创建我的空白工作台</button>
      `,
      onMount(el) {
        el.querySelectorAll('[data-ob-name]').forEach((btn) => {
          btn.onclick = () => {
            el.querySelectorAll('[data-ob-name]').forEach((x) => x.classList.remove('active'));
            btn.classList.add('active');
            el.querySelector('#ob-name').value = btn.getAttribute('data-ob-name');
            el.querySelector('#ob-score').value = btn.getAttribute('data-ob-score');
            el.querySelector('#ob-date').value = Antu.Utils.addDaysStr(today, Number(btn.getAttribute('data-ob-days')) || 95);
          };
        });
        el.querySelector('#ob-keep-demo').onclick = () => {
          Antu.state.meta.onboarded = true;
          Antu.saveState();
          closeModal();
          renderCurrentView();
        };
        el.querySelector('#ob-start-fresh').onclick = async () => {
          const examName = el.querySelector('#ob-name').value.trim() || '2027国考笔试';
          const examDate = el.querySelector('#ob-date').value || defaultDate;
          const targetScore = Math.max(40, Math.min(100, Number(el.querySelector('#ob-score').value) || 72));
          await Antu.Storage.clearAllImages();
          const fresh = Antu.Utils.createEmptyState();
          fresh.meta.onboarded = true;
          fresh.settings.targetScore = targetScore;
          fresh.exams = [{ id: Antu.Utils.uid('ex'), name: examName, date: examDate, isPrimary: true, targetScore }];
          Antu.state = fresh;
          if (Antu.Modules.shenlun && Antu.Modules.shenlun.resetEditor) Antu.Modules.shenlun.resetEditor();
          Antu.saveState();
          closeModal();
          toast(`已创建「${examName}」专属工作台，祝成功上岸！`, 'success');
          renderCurrentView();
        };
      }
    });
  }

  function openSettingsModal() {
    const s = Antu.state.settings;
    const esc = Antu.Utils.esc;
    openModal({
      title: '系统设置、离线备份与开源致谢',
      wide: true,
      body: `
        <div class="form-grid mb-4">
          <div class="form-field">
            <label class="form-label">目标行测分数线（用于趋势图基线）</label>
            <input id="st-target" type="number" class="input" min="40" max="100" value="${s.targetScore || 70}">
          </div>
          <div class="form-field">
            <label class="form-label">每日学习时长目标（分钟）</label>
            <input id="st-goal" type="number" class="input" min="30" max="720" value="${s.dailyGoalMin || 240}">
          </div>
          <div class="form-field">
            <label class="form-label">外观主题</label>
            <select id="st-theme" class="select">
              <option value="light" ${s.theme !== 'dark' ? 'selected' : ''}>暖米灰浅色（默认）</option>
              <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>暖炭黑深色（护眼）</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">昵称</label>
            <input id="st-name" class="input" value="${esc(s.userName || '岸途学员')}">
          </div>
        </div>

        <div class="review-q-box mb-4">
          <div class="font-bold mb-2">离线数据备份与迁移（100% 本地隐私）</div>
          <div class="flex gap-2 flex-wrap">
            <button class="btn btn-sm btn-primary" id="st-exp-full">⬇ 导出完整备份（含错题截图）</button>
            <button class="btn btn-sm" id="st-exp-lite">⬇ 导出轻量 JSON</button>
            <label class="btn btn-sm" style="cursor:pointer">
              ⬆ 导入恢复备份
              <input type="file" id="st-imp-file" accept=".json,application/json" hidden>
            </label>
            <button class="btn btn-sm btn-danger" id="st-reset-demo">重置为示范数据</button>
            <button class="btn btn-sm btn-danger" id="st-wipe-all">清空全部数据</button>
          </div>
        </div>

        <div class="review-q-box mb-4">
          <div class="font-bold mb-2">可选 · 申论 BYOK AI 批改接口（默认离线无需填写）</div>
          <div class="form-grid">
            <div class="form-field full">
              <label class="form-label">快速选择常用服务商预设</label>
              <select id="st-ai-preset" class="select">
                ${AI_PRESETS.map((p) => `<option value="${p.id}" ${s.aiEndpoint === p.endpoint && p.endpoint ? 'selected' : ''}>${p.label}</option>`).join('')}
              </select>
            </div>
            <div class="form-field full">
              <label class="form-label">OpenAI 兼容 API Base URL</label>
              <input id="st-ai-url" class="input" value="${esc(s.aiEndpoint || '')}" placeholder="例如：https://api.deepseek.com/v1">
            </div>
            <div class="form-field">
              <label class="form-label">API Key（仅存本机浏览器）</label>
              <input id="st-ai-key" type="password" class="input" value="${esc(s.aiApiKey || '')}" placeholder="sk-...">
            </div>
            <div class="form-field">
              <label class="form-label">模型名称</label>
              <input id="st-ai-model" class="input" value="${esc(s.aiModel || 'gpt-4o-mini')}">
            </div>
          </div>
          <div class="text-xs text-muted mt-2">注意：纯前端直连第三方接口可能受目标服务 CORS 跨域策略限制；离线本地诊断与“复制专业 Prompt”始终 100% 可用。</div>
        </div>

        <div class="text-xs text-muted" style="line-height:1.7">
          <strong>开源社区致谢与灵感来源：</strong>本系统采用零依赖离线单文件 HTML 架构，设计灵感与方法论整理致敬中国公考开源社区——<code>gongkao-shangantong</code>（上岸通离线PWA）、<code>gongkao-lianxi</code>（砚习方法卡与复练）、<code>kaogongxuanx</code>（答岸全端错题思路）、<code>huasheng13-skill</code>（资料分析ABRX/415速算体系）、<code>GongkaoNaoku</code>（间隔重复机制）、<code>coder2gwy</code>（结构化备考路线）及 <code>shenlun-review-pro</code>（申论采分诊断规范）。
        </div>
      `,
      footer: `<button class="btn" data-close-modal>关闭</button><button class="btn btn-primary" id="st-save">保存设置</button>`,
      onMount(el) {
        el.querySelector('#st-ai-preset').onchange = (e) => {
          const p = AI_PRESETS.find((x) => x.id === e.target.value);
          if (p && p.endpoint) {
            el.querySelector('#st-ai-url').value = p.endpoint;
            el.querySelector('#st-ai-model').value = p.model;
          }
        };
        el.querySelector('#st-exp-full').onclick = () => quickExport(true);
        el.querySelector('#st-exp-lite').onclick = () => quickExport(false);
        el.querySelector('#st-imp-file').onchange = async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          try {
            const text = await f.text();
            Antu.state = await Antu.Storage.importBackup(text);
            if (Antu.Modules.shenlun && Antu.Modules.shenlun.resetEditor) Antu.Modules.shenlun.resetEditor();
            applyTheme(Antu.state.settings.theme);
            closeModal();
            toast('备份恢复成功！', 'success');
            renderCurrentView();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
        el.querySelector('#st-reset-demo').onclick = async () => {
          if (!confirm('确认用示范数据覆盖当前内容吗？建议先导出备份。')) return;
          await Antu.Storage.clearAllImages();
          Antu.state = Antu.Utils.createDemoState();
          if (Antu.Modules.shenlun && Antu.Modules.shenlun.resetEditor) Antu.Modules.shenlun.resetEditor();
          Antu.saveState();
          closeModal();
          toast('已恢复示范数据', 'success');
          renderCurrentView();
        };
        el.querySelector('#st-wipe-all').onclick = async () => {
          if (!confirm('确认清空全部任务、记录、错题和图片吗？此操作不可撤销。')) return;
          await Antu.Storage.clearAllImages();
          Antu.state = Antu.Utils.createEmptyState();
          if (Antu.Modules.shenlun && Antu.Modules.shenlun.resetEditor) Antu.Modules.shenlun.resetEditor();
          Antu.saveState();
          closeModal();
          toast('已清空全部数据，开启你的全新备考！', 'success');
          renderCurrentView();
        };
        el.querySelector('#st-save').onclick = () => {
          Antu.state.settings.targetScore = Math.max(40, Math.min(100, Number(el.querySelector('#st-target').value) || 70));
          Antu.state.settings.dailyGoalMin = Math.max(30, Math.min(720, Number(el.querySelector('#st-goal').value) || 240));
          Antu.state.settings.theme = el.querySelector('#st-theme').value;
          Antu.state.settings.userName = el.querySelector('#st-name').value.trim() || '岸途学员';
          Antu.state.settings.aiEndpoint = el.querySelector('#st-ai-url').value.trim();
          Antu.state.settings.aiApiKey = el.querySelector('#st-ai-key').value.trim();
          Antu.state.settings.aiModel = el.querySelector('#st-ai-model').value.trim() || 'gpt-4o-mini';
          Antu.saveState();
          applyTheme(Antu.state.settings.theme);
          closeModal();
          toast('设置已保存', 'success');
          renderCurrentView();
        };
      }
    });
  }

  function openQuickJump() {
    const shortcuts = [];
    NAV_DEF.forEach((n) => {
      shortcuts.push({ label: n.label, sub: n.subtitle, view: n.id });
      if (n.subs) n.subs.forEach((s) => shortcuts.push({ label: `${n.label} / ${s.label}`, sub: '直达子模块', view: n.id, subId: s.id }));
    });
    shortcuts.push({ label: '快速操作：新建学习任务', sub: '首页', action: () => { navigate('dashboard'); Antu.Modules.dashboard.openTodoFormModal(); } });
    shortcuts.push({ label: '快速操作：3步排期向导', sub: '学习日历', action: () => { navigate('dashboard'); Antu.Modules.dashboard.openScheduleWizard(); } });
    shortcuts.push({ label: '快速操作：上传行测错题', sub: '行测错题复盘', action: () => navigate('xingce', 'mistakes', () => Antu.Modules.xingce.openMistakeModal()) });
    shortcuts.push({ label: '快速操作：导出离线备份 JSON', sub: '数据管理', action: () => quickExport(true) });

    openModal({
      title: '快速搜索与跳转（Ctrl + K）',
      body: `
        <input id="qj-input" class="input mb-3" placeholder="输入模块名、错题、速算、成语、申论..." autofocus>
        <div id="qj-list" style="max-height:320px;overflow-y:auto"></div>
      `,
      onMount(el) {
        const inp = el.querySelector('#qj-input');
        const listEl = el.querySelector('#qj-list');
        const draw = () => {
          const q = inp.value.trim().toLowerCase();
          const matched = shortcuts.filter((x) => !q || `${x.label} ${x.sub}`.toLowerCase().includes(q));
          listEl.innerHTML = matched.map((x, idx) => `
            <button class="quick-jump-item" data-qj="${idx}">
              <strong>${Antu.Utils.esc(x.label)}</strong>
              <span class="text-xs text-muted">${Antu.Utils.esc(x.sub)}</span>
            </button>
          `).join('') || '<div class="text-sm text-muted" style="padding:16px;text-align:center">无匹配项</div>';
          listEl.querySelectorAll('[data-qj]').forEach((b) => {
            b.onclick = () => {
              const target = matched[Number(b.getAttribute('data-qj'))];
              closeModal();
              if (target.action) target.action();
              else navigate(target.view, target.subId);
            };
          });
        };
        inp.oninput = draw;
        inp.focus();
        draw();
      }
    });
  }

  function init() {
    let isFirstLaunch = false;
    let loaded = Antu.Storage.loadState();
    if (!loaded) {
      isFirstLaunch = true;
      loaded = Antu.Utils.createDemoState();
      Antu.Storage.saveState(loaded);
    }
    Antu.state = loaded;
    applyTheme(Antu.state.settings && Antu.state.settings.theme);

    // 绑定全局控制
    document.getElementById('sidebar-toggle-btn').onclick = () => {
      const app = document.getElementById('app');
      if (window.innerWidth <= 900) app.classList.toggle('sidebar-mobile-open');
      else app.classList.toggle('sidebar-collapsed');
    };
    document.getElementById('sidebar-close-btn').onclick = () => document.getElementById('app').classList.remove('sidebar-mobile-open');
    document.getElementById('sidebar-backdrop').onclick = () => document.getElementById('app').classList.remove('sidebar-mobile-open');
    document.getElementById('btn-theme-toggle').onclick = () => {
      const next = Antu.state.settings.theme === 'dark' ? 'light' : 'dark';
      Antu.state.settings.theme = next;
      Antu.saveState();
      applyTheme(next);
      renderCurrentView();
    };
    document.getElementById('btn-open-settings').onclick = openSettingsModal;
    document.getElementById('btn-settings-top').onclick = openSettingsModal;
    document.getElementById('btn-export-quick').onclick = () => quickExport(true);
    document.getElementById('btn-quick-search').onclick = openQuickJump;
    document.getElementById('topbar-cd-pill').onclick = () => Antu.Modules.dashboard.openExamsModal();
    document.getElementById('sidebar-countdown').onclick = () => Antu.Modules.dashboard.openExamsModal();
    document.getElementById('topbar-timer-pill').onclick = () => navigate('focus');

    // 手机端底部导航栏
    const mobileBar = document.getElementById('mobile-tabbar');
    if (mobileBar) {
      mobileBar.querySelectorAll('[data-mtab]').forEach((b) => {
        b.onclick = () => {
          const t = b.getAttribute('data-mtab');
          if (t === 'more') {
            document.getElementById('app').classList.add('sidebar-mobile-open');
          } else {
            document.getElementById('app').classList.remove('sidebar-mobile-open');
            navigate(t);
          }
        };
      });
    }

    // 备份提醒条与内置浏览器提示条
    const backupNow = document.getElementById('btn-backup-now');
    if (backupNow) backupNow.onclick = () => quickExport(true);
    const dismissBackup = document.getElementById('btn-dismiss-backup-alert');
    if (dismissBackup) {
      dismissBackup.onclick = () => {
        Antu.state.meta = Antu.state.meta || {};
        if (isInAppBrowser()) Antu.state.meta.inAppBannerDismissed = true;
        else Antu.state.meta.backupBannerDismissedAt = new Date().toISOString();
        Antu.saveState();
        updateHeaderStatus();
      };
    }

    document.getElementById('btn-clear-demo').onclick = async () => {
      if (!confirm('确认清空示范数据并开始你的真实备考吗？')) return;
      await Antu.Storage.clearAllImages();
      Antu.state = Antu.Utils.createEmptyState();
      if (Antu.Modules.shenlun && Antu.Modules.shenlun.resetEditor) Antu.Modules.shenlun.resetEditor();
      Antu.saveState();
      toast('已切换为空白个人工作台，加油上岸！', 'success');
      renderCurrentView();
    };
    document.getElementById('btn-dismiss-demo').onclick = () => {
      Antu.state.meta.demoBannerDismissed = true;
      Antu.saveState();
      updateHeaderStatus();
    };

    // 多标签页并发保护：检测到另一标签页写入后自动同步状态
    window.addEventListener('storage', (e) => {
      if (e.key === Antu.Storage.STATE_KEY && e.newValue) {
        try {
          const incoming = JSON.parse(e.newValue);
          if (Antu.Storage.validateState(incoming)) {
            Antu.state = incoming;
            applyTheme(Antu.state.settings && Antu.state.settings.theme);
            renderCurrentView();
            toast('检测到其他标签页已更新数据，已自动同步', 'info');
          }
        } catch (_) {}
      }
    });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openQuickJump();
      } else if (e.key === 'Escape') {
        closeModal();
      }
    });

    renderCurrentView();
    if (isFirstLaunch) {
      openOnboardingModal();
    }
  }

  Antu.toast = toast;
  Antu.openModal = openModal;
  Antu.closeModal = closeModal;
  Antu.navigate = navigate;
  Antu.syncSubTab = syncSubTab;
  Antu.renderSidebar = renderSidebar;
  Antu.renderCurrentView = renderCurrentView;
  Antu.updateHeaderStatus = updateHeaderStatus;
  Antu.openSettingsModal = openSettingsModal;
  Antu.openOnboardingModal = openOnboardingModal;
  Antu.needsBackupReminder = needsBackupReminder;
  Antu.printSheet = printSheet;
  Antu.saveState = () => Antu.Storage.saveState(Antu.state);

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(window);
