/* =====================================================================
 * accumulate.js — 积累板块（3大子视图）
 * 1. 高频成语辨析（64+内置 + 闪卡背诵模式 + 自定义添加）
 * 2. 申论素材与公文模板（32组规范词转换 + 24金句热点 + 5大公文模板）
 * 3. 政治理论记忆卡（16+挖空自测卡）
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  let activeSubTab = 'idioms'; // idioms | materials | politics
  let idiomQuery = '';
  let idiomGroup = '全部';
  let idiomFlashMode = false;
  let flashIndex = 0;
  let flashFlipped = false;

  let quoteTheme = '全部';
  let onlyFavQuotes = false;
  let revealedCloze = new Set();

  function allIdioms() {
    return [...Antu.Knowledge.IDIOMS, ...(Antu.state.customIdioms || [])];
  }

  function allQuotes() {
    return [...Antu.Knowledge.SHENLUN_QUOTES, ...(Antu.state.customQuotes || [])];
  }

  function allPolitics() {
    return [...Antu.Knowledge.POLITICS_CARDS, ...(Antu.state.customPolitics || [])];
  }

  function openAddIdiomModal() {
    Antu.openModal({
      title: '添加自定义成语笔记',
      body: `
        <div class="form-grid">
          <div class="form-field"><label class="form-label">成语</label><input id="ci-word" class="input" placeholder="如：求真务实"></div>
          <div class="form-field"><label class="form-label">拼音</label><input id="ci-py" class="input" placeholder="qiú zhēn wù shí"></div>
          <div class="form-field"><label class="form-label">感情色彩</label><select id="ci-sent" class="select"><option>褒</option><option>中</option><option>贬</option></select></div>
          <div class="form-field"><label class="form-label">易混分组</label><input id="ci-grp" class="input" value="自定积累"></div>
          <div class="form-field full"><label class="form-label">释义</label><input id="ci-mean" class="input"></div>
          <div class="form-field full"><label class="form-label">例句 / 避坑点</label><textarea id="ci-trap" class="textarea" rows="2"></textarea></div>
        </div>
      `,
      footer: `<button class="btn" data-close-modal>取消</button><button class="btn btn-primary" id="ci-save">保存</button>`,
      onMount(el) {
        el.querySelector('#ci-save').onclick = () => {
          const word = el.querySelector('#ci-word').value.trim();
          if (!word) return Antu.toast('请输入成语', 'warning');
          Antu.state.customIdioms = Antu.state.customIdioms || [];
          Antu.state.customIdioms.unshift({
            word,
            pinyin: el.querySelector('#ci-py').value.trim(),
            sentiment: el.querySelector('#ci-sent').value,
            group: el.querySelector('#ci-grp').value.trim() || '自定积累',
            meaning: el.querySelector('#ci-mean').value.trim() || '自定义补充',
            usage: '',
            example: '',
            trap: el.querySelector('#ci-trap').value.trim()
          });
          Antu.saveState();
          Antu.closeModal();
          Antu.toast('已添加成语', 'success');
          render(document.getElementById('view-root'));
        };
      }
    });
  }

  function renderIdioms(root, esc) {
    const list = allIdioms();
    const groups = ['全部', ...Array.from(new Set(list.map((i) => i.group)))];
    const filtered = list.filter((i) => {
      if (idiomGroup !== '全部' && i.group !== idiomGroup) return false;
      if (idiomQuery.trim()) {
        const q = idiomQuery.trim().toLowerCase();
        return `${i.word} ${i.meaning} ${i.trap} ${i.group}`.toLowerCase().includes(q);
      }
      return true;
    });
    const statusMap = Antu.state.idiomStatus || {};
    const sentCls = (s) => (s === '褒' ? 'badge-success' : s === '贬' ? 'badge-danger' : 'badge-muted');
    const stLabel = { familiar: ['熟悉', 'badge-success'], fuzzy: ['模糊', 'badge-warning'], unknown: ['生疏', 'badge-danger'] };

    if (idiomFlashMode) {
      const pool = filtered.length ? filtered : list;
      flashIndex = Math.max(0, flashIndex % pool.length);
      const item = pool[flashIndex];
      const st = statusMap[item.word];
      root.querySelector('#acc-body').innerHTML = `
        <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div class="text-sm text-muted num">闪卡背诵模式 · 第 ${flashIndex + 1} / ${pool.length} 个</div>
          <button class="btn btn-sm" id="btn-exit-flash">返回列表视图</button>
        </div>
        <div class="flashcard-stage">
          <div class="flashcard" id="idiom-flashcard" role="button" tabindex="0">
            <div class="flex gap-2 mb-3">
              <span class="badge badge-warm">${esc(item.group)}</span>
              <span class="badge ${sentCls(item.sentiment)}">${esc(item.sentiment)}义</span>
              ${st && stLabel[st] ? `<span class="badge ${stLabel[st][1]}">${stLabel[st][0]}</span>` : ''}
            </div>
            <div class="flashcard-word">${esc(item.word)}</div>
            <div class="text-sm text-muted mb-3">${esc(item.pinyin || '')}</div>
            ${flashFlipped ? `
              <div style="border-top:1px dashed var(--border-strong);padding-top:14px;width:100%;text-align:left;font-size:13.5px;line-height:1.7">
                <p style="margin:4px 0"><strong>释义：</strong>${esc(item.meaning)}</p>
                ${item.example ? `<p style="margin:4px 0"><strong>例句：</strong>${esc(item.example)}</p>` : ''}
                ${item.trap ? `<p style="margin:6px 0 0;color:var(--danger)"><strong>易错辨析：</strong>${esc(item.trap)}</p>` : ''}
              </div>
            ` : `<div class="text-sm text-muted mt-3">👆 点击卡片翻转查看释义、例句与高频陷阱</div>`}
          </div>
          <div class="flex items-center justify-between gap-2 mt-4 flex-wrap">
            <button class="btn" id="fc-prev">← 上一个</button>
            <div class="flex gap-2">
              <button class="btn btn-sm btn-danger" data-fc-mark="unknown">生疏</button>
              <button class="btn btn-sm" style="border-color:var(--warning);color:var(--warning)" data-fc-mark="fuzzy">模糊</button>
              <button class="btn btn-sm btn-success" data-fc-mark="familiar">熟悉 ✓</button>
            </div>
            <button class="btn btn-primary" id="fc-next">下一个 →</button>
          </div>
        </div>
      `;
      root.querySelector('#btn-exit-flash').onclick = () => { idiomFlashMode = false; renderIdioms(root, esc); };
      root.querySelector('#idiom-flashcard').onclick = () => { flashFlipped = !flashFlipped; renderIdioms(root, esc); };
      root.querySelector('#fc-prev').onclick = () => { flashIndex = (flashIndex - 1 + pool.length) % pool.length; flashFlipped = false; renderIdioms(root, esc); };
      root.querySelector('#fc-next').onclick = () => { flashIndex = (flashIndex + 1) % pool.length; flashFlipped = false; renderIdioms(root, esc); };
      root.querySelectorAll('[data-fc-mark]').forEach((b) => {
        b.onclick = () => {
          Antu.state.idiomStatus = Antu.state.idiomStatus || {};
          Antu.state.idiomStatus[item.word] = b.getAttribute('data-fc-mark');
          Antu.saveState();
          flashIndex = (flashIndex + 1) % pool.length;
          flashFlipped = false;
          renderIdioms(root, esc);
        };
      });
      return;
    }

    root.querySelector('#acc-body').innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div class="toolbar">
          <input id="id-search" class="input input-sm" style="min-width:210px" placeholder="检索成语、释义或陷阱..." value="${esc(idiomQuery)}">
          <select id="id-group" class="select select-sm">
            ${groups.map((g) => `<option value="${esc(g)}" ${g === idiomGroup ? 'selected' : ''}>分组：${esc(g)}</option>`).join('')}
          </select>
          <span class="badge badge-muted num">${filtered.length} / ${list.length} 个</span>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm btn-primary" id="btn-flash-mode">🃏 闪卡背诵模式</button>
          <button class="btn btn-sm" id="btn-add-idiom">＋ 添加成语</button>
        </div>
      </div>

      <div class="idiom-grid">
        ${filtered.map((i) => {
          const st = statusMap[i.word];
          return `
            <article class="card" style="padding:14px 16px">
              <div class="flex items-center justify-between gap-2 mb-1">
                <div>
                  <strong style="font-size:16px">${esc(i.word)}</strong>
                  <span class="text-xs text-muted" style="margin-left:6px">${esc(i.pinyin || '')}</span>
                </div>
                <span class="badge ${sentCls(i.sentiment)}">${esc(i.sentiment)}</span>
              </div>
              <div class="text-xs mb-2 flex gap-2 items-center">
                <span class="badge badge-muted">${esc(i.group)}</span>
                ${st && stLabel[st] ? `<span class="badge ${stLabel[st][1]}">${stLabel[st][0]}</span>` : ''}
              </div>
              <p class="text-sm" style="margin:4px 0;color:var(--text)">${esc(i.meaning)}</p>
              ${i.trap ? `<div class="review-q-box mt-2" style="font-size:12px;padding:7px 9px"><strong>避坑：</strong>${esc(i.trap)}</div>` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `;

    root.querySelector('#id-search').oninput = (e) => { idiomQuery = e.target.value; renderIdioms(root, esc); };
    root.querySelector('#id-group').onchange = (e) => { idiomGroup = e.target.value; renderIdioms(root, esc); };
    root.querySelector('#btn-flash-mode').onclick = () => { idiomFlashMode = true; flashFlipped = false; renderIdioms(root, esc); };
    root.querySelector('#btn-add-idiom').onclick = openAddIdiomModal;
  }

  function renderMaterials(root, esc) {
    const quotes = allQuotes();
    const themes = ['全部', ...Array.from(new Set(quotes.map((q) => q.theme)))];
    const favs = new Set(Antu.state.favoriteQuotes || []);
    const filteredQ = quotes.filter((q) => {
      if (quoteTheme !== '全部' && q.theme !== quoteTheme) return false;
      if (onlyFavQuotes && !favs.has(q.title)) return false;
      return true;
    });

    root.querySelector('#acc-body').innerHTML = `
      <section class="card mb-4">
        <div class="card-header">
          <div>
            <h2 class="card-title">申论规范词转换表（${Antu.Knowledge.NORMATIVE_WORDS.length} 组）</h2>
            <div class="card-subtitle">把口语大白话一键升级为高分政务规范词</div>
          </div>
        </div>
        <div class="table-wrap" style="max-height:310px;overflow-y:auto">
          <table class="data-table">
            <thead><tr><th>分类</th><th>口语化表达（低分）</th><th>规范政务表达（高分）</th></tr></thead>
            <tbody>
              ${Antu.Knowledge.NORMATIVE_WORDS.map((n) => `
                <tr>
                  <td><span class="badge badge-muted">${esc(n.category)}</span></td>
                  <td class="text-muted">${esc(n.colloquial)}</td>
                  <td class="font-bold" style="color:var(--primary)">${esc(n.normative)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card mb-4">
        <div class="card-header">
          <h2 class="card-title">申论金句与热点素材（8大主题）</h2>
          <div class="flex gap-2 flex-wrap">
            ${themes.map((t) => `<button class="chip ${quoteTheme === t ? 'active' : ''}" data-qtheme="${esc(t)}">${esc(t)}</button>`).join('')}
            <button class="chip ${onlyFavQuotes ? 'active' : ''}" id="btn-only-fav">★ 仅看收藏</button>
          </div>
        </div>
        <div class="quote-grid">
          ${filteredQ.map((q) => {
            const isFav = favs.has(q.title);
            return `
              <article class="mistake-card">
                <div class="flex items-center justify-between">
                  <span class="badge badge-warm">${esc(q.theme)}</span>
                  <button class="icon-btn btn-xs" data-fav-q="${esc(q.title)}" title="${isFav ? '取消收藏' : '收藏'}">${isFav ? '★' : '☆'}</button>
                </div>
                <div class="font-bold">${esc(q.title)}</div>
                <div class="text-sm" style="line-height:1.7">“${esc(q.quote)}”</div>
                <div class="flex items-center justify-between gap-2 text-xs text-muted mt-1">
                  <span>${esc(q.usage || '')}</span>
                  <button class="btn btn-xs" data-copy-txt="${esc(q.quote)}">复制</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">五大高频公文格式模板（一键复制框架）</h2>
        </div>
        <div class="method-grid">
          ${Antu.Knowledge.DOC_TEMPLATES.map((dt) => `
            <article class="mistake-card">
              <div class="flex items-center justify-between">
                <strong style="font-size:15px">${esc(dt.name)}</strong>
                <button class="btn btn-xs btn-primary" data-copy-txt="${esc(dt.template)}">复制模板</button>
              </div>
              <div class="text-xs text-muted">适用：${esc(dt.scene)}</div>
              <div class="review-q-box" style="font-size:12px">${esc(dt.format)}</div>
              <pre style="margin:0;white-space:pre-wrap;font-family:var(--font-sans);font-size:12px;line-height:1.6;max-height:170px;overflow-y:auto;color:var(--text-secondary)">${esc(dt.template)}</pre>
            </article>
          `).join('')}
        </div>
      </section>
    `;

    root.querySelectorAll('[data-qtheme]').forEach((b) => {
      b.onclick = () => { quoteTheme = b.getAttribute('data-qtheme'); renderMaterials(root, esc); };
    });
    root.querySelector('#btn-only-fav').onclick = () => { onlyFavQuotes = !onlyFavQuotes; renderMaterials(root, esc); };
    root.querySelectorAll('[data-fav-q]').forEach((b) => {
      b.onclick = () => {
        const title = b.getAttribute('data-fav-q');
        Antu.state.favoriteQuotes = Antu.state.favoriteQuotes || [];
        if (Antu.state.favoriteQuotes.includes(title)) Antu.state.favoriteQuotes = Antu.state.favoriteQuotes.filter((x) => x !== title);
        else Antu.state.favoriteQuotes.push(title);
        Antu.saveState();
        renderMaterials(root, esc);
      };
    });
    root.querySelectorAll('[data-copy-txt]').forEach((b) => {
      b.onclick = () => {
        const txt = b.getAttribute('data-copy-txt');
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => Antu.toast('已复制到剪贴板', 'success'));
      };
    });
  }

  function renderPolitics(root, esc) {
    const cards = allPolitics();
    const mastered = Antu.state.politicsMastered || {};
    const mCnt = cards.filter((_, i) => mastered[i]).length;

    root.querySelector('#acc-body').innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div class="text-sm text-muted">点击挖空灰块显示/隐藏核心关键词，自测政治理论高频表述 · 已掌握 <strong class="num">${mCnt}/${cards.length}</strong></div>
        <button class="btn btn-sm" id="btn-toggle-all-cloze">${revealedCloze.size === cards.length ? '全部遮盖自测' : '全部显示答案'}</button>
      </div>
      <div class="idiom-grid">
        ${cards.map((c, idx) => {
          const isOpen = revealedCloze.has(idx);
          const isMaster = Boolean(mastered[idx]);
          return `
            <article class="mistake-card">
              <div class="flex items-center justify-between">
                <span class="badge badge-danger">${esc(c.topic)}</span>
                <label class="text-xs flex items-center gap-1" style="cursor:pointer">
                  <input type="checkbox" data-pol-m="${idx}" ${isMaster ? 'checked' : ''}> 已掌握
                </label>
              </div>
              <div class="text-sm" style="line-height:1.8">${esc(c.prompt)}</div>
              <div>
                <span class="text-xs text-muted">答案：</span>
                <span class="cloze-blank ${isOpen ? '' : 'hidden-ans'}" data-pol-rev="${idx}" title="点击显示/隐藏答案">${esc(c.answer)}</span>
              </div>
              ${isOpen && c.note ? `<div class="review-q-box" style="font-size:12px;padding:7px 9px">${esc(c.note)}</div>` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `;

    root.querySelector('#btn-toggle-all-cloze').onclick = () => {
      if (revealedCloze.size === cards.length) revealedCloze.clear();
      else cards.forEach((_, i) => revealedCloze.add(i));
      renderPolitics(root, esc);
    };
    root.querySelectorAll('[data-pol-rev]').forEach((el) => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-pol-rev'));
        if (revealedCloze.has(i)) revealedCloze.delete(i); else revealedCloze.add(i);
        renderPolitics(root, esc);
      };
    });
    root.querySelectorAll('[data-pol-m]').forEach((chk) => {
      chk.onchange = () => {
        const i = Number(chk.getAttribute('data-pol-m'));
        Antu.state.politicsMastered = Antu.state.politicsMastered || {};
        Antu.state.politicsMastered[i] = chk.checked;
        Antu.saveState();
        renderPolitics(root, esc);
      };
    });
  }

  function render(root, subTab) {
    if (subTab) activeSubTab = subTab;
    const esc = Antu.Utils.esc;
    root.innerHTML = `
      <div class="subtabs">
        <button class="subtab ${activeSubTab === 'idioms' ? 'active' : ''}" data-atab="idioms">高频成语辨析</button>
        <button class="subtab ${activeSubTab === 'materials' ? 'active' : ''}" data-atab="materials">申论素材与公文模板</button>
        <button class="subtab ${activeSubTab === 'politics' ? 'active' : ''}" data-atab="politics">政治理论记忆卡</button>
      </div>
      <div id="acc-body"></div>
    `;
    root.querySelectorAll('[data-atab]').forEach((b) => {
      b.onclick = () => {
        activeSubTab = b.getAttribute('data-atab');
        Antu.syncSubTab('accumulate', activeSubTab);
        render(root);
      };
    });
    if (activeSubTab === 'idioms') renderIdioms(root, esc);
    else if (activeSubTab === 'materials') renderMaterials(root, esc);
    else renderPolitics(root, esc);
  }

  Antu.Modules = Antu.Modules || {};
  Antu.Modules.accumulate = { render };
})(window);
