/* =====================================================================
 * plan.js — 计划和课程（课程进度追踪 / 备考攻略与考场策略 / 方法卡与百化分）
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});
  let activeSubTab = 'courses'; // courses | strategy | methods
  let methodCat = '全部';
  let methodQuery = '';

  function openCourseModal() {
    Antu.openModal({
      title: '新增备考课程',
      body: `
        <div class="form-grid">
          <div class="form-field full">
            <label class="form-label">课程名称</label>
            <input id="cr-name" class="input" placeholder="如：资料分析·速算专项突破">
          </div>
          <div class="form-field">
            <label class="form-label">主讲/来源</label>
            <input id="cr-teacher" class="input" placeholder="如：名师精讲">
          </div>
          <div class="form-field">
            <label class="form-label">所属板块</label>
            <select id="cr-mod" class="select">
              ${Antu.Knowledge.ALL_SUBJECTS.map((s) => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">课程章节列表（每行一讲）</label>
            <textarea id="cr-lessons" class="textarea" rows="6" placeholder="第1讲：基期现期核心公式\n第2讲：增长量与415份数法\n第3讲：截位直除强化"></textarea>
          </div>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="cr-save">创建课程</button>`,
      onMount(el) {
        el.querySelector('#cr-save').onclick = () => {
          const name = el.querySelector('#cr-name').value.trim();
          const lessonsRaw = el.querySelector('#cr-lessons').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!name || !lessonsRaw.length) return Antu.toast('请填写课程名与至少1个章节', 'warning');
          Antu.state.courses.push({
            id: Antu.Utils.uid('cr'),
            name,
            teacher: el.querySelector('#cr-teacher').value.trim() || '自选课程',
            module: el.querySelector('#cr-mod').value,
            lessons: lessonsRaw.map((t) => ({ title: t, done: false }))
          });
          Antu.saveState();
          Antu.closeModal();
          Antu.toast('课程已创建', 'success');
          Antu.renderCurrentView();
        };
      }
    });
  }

  function renderCourses(esc) {
    const courses = Antu.state.courses;
    return `
      <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div class="text-sm text-muted">勾选已完成课节，或一键将剩余课节通过 3步排期向导写入首页学习日历。</div>
        <button class="btn btn-sm btn-primary" id="btn-add-course">＋ 新增课程</button>
      </div>
      <div class="course-grid">
        ${courses.length ? courses.map((c) => {
          const done = c.lessons.filter((l) => l.done).length;
          const total = c.lessons.length || 1;
          const pct = Math.round((done / total) * 100);
          return `
            <article class="card" style="padding:16px">
              <div class="flex items-center justify-between gap-2 mb-2">
                <div class="font-bold">${esc(c.name)}</div>
                <button class="icon-btn btn-xs" data-del-course="${esc(c.id)}" title="删除课程">🗑</button>
              </div>
              <div class="flex items-center justify-between text-xs text-muted mb-2">
                <div class="flex items-center gap-2">${Antu.Utils.modBadge(c.module)}<span>${esc(c.teacher || '')}</span></div>
                <span class="num font-bold">${done}/${total} (${pct}%)</span>
              </div>
              <div class="progress-track mb-2"><div class="progress-fill" style="width:${pct}%"></div></div>
              <div class="lesson-list">
                ${c.lessons.map((l, idx) => `
                  <label class="lesson-row ${l.done ? 'done' : ''}">
                    <input type="checkbox" ${l.done ? 'checked' : ''} data-cr-id="${esc(c.id)}" data-ls-idx="${idx}">
                    <span>${esc(l.title)}</span>
                  </label>
                `).join('')}
              </div>
              <div class="flex justify-between mt-3">
                <button class="btn btn-sm btn-outline" data-schedule-course="${esc(c.id)}">📅 剩余课节排入日历</button>
              </div>
            </article>
          `;
        }).join('') : '<div class="card empty-state" style="grid-column:1/-1"><div class="empty-ico">📚</div><p>暂无课程，点击右上角新增你的听课清单吧</p></div>'}
      </div>
    `;
  }

  function renderStrategy(esc) {
    const stages = Antu.Knowledge.STRATEGY_STAGES;
    const order = Antu.Knowledge.EXAM_ORDER_PLAN;
    const totalMin = order.reduce((s, o) => s + o.minutes, 0);
    const totalQ = order.reduce((s, o) => s + o.questions, 0);
    return `
      <section class="card mb-4">
        <div class="card-header">
          <div>
            <h2 class="card-title">三阶段科学备考路线（行测 + 申论协同）</h2>
            <div class="card-subtitle">参考主流公考高分方法论 & 开源社区 coder2gwy 实践体系</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table strategy-table">
            <thead>
              <tr><th>备考阶段</th><th>当前行测分数</th><th>行测重心</th><th>申论时机与建议</th><th>阶段核心目标</th></tr>
            </thead>
            <tbody>
              ${stages.map((s) => `
                <tr>
                  <td class="font-bold">${esc(s.stage)}</td>
                  <td><span class="badge badge-warm num">${esc(s.scoreRange)}</span></td>
                  <td>${esc(s.xingceFocus)}</td>
                  <td>${esc(s.shenlunAdvice)}</td>
                  <td>${esc(s.coreGoal)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">考场推荐做题顺序与时间分配（120分钟参考）</h2>
            <div class="card-subtitle">总题量 ${totalQ} 题 · 总限时 ${totalMin} 分钟（含分段涂卡节奏）</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>顺序</th><th>板块</th><th>题量</th><th>建议用时</th><th>单题均时</th><th>目标正确率</th><th>考场策略提示</th></tr>
            </thead>
            <tbody>
              ${order.map((o) => `
                <tr>
                  <td class="num font-bold">#${o.order}</td>
                  <td>${Antu.Utils.modBadge(o.module)}</td>
                  <td class="num">${o.questions} 题</td>
                  <td class="num font-bold">${o.minutes} 分钟</td>
                  <td class="num">${Math.round((o.minutes * 60) / o.questions)} 秒</td>
                  <td><span class="badge badge-success num">${o.targetAcc}</span></td>
                  <td class="text-sm text-muted">${esc(o.tip)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderMethods(esc) {
    const cards = Antu.Knowledge.METHOD_CARDS;
    const cats = ['全部', ...Array.from(new Set(cards.map((c) => c.category)))];
    const filtered = cards.filter((c) => {
      if (methodCat !== '全部' && c.category !== methodCat) return false;
      if (methodQuery.trim()) {
        const q = methodQuery.trim().toLowerCase();
        return c.title.toLowerCase().includes(q) || c.body.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
      }
      return true;
    });

    return `
      <div class="toolbar mb-3">
        ${cats.map((c) => `<button class="chip ${methodCat === c ? 'active' : ''}" data-mcat="${c}">${c}</button>`).join('')}
        <input id="method-search" class="input input-sm" style="margin-left:auto;min-width:200px" placeholder="检索公式、技巧、口诀..." value="${esc(methodQuery)}">
      </div>

      <div class="method-grid mb-4">
        ${filtered.map((c) => `
          <article class="card">
            <div class="flex items-center justify-between gap-2 mb-2">
              ${Antu.Utils.modBadge(c.category)}
              <div class="flex gap-1">${c.tags.map((t) => `<span class="badge badge-muted">${esc(t)}</span>`).join('')}</div>
            </div>
            <h3 style="margin:4px 0 10px;font-size:15px">${esc(c.title)}</h3>
            <pre style="margin:0;white-space:pre-wrap;font-family:var(--font-sans);font-size:13px;line-height:1.7;color:var(--text-secondary)">${esc(c.body)}</pre>
          </article>
        `).join('')}
      </div>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">资料分析必背 · 百化分速查表（1/2 ~ 1/20）</h2>
            <div class="card-subtitle">配合 415 份数法秒算增长量：r ≈ 1/n 时，增长量 = 现期 ÷ (n + 1)</div>
          </div>
          <button class="btn btn-sm btn-primary" id="btn-go-math-lab">⚡ 去速算实验室练手</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>分数</th><th>百分数</th><th>增减份数(n)</th><th>记忆口诀 / 应用提示</th></tr></thead>
            <tbody>
              ${Antu.Knowledge.BAIHUAFEN.map((b) => `
                <tr>
                  <td class="num font-bold">${b.frac}</td>
                  <td class="num"><span class="badge badge-warm">${b.pct}</span></td>
                  <td class="num">n = ${b.n}（增长 ÷${b.n + 1}）</td>
                  <td class="text-sm text-muted">${esc(b.tip)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function render(root, subTab) {
    if (subTab) activeSubTab = subTab;
    const esc = Antu.Utils.esc;
    root.innerHTML = `
      <div class="subtabs">
        <button class="subtab ${activeSubTab === 'courses' ? 'active' : ''}" data-ptab="courses">课程进度追踪</button>
        <button class="subtab ${activeSubTab === 'strategy' ? 'active' : ''}" data-ptab="strategy">备考攻略与阶段路线</button>
        <button class="subtab ${activeSubTab === 'methods' ? 'active' : ''}" data-ptab="methods">行测方法卡与公式速查</button>
      </div>
      <div id="plan-body">
        ${activeSubTab === 'courses' ? renderCourses(esc) : activeSubTab === 'strategy' ? renderStrategy(esc) : renderMethods(esc)}
      </div>
    `;

    root.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => {
        activeSubTab = b.getAttribute('data-ptab');
        Antu.syncSubTab('plan', activeSubTab);
        render(root);
      };
    });

    if (activeSubTab === 'courses') {
      const addBtn = root.querySelector('#btn-add-course');
      if (addBtn) addBtn.onclick = openCourseModal;
      root.querySelectorAll('[data-cr-id]').forEach((chk) => {
        chk.onchange = () => {
          const c = Antu.state.courses.find((x) => x.id === chk.getAttribute('data-cr-id'));
          const idx = Number(chk.getAttribute('data-ls-idx'));
          if (c && c.lessons[idx]) {
            c.lessons[idx].done = chk.checked;
            Antu.saveState();
            render(root);
          }
        };
      });
      root.querySelectorAll('[data-del-course]').forEach((b) => {
        b.onclick = () => {
          const id = b.getAttribute('data-del-course');
          Antu.state.courses = Antu.state.courses.filter((x) => x.id !== id);
          Antu.saveState();
          Antu.toast('已删除课程');
          render(root);
        };
      });
      root.querySelectorAll('[data-schedule-course]').forEach((b) => {
        b.onclick = () => {
          const c = Antu.state.courses.find((x) => x.id === b.getAttribute('data-schedule-course'));
          if (!c) return;
          const remain = c.lessons.filter((l) => !l.done).map((l) => `${c.name} · ${l.title}`);
          if (!remain.length) return Antu.toast('该课程已全部完成！', 'success');
          Antu.Modules.dashboard.openScheduleWizard({
            baseTitle: c.name,
            module: c.module,
            count: remain.length,
            customTitles: remain,
            numbering: false
          });
        };
      });
    } else if (activeSubTab === 'methods') {
      root.querySelectorAll('[data-mcat]').forEach((b) => {
        b.onclick = () => { methodCat = b.getAttribute('data-mcat'); render(root); };
      });
      const ms = root.querySelector('#method-search');
      if (ms) ms.oninput = (e) => { methodQuery = e.target.value; render(root); };
      const gm = root.querySelector('#btn-go-math-lab');
      if (gm) gm.onclick = () => Antu.navigate('xingce', 'math');
    }
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.plan = { render };
})(window);
