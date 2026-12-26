/* =====================================================================
 * records.js — 学习记录（KPI / 20周热力图 / 科目环形分布 / 14日柱状图 /
 *              可筛选日志明细 / 手动补录 / 每日复盘手记）
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});
  let filterMod = 'all';

  function calcStreak(logs) {
    const days = new Set(logs.filter((l) => (l.minutes || 0) > 0).map((l) => l.date));
    let streak = 0;
    let cur = Antu.Utils.toDateStr();
    if (!days.has(cur)) cur = Antu.Utils.addDaysStr(cur, -1);
    while (days.has(cur)) {
      streak++;
      cur = Antu.Utils.addDaysStr(cur, -1);
    }
    return streak;
  }

  function openAddLogModal() {
    const today = Antu.Utils.toDateStr();
    Antu.openModal({
      title: '补录学习记录',
      body: `
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label">日期</label>
            <input id="lg-date" type="date" class="input" value="${today}">
          </div>
          <div class="form-field">
            <label class="form-label">科目 / 板块</label>
            <select id="lg-mod" class="select">
              ${Antu.Knowledge.ALL_SUBJECTS.map((s) => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">学习时长（分钟）</label>
            <input id="lg-min" type="number" class="input" min="1" max="720" value="45">
          </div>
          <div class="form-field">
            <label class="form-label">刷题数 / 篇数</label>
            <input id="lg-q" type="number" class="input" min="0" max="500" value="20">
          </div>
          <div class="form-field full">
            <label class="form-label">备注</label>
            <input id="lg-note" class="input" placeholder="例如：专项刷题 + 错题总结">
          </div>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="lg-save">保存记录</button>`,
      onMount(el) {
        el.querySelector('#lg-save').onclick = () => {
          const minutes = Math.max(1, Number(el.querySelector('#lg-min').value) || 0);
          Antu.state.studyLogs.push({
            id: Antu.Utils.uid('log'),
            date: el.querySelector('#lg-date').value || today,
            module: el.querySelector('#lg-mod').value,
            minutes,
            questions: Math.max(0, Number(el.querySelector('#lg-q').value) || 0),
            note: el.querySelector('#lg-note').value.trim(),
            source: 'manual'
          });
          Antu.saveState();
          Antu.closeModal();
          Antu.toast('已添加学习记录', 'success');
          Antu.renderCurrentView();
        };
      }
    });
  }

  function render(root) {
    const state = Antu.state;
    const esc = Antu.Utils.esc;
    const today = Antu.Utils.toDateStr();
    const logs = state.studyLogs;

    const todayMin = logs.filter((l) => l.date === today).reduce((s, l) => s + (l.minutes || 0), 0);
    const totalMin = logs.reduce((s, l) => s + (l.minutes || 0), 0);
    const totalQ = logs.reduce((s, l) => s + (l.questions || 0), 0) + state.dailyDrills.reduce((s, d) => s + (d.total || 0), 0);
    const streak = calcStreak(logs);
    const mastered = state.mistakes.filter((m) => m.reviewStage >= 3).length;

    const dayMap = {};
    const modMap = {};
    logs.forEach((l) => {
      dayMap[l.date] = (dayMap[l.date] || 0) + (l.minutes || 0);
      modMap[l.module] = (modMap[l.module] || 0) + (l.minutes || 0);
    });

    const filteredLogs = (filterMod === 'all' ? logs : logs.filter((l) => l.module === filterMod))
      .slice()
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const last14Labels = [];
    const last14Vals = [];
    for (let i = 13; i >= 0; i--) {
      const ds = Antu.Utils.addDaysStr(today, -i);
      last14Labels.push(ds.slice(5));
      last14Vals.push(dayMap[ds] || 0);
    }

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">今日学习时长</div>
          <div class="kpi-value">${todayMin}<small>分钟</small></div>
          <div class="kpi-trend ${todayMin >= (state.settings.dailyGoalMin || 240) ? 'up' : ''}">目标 ${state.settings.dailyGoalMin || 240} 分钟/日</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">累计总时长</div>
          <div class="kpi-value">${(totalMin / 60).toFixed(1)}<small>小时</small></div>
          <div class="kpi-trend">共 ${logs.length} 条记录</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">连续打卡天数</div>
          <div class="kpi-value">${streak}<small>天</small></div>
          <div class="kpi-trend up">保持节奏，积少成多</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">累计刷题量</div>
          <div class="kpi-value">${totalQ}<small>题/篇</small></div>
          <div class="kpi-trend">含专项练习与学习记录</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">错题清零数</div>
          <div class="kpi-value">${mastered}<small>/ ${state.mistakes.length}</small></div>
          <div class="kpi-trend">三轮艾宾浩斯复盘通关</div>
        </div>
      </div>

      <section class="card mb-4">
        <div class="card-header">
          <div>
            <h2 class="card-title">近 36 周学习热力图</h2>
            <div class="card-subtitle">让每一天的坚持都看得见 · 悬停查看当日时长</div>
          </div>
          <button class="btn btn-sm btn-primary" id="btn-add-log">＋ 补录学习记录</button>
        </div>
        <div id="rec-heatmap"></div>
      </section>

      <div class="charts-grid-2">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">近 14 天每日投入（分钟）</h2>
          </div>
          <div class="chart-box" id="rec-bar"></div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">各科目时间投入占比</h2>
          </div>
          <div class="chart-box" id="rec-donut"></div>
        </section>
      </div>

      <div class="charts-grid-2">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">学习记录明细</h2>
            <select id="rec-mod-filter" class="select select-sm">
              <option value="all" ${filterMod === 'all' ? 'selected' : ''}>全部科目</option>
              ${Antu.Knowledge.ALL_SUBJECTS.map((s) => `<option value="${s}" ${filterMod === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="table-wrap">
            <table class="data-table" style="min-width:480px">
              <thead><tr><th>日期</th><th>科目</th><th>时长</th><th>题数</th><th>备注</th><th></th></tr></thead>
              <tbody>
                ${filteredLogs.slice(0, 30).map((l) => `
                  <tr>
                    <td class="num">${esc(l.date)}</td>
                    <td>${Antu.Utils.modBadge(l.module)}</td>
                    <td class="num font-bold">${l.minutes}m</td>
                    <td class="num">${l.questions || '-'}</td>
                    <td class="text-sm text-muted">${esc(l.note || (l.source === 'focus' ? '专注钟' : '手动补录'))}</td>
                    <td><button class="icon-btn btn-xs" data-del-log="${esc(l.id)}" title="删除">🗑</button></td>
                  </tr>
                `).join('') || '<tr><td colspan="6" class="text-muted" style="text-align:center;padding:24px">暂无记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">每日复盘手记（${today}）</h2>
            <button class="btn btn-sm btn-primary" id="btn-save-note">保存手记</button>
          </div>
          <textarea id="daily-note-input" class="textarea" rows="5" placeholder="记录今天最大的收获、卡壳的知识点、明天要改的审题习惯...">${esc((state.dailyNotes && state.dailyNotes[today]) || '')}</textarea>
          <div class="mt-3">
            <div class="text-xs font-bold text-muted mb-2">最近手记</div>
            <div class="flex" style="flex-direction:column;gap:7px">
              ${Object.entries(state.dailyNotes || {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4).map(([dt, txt]) => `
                <div class="review-q-box">
                  <div class="text-xs text-muted num mb-1">${esc(dt)}</div>
                  <div>${esc(txt)}</div>
                </div>
              `).join('') || '<div class="text-xs text-muted">写下第一条复盘手记吧</div>'}
            </div>
          </div>
        </section>
      </div>
    `;

    Antu.Charts.renderHeatmap(root.querySelector('#rec-heatmap'), { dataMap: dayMap, weeks: 36 });
    Antu.Charts.renderBarChart(root.querySelector('#rec-bar'), {
      labels: last14Labels,
      values: last14Vals,
      unitLabel: '时长',
      unit: '分钟',
      minMax: 60
    });
    Antu.Charts.renderDonutChart(root.querySelector('#rec-donut'), {
      items: Antu.Knowledge.ALL_SUBJECTS.map((s) => ({
        label: s,
        value: modMap[s] || 0,
        color: Antu.Knowledge.MODULE_COLOR_MAP[s] || '#8B7765'
      }))
    });

    root.querySelector('#btn-add-log').onclick = openAddLogModal;
    root.querySelector('#rec-mod-filter').onchange = (e) => { filterMod = e.target.value; render(root); };
    root.querySelector('#btn-save-note').onclick = () => {
      state.dailyNotes = state.dailyNotes || {};
      state.dailyNotes[today] = root.querySelector('#daily-note-input').value.trim();
      Antu.saveState();
      Antu.toast('今日复盘手记已保存', 'success');
      render(root);
    };
    root.querySelectorAll('[data-del-log]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-del-log');
        Antu.state.studyLogs = Antu.state.studyLogs.filter((x) => x.id !== id);
        Antu.saveState();
        Antu.toast('已删除记录');
        render(root);
      };
    });
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.records = { render };
})(window);
