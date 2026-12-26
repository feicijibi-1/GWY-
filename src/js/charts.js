/* =====================================================================
 * charts.js — 零依赖响应式 SVG 图表引擎
 * 含：折线趋势图 / 六维雷达图 / 柱状对比图 / 环形分布图 / 20周热力图
 * 注意：充足 viewBox 边距防止 4 字中文标签被裁切
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});

  function getTooltipEl() {
    return typeof document !== 'undefined' ? document.getElementById('chart-tooltip') : null;
  }

  function bindTooltip(svg) {
    const tip = getTooltipEl();
    if (!tip || !svg) return;
    svg.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        tip.innerHTML = el.getAttribute('data-tip');
        tip.hidden = false;
      });
      el.addEventListener('mousemove', (e) => {
        const x = Math.min(window.innerWidth - 250, e.clientX + 14);
        const y = Math.max(10, e.clientY - 36);
        tip.style.left = x + 'px';
        tip.style.top = y + 'px';
      });
      el.addEventListener('mouseleave', () => {
        tip.hidden = true;
      });
    });
  }

  function cssVar(name, fallback) {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (_) {
      return fallback;
    }
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // 1. 折线趋势图（含目标虚线与阴影填充）
  function renderLineChart(container, cfg) {
    if (!container) return;
    const labels = cfg.labels || [];
    const values = cfg.values || [];
    if (!labels.length || !values.length) {
      container.innerHTML = '<div class="empty-state"><div class="empty-ico">📈</div><p>暂无足够数据绘制趋势图</p></div>';
      return;
    }
    const W = cfg.width || 620;
    const H = cfg.height || 260;
    const pad = { top: 28, right: 32, bottom: 42, left: 48 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const allNums = [...values];
    if (typeof cfg.target === 'number') allNums.push(cfg.target);
    const rawMin = Math.min(...allNums);
    const rawMax = Math.max(...allNums);
    let minV = cfg.min !== undefined ? cfg.min : Math.floor((rawMin - 4) / 10) * 10;
    let maxV = cfg.max !== undefined ? cfg.max : Math.ceil((rawMax + 4) / 10) * 10;
    if (maxV <= minV) maxV = minV + 10;
    const stepSize = Math.ceil((maxV - minV) / 4 / 5) * 5 || 5;
    maxV = minV + stepSize * 4;

    const xOf = (i) => {
      const innerPad = labels.length > 1 ? 22 : 0;
      const span = Math.max(1, iw - innerPad * 2);
      return labels.length === 1 ? pad.left + iw / 2 : pad.left + innerPad + (i / (labels.length - 1)) * span;
    };
    const yOf = (v) => pad.top + ih - ((v - minV) / (maxV - minV)) * ih;

    const stroke = cfg.color || cssVar('--primary', '#8B7765');
    const gridColor = cssVar('--border', '#E8E5DF');
    const textMuted = cssVar('--text-secondary', '#5C554D');
    const textMain = cssVar('--text', '#26221E');
    const surface = cssVar('--surface', '#FFFFFF');

    let gridSvg = '';
    for (let s = 0; s <= 4; s++) {
      const val = minV + stepSize * s;
      const y = yOf(val);
      gridSvg += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="${s === 0 ? 'none' : '3,4'}"/>`;
      gridSvg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11.5" fill="${textMuted}">${Math.round(val)}</text>`;
    }

    let targetSvg = '';
    if (typeof cfg.target === 'number') {
      const ty = yOf(cfg.target);
      const tText = `${esc(cfg.targetLabel || '目标线')} ${cfg.target}`;
      const pillW = Math.max(62, tText.length * 9 + 12);
      const lastVal = values[values.length - 1];
      const placeLeft = typeof lastVal === 'number' && Math.abs(lastVal - cfg.target) <= 8;
      const pillX = placeLeft ? pad.left + 6 : W - pad.right - pillW;
      targetSvg = `
        <line x1="${pad.left}" y1="${ty}" x2="${W - pad.right}" y2="${ty}" stroke="#D9534F" stroke-width="1.4" stroke-dasharray="5,4"/>
        <rect x="${pillX}" y="${ty - 20}" width="${pillW}" height="17" rx="8.5" fill="rgba(217,83,79,0.14)"/>
        <text x="${pillX + pillW / 2}" y="${ty - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#C24136">${tText}</text>
      `;
    }

    const pts = values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`);
    const areaPts = `${xOf(0).toFixed(1)},${(pad.top + ih).toFixed(1)} ${pts.join(' ')} ${xOf(values.length - 1).toFixed(1)},${(pad.top + ih).toFixed(1)}`;
    const gradId = 'lg_' + Math.random().toString(36).slice(2, 8);

    let dotsSvg = '';
    let xLabelsSvg = '';
    values.forEach((v, i) => {
      const cx = xOf(i);
      const cy = yOf(v);
      const nearTargetBelow = typeof cfg.target === 'number' && v < cfg.target && (cfg.target - v) <= 4;
      const labelY = nearTargetBelow ? cy + 17 : cy - 11;
      const tip = `<strong>${esc(labels[i])}</strong><br>${esc(cfg.unitLabel || '数值')}: ${v}${esc(cfg.unit || '')}`;
      dotsSvg += `
        <circle cx="${cx}" cy="${cy}" r="5" fill="${surface}" stroke="${stroke}" stroke-width="2.5" data-tip="${tip}" style="cursor:pointer"/>
        <text x="${cx}" y="${labelY}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${textMain}">${v}</text>
      `;
      xLabelsSvg += `<text x="${cx}" y="${H - 14}" text-anchor="middle" font-size="11.5" fill="${textMuted}">${esc(labels[i])}</text>`;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.title || '趋势折线图')}">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${stroke}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${stroke}" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${gridSvg}
        ${targetSvg}
        <polygon points="${areaPts}" fill="url(#${gradId})"/>
        <polyline points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${dotsSvg}
        ${xLabelsSvg}
      </svg>
    `;
    bindTooltip(container.querySelector('svg'));
  }

  // 2. 六维能力雷达图（充足边距避免中文标签被裁切）
  function renderRadarChart(container, cfg) {
    if (!container) return;
    const items = cfg.items || [];
    if (items.length < 3) {
      container.innerHTML = '<div class="empty-state"><div class="empty-ico">🕸️</div><p>暂无模块数据绘制雷达图</p></div>';
      return;
    }
    const W = 440;
    const H = 310;
    const cx = W / 2;
    const cy = H / 2 + 4;
    const R = 96;
    const n = items.length;
    const gridColor = cssVar('--border-strong', '#D6D0C6');
    const textMain = cssVar('--text', '#26221E');
    const textMuted = cssVar('--text-muted', '#8A8177');
    const primary = cfg.color || cssVar('--primary', '#8B7765');

    const pt = (i, ratio) => {
      const ang = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      return [cx + Math.cos(ang) * R * ratio, cy + Math.sin(ang) * R * ratio];
    };

    let rings = '';
    [0.25, 0.5, 0.75, 1].forEach((lvl) => {
      const pts = items.map((_, i) => pt(i, lvl).map((v) => v.toFixed(1)).join(',')).join(' ');
      rings += `<polygon points="${pts}" fill="none" stroke="${gridColor}" stroke-width="${lvl === 1 ? 1.4 : 0.9}" opacity="0.75"/>`;
    });

    let axes = '';
    let labelsSvg = '';
    items.forEach((it, i) => {
      const [ax, ay] = pt(i, 1);
      axes += `<line x1="${cx}" y1="${cy}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="${gridColor}" stroke-width="0.9" opacity="0.7"/>`;
      const [lx, ly] = pt(i, 1.24);
      let anchor = 'middle';
      if (lx < cx - 18) anchor = 'end';
      else if (lx > cx + 18) anchor = 'start';
      const valText = `${Math.round(it.value)}%`;
      labelsSvg += `
        <text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" font-size="12" font-weight="600" fill="${textMain}">${esc(it.label)}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 13).toFixed(1)}" text-anchor="${anchor}" font-size="11" fill="${textMuted}">${valText}</text>
      `;
    });

    const targetPts = items.map((it, i) => pt(i, Math.max(0, Math.min(1, (it.target || 0) / 100))).map((v) => v.toFixed(1)).join(',')).join(' ');
    const actualPts = items.map((it, i) => pt(i, Math.max(0, Math.min(1, (it.value || 0) / 100))).map((v) => v.toFixed(1)).join(',')).join(' ');

    let dots = '';
    items.forEach((it, i) => {
      const [dx, dy] = pt(i, Math.max(0, Math.min(1, (it.value || 0) / 100)));
      const tip = `<strong>${esc(it.label)}</strong><br>当前正确率: ${it.value.toFixed(1)}%<br>目标基线: ${it.target}%`;
      dots += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4.5" fill="${primary}" stroke="${cssVar('--surface', '#FFF')}" stroke-width="2" data-tip="${tip}" style="cursor:pointer"/>`;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="六维能力雷达图">
        ${rings}
        ${axes}
        <polygon points="${targetPts}" fill="none" stroke="#C94A38" stroke-width="1.5" stroke-dasharray="4,4"/>
        <polygon points="${actualPts}" fill="${primary}" fill-opacity="0.24" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
        ${dots}
        ${labelsSvg}
        <g transform="translate(14, 14)" font-size="11">
          <rect x="0" y="0" width="12" height="8" rx="2" fill="${primary}" fill-opacity="0.55" stroke="${primary}"/>
          <text x="16" y="8" fill="${textMuted}">实际正确率</text>
          <line x1="88" y1="4" x2="104" y2="4" stroke="#C94A38" stroke-width="1.8" stroke-dasharray="3,2"/>
          <text x="109" y="8" fill="${textMuted}">目标基线</text>
        </g>
      </svg>
    `;
    bindTooltip(container.querySelector('svg'));
  }

  // 3. 柱状图（支持单系列或实际 vs 目标双柱对比）
  function renderBarChart(container, cfg) {
    if (!container) return;
    const labels = cfg.labels || [];
    const values = cfg.values || [];
    if (!labels.length) {
      container.innerHTML = '<div class="empty-state"><div class="empty-ico">📊</div><p>暂无数据</p></div>';
      return;
    }
    const W = cfg.width || 480;
    const H = cfg.height || 260;
    const pad = { top: 32, right: 16, bottom: 38, left: 40 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const comp = cfg.compareValues || null;
    const all = comp ? [...values, ...comp] : [...values];
    const isDark = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
    const rawMaxV = cfg.exactMax ? cfg.exactMax : Math.max(cfg.minMax || 10, Math.max(...all, 1) * 1.12);
    const barStep = cfg.exactMax ? (cfg.exactMax / 4) : (Math.ceil(rawMaxV / 4 / 5) * 5 || 5);
    const maxV = cfg.exactMax ? cfg.exactMax : barStep * 4;

    const gridColor = cssVar('--border', '#E8E5DF');
    const textMuted = cssVar('--text-secondary', '#5C554D');
    const textMain = cssVar('--text', '#26221E');
    const defaultBar = cfg.color || cssVar('--primary', '#8B7765');
    const compareBar = cfg.compareColor || (isDark ? '#5C5349' : '#C9C2B7');

    let grid = '';
    for (let s = 0; s <= 4; s++) {
      const val = barStep * s;
      const y = pad.top + ih - (val / maxV) * ih;
      grid += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="${s === 0 ? 'none' : '3,4'}"/>`;
      grid += `<text x="${pad.left - 7}" y="${y + 4}" text-anchor="end" font-size="11.5" fill="${textMuted}">${Math.round(val)}</text>`;
    }

    const slot = iw / labels.length;
    const barW = comp ? Math.min(22, slot * 0.32) : Math.min(34, slot * 0.56);
    let bars = '';
    let xLabs = '';

    labels.forEach((lbl, i) => {
      const v = Number(values[i]) || 0;
      const bh = (v / maxV) * ih;
      const bx = comp ? pad.left + i * slot + slot / 2 - barW - 2 : pad.left + i * slot + (slot - barW) / 2;
      const by = pad.top + ih - bh;
      const fill = (cfg.colors && cfg.colors[i]) || defaultBar;
      const tip = `<strong>${esc(lbl)}</strong><br>${esc(cfg.unitLabel || '数值')}: ${v}${esc(cfg.unit || '')}` + (comp ? `<br>${esc(cfg.compareLabel || '参考')}: ${comp[i]}${esc(cfg.unit || '')}` : '');
      bars += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="6" fill="${fill}" data-tip="${tip}" style="cursor:pointer"/>`;
      if (!comp || labels.length <= 8) {
        bars += `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle" font-size="11" fill="${textMain}">${v > 0 ? v : ''}</text>`;
      }
      if (comp) {
        const cv = Number(comp[i]) || 0;
        const ch = (cv / maxV) * ih;
        const cx = pad.left + i * slot + slot / 2 + 2;
        const cy = pad.top + ih - ch;
        bars += `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, ch).toFixed(1)}" rx="6" fill="${compareBar}" stroke="${isDark ? '#786E62' : 'none'}" stroke-width="${isDark ? '0.8' : '0'}" data-tip="${tip}" style="cursor:pointer"/>`;
      }
      xLabs += `<text x="${(pad.left + i * slot + slot / 2).toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="11.5" fill="${textMuted}">${esc(lbl)}</text>`;
    });

    const legend = comp ? `
      <g transform="translate(${pad.left}, 8)" font-size="11.5">
        <rect x="0" y="0" width="11" height="9" rx="2" fill="${defaultBar}"/>
        <text x="15" y="9" fill="${textMain}">${esc(cfg.unitLabel || '实际')}</text>
        <rect x="82" y="0" width="11" height="9" rx="2" fill="${compareBar}" stroke="${isDark ? '#786E62' : 'none'}" stroke-width="${isDark ? '0.8' : '0'}"/>
        <text x="97" y="9" fill="${textMain}">${esc(cfg.compareLabel || '建议')}</text>
      </g>` : '';

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.title || '柱状图')}">${legend}${grid}${bars}${xLabs}</svg>`;
    bindTooltip(container.querySelector('svg'));
  }

  // 4. 环形占比图
  function renderDonutChart(container, cfg) {
    if (!container) return;
    const items = (cfg.items || []).filter((x) => x.value > 0);
    const total = items.reduce((s, x) => s + x.value, 0);
    if (!total) {
      container.innerHTML = '<div class="empty-state"><div class="empty-ico">🍩</div><p>暂无时长记录</p></div>';
      return;
    }
    const W = 420;
    const H = 230;
    const cx = 112;
    const cy = H / 2;
    const r = 74;
    const sw = 24;
    const C = 2 * Math.PI * r;
    const textMain = cssVar('--text', '#26221E');
    const textMuted = cssVar('--text-muted', '#8A8177');

    let offset = 0;
    let arcs = '';
    let legend = '';

    items.forEach((it, idx) => {
      const pct = it.value / total;
      const len = pct * C;
      const tip = `<strong>${esc(it.label)}</strong><br>${it.value} 分钟 (${(pct * 100).toFixed(1)}%)`;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${it.color}" stroke-width="${sw}" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" data-tip="${tip}" style="cursor:pointer"/>`;
      offset += len;

      const ly = 34 + idx * 25;
      legend += `
        <g transform="translate(228, ${ly})">
          <rect x="0" y="-9" width="10" height="10" rx="3" fill="${it.color}"/>
          <text x="16" y="0" font-size="12" fill="${textMain}">${esc(it.label)}</text>
          <text x="176" y="0" text-anchor="end" font-size="11.5" font-family="ui-monospace,monospace" fill="${textMuted}">${(pct * 100).toFixed(0)}% · ${Math.round(it.value)}m</text>
        </g>
      `;
    });

    const centerVal = total >= 60 ? (total / 60).toFixed(1) + 'h' : total + 'm';
    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="科目投入分布图">
        ${arcs}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="22" font-weight="700" font-family="ui-monospace,monospace" fill="${textMain}">${centerVal}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" fill="${textMuted}">累计时长</text>
        ${legend}
      </svg>
    `;
    bindTooltip(container.querySelector('svg'));
  }

  // 5. 20周学习热力图
  function renderHeatmap(container, cfg) {
    if (!container) return;
    const dataMap = cfg.dataMap || {};
    const weeks = cfg.weeks || 20;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 对齐到周日作为结尾列末尾
    const end = new Date(today);
    const dow = end.getDay(); // 0周日
    const mondayOffset = dow === 0 ? 6 : dow - 1;
    const thisMonday = new Date(end);
    thisMonday.setDate(end.getDate() - mondayOffset);
    const start = new Date(thisMonday);
    start.setDate(thisMonday.getDate() - (weeks - 1) * 7);

    const cell = 14;
    const gap = 4;
    const padL = 28;
    const padT = 22;
    const W = padL + weeks * (cell + gap) + 10;
    const H = padT + 7 * (cell + gap) + 6;
    const textMuted = cssVar('--text-muted', '#8A8177');
    const heatColors = [
      cssVar('--heat-0', '#EFECE6'),
      cssVar('--heat-1', '#E3D6C6'),
      cssVar('--heat-2', '#CBB398'),
      cssVar('--heat-3', '#A88765'),
      cssVar('--heat-4', '#7A5C40')
    ];

    const levelOf = (m) => {
      if (!m || m <= 0) return 0;
      if (m < 45) return 1;
      if (m < 100) return 2;
      if (m < 180) return 3;
      return 4;
    };

    const dayLabels = ['一', '', '三', '', '五', '', '日'];
    let svg = '';
    dayLabels.forEach((lbl, r) => {
      if (lbl) svg += `<text x="${padL - 8}" y="${padT + r * (cell + gap) + 11}" text-anchor="end" font-size="10.5" fill="${textMuted}">${lbl}</text>`;
    });

    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      for (let r = 0; r < 7; r++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + r);
        if (cur > today) continue;
        const y = cur.getFullYear();
        const mo = cur.getMonth() + 1;
        const da = cur.getDate();
        const key = `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
        if (r === 0 && mo !== lastMonth) {
          svg += `<text x="${padL + w * (cell + gap)}" y="13" font-size="10.5" fill="${textMuted}">${mo}月</text>`;
          lastMonth = mo;
        }
        const mins = dataMap[key] || 0;
        const lv = levelOf(mins);
        const x = padL + w * (cell + gap);
        const yy = padT + r * (cell + gap);
        const tip = `<strong>${key}</strong><br>学习时长: ${mins} 分钟`;
        svg += `<rect x="${x}" y="${yy}" width="${cell}" height="${cell}" rx="3" fill="${heatColors[lv]}" data-tip="${tip}" style="cursor:pointer"/>`;
      }
    }

    container.innerHTML = `
      <div class="heatmap-wrap">
        <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${Math.round(W * 1.25)}px;min-width:520px;height:auto" role="img" aria-label="${weeks}周学习热力图">${svg}</svg>
      </div>
      <div class="heatmap-legend">
        <span>少</span>
        ${heatColors.map((c) => `<span class="heat-swatch" style="background:${c}"></span>`).join('')}
        <span>多</span>
      </div>
    `;
    bindTooltip(container.querySelector('svg'));
  }

  Antu.Charts = {
    renderLineChart,
    renderRadarChart,
    renderBarChart,
    renderDonutChart,
    renderHeatmap
  };
})(window);
