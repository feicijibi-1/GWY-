/* =====================================================================
 * xingce.js — 行测 · 职测（5大子视图）
 * 1. 数据总表（套卷模考 + 日常专项刷题 CRUD）
 * 2. 套卷数据可视化（分数趋势折线图 + 六维能力雷达图 + 耗时对比柱状图）
 * 3. 日常数据可视化（每日题量 + 模块正确率 + 短板预警）
 * 4. 错题复盘（汇总 / 看板 / 到期 / 1/3/7天艾宾浩斯推进 + 截图粘贴存储）
 * 5. 速算实验室（百化分默写 / 截位直除 / 增长量基期速算）
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  let activeSubTab = 'table'; // table | mockviz | dailyviz | mistakes | math
  let tableMode = 'mock'; // mock | daily
  let mistakeView = 'all'; // all | kanban | due | s0 | s1 | s2 | s3
  let msModFilter = 'all';
  let msTagFilter = 'all';
  let msSearch = '';

  // 速算状态
  let mathMode = 'baihufen'; // baihufen | div | growth
  let mathSession = null;

  const STAGE_META = [
    { stage: 0, label: '首次复盘（1天）', short: '首次复盘', nextDays: 1, badge: 'badge-danger' },
    { stage: 1, label: '第二次复盘（3天）', short: '二次复盘', nextDays: 3, badge: 'badge-warning' },
    { stage: 2, label: '第三次复盘（7天）', short: '三次复盘', nextDays: 7, badge: 'badge-info' },
    { stage: 3, label: '已掌握清零', short: '已掌握', nextDays: 30, badge: 'badge-success' }
  ];

  // 纯逻辑：推进错题复盘阶段（艾宾浩斯 1/3/7 天）
  function advanceMistakeReview(mistake, todayStr) {
    const today = todayStr || Antu.Utils.toDateStr();
    const cur = Number(mistake.reviewStage) || 0;
    const next = Math.min(3, cur + 1);
    mistake.reviewStage = next;
    mistake.reviewCount = (Number(mistake.reviewCount) || 0) + 1;
    const days = next === 1 ? 1 : next === 2 ? 3 : next === 3 ? 30 : 1;
    mistake.dueDate = Antu.Utils.addDaysStr(today, days);
    mistake.lastReviewedAt = today;
    return mistake;
  }

  // 纯逻辑：汇总套卷指标
  function summarizeMockPaper(paper) {
    let totalQ = 0;
    let totalRight = 0;
    let totalMin = 0;
    Object.values(paper.modules || {}).forEach((m) => {
      totalQ += Number(m.total) || 0;
      totalRight += Number(m.right) || 0;
      totalMin += Number(m.time) || 0;
    });
    const acc = totalQ > 0 ? (totalRight / totalQ) * 100 : 0;
    const secPerQ = totalQ > 0 ? (totalMin * 60) / totalQ : 0;
    return {
      totalQ,
      totalRight,
      totalMin: paper.totalTime || totalMin,
      acc: Number(acc.toFixed(1)),
      secPerQ: Math.round(secPerQ)
    };
  }

  // 纯逻辑：生成速算题目（保证 4 个不重复选项与精确正确答案索引）
  function generateMathQuestion(mode) {
    const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const shuffle = (arr) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    if (mode === 'baihufen') {
      const list = Antu.Knowledge.BAIHUAFEN;
      const item = list[randInt(0, list.length - 1)];
      const askPct = Math.random() < 0.5;
      const correct = askPct ? item.pct : item.frac;
      const pool = shuffle(list.filter((x) => x.frac !== item.frac)).slice(0, 3).map((x) => (askPct ? x.pct : x.frac));
      const options = shuffle([correct, ...pool]);
      return {
        prompt: askPct ? `${item.frac} ≈ ?` : `${item.pct} ≈ ?`,
        hint: `记忆提示：${item.tip}`,
        options,
        answerIndex: options.indexOf(correct),
        correctLabel: correct
      };
    }

    if (mode === 'div') {
      const num = randInt(1200, 9600);
      const den = randInt(110, 890);
      const exact = num / den;
      const factor = [0.86, 0.92, 1.08, 1.15];
      const set = new Set([exact.toFixed(2)]);
      const distractors = [];
      for (const f of shuffle(factor)) {
        const cand = (exact * f).toFixed(2);
        if (!set.has(cand)) { set.add(cand); distractors.push(cand); }
        if (distractors.length === 3) break;
      }
      const correct = exact.toFixed(2);
      const options = shuffle([correct, ...distractors]);
      return {
        prompt: `${num} ÷ ${den} ≈ ?`,
        hint: `截位直除：分母保留两位/三位约 ${Math.round(den / 10) * 10}，首位商 ${Math.floor(exact)}`,
        options,
        answerIndex: options.indexOf(correct),
        correctLabel: correct
      };
    }

    // growth: 已知现期B与增速r（特殊分数），求增长量X = B/(n+1)
    const nChoices = [3, 4, 5, 6, 7, 8, 9, 10, 12];
    const n = nChoices[randInt(0, nChoices.length - 1)];
    const rPct = (100 / n).toFixed(1);
    const inc = randInt(12, 95) * 10;
    const B = inc * (n + 1);
    const correct = String(inc);
    const distractors = [];
    const alt = [Math.round(B / n), Math.round(B / (n + 2)), Math.round(inc * 1.18), Math.round(inc * 0.82)];
    const used = new Set([correct]);
    for (const v of alt) {
      const sv = String(v);
      if (!used.has(sv) && v > 0) { used.add(sv); distractors.push(sv); }
      if (distractors.length === 3) break;
    }
    const options = shuffle([correct, ...distractors]);
    return {
      prompt: `现期 ${B}，增速 ${rPct}%，增长量 ≈ ?`,
      hint: `415份数法：${rPct}% = 1/${n} → 增长量 = ${B} ÷ (${n}+1) = ${inc}`,
      options,
      answerIndex: options.indexOf(correct),
      correctLabel: correct
    };
  }

  // ========== 弹窗：录入套卷 / 录入刷题 / 上传错题 ==========
  function openMockModal(existing) {
    const esc = Antu.Utils.esc;
    const isEdit = Boolean(existing);
    const mods = Antu.Knowledge.MODULES;
    const paper = existing || {
      name: `模考 #${Antu.state.mockPapers.length + 1} · 真题模拟`,
      date: Antu.Utils.toDateStr(),
      totalTime: 120,
      totalScore: '',
      note: '',
      modules: Object.fromEntries(mods.map((m) => [m.id, { total: m.defaultCount, right: Math.round(m.defaultCount * 0.7), time: m.targetMin }]))
    };

    Antu.openModal({
      title: isEdit ? '编辑行测套卷成绩' : '录入行测套卷模考',
      wide: true,
      body: `
        <div class="form-grid mb-3">
          <div class="form-field">
            <label class="form-label">套卷名称</label>
            <input id="mk-name" class="input" value="${esc(paper.name)}">
          </div>
          <div class="form-field">
            <label class="form-label">日期</label>
            <input id="mk-date" type="date" class="input" value="${esc(paper.date)}">
          </div>
          <div class="form-field">
            <label class="form-label">总分（可留空按题量权重自动估算）</label>
            <input id="mk-score" type="number" step="0.1" class="input" value="${paper.totalScore !== '' ? paper.totalScore : ''}" placeholder="如：71.5">
          </div>
          <div class="form-field">
            <label class="form-label">总用时（分钟）</label>
            <input id="mk-time" type="number" class="input" value="${paper.totalTime || 120}">
          </div>
        </div>
        <div class="table-wrap mb-3">
          <table class="data-table" style="min-width:520px">
            <thead><tr><th>模块</th><th>总题数</th><th>答对数</th><th>用时(分钟)</th><th>正确率</th></tr></thead>
            <tbody>
              ${mods.map((m) => {
                const mv = (paper.modules && paper.modules[m.id]) || { total: m.defaultCount, right: 0, time: m.targetMin };
                const acc = mv.total ? ((mv.right / mv.total) * 100).toFixed(0) : 0;
                return `
                  <tr data-mod-row="${m.id}">
                    <td>${Antu.Utils.modBadge(m.id)}</td>
                    <td><input type="number" class="input input-sm mk-t" style="width:72px" min="0" value="${mv.total}"></td>
                    <td><input type="number" class="input input-sm mk-r" style="width:72px" min="0" value="${mv.right}"></td>
                    <td><input type="number" class="input input-sm mk-m" style="width:72px" min="0" value="${mv.time}"></td>
                    <td class="num mk-acc">${acc}%</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="form-field">
          <label class="form-label">考后复盘总结</label>
          <textarea id="mk-note" class="textarea" rows="2" placeholder="记录本次做题顺序、卡壳点与改进策略">${esc(paper.note || '')}</textarea>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="mk-save">保存套卷</button>`,
      onMount(el) {
        el.querySelectorAll('[data-mod-row]').forEach((tr) => {
          const calc = () => {
            const t = Number(tr.querySelector('.mk-t').value) || 0;
            const r = Number(tr.querySelector('.mk-r').value) || 0;
            tr.querySelector('.mk-acc').textContent = t > 0 ? `${Math.round((r / t) * 100)}%` : '-';
          };
          tr.querySelector('.mk-t').oninput = calc;
          tr.querySelector('.mk-r').oninput = calc;
        });
        el.querySelector('#mk-save').onclick = () => {
          const name = el.querySelector('#mk-name').value.trim();
          if (!name) return Antu.toast('请输入套卷名称', 'warning');
          const modData = {};
          let weighted = 0;
          let maxWeighted = 0;
          mods.forEach((m) => {
            const tr = el.querySelector(`[data-mod-row="${m.id}"]`);
            const total = Math.max(0, Number(tr.querySelector('.mk-t').value) || 0);
            const right = Math.max(0, Math.min(total, Number(tr.querySelector('.mk-r').value) || 0));
            const time = Math.max(0, Number(tr.querySelector('.mk-m').value) || 0);
            modData[m.id] = { total, right, time };
            weighted += right * m.weight;
            maxWeighted += total * m.weight;
          });
          const rawScore = el.querySelector('#mk-score').value.trim();
          const totalScore = rawScore !== '' ? Number(rawScore) : (maxWeighted > 0 ? Number(((weighted / maxWeighted) * 100).toFixed(1)) : 0);
          const payload = {
            name,
            date: el.querySelector('#mk-date').value || Antu.Utils.toDateStr(),
            totalTime: Number(el.querySelector('#mk-time').value) || 120,
            totalScore,
            note: el.querySelector('#mk-note').value.trim(),
            modules: modData
          };
          if (isEdit) Object.assign(existing, payload);
          else Antu.state.mockPapers.push({ id: Antu.Utils.uid('mk'), ...payload });
          Antu.saveState();
          Antu.closeModal();
          Antu.toast(isEdit ? '套卷已更新' : '已录入套卷模考成绩', 'success');
          render(document.getElementById('view-root'));
        };
      }
    });
  }

  function openDrillModal() {
    Antu.openModal({
      title: '录入日常专项刷题',
      body: `
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label">日期</label>
            <input id="dr-date" type="date" class="input" value="${Antu.Utils.toDateStr()}">
          </div>
          <div class="form-field">
            <label class="form-label">所属板块</label>
            <select id="dr-mod" class="select">
              ${Antu.Knowledge.MODULES.map((m) => `<option value="${m.id}">${m.id}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">专项题型 / 备注</label>
            <input id="dr-topic" class="input" placeholder="如：资料分析-两期比重差20题">
          </div>
          <div class="form-field">
            <label class="form-label">总题数</label>
            <input id="dr-total" type="number" class="input" min="1" value="20">
          </div>
          <div class="form-field">
            <label class="form-label">答对题数</label>
            <input id="dr-right" type="number" class="input" min="0" value="16">
          </div>
          <div class="form-field">
            <label class="form-label">耗时（分钟）</label>
            <input id="dr-min" type="number" class="input" min="1" value="22">
          </div>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="dr-save">保存记录</button>`,
      onMount(el) {
        el.querySelector('#dr-save').onclick = () => {
          const total = Math.max(1, Number(el.querySelector('#dr-total').value) || 1);
          const right = Math.max(0, Math.min(total, Number(el.querySelector('#dr-right').value) || 0));
          const minutes = Math.max(1, Number(el.querySelector('#dr-min').value) || 1);
          const date = el.querySelector('#dr-date').value || Antu.Utils.toDateStr();
          const module = el.querySelector('#dr-mod').value;
          const topic = el.querySelector('#dr-topic').value.trim() || `${module}专项练习`;
          Antu.state.dailyDrills.push({ id: Antu.Utils.uid('dr'), date, module, topic, total, right, minutes });
          Antu.state.studyLogs.push({ id: Antu.Utils.uid('log'), date, module, minutes, questions: total, note: topic, source: 'drill' });
          Antu.saveState();
          Antu.closeModal();
          Antu.toast('刷题数据已录入并同步至学习记录', 'success');
          render(document.getElementById('view-root'));
        };
      }
    });
  }

  async function openMistakeModal(existing) {
    const esc = Antu.Utils.esc;
    const isEdit = Boolean(existing);
    const m = existing || {
      module: '资料分析', subtype: '', tag: '审题失误', source: '', myOption: 'A', rightOption: 'C',
      stem: '', analysis: '', reason: '', trigger: '', action: '', reviewStage: 0, imageId: ''
    };
    let pendingDataUrl = m.imageId ? await Antu.Storage.getImage(m.imageId) : null;
    let imageRemoved = false;

    Antu.openModal({
      title: isEdit ? '错题详情与结构化复盘' : '上传行测错题（支持 Ctrl+V 粘贴截图）',
      wide: true,
      body: `
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label">所属板块</label>
            <select id="ms-mod" class="select">
              ${Antu.Knowledge.MODULES.map((x) => `<option value="${x.id}" ${x.id === m.module ? 'selected' : ''}>${x.id}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">细分题型</label>
            <input id="ms-subtype" class="input" value="${esc(m.subtype)}" placeholder="如：两期比重 / 逻辑填空 / 一笔画">
          </div>
          <div class="form-field">
            <label class="form-label">错因标签</label>
            <input id="ms-tag" class="input" value="${esc(m.tag)}" placeholder="如：公式套错 / 单位陷阱 / 感情色彩误判">
          </div>
          <div class="form-field">
            <label class="form-label">题目来源 / 我的选项 → 正确选项</label>
            <div class="flex gap-2">
              <input id="ms-source" class="input" value="${esc(m.source)}" placeholder="如：2025国考" style="flex:1">
              <select id="ms-my" class="select" style="width:66px">${['A','B','C','D'].map((o)=>`<option ${m.myOption===o?'selected':''}>${o}</option>`).join('')}</select>
              <span style="align-self:center">→</span>
              <select id="ms-right" class="select" style="width:66px">${['A','B','C','D'].map((o)=>`<option ${m.rightOption===o?'selected':''}>${o}</option>`).join('')}</select>
            </div>
          </div>

          <div class="form-field full">
            <label class="form-label">题目截图（离线压缩保存于本地 IndexedDB）</label>
            <div class="paste-zone" id="ms-paste-zone" tabindex="0">
              <div id="ms-paste-hint">点击选择图片、拖拽到此处，或直接按 <strong>Ctrl + V</strong> 粘贴截图</div>
              <input type="file" id="ms-file" accept="image/*" hidden>
              <img id="ms-preview" class="paste-preview" ${pendingDataUrl ? `src="${pendingDataUrl}"` : 'hidden'}>
              <div class="mt-2"><button type="button" class="btn btn-xs btn-danger" id="ms-remove-img" ${pendingDataUrl ? '' : 'hidden'}>移除图片</button></div>
            </div>
          </div>

          <div class="form-field full">
            <label class="form-label">题干内容</label>
            <textarea id="ms-stem" class="textarea" rows="3" placeholder="粘贴或简写题目关键信息...">${esc(m.stem)}</textarea>
          </div>
          <div class="form-field full">
            <label class="form-label">参考解析</label>
            <textarea id="ms-analysis" class="textarea" rows="2" placeholder="核心解法与速算过程...">${esc(m.analysis)}</textarea>
          </div>

          <div class="form-field full">
            <div class="review-q-box">
              <strong>结构化三问深度复盘</strong>（打破“看完解析就忘”的低效循环）
            </div>
          </div>
          <div class="form-field full">
            <label class="form-label">① 当时为什么错？（真实做题思路，勿只写“粗心”）</label>
            <textarea id="ms-reason" class="textarea" rows="2">${esc(m.reason)}</textarea>
          </div>
          <div class="form-field">
            <label class="form-label">② 题干触发词 / 设陷点</label>
            <textarea id="ms-trigger" class="textarea" rows="2">${esc(m.trigger)}</textarea>
          </div>
          <div class="form-field">
            <label class="form-label">③ 下次可执行动作</label>
            <textarea id="ms-action" class="textarea" rows="2">${esc(m.action)}</textarea>
          </div>
        </div>
      `,
      footer: `
        <div class="flex justify-between w-full flex-wrap gap-2">
          <div>
            ${isEdit ? `<button class="btn btn-danger btn-sm" id="ms-del">删除错题</button>` : ''}
            ${isEdit && m.reviewStage < 3 ? `<button class="btn btn-success btn-sm" id="ms-advance">✓ 完成本轮复盘（推进阶段）</button>` : ''}
          </div>
          <div class="flex gap-2">
            <button class="btn" data-close-modal>取消</button>
            <button class="btn btn-primary" id="ms-save">${isEdit ? '保存复盘' : '录入错题'}</button>
          </div>
        </div>
      `,
      onMount(el) {
        const zone = el.querySelector('#ms-paste-zone');
        const fileInp = el.querySelector('#ms-file');
        const prev = el.querySelector('#ms-preview');
        const rmBtn = el.querySelector('#ms-remove-img');

        const handleFile = async (file) => {
          if (!file || !file.type.startsWith('image/')) return;
          try {
            pendingDataUrl = await Antu.Storage.compressImageFile(file, 1200, 0.78);
            imageRemoved = false;
            prev.src = pendingDataUrl;
            prev.hidden = false;
            rmBtn.hidden = false;
            Antu.toast('截图已本地压缩准备就绪', 'success');
          } catch (e) {
            Antu.toast('图片处理失败：' + e.message, 'error');
          }
        };

        zone.onclick = (e) => {
          if (e.target === rmBtn) return;
          fileInp.click();
        };
        fileInp.onchange = () => handleFile(fileInp.files[0]);
        rmBtn.onclick = (e) => {
          e.stopPropagation();
          pendingDataUrl = null;
          imageRemoved = true;
          prev.hidden = true;
          prev.removeAttribute('src');
          rmBtn.hidden = true;
        };
        zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
        zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
        zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('dragover'); handleFile(e.dataTransfer.files[0]); });

        // 整个弹窗内支持直接 Ctrl+V 粘贴截图
        const onPaste = (e) => {
          const items = (e.clipboardData && e.clipboardData.items) || [];
          for (const it of items) {
            if (it.type.startsWith('image/')) {
              handleFile(it.getAsFile());
              e.preventDefault();
              break;
            }
          }
        };
        el.addEventListener('paste', onPaste);

        if (isEdit) {
          el.querySelector('#ms-del').onclick = async () => {
            if (m.imageId) await Antu.Storage.deleteImage(m.imageId);
            Antu.state.mistakes = Antu.state.mistakes.filter((x) => x.id !== m.id);
            Antu.saveState();
            if (Antu.renderSidebar) Antu.renderSidebar();
            Antu.closeModal();
            Antu.toast('错题已删除');
            render(document.getElementById('view-root'));
          };
          const advBtn = el.querySelector('#ms-advance');
          if (advBtn) {
            advBtn.onclick = () => {
              advanceMistakeReview(m);
              Antu.saveState();
              if (Antu.renderSidebar) Antu.renderSidebar();
              Antu.closeModal();
              const info = STAGE_META[m.reviewStage] || STAGE_META[3];
              Antu.toast(`已推进至：${info.short}（下次复盘：${m.dueDate}）`, 'success');
              render(document.getElementById('view-root'));
            };
          }
        }

        el.querySelector('#ms-save').onclick = async () => {
          const stem = el.querySelector('#ms-stem').value.trim();
          if (!stem && !pendingDataUrl) return Antu.toast('请填写题干或上传题目截图', 'warning');
          let imageId = m.imageId || '';
          if (imageRemoved && imageId) {
            await Antu.Storage.deleteImage(imageId);
            imageId = '';
          }
          if (pendingDataUrl && pendingDataUrl.startsWith('data:image/')) {
            if (!imageId) imageId = Antu.Utils.uid('img');
            await Antu.Storage.saveImage(imageId, pendingDataUrl);
          }
          const payload = {
            module: el.querySelector('#ms-mod').value,
            subtype: el.querySelector('#ms-subtype').value.trim() || '综合',
            tag: el.querySelector('#ms-tag').value.trim() || '待归类',
            source: el.querySelector('#ms-source').value.trim(),
            myOption: el.querySelector('#ms-my').value,
            rightOption: el.querySelector('#ms-right').value,
            stem: stem || '（见截图）',
            analysis: el.querySelector('#ms-analysis').value.trim(),
            reason: el.querySelector('#ms-reason').value.trim(),
            trigger: el.querySelector('#ms-trigger').value.trim(),
            action: el.querySelector('#ms-action').value.trim(),
            imageId
          };
          if (isEdit) {
            Object.assign(existing, payload);
          } else {
            Antu.state.mistakes.unshift({
              id: Antu.Utils.uid('ms'),
              ...payload,
              reviewStage: 0,
              dueDate: Antu.Utils.addDaysStr(Antu.Utils.toDateStr(), 1),
              reviewCount: 0,
              createdAt: Antu.Utils.toDateStr()
            });
          }
          Antu.saveState();
          if (Antu.renderSidebar) Antu.renderSidebar();
          Antu.closeModal();
          Antu.toast(isEdit ? '错题复盘已保存' : '错题已入库，明天到期首轮复盘', 'success');
          render(document.getElementById('view-root'));
        };
      }
    });
  }

  // ========== 5个子视图渲染 ==========
  function renderTableView(esc) {
    const state = Antu.state;
    return `
      <div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div class="flex gap-2">
          <button class="chip ${tableMode === 'mock' ? 'active' : ''}" data-tmode="mock">套卷模考数据 (${state.mockPapers.length})</button>
          <button class="chip ${tableMode === 'daily' ? 'active' : ''}" data-tmode="daily">日常专项刷题 (${state.dailyDrills.length})</button>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm btn-primary" id="btn-add-mock">＋ 录入套卷</button>
          <button class="btn btn-sm" id="btn-add-drill">＋ 录入专项刷题</button>
        </div>
      </div>

      ${tableMode === 'mock' ? `
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead>
                <tr><th>套卷名称</th><th>日期</th><th>总分</th><th>正确率</th><th>用时</th><th>均题秒</th><th>资料%</th><th>判断%</th><th>言语%</th><th>操作</th></tr>
              </thead>
              <tbody>
                ${state.mockPapers.slice().reverse().map((p) => {
                  const s = summarizeMockPaper(p);
                  const mAcc = (k) => {
                    const mv = p.modules && p.modules[k];
                    return mv && mv.total ? Math.round((mv.right / mv.total) * 100) + '%' : '-';
                  };
                  return `
                    <tr>
                      <td><div class="font-bold">${esc(p.name)}</div><div class="text-xs text-muted">${esc(p.note || '')}</div></td>
                      <td class="num">${esc(p.date)}</td>
                      <td class="num"><span class="badge ${p.totalScore >= (state.settings.targetScore || 70) ? 'badge-success' : 'badge-warm'} font-bold">${p.totalScore}</span></td>
                      <td class="num">${s.acc}%</td>
                      <td class="num">${s.totalMin}m</td>
                      <td class="num">${s.secPerQ}s</td>
                      <td class="num">${mAcc('资料分析')}</td>
                      <td class="num">${mAcc('判断推理')}</td>
                      <td class="num">${mAcc('言语理解')}</td>
                      <td>
                        <div class="flex gap-1">
                          <button class="icon-btn btn-xs" data-edit-mock="${esc(p.id)}" title="编辑">✎</button>
                          <button class="icon-btn btn-xs" data-del-mock="${esc(p.id)}" title="删除">🗑</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') || '<tr><td colspan="10" class="text-muted" style="text-align:center;padding:28px">暂无套卷记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      ` : `
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>日期</th><th>板块</th><th>专项主题</th><th>对 / 总</th><th>正确率</th><th>耗时</th><th>操作</th></tr></thead>
              <tbody>
                ${state.dailyDrills.slice().reverse().map((d) => {
                  const acc = d.total ? Math.round((d.right / d.total) * 100) : 0;
                  return `
                    <tr>
                      <td class="num">${esc(d.date)}</td>
                      <td>${Antu.Utils.modBadge(d.module)}</td>
                      <td>${esc(d.topic)}</td>
                      <td class="num">${d.right} / ${d.total}</td>
                      <td><span class="badge ${acc >= 80 ? 'badge-success' : (acc >= 65 ? 'badge-warm' : 'badge-danger')} num">${acc}%</span></td>
                      <td class="num">${d.minutes}m</td>
                      <td><button class="icon-btn btn-xs" data-del-drill="${esc(d.id)}" title="删除">🗑</button></td>
                    </tr>
                  `;
                }).join('') || '<tr><td colspan="7" class="text-muted" style="text-align:center;padding:28px">暂无专项刷题记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;
  }

  function renderMockViz(root, esc) {
    const papers = Antu.state.mockPapers.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const latest = papers[papers.length - 1];
    const mods = Antu.Knowledge.MODULES;
    const target = Antu.state.settings.targetScore || 70;

    // 计算各模块最近正确率与耗时
    const modStats = mods.map((m) => {
      const mv = (latest && latest.modules && latest.modules[m.id]) || { total: 0, right: 0, time: 0 };
      const acc = mv.total > 0 ? (mv.right / mv.total) * 100 : 0;
      return { id: m.id, short: m.short, acc, targetAcc: m.targetAcc, time: mv.time, targetMin: m.targetMin, color: m.color, gap: acc - m.targetAcc };
    });
    const weakest = modStats.slice().sort((a, b) => a.gap - b.gap).slice(0, 2);

    const deltaScore = papers.length >= 2 ? (papers[papers.length - 1].totalScore - papers[0].totalScore).toFixed(1) : '0.0';

    root.querySelector('#xc-body').innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">最新模考总分</div>
          <div class="kpi-value">${latest ? latest.totalScore : '--'}<small>分</small></div>
          <div class="kpi-trend ${Number(deltaScore) >= 0 ? 'up' : 'warn'}">较首套 ${Number(deltaScore) >= 0 ? '+' : ''}${deltaScore} 分</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">目标上岸线</div>
          <div class="kpi-value">${target}<small>分</small></div>
          <div class="kpi-trend">${latest ? (latest.totalScore >= target ? '已达成目标线 🎉' : `差距 ${(target - latest.totalScore).toFixed(1)} 分`) : '录入套卷查看差距'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">累计模考套数</div>
          <div class="kpi-value">${papers.length}<small>套</small></div>
          <div class="kpi-trend">建议冲刺期每周 2 套</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">最需提分短板</div>
          <div class="kpi-value" style="font-size:19px">${weakest[0] ? esc(weakest[0].id) : '--'}</div>
          <div class="kpi-trend warn">${weakest[0] ? `当前 ${weakest[0].acc.toFixed(0)}% vs 目标 ${weakest[0].targetAcc}%` : ''}</div>
        </div>
      </div>

      <section class="card mb-4">
        <div class="card-header">
          <div>
            <h2 class="card-title">行测模考总分趋势图</h2>
            <div class="card-subtitle">红色虚线为目标上岸分数线，鼠标悬停查看各套详情</div>
          </div>
          <button class="btn btn-sm btn-primary" id="viz-add-mock">＋ 录入新套卷</button>
        </div>
        <div class="chart-box" id="xc-score-line"></div>
      </section>

      <div class="charts-grid-2">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">六大模块能力雷达图（最新套卷）</h2>
          </div>
          <div class="chart-box" id="xc-radar"></div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">各模块实际耗时 vs 建议耗时（分钟）</h2>
          </div>
          <div class="chart-box" id="xc-time-bar"></div>
        </section>
      </div>

      <section class="card">
        <h2 class="card-title mb-2">智能短板诊断</h2>
        <div class="flex gap-3 flex-wrap">
          ${weakest.map((w) => `
            <div class="review-q-box" style="flex:1;min-width:260px">
              <strong>${esc(w.id)}</strong>：当前正确率 <span class="num">${w.acc.toFixed(1)}%</span>，距离目标线 <span class="num">${w.targetAcc}%</span> 差 <span class="num font-bold" style="color:var(--danger)">${Math.abs(w.gap).toFixed(1)}%</span>。
              建议：未来一周增加该模块专项限时练，并优先复盘错题本中同类题型。
            </div>
          `).join('')}
        </div>
      </section>
    `;

    Antu.Charts.renderLineChart(root.querySelector('#xc-score-line'), {
      labels: papers.map((p, i) => `#${i + 1} ${p.date.slice(5)}`),
      values: papers.map((p) => p.totalScore),
      target,
      targetLabel: '目标线',
      unitLabel: '得分',
      unit: '分'
    });
    Antu.Charts.renderRadarChart(root.querySelector('#xc-radar'), {
      items: modStats.map((w) => ({ label: w.id, value: w.acc, target: w.targetAcc }))
    });
    Antu.Charts.renderBarChart(root.querySelector('#xc-time-bar'), {
      labels: modStats.map((w) => w.short),
      values: modStats.map((w) => w.time),
      compareValues: modStats.map((w) => w.targetMin),
      unitLabel: '实际用时',
      compareLabel: '建议用时',
      unit: '分钟',
      minMax: 40
    });
    root.querySelector('#viz-add-mock').onclick = () => openMockModal();
  }

  function renderDailyViz(root, esc) {
    const drills = Antu.state.dailyDrills;
    const mods = Antu.Knowledge.MODULES;
    const byDate = {};
    const byMod = {};
    drills.forEach((d) => {
      byDate[d.date] = (byDate[d.date] || 0) + d.total;
      byMod[d.module] = byMod[d.module] || { total: 0, right: 0 };
      byMod[d.module].total += d.total;
      byMod[d.module].right += d.right;
    });
    const dates = Object.keys(byDate).sort().slice(-12);
    const modAcc = mods.map((m) => {
      const bm = byMod[m.id] || { total: 0, right: 0 };
      return { id: m.id, short: m.short, color: m.color, total: bm.total, acc: bm.total ? Number(((bm.right / bm.total) * 100).toFixed(1)) : 0, target: m.targetAcc };
    });

    root.querySelector('#xc-body').innerHTML = `
      <div class="charts-grid-2">
        <section class="card">
          <div class="card-header"><h2 class="card-title">近期专项刷题量趋势（题）</h2></div>
          <div class="chart-box" id="dv-q-bar"></div>
        </section>
        <section class="card">
          <div class="card-header"><h2 class="card-title">日常专项各模块正确率（%）</h2></div>
          <div class="chart-box" id="dv-acc-bar"></div>
        </section>
      </div>
      <section class="card">
        <h2 class="card-title mb-3">模块健康度警告与建议</h2>
        <div class="idiom-grid">
          ${modAcc.map((m) => {
            const ok = m.total > 0 && m.acc >= m.target;
            const status = !m.total ? 'badge-muted' : ok ? 'badge-success' : (m.acc >= m.target - 10 ? 'badge-warning' : 'badge-danger');
            const label = !m.total ? '待刷题' : ok ? '达标稳定' : '需要强化';
            return `
              <div class="mistake-card">
                <div class="flex items-center justify-between">
                  ${Antu.Utils.modBadge(m.id)}
                  <span class="badge ${status}">${label}</span>
                </div>
                <div class="flex items-center justify-between num mt-2">
                  <span style="font-size:24px;font-weight:700">${m.total ? m.acc + '%' : '--'}</span>
                  <span class="text-xs text-muted">目标 ${m.target}% · 已刷 ${m.total} 题</span>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, m.acc)}%;background:${m.color}"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;

    Antu.Charts.renderBarChart(root.querySelector('#dv-q-bar'), {
      labels: dates.map((d) => d.slice(5)),
      values: dates.map((d) => byDate[d]),
      unitLabel: '题量',
      unit: '题'
    });
    Antu.Charts.renderBarChart(root.querySelector('#dv-acc-bar'), {
      labels: modAcc.map((m) => m.short),
      values: modAcc.map((m) => m.acc),
      colors: modAcc.map((m) => m.color),
      compareValues: modAcc.map((m) => m.target),
      unitLabel: '实际%',
      compareLabel: '目标%',
      unit: '%',
      exactMax: 100
    });
  }

  // 纯逻辑：生成可打印错题本 HTML
  function buildPrintableMistakesHtml(list, imageMap = {}, filterLabel = '全部错题') {
    const esc = Antu.Utils.esc;
    const rows = (list || []).map((m, idx) => {
      const st = STAGE_META[Math.min(3, m.reviewStage || 0)];
      const img = m.imageId && imageMap[m.imageId] ? `<img src="${imageMap[m.imageId]}" alt="错题截图">` : '';
      return `
        <article class="print-mistake">
          <div class="print-mistake-head">
            <strong>#${idx + 1} [${esc(m.module)}] ${esc(m.subtype || '')} · ${esc(m.tag || '')}</strong>
            <span>${esc(m.source || '')} | ${st.short} | 下次复盘：${esc(m.dueDate || '-')}</span>
          </div>
          <p><strong>题干：</strong>${esc(m.stem)}</p>
          ${img}
          <p><strong>选项记录：</strong>错选 ${esc(m.myOption)} → 正选 ${esc(m.rightOption)}</p>
          ${m.reason ? `<p><strong>① 当时错因：</strong>${esc(m.reason)}</p>` : ''}
          ${m.trigger ? `<p><strong>② 题干触发词：</strong>${esc(m.trigger)}</p>` : ''}
          ${m.action ? `<p><strong>③ 下次动作：</strong>${esc(m.action)}</p>` : ''}
          ${m.analysis ? `<p><strong>参考解析：</strong>${esc(m.analysis)}</p>` : ''}
        </article>
      `;
    }).join('');
    return `
      <div class="print-header">
        <h1>岸途 · 行测错题复盘本（${esc(filterLabel)}）</h1>
        <span class="meta">共 ${list.length} 题 · 打印日期 ${Antu.Utils.toDateStr()}</span>
      </div>
      ${rows || '<p>当前筛选下暂无错题。</p>'}
    `;
  }

  function renderMistakes(root, esc) {
    const today = Antu.Utils.toDateStr();
    const all = Antu.state.mistakes;
    const allTags = Array.from(new Set(all.map((x) => x.tag).filter(Boolean)));
    const dueCnt = all.filter((m) => m.reviewStage < 3 && m.dueDate <= today).length;

    const filterFn = (m) => {
      if (msModFilter !== 'all' && m.module !== msModFilter) return false;
      if (msTagFilter !== 'all' && m.tag !== msTagFilter) return false;
      if (msSearch.trim()) {
        const q = msSearch.trim().toLowerCase();
        if (!`${m.stem} ${m.subtype} ${m.tag} ${m.source} ${m.reason}`.toLowerCase().includes(q)) return false;
      }
      if (mistakeView === 'due') return m.reviewStage < 3 && m.dueDate <= today;
      if (mistakeView === 's0') return m.reviewStage === 0;
      if (mistakeView === 's1') return m.reviewStage === 1;
      if (mistakeView === 's2') return m.reviewStage === 2;
      if (mistakeView === 's3') return m.reviewStage >= 3;
      return true;
    };
    const filtered = all.filter(filterFn);

    const viewTabs = [
      ['all', `错题汇总 (${all.length})`],
      ['kanban', '看板视角'],
      ['due', `到期需复盘 (${dueCnt})`],
      ['s0', `首次复盘 (${all.filter((x) => x.reviewStage === 0).length})`],
      ['s1', `第二次复盘 (${all.filter((x) => x.reviewStage === 1).length})`],
      ['s2', `第三次复盘 (${all.filter((x) => x.reviewStage === 2).length})`],
      ['s3', `已掌握 (${all.filter((x) => x.reviewStage >= 3).length})`]
    ];

    root.querySelector('#xc-body').innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div class="flex gap-2 flex-wrap">
          ${viewTabs.map(([k, lbl]) => `<button class="chip ${mistakeView === k ? 'active' : ''}" data-mview="${k}">${lbl}</button>`).join('')}
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm" id="btn-print-mistakes">🖨 打印错题本</button>
          <button class="btn btn-sm btn-primary" id="btn-add-mistake">＋ 上传错题</button>
        </div>
      </div>

      <div class="toolbar mb-3">
        <select id="ms-f-mod" class="select select-sm">
          <option value="all" ${msModFilter === 'all' ? 'selected' : ''}>所属板块：全部</option>
          ${Antu.Knowledge.MODULES.map((m) => `<option value="${m.id}" ${msModFilter === m.id ? 'selected' : ''}>${m.id}</option>`).join('')}
        </select>
        <select id="ms-f-tag" class="select select-sm">
          <option value="all" ${msTagFilter === 'all' ? 'selected' : ''}>错因分类：全部</option>
          ${allTags.map((t) => `<option value="${esc(t)}" ${msTagFilter === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
        <input id="ms-f-search" class="input input-sm" style="flex:1;min-width:180px" placeholder="检索题干、题型、来源或复盘笔记..." value="${esc(msSearch)}">
      </div>

      ${mistakeView === 'kanban' ? `
        <div class="kanban-board">
          ${STAGE_META.map((st) => {
            const colItems = all.filter((m) => {
              if (msModFilter !== 'all' && m.module !== msModFilter) return false;
              if (msTagFilter !== 'all' && m.tag !== msTagFilter) return false;
              if (msSearch.trim() && !`${m.stem} ${m.subtype} ${m.tag}`.toLowerCase().includes(msSearch.trim().toLowerCase())) return false;
              return st.stage === 3 ? m.reviewStage >= 3 : m.reviewStage === st.stage;
            });
            return `
              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>${st.label}</span>
                  <span class="badge ${st.badge} num">${colItems.length}</span>
                </div>
                ${colItems.map((m) => `
                  <div class="kanban-item" data-open-ms="${esc(m.id)}">
                    <div class="flex items-center justify-between gap-2">
                      ${Antu.Utils.modBadge(m.module)}
                      <span class="text-xs text-muted num">${esc(m.dueDate || '')}</span>
                    </div>
                    <div class="mistake-stem" style="font-size:12.5px;-webkit-line-clamp:2">${esc(m.stem)}</div>
                    <div class="flex items-center justify-between text-xs">
                      <span class="badge badge-muted">${esc(m.tag || m.subtype)}</span>
                      ${m.reviewStage < 3 ? `<button class="btn btn-xs btn-success" data-adv-ms="${esc(m.id)}">复盘完成▸</button>` : '<span style="color:var(--success)">✓</span>'}
                    </div>
                  </div>
                `).join('') || '<div class="text-xs text-muted" style="text-align:center;padding:18px 4px">此阶段暂无错题</div>'}
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="mistake-grid">
          ${filtered.map((m) => {
            const st = STAGE_META[Math.min(3, m.reviewStage || 0)];
            const isDue = m.reviewStage < 3 && m.dueDate <= today;
            return `
              <article class="mistake-card">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2">
                    ${Antu.Utils.modBadge(m.module)}
                    <span class="badge badge-muted">${esc(m.subtype)}</span>
                  </div>
                  <span class="badge ${isDue ? 'badge-danger' : st.badge}">${isDue ? '今日到期' : st.short}</span>
                </div>
                ${m.imageId ? `<img class="mistake-thumb" data-load-img="${esc(m.imageId)}" alt="错题截图">` : ''}
                <div class="mistake-stem">${esc(m.stem)}</div>
                <div class="flex items-center gap-2 text-xs text-muted flex-wrap">
                  <span>错选 <strong style="color:var(--danger)">${esc(m.myOption)}</strong> → 正选 <strong style="color:var(--success)">${esc(m.rightOption)}</strong></span>
                  <span>· 标签：${esc(m.tag || '无')}</span>
                  ${m.source ? `<span>· ${esc(m.source)}</span>` : ''}
                </div>
                ${m.trigger ? `<div class="review-q-box" style="font-size:12px;padding:7px 10px"><strong>触发词：</strong>${esc(m.trigger)}</div>` : ''}
                <div class="flex items-center justify-between gap-2 mt-2">
                  <button class="btn btn-sm" data-open-ms="${esc(m.id)}">查看 / 编辑复盘</button>
                  ${m.reviewStage < 3 ? `<button class="btn btn-sm btn-success" data-adv-ms="${esc(m.id)}">✓ 完成本轮复盘</button>` : `<span class="text-xs" style="color:var(--success)">已复盘 ${m.reviewCount || 3} 次</span>`}
                </div>
              </article>
            `;
          }).join('') || '<div class="card empty-state" style="grid-column:1/-1"><div class="empty-ico">🎯</div><p>当前筛选下没有错题，保持好状态！</p></div>'}
        </div>
      `}
    `;

    // 异步从 IndexedDB 加载缩略图
    root.querySelectorAll('[data-load-img]').forEach(async (img) => {
      const dataUrl = await Antu.Storage.getImage(img.getAttribute('data-load-img'));
      if (dataUrl) img.src = dataUrl;
      else img.remove();
    });

    root.querySelector('#btn-add-mistake').onclick = () => openMistakeModal();
    root.querySelector('#btn-print-mistakes').onclick = async () => {
      if (!filtered.length) return Antu.toast('当前筛选下没有可打印的错题', 'warning');
      const imgMap = {};
      for (const m of filtered) {
        if (m.imageId) {
          const dataUrl = await Antu.Storage.getImage(m.imageId);
          if (dataUrl) imgMap[m.imageId] = dataUrl;
        }
      }
      const curTab = viewTabs.find(([k]) => k === mistakeView);
      Antu.printSheet(buildPrintableMistakesHtml(filtered, imgMap, curTab ? curTab[1] : '错题汇总'));
    };
    root.querySelectorAll('[data-mview]').forEach((b) => {
      b.onclick = () => { mistakeView = b.getAttribute('data-mview'); renderMistakes(root, esc); };
    });
    root.querySelector('#ms-f-mod').onchange = (e) => { msModFilter = e.target.value; renderMistakes(root, esc); };
    root.querySelector('#ms-f-tag').onchange = (e) => { msTagFilter = e.target.value; renderMistakes(root, esc); };
    root.querySelector('#ms-f-search').oninput = (e) => { msSearch = e.target.value; renderMistakes(root, esc); };

    root.querySelectorAll('[data-open-ms]').forEach((el) => {
      el.onclick = () => {
        const item = Antu.state.mistakes.find((x) => x.id === el.getAttribute('data-open-ms'));
        if (item) openMistakeModal(item);
      };
    });
    root.querySelectorAll('[data-adv-ms]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const item = Antu.state.mistakes.find((x) => x.id === b.getAttribute('data-adv-ms'));
        if (!item) return;
        advanceMistakeReview(item);
        Antu.saveState();
        if (Antu.renderSidebar) Antu.renderSidebar();
        Antu.toast(`已推进至 ${STAGE_META[item.reviewStage].short}（下次：${item.dueDate}）`, 'success');
        renderMistakes(root, esc);
      };
    });
  }

  function renderMathLab(root, esc) {
    if (!mathSession) {
      const best = (Antu.state.speedMathBest && Antu.state.speedMathBest[mathMode]) || null;
      root.querySelector('#xc-body').innerHTML = `
        <section class="card math-arena">
          <div class="preset-chips">
            <button class="chip ${mathMode === 'baihufen' ? 'active' : ''}" data-mmode="baihufen">百化分闪电默写</button>
            <button class="chip ${mathMode === 'div' ? 'active' : ''}" data-mmode="div">截位直除估商</button>
            <button class="chip ${mathMode === 'growth' ? 'active' : ''}" data-mmode="growth">415份数法求增长量</button>
          </div>
          <h2 style="font-size:22px;margin:14px 0 8px">资料分析 · 速算实验室</h2>
          <p class="text-muted text-sm mb-4">每轮 10 题，即时反馈与口诀提示。每天热身 5 分钟，考场资料分析提速 6 分钟以上！</p>
          ${best ? `<div class="badge badge-warm mb-4 num">历史最佳：正确率 ${best.acc}% · 均题 ${best.avgSec}s</div>` : ''}
          <div>
            <button class="btn btn-primary" style="padding:11px 28px;font-size:15px" id="btn-start-math">⚡ 开始本轮 10 题训练</button>
          </div>
        </section>
      `;
      root.querySelectorAll('[data-mmode]').forEach((b) => {
        b.onclick = () => { mathMode = b.getAttribute('data-mmode'); renderMathLab(root, esc); };
      });
      root.querySelector('#btn-start-math').onclick = () => {
        mathSession = {
          mode: mathMode,
          total: 10,
          index: 0,
          correct: 0,
          answered: false,
          selected: -1,
          startedAt: Date.now(),
          q: generateMathQuestion(mathMode)
        };
        renderMathLab(root, esc);
      };
      return;
    }

    if (mathSession.index >= mathSession.total) {
      const elapsed = Math.max(1, (Date.now() - mathSession.startedAt) / 1000);
      const avgSec = Number((elapsed / mathSession.total).toFixed(1));
      const acc = Math.round((mathSession.correct / mathSession.total) * 100);
      Antu.state.speedMathBest = Antu.state.speedMathBest || {};
      const prev = Antu.state.speedMathBest[mathSession.mode];
      if (!prev || acc > prev.acc || (acc === prev.acc && avgSec < prev.avgSec)) {
        Antu.state.speedMathBest[mathSession.mode] = { acc, avgSec };
        Antu.saveState();
      }
      root.querySelector('#xc-body').innerHTML = `
        <section class="card math-arena">
          <div style="font-size:44px;margin-bottom:6px">${acc >= 80 ? '🏆' : '💪'}</div>
          <h2 style="font-size:22px;margin:6px 0">训练完成！正确率 ${acc}%</h2>
          <p class="text-muted num mb-4">答对 ${mathSession.correct} / ${mathSession.total} 题 · 总耗时 ${elapsed.toFixed(1)} 秒 · 均题 ${avgSec} 秒</p>
          <div class="flex gap-2" style="justify-content:center;flex-wrap:wrap">
            <button class="btn btn-primary" id="btn-math-save-log">同步到日常刷题记录</button>
            <button class="btn" id="btn-math-again">再来一轮</button>
            <button class="btn btn-ghost" id="btn-math-back">切换模式</button>
          </div>
        </section>
      `;
      root.querySelector('#btn-math-save-log').onclick = () => {
        const mins = Math.max(2, Math.ceil(elapsed / 60));
        Antu.state.dailyDrills.push({
          id: Antu.Utils.uid('dr'), date: Antu.Utils.toDateStr(), module: '资料分析',
          topic: `速算实验室(${mathSession.mode === 'baihufen' ? '百化分' : mathSession.mode === 'div' ? '截位直除' : '增长量'})`,
          total: mathSession.total, right: mathSession.correct, minutes: mins
        });
        Antu.state.studyLogs.push({ id: Antu.Utils.uid('log'), date: Antu.Utils.toDateStr(), module: '资料分析', minutes: mins, questions: mathSession.total, note: '速算实验室训练', source: 'math' });
        Antu.saveState();
        Antu.toast('已写入刷题与学习记录', 'success');
        mathSession = null;
        renderMathLab(root, esc);
      };
      root.querySelector('#btn-math-again').onclick = () => {
        mathSession = { mode: mathMode, total: 10, index: 0, correct: 0, answered: false, selected: -1, startedAt: Date.now(), q: generateMathQuestion(mathMode) };
        renderMathLab(root, esc);
      };
      root.querySelector('#btn-math-back').onclick = () => { mathSession = null; renderMathLab(root, esc); };
      return;
    }

    const q = mathSession.q;
    root.querySelector('#xc-body').innerHTML = `
      <section class="card math-arena">
        <div class="flex items-center justify-between text-sm text-muted mb-2">
          <span class="num">第 ${mathSession.index + 1} / ${mathSession.total} 题</span>
          <span class="num">已对 ${mathSession.correct} 题</span>
          <button class="btn btn-xs btn-ghost" id="btn-math-quit">退出</button>
        </div>
        <div class="progress-track mb-3"><div class="progress-fill" style="width:${(mathSession.index / mathSession.total) * 100}%"></div></div>
        <div class="math-expr">${esc(q.prompt)}</div>
        <div class="math-options">
          ${q.options.map((opt, idx) => {
            let cls = '';
            if (mathSession.answered) {
              if (idx === q.answerIndex) cls = 'correct';
              else if (idx === mathSession.selected) cls = 'wrong';
            }
            return `<button class="math-opt-btn ${cls}" data-mopt="${idx}" ${mathSession.answered ? 'disabled' : ''}>${esc(opt)}</button>`;
          }).join('')}
        </div>
        ${mathSession.answered ? `
          <div class="review-q-box mb-3" style="text-align:left">
            <strong>${mathSession.selected === q.answerIndex ? '✓ 回答正确！' : `✗ 正确答案：${esc(q.correctLabel)}`}</strong> · ${esc(q.hint)}
          </div>
          <button class="btn btn-primary" id="btn-math-next">${mathSession.index + 1 >= mathSession.total ? '查看成绩单' : '下一题 →'}</button>
        ` : ''}
      </section>
    `;

    root.querySelector('#btn-math-quit').onclick = () => { mathSession = null; renderMathLab(root, esc); };
    root.querySelectorAll('[data-mopt]').forEach((b) => {
      b.onclick = () => {
        if (mathSession.answered) return;
        const idx = Number(b.getAttribute('data-mopt'));
        mathSession.answered = true;
        mathSession.selected = idx;
        if (idx === q.answerIndex) mathSession.correct++;
        renderMathLab(root, esc);
      };
    });
    const nxt = root.querySelector('#btn-math-next');
    if (nxt) nxt.onclick = () => {
      mathSession.index++;
      mathSession.answered = false;
      mathSession.selected = -1;
      if (mathSession.index < mathSession.total) mathSession.q = generateMathQuestion(mathSession.mode);
      renderMathLab(root, esc);
    };
  }

  function render(root, subTab) {
    if (subTab) activeSubTab = subTab;
    const esc = Antu.Utils.esc;
    root.innerHTML = `
      <div class="subtabs">
        <button class="subtab ${activeSubTab === 'table' ? 'active' : ''}" data-xtab="table">数据总表</button>
        <button class="subtab ${activeSubTab === 'mockviz' ? 'active' : ''}" data-xtab="mockviz">套卷数据可视化</button>
        <button class="subtab ${activeSubTab === 'dailyviz' ? 'active' : ''}" data-xtab="dailyviz">日常数据可视化</button>
        <button class="subtab ${activeSubTab === 'mistakes' ? 'active' : ''}" data-xtab="mistakes">错题复盘</button>
        <button class="subtab ${activeSubTab === 'math' ? 'active' : ''}" data-xtab="math">⚡ 速算实验室</button>
      </div>
      <div id="xc-body"></div>
    `;

    root.querySelectorAll('[data-xtab]').forEach((b) => {
      b.onclick = () => {
        activeSubTab = b.getAttribute('data-xtab');
        Antu.syncSubTab('xingce', activeSubTab);
        render(root);
      };
    });

    if (activeSubTab === 'table') {
      root.querySelector('#xc-body').innerHTML = renderTableView(esc);
      root.querySelectorAll('[data-tmode]').forEach((b) => {
        b.onclick = () => { tableMode = b.getAttribute('data-tmode'); render(root); };
      });
      root.querySelector('#btn-add-mock').onclick = () => openMockModal();
      root.querySelector('#btn-add-drill').onclick = () => openDrillModal();
      root.querySelectorAll('[data-edit-mock]').forEach((b) => {
        b.onclick = () => {
          const p = Antu.state.mockPapers.find((x) => x.id === b.getAttribute('data-edit-mock'));
          if (p) openMockModal(p);
        };
      });
      root.querySelectorAll('[data-del-mock]').forEach((b) => {
        b.onclick = () => {
          const id = b.getAttribute('data-del-mock');
          Antu.state.mockPapers = Antu.state.mockPapers.filter((x) => x.id !== id);
          Antu.saveState();
          Antu.toast('已删除套卷记录');
          render(root);
        };
      });
      root.querySelectorAll('[data-del-drill]').forEach((b) => {
        b.onclick = () => {
          const id = b.getAttribute('data-del-drill');
          Antu.state.dailyDrills = Antu.state.dailyDrills.filter((x) => x.id !== id);
          Antu.saveState();
          Antu.toast('已删除刷题记录');
          render(root);
        };
      });
    } else if (activeSubTab === 'mockviz') {
      renderMockViz(root, esc);
    } else if (activeSubTab === 'dailyviz') {
      renderDailyViz(root, esc);
    } else if (activeSubTab === 'mistakes') {
      renderMistakes(root, esc);
    } else if (activeSubTab === 'math') {
      renderMathLab(root, esc);
    }
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.xingce = {
    render,
    openMockModal,
    openDrillModal,
    openMistakeModal,
    advanceMistakeReview,
    summarizeMockPaper,
    generateMathQuestion,
    buildPrintableMistakesHtml
  };
})(window);
