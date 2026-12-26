/* =====================================================================
 * focus.js — 专注时钟（番茄钟 / 行测限时 / 申论限时 / 正向计时）
 * 含 SVG 环形进度条 + Web Audio API 离线提示音与柔和棕噪白噪音 + 自动落库
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  const PRESETS = [
    { id: 'pomo25', label: '番茄 25m', mode: 'down', minutes: 25, module: '资料分析' },
    { id: 'pomo50', label: '深度 50m', mode: 'down', minutes: 50, module: '判断推理' },
    { id: 'xc_full', label: '行测全卷 120m', mode: 'down', minutes: 120, module: '判断推理' },
    { id: 'xc_zl', label: '资料限时 25m', mode: 'down', minutes: 25, module: '资料分析' },
    { id: 'xc_pd', label: '判断限时 35m', mode: 'down', minutes: 35, module: '判断推理' },
    { id: 'xc_yy', label: '言语限时 35m', mode: 'down', minutes: 35, module: '言语理解' },
    { id: 'xc_cs', label: '常识限时 8m', mode: 'down', minutes: 8, module: '常识判断' },
    { id: 'xc_sl', label: '数量限时 10m', mode: 'down', minutes: 10, module: '数量关系' },
    { id: 'sl_full', label: '申论限时 150m', mode: 'down', minutes: 150, module: '申论综应' },
    { id: 'countup', label: '正向计时', mode: 'up', minutes: 0, module: '资料分析' }
  ];

  let activePreset = 'pomo25';
  let mode = 'down'; // down | up
  let targetSec = 25 * 60;
  let elapsedSec = 0;
  let running = false;
  let intervalId = null;
  let selectedModule = '资料分析';
  let boundTodoId = '';
  let sessionNote = '';

  // Web Audio API 离线合成音效（零外部音频）
  let audioCtx = null;
  let noiseNode = null;
  let noiseGain = null;

  function ensureAudioCtx() {
    if (!audioCtx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
    }
    return audioCtx;
  }

  function playBell() {
    if (!Antu.state.settings.soundEnabled) return;
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.0001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 1);
      });
    } catch (_) {}
  }

  function setWhiteNoise(enabled) {
    try {
      if (!enabled) {
        if (noiseNode) { noiseNode.stop(); noiseNode.disconnect(); noiseNode = null; }
        return;
      }
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (noiseNode) return;
      const bufSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 1.8;
      }
      noiseNode = ctx.createBufferSource();
      noiseNode.buffer = buffer;
      noiseNode.loop = true;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.08;
      noiseNode.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseNode.start();
    } catch (_) {}
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function getDisplaySec() {
    return mode === 'down' ? Math.max(0, targetSec - elapsedSec) : elapsedSec;
  }

  function updateTopbarPill() {
    const pill = document.getElementById('topbar-timer-pill');
    const txt = document.getElementById('topbar-timer-text');
    if (!pill || !txt) return;
    if (running || elapsedSec > 0) {
      pill.hidden = false;
      txt.textContent = formatMMSS(getDisplaySec());
    } else {
      pill.hidden = true;
    }
  }

  function updateRingDOM() {
    const disp = document.getElementById('focus-time-display');
    const status = document.getElementById('focus-status-label');
    const arc = document.getElementById('focus-ring-arc');
    const finishBtn = document.getElementById('btn-timer-finish');
    if (disp) disp.textContent = formatMMSS(getDisplaySec());
    if (status) status.textContent = running ? `专注中 · ${selectedModule}` : (elapsedSec > 0 ? '已暂停' : '准备就绪，点击开始专注');
    if (finishBtn) finishBtn.disabled = elapsedSec < 30;
    if (arc) {
      const C = 2 * Math.PI * 116;
      const ratio = mode === 'down' ? (targetSec > 0 ? elapsedSec / targetSec : 0) : ((elapsedSec % 3600) / 3600);
      arc.setAttribute('stroke-dashoffset', String((C * (1 - Math.min(1, ratio))).toFixed(2)));
    }
    updateTopbarPill();
  }

  function stopTimer() {
    running = false;
    if (intervalId) { clearInterval(intervalId); intervalId = null; }
    setWhiteNoise(false);
  }

  function logSession(autoCompleted = false) {
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    if (elapsedSec < 30 && !autoCompleted) {
      Antu.toast('专注不足30秒，暂不计入记录', 'warning');
      return;
    }
    Antu.state.studyLogs.push({
      id: Antu.Utils.uid('log'),
      date: Antu.Utils.toDateStr(),
      module: selectedModule,
      minutes: mins,
      questions: 0,
      note: sessionNote || (autoCompleted ? '完成专注计时' : '提前结算专注'),
      source: 'focus'
    });
    if (boundTodoId) {
      const t = Antu.state.todos.find((x) => x.id === boundTodoId);
      if (t) t.done = true;
    }
    Antu.saveState();
    Antu.toast(`已记录 ${mins} 分钟「${selectedModule}」学习时长`, 'success');
    elapsedSec = 0;
    stopTimer();
    if (Antu.currentView === 'focus') render(document.getElementById('view-root'));
    else updateTopbarPill();
  }

  function startTimer() {
    if (running) return;
    running = true;
    if (Antu.state.settings.whiteNoiseEnabled) setWhiteNoise(true);
    intervalId = setInterval(() => {
      elapsedSec++;
      if (mode === 'down' && elapsedSec >= targetSec) {
        playBell();
        logSession(true);
        return;
      }
      updateRingDOM();
    }, 1000);
    updateRingDOM();
  }

  function bindTodo(todo) {
    if (!todo) return;
    stopTimer();
    boundTodoId = todo.id;
    selectedModule = todo.module || '资料分析';
    mode = 'down';
    activePreset = 'custom';
    targetSec = Math.max(5, Number(todo.duration) || 25) * 60;
    elapsedSec = 0;
    sessionNote = `任务：${todo.title}`;
  }

  function render(root) {
    if (!root) return;
    const esc = Antu.Utils.esc;
    const today = Antu.Utils.toDateStr();
    const todayLogs = Antu.state.studyLogs.filter((l) => l.date === today && l.source === 'focus');
    const todayFocusMin = todayLogs.reduce((s, l) => s + (l.minutes || 0), 0);
    const todayTodos = Antu.state.todos.filter((t) => t.date === today && !t.done);
    const C = 2 * Math.PI * 116;
    const ratio = mode === 'down' ? (targetSec > 0 ? elapsedSec / targetSec : 0) : ((elapsedSec % 3600) / 3600);

    root.innerHTML = `
      <div class="focus-layout">
        <section class="card timer-stage">
          <div class="preset-chips">
            ${PRESETS.map((p) => `<button class="chip ${activePreset === p.id ? 'active' : ''}" data-preset="${p.id}">${p.label}</button>`).join('')}
          </div>

          <div class="timer-ring-wrap">
            <svg width="268" height="268" viewBox="0 0 268 268">
              <circle cx="134" cy="134" r="116" fill="none" stroke="var(--surface-muted)" stroke-width="12"/>
              <circle id="focus-ring-arc" cx="134" cy="134" r="116" fill="none" stroke="var(--primary)" stroke-width="12" stroke-linecap="round"
                stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - Math.min(1, ratio))).toFixed(2)}"/>
            </svg>
            <div class="timer-ring-center">
              <div class="timer-display" id="focus-time-display">${formatMMSS(getDisplaySec())}</div>
              <div class="timer-status" id="focus-status-label">${running ? `专注中 · ${esc(selectedModule)}` : (elapsedSec > 0 ? '已暂停' : '准备就绪，点击开始专注')}</div>
            </div>
          </div>

          <div class="flex gap-2 flex-wrap justify-between" style="justify-content:center">
            <button class="btn btn-primary" style="min-width:120px;padding:10px 20px;font-size:14.5px" id="btn-timer-toggle">${running ? '⏸ 暂停' : (elapsedSec > 0 ? '▶ 继续专注' : '▶ 开始专注')}</button>
            <button class="btn" id="btn-timer-reset">↺ 重置</button>
            <button class="btn btn-success" id="btn-timer-finish" ${elapsedSec < 30 ? 'disabled' : ''}>✓ 结算并记录</button>
          </div>

          <div class="flex items-center gap-3 mt-4 text-sm text-muted flex-wrap" style="justify-content:center">
            <label class="flex items-center gap-2" style="cursor:pointer">
              <input type="checkbox" id="chk-bell" ${Antu.state.settings.soundEnabled ? 'checked' : ''}>
              <span>结束提示音</span>
            </label>
            <label class="flex items-center gap-2" style="cursor:pointer">
              <input type="checkbox" id="chk-noise" ${Antu.state.settings.whiteNoiseEnabled ? 'checked' : ''}>
              <span>柔和棕噪白噪音（离线合成）</span>
            </label>
          </div>
        </section>

        <div class="flex" style="flex-direction:column;gap:14px">
          <section class="card">
            <h2 class="card-title mb-3">专注配置</h2>
            <div class="form-field mb-3">
              <label class="form-label">绑定板块</label>
              <select id="focus-module" class="select">
                ${Antu.Knowledge.ALL_SUBJECTS.map((s) => `<option value="${s}" ${s === selectedModule ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="form-field mb-3">
              <label class="form-label">关联今日任务（完成后自动勾选）</label>
              <select id="focus-todo" class="select">
                <option value="">不关联特定任务</option>
                ${todayTodos.map((t) => `<option value="${esc(t.id)}" ${t.id === boundTodoId ? 'selected' : ''}>${esc(t.title)} (${t.duration || 30}m)</option>`).join('')}
              </select>
            </div>
            <div class="form-field mb-3">
              <label class="form-label">自定义倒计时（分钟）</label>
              <div class="flex gap-2">
                <input id="focus-custom-min" type="number" class="input" min="1" max="240" value="${Math.max(1, Math.round(targetSec / 60))}">
                <button class="btn" id="btn-apply-custom">应用</button>
              </div>
            </div>
            <div class="form-field">
              <label class="form-label">本次备考备注</label>
              <input id="focus-note" class="input" value="${esc(sessionNote)}" placeholder="如：2025国考资料分析2篇限时">
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title">今日专注记录</h2>
              <span class="badge badge-warm num">${todayFocusMin} 分钟</span>
            </div>
            <div class="flex" style="flex-direction:column;gap:7px">
              ${todayLogs.length ? todayLogs.slice().reverse().map((l) => `
                <div class="flex items-center justify-between text-sm" style="padding:7px 10px;border-radius:8px;background:var(--surface-muted)">
                  <div class="flex items-center gap-2">${Antu.Utils.modBadge(l.module)}<span>${esc(l.note || '专注学习')}</span></div>
                  <span class="num font-bold">${l.minutes}m</span>
                </div>
              `).join('') : '<div class="text-sm text-muted">今日尚无通过专注钟结算的记录</div>'}
            </div>
          </section>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-preset]').forEach((b) => {
      b.onclick = () => {
        const p = PRESETS.find((x) => x.id === b.getAttribute('data-preset'));
        if (!p) return;
        stopTimer();
        activePreset = p.id;
        mode = p.mode;
        targetSec = p.minutes * 60;
        elapsedSec = 0;
        selectedModule = p.module;
        render(root);
      };
    });

    root.querySelector('#btn-timer-toggle').onclick = () => {
      if (running) stopTimer(); else startTimer();
      render(root);
    };
    root.querySelector('#btn-timer-reset').onclick = () => {
      stopTimer();
      elapsedSec = 0;
      render(root);
    };
    root.querySelector('#btn-timer-finish').onclick = () => logSession(false);

    root.querySelector('#focus-module').onchange = (e) => { selectedModule = e.target.value; updateRingDOM(); };
    root.querySelector('#focus-todo').onchange = (e) => {
      boundTodoId = e.target.value;
      const t = Antu.state.todos.find((x) => x.id === boundTodoId);
      if (t) {
        selectedModule = t.module;
        sessionNote = `任务：${t.title}`;
        if (!running && elapsedSec === 0) targetSec = Math.max(5, Number(t.duration) || 25) * 60;
        render(root);
      }
    };
    root.querySelector('#focus-note').oninput = (e) => { sessionNote = e.target.value; };
    root.querySelector('#btn-apply-custom').onclick = () => {
      const m = Math.max(1, Math.min(240, Number(root.querySelector('#focus-custom-min').value) || 25));
      stopTimer();
      activePreset = 'custom';
      mode = 'down';
      targetSec = m * 60;
      elapsedSec = 0;
      render(root);
    };
    root.querySelector('#chk-bell').onchange = (e) => {
      Antu.state.settings.soundEnabled = e.target.checked;
      Antu.saveState();
      if (e.target.checked) playBell();
    };
    root.querySelector('#chk-noise').onchange = (e) => {
      Antu.state.settings.whiteNoiseEnabled = e.target.checked;
      Antu.saveState();
      setWhiteNoise(e.target.checked && running);
    };
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.focus = { render, bindTodo, updateTopbarPill, isRunning: () => running };
})(window);
