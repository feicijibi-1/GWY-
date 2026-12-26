/* =====================================================================
 * shenlun.js — 申论 · 综应（3大子视图）
 * 1. 练笔与答案对比（方格纸实时字数统计 + 手写照片上传 + 采分点逐条核对）
 * 2. 智能批改与诊断（100%离线本地规则诊断 + 复制专业Prompt + 可选BYOK AI批改）
 * 3. 作答历史与进度
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  let activeSubTab = 'practice'; // practice | grade | history
  let selectedQId = 'sl_q1';
  let showGridPreview = false;
  let highlightEnabled = true;
  let draftText = '';
  let checkedIds = new Set();
  let lastLocalReport = null;
  let lastAiReport = '';
  let draftImageData = null;

  const NORMATIVE_LEXICON = [
    '盘活', '统筹', '协同', '健全', '完善', '机制', '创新', '融合', '赋能',
    '精准', '长效', '落实', '强化', '拓宽', '激励', '保障', '多元', '闭环', '底线',
    '温度', '精度', '数字鸿沟', '因地制宜', '高质量发展', '共建共治', '急难愁盼',
    '示范', '引导', '优化', '规范', '提升', '推动', '压实', '畅通', '兜底', '宣传',
    '培训', '监督', '动态退出', '减免', '贴息', '奖补', '疏堵结合', '以人为本'
  ];

  const COLLOQUIAL_FLAGS = [
    { word: '搞', fix: '推进 / 实施 / 开展' },
    { word: '弄', fix: '健全 / 制定 / 办理' },
    { word: '老百姓都觉得', fix: '群众普遍反映 / 调研显示' },
    { word: '太差了', fix: '质效偏低 / 存在明显短板' },
    { word: '大家一起', fix: '多方协同 / 凝聚各方合力' },
    { word: '我觉得', fix: '建议 / 应当 / 亟须' },
    { word: '很多很多', fix: '大量 / 显著 / 持续' }
  ];

  function getAllQuestions() {
    return [...Antu.Knowledge.SHENLUN_QUESTIONS, ...(Antu.state.customShenlunQuestions || [])];
  }

  function getActiveQuestion() {
    const all = getAllQuestions();
    return all.find((q) => q.id === selectedQId) || all[0];
  }

  // 纯逻辑：计算考场方格字数（汉字/标点各占1格，连续英文数字按2字符约1格估算，去除首尾空白）
  function countGridChars(text) {
    const raw = String(text || '').replace(/\r\n/g, '\n');
    const clean = raw.replace(/\s+/g, '');
    const chineseCount = (clean.match(/[\u4e00-\u9fa5]/g) || []).length;
    const totalGrid = clean.length;
    const paragraphs = raw.split('\n').filter((p) => p.trim().length > 0).length;
    return { totalGrid, chineseCount, paragraphs };
  }

  // 纯逻辑：参考答案采分词高亮对照（单遍 regex 切分并先转义，防止 XSS 与标签污染）
  function highlightReferenceAnswer(referenceText, draft, points) {
    const esc = Antu.Utils.esc;
    const rawRef = String(referenceText || '');
    const rawDraft = String(draft || '');
    const kwSet = new Set();
    const autoMatchedPointIds = [];
    (points || []).forEach((p) => {
      const kws = (p.keywords || []).filter((k) => k && String(k).length >= 2);
      if (kws.some((k) => rawDraft.includes(k))) autoMatchedPointIds.push(p.id);
      kws.forEach((k) => kwSet.add(String(k)));
    });
    const keywords = Array.from(kwSet).sort((a, b) => b.length - a.length);
    if (!keywords.length) {
      return { html: esc(rawRef), hitCount: 0, totalCount: 0, autoMatchedPointIds };
    }
    const escapedKws = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escapedKws.join('|')})`, 'g');
    const parts = rawRef.split(re);
    const seenHit = new Set();
    const seenTotal = new Set();
    const kwLookup = new Set(keywords);
    const html = parts.map((seg) => {
      if (kwLookup.has(seg)) {
        seenTotal.add(seg);
        const isHit = rawDraft.includes(seg);
        if (isHit) seenHit.add(seg);
        return `<mark class="${isHit ? 'hl-hit' : 'hl-miss'}" title="${isHit ? '作答已命中' : '作答暂未出现'}">${esc(seg)}</mark>`;
      }
      return esc(seg);
    }).join('');
    return { html, hitCount: seenHit.size, totalCount: seenTotal.size, autoMatchedPointIds };
  }

  function buildPrintableGridHtml(title, text, totalCells) {
    const esc = Antu.Utils.esc;
    const chars = Array.from(String(text || '').replace(/\s+/g, ''));
    const cellsCount = Math.max(totalCells || 500, Math.ceil(chars.length / 25) * 25);
    let cells = '';
    for (let i = 0; i < cellsCount; i++) {
      const isRowMark = (i + 1) % 100 === 0;
      cells += `<div class="print-grid-cell ${isRowMark ? 'row-mark' : ''}">${esc(chars[i] || '')}</div>`;
    }
    return `
      <div class="print-header">
        <h1>${esc(title)}</h1>
        <span class="meta">岸途 · 公考系统打印专版 · ${Antu.Utils.toDateStr()} · 25格×${Math.ceil(cellsCount / 25)}行（${cellsCount}格）</span>
      </div>
      <div class="print-grid-paper">${cells}</div>
    `;
  }

  function openPrintGridModal(q) {
    Antu.openModal({
      title: '打印考场标准申论方格纸',
      body: `
        <p class="text-sm text-muted mb-3">请选择打印内容（建议使用 A4 纸张、竖向打印、勾选“背景图形”以保留红格线条）：</p>
        <div class="flex" style="flex-direction:column;gap:10px">
          <button class="btn btn-primary" id="pg-mine">🖨 打印我的当前作答（${countGridChars(draftText).totalGrid} 字 · 至少500格）</button>
          <button class="btn" id="pg-blank-500">🖨 打印空白标准红格练习纸（500格 · 适合小题）</button>
          <button class="btn" id="pg-blank-1000">🖨 打印空白标准红格练习纸（1000格 · 适合大作文）</button>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button>`,
      onMount(el) {
        el.querySelector('#pg-mine').onclick = () => {
          Antu.closeModal();
          Antu.printSheet(buildPrintableGridHtml(q.title, draftText, Math.max(500, Math.ceil((q.wordLimit || 400) / 100) * 100)));
        };
        el.querySelector('#pg-blank-500').onclick = () => {
          Antu.closeModal();
          Antu.printSheet(buildPrintableGridHtml('申论标准方格答题纸（500格）', '', 500));
        };
        el.querySelector('#pg-blank-1000').onclick = () => {
          Antu.closeModal();
          Antu.printSheet(buildPrintableGridHtml('申论标准方格答题纸（1000格）', '', 1000));
        };
      }
    });
  }

  // 纯逻辑：100% 离线本地规则诊断评分
  function runLocalDiagnostic(text, question) {
    const { totalGrid, paragraphs } = countGridChars(text);
    const limit = question.wordLimit || 300;
    if (totalGrid === 0) {
      return {
        total: 0,
        totalGrid: 0,
        limit,
        paragraphs: 0,
        dims: [
          { name: '采分要点', score: 0, max: 40 },
          { name: '字数控制', score: 0, max: 20 },
          { name: '条理结构', score: 0, max: 20 },
          { name: '规范表达', score: 0, max: 20 }
        ],
        matchedPts: [],
        missedPts: question.points || [],
        normHits: [],
        collHits: [],
        tips: ['尚未输入作答内容，请先在“练笔与答案对比”中动笔书写。']
      };
    }
    const ratio = limit > 0 ? totalGrid / limit : 1;

    // 1. 字数控制（20分）
    let wordScore = 10;
    if (totalGrid === 0) wordScore = 0;
    else if (ratio >= 0.85 && ratio <= 1.05) wordScore = 20;
    else if (ratio >= 0.7 && ratio <= 1.12) wordScore = 16;
    else if (ratio > 1.12) wordScore = 11;
    else wordScore = 10;

    // 2. 采分要点命中（40分）
    const pts = question.points || [];
    const matchedPts = [];
    const missedPts = [];
    pts.forEach((p) => {
      const kws = p.keywords || [];
      const hit = kws.some((k) => text.includes(k));
      if (hit) matchedPts.push(p); else missedPts.push(p);
    });
    const ptScore = pts.length ? Math.round((matchedPts.length / pts.length) * 40) : 28;

    // 3. 条理结构（20分）
    let structScore = 8;
    const hasMarkers = /[1-9一二三四五][\s.、，]/.test(text);
    if (paragraphs >= 3 && hasMarkers) structScore = 20;
    else if (paragraphs >= 2 || hasMarkers) structScore = 15;
    else if (totalGrid > 40) structScore = 10;

    // 4. 规范表达（20分）
    const normHits = Array.from(new Set(NORMATIVE_LEXICON.filter((w) => text.includes(w))));
    const collHits = COLLOQUIAL_FLAGS.filter((c) => text.includes(c.word));
    let exprScore = Math.min(20, 8 + normHits.length * 2 - collHits.length * 2);
    exprScore = Math.max(0, exprScore);

    const total = Math.min(100, wordScore + ptScore + structScore + exprScore);
    const tips = [];
    if (totalGrid === 0) tips.push('尚未输入作答内容，请先在“练笔与答案对比”中动笔书写。');
    else if (ratio < 0.8) tips.push(`当前字数偏少（${totalGrid}/${limit}），建议扩充具体举措与规范表述。`);
    else if (ratio > 1.05) tips.push(`当前字数超限（${totalGrid}/${limit}），考场严禁超格，需压缩冗余修饰。`);
    if (!hasMarkers) tips.push('建议采用“1. 2. 3.”或“一是、二是、三是”分条作答，方便阅卷快速采分。');
    if (missedPts.length) tips.push(`疑似遗漏要点：${missedPts.map((x) => x.label).join('；')}`);
    if (collHits.length) tips.push(`检测到口语化用词：${collHits.map((c) => `“${c.word}”→建议改为“${c.fix}”`).join('；')}`);

    return {
      total,
      totalGrid,
      limit,
      paragraphs,
      dims: [
        { name: '采分要点', score: ptScore, max: 40 },
        { name: '字数控制', score: wordScore, max: 20 },
        { name: '条理结构', score: structScore, max: 20 },
        { name: '规范表达', score: exprScore, max: 20 }
      ],
      matchedPts,
      missedPts,
      normHits,
      collHits,
      tips
    };
  }

  function buildGradePrompt(text, question) {
    return `你是一位资深中国公务员考试申论阅卷专家（采用 shenlun-review-pro 严格采分标准）。请对我下面的作答进行逐条批改与提分建议：

【题目】${question.title}
【题型】${question.type} | 【字数上限】${question.wordLimit}字 | 【满分】${question.maxScore}分
【给定资料摘要】
${question.material}

【我的作答】
${text || '（暂未填写）'}

【参考答案要点】
${question.referenceAnswer}

请按以下格式输出：
1. 预估得分（X / ${question.maxScore}分）及总评；
2. 采分点逐条核对（已命中 / 遗漏 / 表述不准）；
3. 规范词升级对比（将我的口语表达改成高分政务规范词）；
4. 升格示范段落（控制在 ${question.wordLimit} 字内）。`;
  }

  function openCustomQuestionModal() {
    Antu.openModal({
      title: '新建自定义申论练习题',
      wide: true,
      body: `
        <div class="form-grid">
          <div class="form-field full">
            <label class="form-label">题目标题</label>
            <input id="cq-title" class="input" placeholder="如：2025国考地市第一题 · 概括基层减负成效">
          </div>
          <div class="form-field">
            <label class="form-label">题型</label>
            <select id="cq-type" class="select">
              <option>归纳概括</option><option>综合分析</option><option>提出对策</option><option>贯彻执行</option><option>大作文</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">字数上限 / 满分</label>
            <div class="flex gap-2">
              <input id="cq-limit" type="number" class="input" value="300">
              <input id="cq-score" type="number" class="input" value="20">
            </div>
          </div>
          <div class="form-field full">
            <label class="form-label">给定资料</label>
            <textarea id="cq-mat" class="textarea" rows="3"></textarea>
          </div>
          <div class="form-field full">
            <label class="form-label">参考答案</label>
            <textarea id="cq-ref" class="textarea" rows="3"></textarea>
          </div>
          <div class="form-field full">
            <label class="form-label">采分要点（每行一条，格式：要点说明）</label>
            <textarea id="cq-pts" class="textarea" rows="3" placeholder="强化数字赋能\n健全考核评价机制"></textarea>
          </div>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="cq-save">创建题目</button>`,
      onMount(el) {
        el.querySelector('#cq-save').onclick = () => {
          const title = el.querySelector('#cq-title').value.trim();
          if (!title) return Antu.toast('请输入题目标题', 'warning');
          const ptsRaw = el.querySelector('#cq-pts').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          const maxScore = Math.max(5, Number(el.querySelector('#cq-score').value) || 20);
          const perPt = ptsRaw.length ? Math.round((maxScore / ptsRaw.length) * 10) / 10 : maxScore;
          const q = {
            id: Antu.Utils.uid('slc'),
            title,
            type: el.querySelector('#cq-type').value,
            wordLimit: Math.max(50, Number(el.querySelector('#cq-limit').value) || 300),
            maxScore,
            material: el.querySelector('#cq-mat').value.trim() || '（自定义练习题目）',
            referenceAnswer: el.querySelector('#cq-ref').value.trim() || '（暂无参考答案）',
            points: ptsRaw.map((lbl, i) => ({
              id: `cp_${i}`,
              label: lbl,
              keywords: lbl.replace(/[，。、；]/g, ' ').split(/\s+/).filter((k) => k.length >= 2),
              weight: perPt
            }))
          };
          Antu.state.customShenlunQuestions = Antu.state.customShenlunQuestions || [];
          Antu.state.customShenlunQuestions.push(q);
          selectedQId = q.id;
          draftText = '';
          draftImageData = null;
          checkedIds = new Set();
          lastLocalReport = null;
          lastAiReport = '';
          Antu.saveState();
          Antu.closeModal();
          Antu.toast('自定义申论题已添加', 'success');
          render(document.getElementById('view-root'));
        };
      }
    });
  }

  function renderGridPaper(text, limit) {
    const chars = Array.from(String(text || '').replace(/\s+/g, ''));
    const totalCells = Math.max(Math.min(limit, 400), Math.ceil(chars.length / 25) * 25);
    const showMax = Math.min(400, totalCells);
    let cells = '';
    for (let i = 0; i < showMax; i++) {
      const ch = chars[i] || '';
      const isMark = (i + 1) % 100 === 0;
      cells += `<div class="grid-cell ${isMark ? 'mark-row' : ''}" title="${isMark ? i + 1 + '字' : ''}">${Antu.Utils.esc(ch)}</div>`;
    }
    return `<div class="grid-paper mt-2">${cells}</div>`;
  }

  function renderPractice(root, esc) {
    const allQ = getAllQuestions();
    const q = getActiveQuestion();
    const { totalGrid } = countGridChars(draftText);
    const over = totalGrid > q.wordLimit;
    const pts = q.points || [];
    const hitPts = pts.filter((p) => checkedIds.has(p.id));
    const hitScore = hitPts.reduce((s, p) => s + (p.weight || 4), 0);
    const hitRate = pts.length ? Math.round((hitPts.length / pts.length) * 100) : 0;
    const hlInfo = highlightReferenceAnswer(q.referenceAnswer, draftText, pts);
    const showHighlight = highlightEnabled && draftText.trim().length > 0;

    root.querySelector('#sl-body').innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap" style="flex:1">
          <select id="sl-q-select" class="select" style="max-width:460px">
            ${allQ.map((item) => `<option value="${esc(item.id)}" ${item.id === q.id ? 'selected' : ''}>${esc(item.title)} (${item.wordLimit}字)</option>`).join('')}
          </select>
          <span class="badge badge-warm">${esc(q.type)}</span>
          <span class="badge badge-muted num">满分 ${q.maxScore}分</span>
        </div>
        <button class="btn btn-sm btn-primary" id="btn-new-slq">＋ 新建自定义申论题</button>
      </div>

      <div class="shenlun-split">
        <!-- 左栏：材料 + 作答框 + 方格统计 -->
        <div class="flex" style="flex-direction:column;gap:14px">
          <section class="card">
            <h2 class="card-title mb-2">给定资料与作答要求</h2>
            <div class="material-box">${esc(q.material)}</div>
          </section>

          <section class="card">
            <div class="card-header" style="margin-bottom:8px">
              <h2 class="card-title">我的作答区</h2>
              <div class="flex gap-2 flex-wrap">
                <button class="btn btn-xs" id="btn-toggle-grid">${showGridPreview ? '隐藏方格纸' : '方格纸预览'}</button>
                <button class="btn btn-xs" id="btn-print-grid">🖨 打印方格纸</button>
                <label class="btn btn-xs" style="cursor:pointer">
                  📷 上传手写照片
                  <input type="file" id="sl-photo-input" accept="image/*" hidden>
                </label>
              </div>
            </div>
            <textarea id="sl-draft-input" class="textarea" rows="10" placeholder="请按“分条作答、总括词前置、规范表达”要求在此书写...">${esc(draftText)}</textarea>
            <div class="word-counter-bar">
              <div>
                方格字数：<strong class="num" id="sl-word-count" style="color:${over ? 'var(--danger)' : 'var(--text)'}">${totalGrid} / ${q.wordLimit} 字</strong>
                ${over ? '<span class="badge badge-danger" style="margin-left:6px">已超字数</span>' : ''}
              </div>
              <div class="flex gap-2">
                <button class="btn btn-sm btn-outline" id="btn-go-diagnose">运行离线诊断 ▸</button>
                <button class="btn btn-sm btn-primary" id="btn-save-practice">保存此次练笔</button>
              </div>
            </div>
            ${showGridPreview ? renderGridPaper(draftText, q.wordLimit) : ''}
            ${draftImageData ? `<img src="${draftImageData}" class="paste-preview" style="margin-top:10px" alt="手写作答照片">` : ''}
          </section>
        </div>

        <!-- 右栏：参考答案与采分点逐条核对 -->
        <div class="flex" style="flex-direction:column;gap:14px">
          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">采分点逐条核对清单</h2>
                <div class="card-subtitle">对照你的作答勾选命中要点，自动计算命中率与估分</div>
              </div>
              <span class="badge badge-success num">${hitRate}% · ${Math.min(q.maxScore, Math.round(hitScore * 10) / 10)}/${q.maxScore}分</span>
            </div>
            <div id="sl-points-list">
              ${pts.map((p) => {
                const ck = checkedIds.has(p.id);
                return `
                  <label class="point-item ${ck ? 'checked' : ''}">
                    <input type="checkbox" ${ck ? 'checked' : ''} data-sl-pt="${esc(p.id)}" style="margin-top:3px">
                    <div style="flex:1">
                      <div class="text-sm font-bold">${esc(p.label)} <span class="text-xs text-muted num">(+${p.weight || 4}分)</span></div>
                      <div class="text-xs text-muted">关键词：${(p.keywords || []).map((k) => esc(k)).join(' / ')}</div>
                    </div>
                  </label>
                `;
              }).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">参考答案对比</h2>
                ${hlInfo.totalCount ? `<div class="card-subtitle">采分词命中：<strong style="color:var(--success)">${hlInfo.hitCount}</strong> / ${hlInfo.totalCount}（<span class="hl-hit">绿=已命中</span> <span class="hl-miss">红=待补充</span>）</div>` : ''}
              </div>
              <div class="flex gap-2 flex-wrap">
                <button class="btn btn-xs" id="btn-auto-check" title="根据作答中出现的采分关键词自动勾选">一键勾选命中点</button>
                <button class="btn btn-xs" id="btn-toggle-hl">${highlightEnabled ? '纯净范文' : '高亮对照'}</button>
                <button class="btn btn-xs" id="btn-copy-ref">复制范文</button>
              </div>
            </div>
            <div class="material-box" id="sl-ref-box" style="max-height:310px">${showHighlight ? hlInfo.html : esc(q.referenceAnswer)}</div>
          </section>
        </div>
      </div>
    `;

    root.querySelector('#sl-q-select').onchange = (e) => {
      selectedQId = e.target.value;
      checkedIds = new Set();
      lastLocalReport = null;
      renderPractice(root, esc);
    };
    root.querySelector('#btn-new-slq').onclick = openCustomQuestionModal;
    root.querySelector('#btn-toggle-grid').onclick = () => { showGridPreview = !showGridPreview; renderPractice(root, esc); };
    root.querySelector('#btn-print-grid').onclick = () => openPrintGridModal(q);
    root.querySelector('#btn-toggle-hl').onclick = () => { highlightEnabled = !highlightEnabled; renderPractice(root, esc); };
    root.querySelector('#btn-auto-check').onclick = () => {
      const latestHl = highlightReferenceAnswer(q.referenceAnswer, draftText, pts);
      checkedIds = new Set(latestHl.autoMatchedPointIds);
      Antu.toast(`已按关键词自动勾选 ${checkedIds.size} 个采分点`, 'success');
      renderPractice(root, esc);
    };
    root.querySelector('#sl-photo-input').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      draftImageData = await Antu.Storage.compressImageFile(f, 1200, 0.78);
      Antu.toast('手写作答照片已加载预览', 'success');
      renderPractice(root, esc);
    };
    root.querySelector('#sl-draft-input').oninput = (e) => {
      draftText = e.target.value;
      const cnt = countGridChars(draftText).totalGrid;
      const wc = root.querySelector('#sl-word-count');
      if (wc) {
        wc.textContent = `${cnt} / ${q.wordLimit} 字`;
        wc.style.color = cnt > q.wordLimit ? 'var(--danger)' : 'var(--text)';
      }
      const refBox = root.querySelector('#sl-ref-box');
      if (refBox) {
        const curHl = highlightReferenceAnswer(q.referenceAnswer, draftText, pts);
        refBox.innerHTML = (highlightEnabled && draftText.trim().length > 0) ? curHl.html : esc(q.referenceAnswer);
      }
    };
    root.querySelectorAll('[data-sl-pt]').forEach((chk) => {
      chk.onchange = () => {
        const id = chk.getAttribute('data-sl-pt');
        if (chk.checked) checkedIds.add(id); else checkedIds.delete(id);
        renderPractice(root, esc);
      };
    });
    root.querySelector('#btn-copy-ref').onclick = () => {
      navigator.clipboard && navigator.clipboard.writeText(q.referenceAnswer).then(() => Antu.toast('已复制参考答案', 'success'));
    };
    root.querySelector('#btn-go-diagnose').onclick = () => {
      lastLocalReport = runLocalDiagnostic(draftText, q);
      activeSubTab = 'grade';
      Antu.syncSubTab('shenlun', activeSubTab);
      render(root);
    };
    root.querySelector('#btn-save-practice').onclick = async () => {
      if (!draftText.trim() && !draftImageData) return Antu.toast('请先输入作答内容', 'warning');
      const report = runLocalDiagnostic(draftText, q);
      let imageId = '';
      if (draftImageData) {
        imageId = Antu.Utils.uid('slimg');
        await Antu.Storage.saveImage(imageId, draftImageData);
      }
      Antu.state.shenlunPractices.unshift({
        id: Antu.Utils.uid('sp'),
        questionId: q.id,
        questionTitle: q.title,
        questionType: q.type,
        date: Antu.Utils.toDateStr(),
        wordLimit: q.wordLimit,
        maxScore: q.maxScore,
        content: draftText,
        imageId,
        checkedPointIds: Array.from(checkedIds),
        estimatedScore: Math.min(q.maxScore, Math.round(pts.filter((p) => checkedIds.has(p.id)).reduce((s, p) => s + (p.weight || 4), 0))),
        localReport: { total: report.total, note: report.tips[0] || '完成度良好，继续保持！' }
      });
      Antu.state.studyLogs.push({ id: Antu.Utils.uid('log'), date: Antu.Utils.toDateStr(), module: '申论综应', minutes: 35, questions: 1, note: q.title.slice(0, 26), source: 'shenlun' });
      Antu.saveState();
      Antu.toast('申论练笔已保存并计入学习记录', 'success');
    };
  }

  function renderGrade(root, esc) {
    const q = getActiveQuestion();
    const report = lastLocalReport || runLocalDiagnostic(draftText, q);
    const hasAi = Boolean(Antu.state.settings.aiEndpoint && Antu.state.settings.aiApiKey);

    root.querySelector('#sl-body').innerHTML = `
      <div class="charts-grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">离线本地规则诊断（100% 离线可用）</h2>
              <div class="card-subtitle">当前题目：${esc(q.title)}</div>
            </div>
            <span class="badge ${report.total >= 75 ? 'badge-success' : 'badge-warm'} num" style="font-size:15px;padding:4px 12px">${report.total} / 100</span>
          </div>

          <div class="mb-3">
            ${report.dims.map((d) => `
              <div class="rubric-bar-row">
                <span class="font-bold">${d.name}</span>
                <div class="progress-track"><div class="progress-fill" style="width:${Math.round((d.score / d.max) * 100)}%"></div></div>
                <span class="num text-right">${d.score}/${d.max}</span>
              </div>
            `).join('')}
          </div>

          <div class="review-q-box mb-3">
            <strong>规范词命中（${report.normHits.length}个）：</strong>
            ${report.normHits.length ? report.normHits.map((w) => `<span class="badge badge-success" style="margin:2px">${esc(w)}</span>`).join('') : '<span class="text-muted">暂未检测到高频政务规范词</span>'}
          </div>

          <div class="mb-3">
            <div class="text-sm font-bold mb-2">改进建议</div>
            <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.8;color:var(--text-secondary)">
              ${(report.tips.length ? report.tips : ['当前结构与要点覆盖良好，可继续精简字数提升语言凝练度。']).map((t) => `<li>${esc(t)}</li>`).join('')}
            </ul>
          </div>

          <div class="flex gap-2 flex-wrap">
            <button class="btn btn-sm btn-primary" id="btn-rerun-local">↻ 重新执行离线诊断</button>
            <button class="btn btn-sm" id="btn-back-edit">✎ 返回修改作答</button>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">进阶 AI 批改助手（可选）</h2>
              <div class="card-subtitle">支持一键复制专业 Prompt，或配置自有 API（BYOK，离线可跳过）</div>
            </div>
          </div>

          <div class="review-q-box mb-3">
            <div class="text-sm mb-2"><strong>方式 A（零配置）：</strong>复制下方预设 <code>shenlun-review-pro</code> 批改提示词，粘贴至任意大模型即可获得逐句升格。</div>
            <button class="btn btn-sm btn-primary" id="btn-copy-prompt">📋 一键复制专业批改 Prompt</button>
          </div>

          <div class="review-q-box mb-3">
            <div class="text-sm mb-2"><strong>方式 B（可选联网）：</strong>使用你在“设置”中配置的 OpenAI 兼容接口直接批改（仅存本地浏览器）。</div>
            <div class="flex items-center gap-2">
              <button class="btn btn-sm btn-outline" id="btn-run-ai" ${hasAi ? '' : 'disabled'}>${hasAi ? '✨ 调用 AI 批改' : '需先在设置中填写 API'}</button>
              <button class="btn btn-xs btn-ghost" id="btn-cfg-ai">去配置 ▸</button>
            </div>
          </div>

          <div id="ai-report-box" class="material-box" style="max-height:240px;${lastAiReport ? '' : 'display:none'}">${esc(lastAiReport)}</div>
        </section>
      </div>
    `;

    root.querySelector('#btn-rerun-local').onclick = () => { lastLocalReport = runLocalDiagnostic(draftText, q); renderGrade(root, esc); };
    root.querySelector('#btn-back-edit').onclick = () => { activeSubTab = 'practice'; Antu.syncSubTab('shenlun', activeSubTab); render(root); };
    root.querySelector('#btn-cfg-ai').onclick = () => Antu.openSettingsModal();
    root.querySelector('#btn-copy-prompt').onclick = () => {
      const prompt = buildGradePrompt(draftText, q);
      if (navigator.clipboard) {
        navigator.clipboard.writeText(prompt).then(() => Antu.toast('已复制专业批改 Prompt！', 'success')).catch(() => Antu.toast('复制失败，请手动授权剪贴板', 'warning'));
      } else {
        Antu.toast('当前环境不支持自动剪贴板，请在安全上下文使用', 'warning');
      }
    };
    const aiBtn = root.querySelector('#btn-run-ai');
    if (aiBtn && hasAi) {
      aiBtn.onclick = async () => {
        if (!draftText.trim()) return Antu.toast('请先填写作答内容', 'warning');
        aiBtn.disabled = true;
        aiBtn.textContent = '批改中...';
        try {
          const url = Antu.state.settings.aiEndpoint.replace(/\/$/, '') + '/chat/completions';
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + Antu.state.settings.aiApiKey
            },
            body: JSON.stringify({
              model: Antu.state.settings.aiModel || 'gpt-4o-mini',
              messages: [{ role: 'user', content: buildGradePrompt(draftText, q) }]
            })
          });
          const data = await res.json();
          lastAiReport = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || JSON.stringify(data);
          Antu.toast('AI 批改完成', 'success');
        } catch (err) {
          lastAiReport = '请求失败（请检查网络/CORS/API配置）：' + err.message;
          Antu.toast('AI 批改请求失败', 'error');
        }
        renderGrade(root, esc);
      };
    }
  }

  function renderHistory(root, esc) {
    const list = Antu.state.shenlunPractices;
    root.querySelector('#sl-body').innerHTML = `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">申论作答历史（共 ${list.length} 篇）</h2>
          <button class="btn btn-sm btn-primary" id="btn-hist-new">＋ 继续新练笔</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>日期</th><th>题目</th><th>题型</th><th>字数</th><th>自评/满分</th><th>诊断得分</th><th>操作</th></tr></thead>
            <tbody>
              ${list.map((p) => `
                <tr>
                  <td class="num">${esc(p.date)}</td>
                  <td class="font-bold">${esc(p.questionTitle)}</td>
                  <td><span class="badge badge-warm">${esc(p.questionType)}</span></td>
                  <td class="num">${countGridChars(p.content).totalGrid}/${p.wordLimit}</td>
                  <td class="num">${p.estimatedScore}/${p.maxScore}</td>
                  <td><span class="badge badge-success num">${p.localReport ? p.localReport.total : '-'}</span></td>
                  <td>
                    <button class="btn btn-xs" data-load-sp="${esc(p.id)}">载入修改</button>
                    <button class="icon-btn btn-xs" data-del-sp="${esc(p.id)}">🗑</button>
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="7" class="text-muted" style="text-align:center;padding:28px">暂无历史作答</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
    root.querySelector('#btn-hist-new').onclick = () => { activeSubTab = 'practice'; Antu.syncSubTab('shenlun', activeSubTab); render(root); };
    root.querySelectorAll('[data-load-sp]').forEach((b) => {
      b.onclick = () => {
        const sp = list.find((x) => x.id === b.getAttribute('data-load-sp'));
        if (!sp) return;
        selectedQId = sp.questionId;
        draftText = sp.content || '';
        checkedIds = new Set(sp.checkedPointIds || []);
        activeSubTab = 'practice';
        Antu.syncSubTab('shenlun', activeSubTab);
        render(root);
      };
    });
    root.querySelectorAll('[data-del-sp]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-del-sp');
        Antu.state.shenlunPractices = Antu.state.shenlunPractices.filter((x) => x.id !== id);
        Antu.saveState();
        Antu.toast('已删除作答记录');
        renderHistory(root, esc);
      };
    });
  }

  function render(root, subTab) {
    if (subTab) activeSubTab = subTab;
    const esc = Antu.Utils.esc;
    root.innerHTML = `
      <div class="subtabs">
        <button class="subtab ${activeSubTab === 'practice' ? 'active' : ''}" data-stab="practice">练笔与答案对比</button>
        <button class="subtab ${activeSubTab === 'grade' ? 'active' : ''}" data-stab="grade">智能批改与诊断</button>
        <button class="subtab ${activeSubTab === 'history' ? 'active' : ''}" data-stab="history">作答历史与进度</button>
      </div>
      <div id="sl-body"></div>
    `;
    root.querySelectorAll('[data-stab]').forEach((b) => {
      b.onclick = () => {
        activeSubTab = b.getAttribute('data-stab');
        Antu.syncSubTab('shenlun', activeSubTab);
        render(root);
      };
    });
    if (activeSubTab === 'practice') renderPractice(root, esc);
    else if (activeSubTab === 'grade') renderGrade(root, esc);
    else renderHistory(root, esc);
  }

  function resetEditor() {
    selectedQId = Antu.Knowledge.SHENLUN_QUESTIONS[0].id;
    draftText = '';
    draftImageData = null;
    checkedIds = new Set();
    lastLocalReport = null;
    lastAiReport = '';
    showGridPreview = false;
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.shenlun = { render, countGridChars, runLocalDiagnostic, resetEditor, highlightReferenceAnswer, buildPrintableGridHtml };
})(window);
