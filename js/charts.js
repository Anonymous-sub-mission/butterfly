/* ============================================================
 * 轻量 SVG 图表：折线图 / 柱状图
 * - 参考区间（绿色带）与医生目标范围（蓝色带）
 * - 鼠标悬停 / 手指点按显示当前数值
 * - 自适应宽度（ResizeObserver）
 * 无任何外部依赖，离线可用。
 * ============================================================ */
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = {
    normal: '#139a8f',
    abnormal: '#e5484d',
    neutral: '#5b8def',
    grid: '#e8eef1',
    axis: '#8a9aa5',
  };

  let tipEl = null;
  function tip() {
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'chart-tip';
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }
  function hideTip() { if (tipEl) tipEl.classList.remove('show'); }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest || !e.target.closest('.chart-svg')) hideTip();
  });
  window.addEventListener('scroll', hideTip, { passive: true });

  function niceNum(range, round) {
    const exp = Math.floor(Math.log10(range));
    const f = range / Math.pow(10, exp);
    let nf;
    if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
    else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nf * Math.pow(10, exp);
  }
  function niceScale(min, max, count) {
    if (min === max) { const d = Math.abs(min) * 0.2 || 1; min -= d; max += d; }
    const range = niceNum(max - min, false);
    const step = niceNum(range / (count - 1), true);
    const nMin = Math.floor(min / step) * step;
    const nMax = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = nMin; v <= nMax + step * 0.5; v += step) ticks.push(+v.toFixed(10));
    return { min: nMin, max: nMax, ticks, step };
  }
  function fmtTick(v, step) {
    const d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)));
    return v.toFixed(d);
  }
  function el(name, attrs, parent) {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function shortDate(s, all) {
    // 2026-03-05 -> 26.03.05；跨年少时显示 03-05
    const [y, m, d] = s.split('-');
    return all ? `${y.slice(2)}.${m}.${d}` : `${m}-${d}`;
  }

  /**
   * cfg = {
   *   points: [{label:'2026-01-02', value: 1.23, level:'normal'|'abnormal', tip:'html'}],
   *   type: 'line' | 'bar',
   *   low, high, tLow, tHigh, unit, dec, height, showValues
   * }
   */
  function render(container, cfg) {
    container._chartCfg = cfg;
    draw(container);
    if (!container._ro && window.ResizeObserver) {
      let lastW = container.clientWidth;
      container._ro = new ResizeObserver(() => {
        const w = container.clientWidth;
        if (Math.abs(w - lastW) > 4) { lastW = w; requestAnimationFrame(() => draw(container)); }
      });
      container._ro.observe(container);
    }
  }

  function draw(container) {
    const cfg = container._chartCfg;
    container.innerHTML = '';
    const pts = cfg.points || [];
    if (!pts.length) {
      container.innerHTML = '<div class="chart-empty">暂无数据</div>';
      return;
    }
    const W = Math.max(260, container.clientWidth || 600);
    const H = cfg.height || 220;
    const dec = cfg.dec == null ? 2 : cfg.dec;
    const anyRef = [cfg.low, cfg.high, cfg.tLow, cfg.tHigh].some((v) => v != null && isFinite(v));
    const events = groupEvents(cfg.events || []);
    const pad = { l: 46, r: anyRef ? 48 : 16, t: events.length ? 44 : 22, b: 34 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const isBar = cfg.type === 'bar';

    // y 轴范围
    const vals = pts.map((p) => p.value);
    const bounds = vals.slice();
    [cfg.low, cfg.high, cfg.tLow, cfg.tHigh].forEach((v) => { if (v != null && isFinite(v)) bounds.push(v); });
    let min = Math.min.apply(null, bounds);
    let max = Math.max.apply(null, bounds);
    if (isBar) { if (min > 0) min = 0; if (max < 0) max = 0; }
    else { const span = (max - min) || Math.abs(max) || 1; min -= span * 0.08; max += span * 0.08; if (Math.min.apply(null, bounds) >= 0 && min < 0) min = 0; }
    const sc = niceScale(min, max, 5);
    const y = (v) => pad.t + ph - ((v - sc.min) / (sc.max - sc.min)) * ph;
    const n = pts.length;
    const band = pw / n;
    const x = (i) => pad.l + band * (i + 0.5);

    const svg = el('svg', { class: 'chart-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' }, container);
    const uid = 'g' + Math.random().toString(36).slice(2, 8);
    const defs = el('defs', {}, svg);
    const grad = el('linearGradient', { id: uid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0%', 'stop-color': COLORS.normal, 'stop-opacity': 0.22 }, grad);
    el('stop', { offset: '100%', 'stop-color': COLORS.normal, 'stop-opacity': 0 }, grad);

    // 网格 + y 轴刻度
    sc.ticks.forEach((t) => {
      el('line', { x1: pad.l, x2: W - pad.r, y1: y(t), y2: y(t), stroke: COLORS.grid, 'stroke-width': 1 }, svg);
      const tx = el('text', { x: pad.l - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'chart-axis' }, svg);
      tx.textContent = fmtTick(t, sc.step);
    });

    // 参考区间（标签延后绘制，置于数据之上）
    const labels = [];
    const hasLow = cfg.low != null && isFinite(cfg.low);
    const hasHigh = cfg.high != null && isFinite(cfg.high);
    if (hasLow || hasHigh) {
      const top = hasHigh ? y(cfg.high) : pad.t;
      const bot = hasLow ? y(cfg.low) : pad.t + ph;
      el('rect', { x: pad.l, y: Math.max(pad.t, top), width: pw, height: Math.max(0, Math.min(bot, pad.t + ph) - Math.max(pad.t, top)), class: 'ref-band' }, svg);
      if (hasHigh) refLine(svg, pad.l, W - pad.r, y(cfg.high), String(cfg.high), 'ref-line', labels);
      if (hasLow) refLine(svg, pad.l, W - pad.r, y(cfg.low), String(cfg.low), 'ref-line', labels);
    }
    // 目标范围
    const hasTL = cfg.tLow != null && isFinite(cfg.tLow);
    const hasTH = cfg.tHigh != null && isFinite(cfg.tHigh);
    if (hasTL || hasTH) {
      const top = hasTH ? y(cfg.tHigh) : pad.t;
      const bot = hasTL ? y(cfg.tLow) : pad.t + ph;
      el('rect', { x: pad.l, y: top, width: pw, height: Math.max(0, bot - top), class: 'target-band' }, svg);
      if (hasTH) refLine(svg, pad.l, W - pad.r, y(cfg.tHigh), String(cfg.tHigh), 'target-line', labels);
      if (hasTL) refLine(svg, pad.l, W - pad.r, y(cfg.tLow), String(cfg.tLow), 'target-line', labels);
    }

    // 治疗事件（碘131 / 手术）竖线标记
    if (events.length) drawEvents(svg, events, pts, x, band, pad, W, ph);

    // x 轴标签
    const sameYear = pts.every((p) => p.label.slice(0, 4) === pts[0].label.slice(0, 4));
    const labelW = sameYear ? 44 : 60;
    const every = Math.max(1, Math.ceil(labelW / band));
    pts.forEach((p, i) => {
      if ((n - 1 - i) % every !== 0) return; // 保证最新一次一定显示
      const tx = el('text', { x: x(i), y: H - 12, 'text-anchor': 'middle', class: 'chart-axis' }, svg);
      tx.textContent = shortDate(p.label, !sameYear);
    });
    if (sameYear) {
      const yt = el('text', { x: pad.l, y: H - 1, class: 'chart-axis small' }, svg);
      yt.textContent = pts[0].label.slice(0, 4) + '年';
    }

    const showValues = cfg.showValues !== false && band >= 38;
    const fmt = (v) => (+v).toFixed(dec);
    const baseY = y(sc.min <= 0 && sc.max >= 0 ? 0 : sc.min);

    const marks = [];
    if (isBar) {
      const bw = Math.min(band * 0.58, 46);
      pts.forEach((p, i) => {
        const yy = y(p.value);
        const top = Math.min(yy, baseY);
        const r = el('rect', {
          x: x(i) - bw / 2, y: top, width: bw, height: Math.max(1, Math.abs(baseY - yy)), rx: 4,
          fill: COLORS[p.level] || COLORS.normal, class: 'bar',
        }, svg);
        marks.push(r);
        if (showValues) {
          const t = el('text', { x: x(i), y: p.value >= 0 ? yy - 6 : yy + 14, 'text-anchor': 'middle', class: 'chart-val ' + (p.level || '') }, svg);
          t.textContent = fmt(p.value);
        }
      });
    } else {
      if (n > 1) {
        let d = '';
        pts.forEach((p, i) => { d += (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p.value).toFixed(1); });
        const area = d + `L${x(n - 1).toFixed(1)},${pad.t + ph}L${x(0).toFixed(1)},${pad.t + ph}Z`;
        el('path', { d: area, fill: `url(#${uid})` }, svg);
        el('path', { d, fill: 'none', stroke: COLORS.normal, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      }
      pts.forEach((p, i) => {
        const c = el('circle', { cx: x(i), cy: y(p.value), r: 4.5, fill: '#fff', stroke: COLORS[p.level] || COLORS.normal, 'stroke-width': 2.4, class: 'dot' }, svg);
        marks.push(c);
        if (showValues) {
          const t = el('text', { x: x(i), y: y(p.value) - 10, 'text-anchor': 'middle', class: 'chart-val ' + (p.level || '') }, svg);
          t.textContent = fmt(p.value);
        }
      });
    }

    // 参考/目标数值标在右侧留白处，避免压住数据；相互靠得太近时自动错开
    labels.sort((a, b) => a.y - b.y);
    let lastY = -Infinity;
    labels.forEach((lb) => {
      const yy = Math.max(lb.y + 4, lastY + 11);
      lastY = yy;
      const t = el('text', { x: W - pad.r + 5, y: yy, 'text-anchor': 'start', class: lb.cls + '-label' }, svg);
      t.textContent = lb.text;
    });

    // 交互层
    const guide = el('line', { x1: 0, x2: 0, y1: pad.t, y2: pad.t + ph, class: 'guide' }, svg);
    const hit = el('rect', { x: pad.l, y: 0, width: pw, height: H, fill: 'transparent', class: 'hit' }, svg);
    let active = -1;
    function show(ev) {
      const rect = svg.getBoundingClientRect();
      const scale = W / rect.width;
      const mx = (ev.clientX - rect.left) * scale;
      let i = Math.floor((mx - pad.l) / band);
      i = Math.max(0, Math.min(n - 1, i));
      if (i !== active) {
        if (active >= 0) setActive(marks[active], false);
        setActive(marks[i], true);
        active = i;
      }
      guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i));
      guide.classList.add('show');
      const p = pts[i];
      const t = tip();
      t.innerHTML = p.tip || `<b>${p.label}</b><div>${fmt(p.value)} ${cfg.unit || ''}</div>`;
      t.classList.add('show');
      const px = rect.left + (x(i) / scale);
      const py = rect.top + (y(p.value) / scale);
      const tw = t.offsetWidth, th = t.offsetHeight;
      let left = px - tw / 2;
      left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
      let top = py - th - 14;
      if (top < 8) top = py + 16;
      t.style.left = left + 'px';
      t.style.top = top + 'px';
    }
    function leave(ev) {
      if (ev && ev.pointerType === 'touch') return; // 触屏保持显示，点别处关闭
      hideTip();
      guide.classList.remove('show');
      if (active >= 0) setActive(marks[active], false);
      active = -1;
    }
    function setActive(m, on) {
      m.classList.toggle('active', on);
      if (m.tagName === 'circle') m.setAttribute('r', on ? 7 : 4.5);
    }
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', leave);
  }

  function refLine(svg, x1, x2, yy, text, cls, labels) {
    el('line', { x1, x2, y1: yy, y2: yy, class: cls }, svg);
    labels.push({ y: yy, text, cls });
  }

  const dayNum = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  function groupEvents(list) {
    const out = [];
    list.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((e) => {
      const last = out[out.length - 1];
      if (last && last.date === e.date && last.cls === e.cls) { last.count++; return; }
      out.push(Object.assign({ count: 1 }, e));
    });
    return out;
  }
  function textW(t) {
    let w = 0;
    for (const ch of t) w += /[\u3400-\u9fff]/.test(ch) ? 11 : 6.4;
    return w + 12;
  }
  function drawEvents(svg, events, pts, x, band, pad, W, ph) {
    const n = pts.length;
    const first = pts[0].label, last = pts[n - 1].label;
    const pos = (d) => {
      if (d < first) return { x: pad.l + 2, out: 'left' };
      if (d > last) return { x: W - pad.r - 2, out: 'right' };
      for (let i = 0; i < n; i++) {
        if (pts[i].label === d) return { x: x(i) };
        if (i < n - 1 && pts[i].label < d && d < pts[i + 1].label) {
          const f = (dayNum(d) - dayNum(pts[i].label)) / (dayNum(pts[i + 1].label) - dayNum(pts[i].label));
          return { x: x(i) + f * band };
        }
      }
      return { x: x(n - 1) };
    };
    // 合并画在同一边缘的事件
    const placed = [];
    events.forEach((e) => {
      const p = pos(e.date);
      const same = p.out && placed.find((q) => q.out === p.out && q.cls === e.cls);
      if (same) { same.count += e.count; same.titles.push(e.title); return; }
      placed.push({ x: p.x, out: p.out, cls: e.cls, label: e.label, count: e.count, titles: [e.title], date: e.date });
    });
    const rowsEnd = [-1e9, -1e9];
    placed.forEach((e) => {
      el('line', { x1: e.x, x2: e.x, y1: pad.t - 4, y2: pad.t + ph, class: 'ev-line ' + e.cls }, svg);
      const txt = (e.out === 'left' ? '◀ ' : '') + e.label + (e.count > 1 ? '×' + e.count : '') + (e.out === 'right' ? ' ▶' : '');
      const w = textW(txt);
      let lx = e.x - w / 2;
      lx = Math.max(2, Math.min(W - w - 2, lx));
      let row = lx > rowsEnd[0] + 3 ? 0 : lx > rowsEnd[1] + 3 ? 1 : 0;
      rowsEnd[row] = lx + w;
      const yy = 3 + row * 19;
      const g = el('g', { class: 'ev-pill ' + e.cls }, svg);
      el('rect', { x: lx, y: yy, width: w, height: 17, rx: 8.5 }, g);
      const t = el('text', { x: lx + w / 2, y: yy + 12.5, 'text-anchor': 'middle' }, g);
      t.textContent = txt;
      el('title', {}, g).textContent = e.titles.join('\n');
    });
  }

  window.Charts = { render, hideTip };
})();
