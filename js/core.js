/* ============================================================
 * 核心：状态、工具函数、弹窗、指标判断
 * 各页面在 js/view-*.js 中，通过 App.views[页面id] 注册
 * ============================================================ */
(function () {
  'use strict';

  const App = (window.App = {
    D: Store.load(),
    views: {},
    ui: Object.assign(
      { trendCat: 'thyroid', chartType: 'line', range: 'all', calMonth: '', setCat: 'thyroid' },
      JSON.parse(localStorage.getItem('butterfly-ui') || '{}')
    ),
  });

  App.save = function () {
    const ok = Store.save(App.D);
    if (ok && window.Sync && Sync.enabled) Sync.schedule();
    return ok;
  };
  App.saveUI = function () {
    const { chartType, range, trendCat } = App.ui;
    localStorage.setItem('butterfly-ui', JSON.stringify({ chartType, range, trendCat }));
  };

  /* ---------- 工具 ---------- */
  const U = (App.U = {});
  U.$ = (s, r) => (r || document).querySelector(s);
  U.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.pad2 = (n) => String(n).padStart(2, '0');
  U.ymd = (d) => `${d.getFullYear()}-${U.pad2(d.getMonth() + 1)}-${U.pad2(d.getDate())}`;
  U.today = () => U.ymd(new Date());
  U.parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  U.addDays = (s, n) => { const d = U.parse(s); d.setDate(d.getDate() + n); return U.ymd(d); };
  U.diffDays = (a, b) => Math.round((U.parse(b) - U.parse(a)) / 86400000);
  U.nowHM = () => { const d = new Date(); return U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes()); };
  U.hm2min = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + m; };
  U.WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  U.cn = (s) => { const d = U.parse(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
  U.dot = (s) => s.replace(/-/g, '.');
  U.week = (s) => '星期' + U.WEEK[U.parse(s).getDay()];
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  U.num = (v) => {
    if (v === '' || v == null) return null;
    const n = parseFloat(String(v).trim().replace(/[，,]/g, '.').replace(/[－—–]/g, '-'));
    return isFinite(n) ? n : null;
  };
  U.ago = (s) => {
    const n = U.diffDays(s, U.today());
    if (n === 0) return '今天';
    if (n > 0) {
      if (n < 60) return `${n} 天前`;
      const m = Math.round(n / 30.4);
      return m < 24 ? `约 ${m} 个月前` : `约 ${(n / 365).toFixed(1)} 年前`;
    }
    return `${-n} 天后`;
  };
  U.download = (name, content, type) => {
    const blob = new Blob([content], { type: type || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---------- 图标 ---------- */
  const I = (p, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}>${p}</svg>`;
  App.icon = {
    pill: I('<path d="M10.5 20.5 3.5 13.5a4.95 4.95 0 1 1 7-7l7 7a4.95 4.95 0 1 1-7 7Z"/><path d="m8.5 8.5 7 7"/>'),
    clip: I('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>'),
    chart: I('<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>'),
    doctor: I('<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>'),
    gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>'),
    check: I('<path d="M20 6 9 17l-5-5"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    x: I('<path d="M18 6 6 18M6 6l12 12"/>'),
    left: I('<path d="m15 18-6-6 6-6"/>'),
    right: I('<path d="m9 18 6-6-6-6"/>'),
    edit: I('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
    trash: I('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
    print: I('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
    expand: I('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
    bell: I('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
    cal: I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    down: I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>'),
    up: I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>'),
    wave: I('<path d="M2 12h4l3-8 4 16 3-8h6"/>'),
    clock: I('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    info: I('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
    butterfly: `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="bfg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2cc7b6"/><stop offset="1" stop-color="#0f8a80"/></linearGradient></defs><path fill="url(#bfg)" d="M31 30c-3-9-11-19-21-19-6 0-8 5-6 11 2 7 8 10 14 11-6 2-10 6-9 12 1 6 7 8 13 4 5-3 8-9 9-15V30Zm2 0c3-9 11-19 21-19 6 0 8 5 6 11-2 7-8 10-14 11 6 2 10 6 9 12-1 6-7 8-13 4-5-3-8-9-9-15V30Z"/><rect x="30.5" y="22" width="3" height="26" rx="1.5" fill="#0b5f58"/></svg>`,
  };

  /* ---------- 指标 ---------- */
  App.cats = Store.CATEGORIES;
  App.cat = (id) => Store.CATEGORIES.find((c) => c.id === id);
  App.ind = (id) => App.D.indicators.find((x) => x.id === id);
  App.indsOf = (cat, all) => App.D.indicators.filter((x) => x.cat === cat && (all || !x.hidden));
  App.visitsAsc = () => App.D.visits.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  App.visitsDesc = () => App.visitsAsc().reverse();

  App.refOf = function (ind, visit) {
    const r = visit && visit.refs && visit.refs[ind.id];
    return r ? { low: r[0], high: r[1] } : { low: ind.low, high: ind.high };
  };
  App.refText = function (low, high) {
    const ok = (v) => v != null && v !== '' && isFinite(v);
    if (ok(low) && ok(high)) return `${low} – ${high}`;
    if (ok(high)) return `≤ ${high}`;
    if (ok(low)) return `≥ ${low}`;
    return '—';
  };
  App.targetText = (ind) => (ind.tLow != null || ind.tHigh != null ? App.refText(ind.tLow, ind.tHigh) : '');
  App.fmt = (ind, v) => (v == null || v === '' ? '' : (+v).toFixed(ind && ind.dec != null ? ind.dec : 2));

  /** 判断数值状态：flag=H/L（相对参考区间），level=normal/abnormal（颜色） */
  App.evaluate = function (ind, v, visit) {
    const { low, high } = App.refOf(ind, visit);
    let flag = '';
    if (high != null && v > high) flag = 'H';
    else if (low != null && v < low) flag = 'L';
    let level;
    const hasT = ind.tLow != null || ind.tHigh != null;
    if (hasT) {
      const inT = (ind.tLow == null || v >= ind.tLow) && (ind.tHigh == null || v <= ind.tHigh);
      level = inT ? 'normal' : 'abnormal';
    } else if (flag === 'L' && ind.lowIsGood) level = 'normal';
    else level = flag ? 'abnormal' : 'normal';
    return { flag, level, arrow: flag === 'H' ? '↑' : flag === 'L' ? '↓' : '' };
  };

  /* ---------- 剂量 / 服药 ---------- */
  App.doseList = () => App.D.settings.doseHistory.slice().sort((a, b) => (a.from < b.from ? -1 : 1));
  App.doseOn = function (date) {
    let d = null;
    App.doseList().forEach((x) => { if (x.from <= date) d = x; });
    return d;
  };
  const fmtN = (n) => String(+(+n).toFixed(2));
  App.fmtN = fmtN;
  /** “2 片（100 μg）”，没有片数时只显示剂量 */
  App.doseText = (x) => {
    if (!x || (!x.dose && x.tablets == null)) return '未设置';
    const unit = App.D.settings.doseUnit;
    if (x.tablets != null && x.tablets !== '') return `${fmtN(x.tablets)} 片${x.dose ? `（${x.dose} ${unit}）` : ''}`;
    return `${x.dose} ${unit}`;
  };
  /** 片数 × 规格 → 剂量（μg） */
  App.calcDose = (tablets, strength) => (tablets == null || strength == null ? null : +(tablets * strength).toFixed(2));
  /** 由剂量记录推出“调药”事件（剂量变化才算） */
  App.doseChanges = function () {
    const list = App.doseList().filter((x) => U.num(x.dose) != null);
    const out = [];
    for (let i = 1; i < list.length; i++) {
      const a = U.num(list[i - 1].dose), b = U.num(list[i].dose);
      if (a === b) continue;
      out.push({ date: list[i].from, from: list[i - 1], to: list[i], up: b > a });
    }
    return out;
  };

  App.firstMedDate = function () {
    const ks = Object.keys(App.D.meds).sort();
    return ks[0] || null;
  };
  /** ontime / early / late / missed / none(该记未记) / ''(无需显示) */
  App.medStatus = function (date) {
    const e = App.D.meds[date];
    const t = U.today();
    if (!e) {
      const f = App.firstMedDate();
      return f && date >= f && date < t ? 'none' : '';
    }
    if (e.missed) return 'missed';
    const S = App.D.settings;
    const diff = U.hm2min(e.t) - U.hm2min(S.remindTime);
    if (Math.abs(diff) <= (+S.windowMin || 30)) return 'ontime';
    return diff > 0 ? 'late' : 'early';
  };
  App.medLabel = { ontime: '准时', early: '提前', late: '偏晚', missed: '漏服', none: '未记录' };
  App.medStats = function (days) {
    const t = U.today();
    const f = App.firstMedDate();
    if (!f) return null;
    let start = U.addDays(t, -(days - 1));
    if (start < f) start = f;
    const end = App.D.meds[t] ? t : U.addDays(t, -1);
    let total = 0, taken = 0, ontime = 0;
    for (let d = start; d <= end; d = U.addDays(d, 1)) {
      total++;
      const s = App.medStatus(d);
      if (s === 'ontime' || s === 'late' || s === 'early') { taken++; if (s === 'ontime') ontime++; }
    }
    const pct = (a) => (total ? Math.round((a / total) * 100) : 0);
    return { total, taken, ontime, takenPct: pct(taken), ontimePct: pct(ontime) };
  };
  App.streak = function () {
    const t = U.today();
    let d = App.D.meds[t] && !App.D.meds[t].missed ? t : U.addDays(t, -1);
    let c = 0;
    while (App.D.meds[d] && !App.D.meds[d].missed) { c++; d = U.addDays(d, -1); }
    return c;
  };

  /* ---------- 弹窗 / 提示 ---------- */
  App.toast = function (msg) {
    let t = U.$('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 2000);
  };

  App.modal = function ({ title, body, foot, wide, full, persistent, onMount }) {
    const root = U.$('#modal-root');
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = `
      <div class="modal ${wide ? 'wide' : ''} ${full ? 'full' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head"><h3>${title || ''}</h3><button class="icon-btn" data-close aria-label="关闭">${App.icon.x}</button></div>
        <div class="modal-body">${body || ''}</div>
        ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
      </div>`;
    root.appendChild(mask);
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => mask.classList.add('show'));
    const api = {
      el: mask.querySelector('.modal'),
      close() {
        Charts.hideTip();
        mask.classList.remove('show');
        document.removeEventListener('keydown', onKey);
        setTimeout(() => {
          mask.remove();
          if (!root.children.length) document.body.classList.remove('no-scroll');
        }, 180);
      },
    };
    function onKey(e) { if (e.key === 'Escape') api.close(); }
    document.addEventListener('keydown', onKey);
    mask.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) api.close();
      else if (e.target === mask && !persistent) api.close();
    });
    if (onMount) onMount(api.el, api);
    return api;
  };

  App.confirm = function (msg, okText, danger) {
    return new Promise((resolve) => {
      let done = false;
      const m = App.modal({
        title: '请确认',
        body: `<p class="confirm-text">${msg}</p>`,
        foot: `<button class="btn ghost" data-close>取消</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${okText || '确定'}</button>`,
        onMount(el) {
          el.querySelector('[data-ok]').onclick = () => { done = true; resolve(true); m.close(); };
        },
      });
      const oldClose = m.close;
      m.close = () => { if (!done) resolve(false); oldClose(); };
    });
  };

  /* ---------- 图表数据 ---------- */
  App.seriesOf = function (ind, visits) {
    const list = visits.filter((v) => v.values && v.values[ind.id] != null);
    return list.map((v, i) => {
      const val = v.values[ind.id];
      const ev = App.evaluate(ind, val, v);
      const r = App.refOf(ind, v);
      const prev = i > 0 ? list[i - 1].values[ind.id] : null;
      // 当时剂量：优先用这次检查记录里填写的“检查时药量”（同一天调药的新剂量不算）
      const dose = ind.cat !== 'thyroid' ? null
        : (v.med && (v.med.tablets != null || v.med.dose != null) ? { dose: v.med.dose != null ? App.fmtN(v.med.dose) : '', tablets: v.med.tablets } : App.doseOn(v.date));
      let delta = '';
      if (prev != null) {
        const d = val - prev;
        delta = d === 0 ? '与上次持平' : `较上次 ${d > 0 ? '▲ +' : '▼ '}${App.fmt(ind, d)}`;
      }
      const t = App.targetText(ind);
      const rai = ind.cat === 'thyroid' && App.lastRaiBefore ? App.lastRaiBefore(v.date) : null;
      const raiTxt = rai ? `碘131 治疗后 ${U.diffDays(rai.date, v.date)} 天` : '';
      const tip = `
        <div class="tip-date">${v.date}${v.hospital ? ' · ' + U.esc(v.hospital) : ''}</div>
        <div class="tip-val ${ev.level}">${App.fmt(ind, val)} <small>${U.esc(ind.unit)}</small> ${ev.arrow}</div>
        <div class="tip-row">参考 ${App.refText(r.low, r.high)}</div>
        ${t ? `<div class="tip-row target">目标 ${t}</div>` : ''}
        ${dose ? `<div class="tip-row">当时剂量 ${App.doseText(dose)}</div>` : ''}
        ${raiTxt ? `<div class="tip-row rai">${raiTxt}</div>` : ''}
        ${delta ? `<div class="tip-row muted">${delta}</div>` : ''}`;
      return { label: v.date, value: val, level: ev.level, tip, visit: v };
    });
  };

  App.filterRange = function (visits) {
    const r = App.ui.range;
    if (r === 'all') return visits;
    const years = r === '1y' ? 1 : r === '2y' ? 2 : 3;
    const from = U.addDays(U.today(), -Math.round(365.25 * years));
    return visits.filter((v) => v.date >= from);
  };

  /** 指标趋势卡片 HTML（图表稍后由 mountCharts 渲染） */
  App.chartCard = function (ind, series, opts) {
    opts = opts || {};
    const last = series[series.length - 1];
    const prev = series[series.length - 2];
    const ev = App.evaluate(ind, last.value, last.visit);
    const r = App.refOf(ind, last.visit);
    let delta = '';
    if (prev) {
      const d = last.value - prev.value;
      const cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
      delta = `<span class="delta ${cls}">${d > 0 ? '▲' : d < 0 ? '▼' : '–'} ${App.fmt(ind, Math.abs(d))}</span>`;
    }
    const t = App.targetText(ind);
    return `
      <div class="card chart-card ${ev.level === 'abnormal' ? 'is-abn' : ''}" data-ind="${ind.id}">
        <div class="cc-head">
          <div class="cc-title"><b>${U.esc(ind.abbr)}</b><span>${U.esc(ind.name)}</span></div>
          ${opts.noExpand ? '' : `<button class="icon-btn sm" data-expand="${ind.id}" title="放大查看">${App.icon.expand}</button>`}
        </div>
        <div class="cc-latest">
          <span class="cc-val ${ev.level}">${App.fmt(ind, last.value)}<i>${ev.arrow}</i></span>
          <span class="cc-unit">${U.esc(ind.unit)}</span>
          ${delta}
        </div>
        <div class="cc-meta">
          <span>参考 ${App.refText(r.low, r.high)}</span>
          ${t ? `<span class="tag blue">目标 ${t}</span>` : ''}
          <span>共 ${series.length} 次 · 最近 ${U.dot(last.label)}</span>
        </div>
        <div class="chart-box" data-chart="${ind.id}"></div>
        ${ind.cat === 'thyroid' ? App.eventLegend() : ''}
        ${ind.tip && !opts.noTip ? `<div class="cc-tip">${App.icon.info}<span>${U.esc(ind.tip)}</span></div>` : ''}
      </div>`;
  };

  App.mountChart = function (box, ind, series, type, height) {
    const r = App.refOf(ind, series.length ? series[series.length - 1].visit : null);
    Charts.render(box, {
      points: series,
      type: type || App.ui.chartType,
      low: r.low, high: r.high, tLow: ind.tLow, tHigh: ind.tHigh,
      unit: ind.unit, dec: ind.dec, height: height || 210,
      events: ind.cat === 'thyroid' && App.treatmentEvents ? App.treatmentEvents() : [],
    });
  };

  /** 图表下方的治疗事件说明 */
  App.eventLegend = function () {
    const ev = [];
    (App.surgeriesSorted ? App.surgeriesSorted() : []).forEach((s) => ev.push(`<span class="ev-key ev-surgery">手术</span>${U.dot(s.date)}`));
    (App.raiSorted ? App.raiSorted() : []).forEach((r, i) => ev.push(`<span class="ev-key ev-rai">碘131${App.D.rai.length > 1 ? ' 第' + (i + 1) + '次' : ''}</span>${U.dot(r.date)}${r.dose ? ' · ' + U.esc(r.dose) + ' mCi' : ''}`));
    App.doseChanges().forEach((c) => ev.push(`<span class="ev-key ev-dose">${c.up ? '加量' : '减量'}</span>${U.dot(c.date)} · ${U.esc(App.doseText(c.from))} → ${U.esc(App.doseText(c.to))}`));
    return ev.length ? `<div class="ev-legend">${ev.map((x) => `<span>${x}</span>`).join('')}</div>` : '';
  };

  App.expandChart = function (indId, visits) {
    const ind = App.ind(indId);
    const series = App.seriesOf(ind, visits);
    let type = App.ui.chartType;
    const rows = series.slice().reverse().map((p) => {
      const ev = App.evaluate(ind, p.value, p.visit);
      const r = App.refOf(ind, p.visit);
      return `<tr><td>${p.label}</td><td class="${ev.level}">${App.fmt(ind, p.value)} ${ev.arrow}</td><td>${App.refText(r.low, r.high)}</td><td>${U.esc(p.visit.hospital || '')}</td></tr>`;
    }).join('');
    App.modal({
      title: `${U.esc(ind.abbr)} · ${U.esc(ind.name)}`,
      wide: true,
      body: `
        <div class="seg sm" data-type>
          <button data-t="line" class="${type === 'line' ? 'on' : ''}">折线图</button>
          <button data-t="bar" class="${type === 'bar' ? 'on' : ''}">柱状图</button>
        </div>
        <div class="chart-box big" data-big></div>
        <div class="table-wrap"><table class="simple"><thead><tr><th>日期</th><th>结果 (${U.esc(ind.unit) || '-'})</th><th>参考区间</th><th>医院</th></tr></thead><tbody>${rows}</tbody></table></div>`,
      onMount(el) {
        const box = el.querySelector('[data-big]');
        const draw = () => App.mountChart(box, ind, series, type, Math.min(380, Math.max(260, window.innerHeight * 0.42)));
        requestAnimationFrame(draw);
        el.querySelector('[data-type]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          type = b.dataset.t;
          U.$$('button', e.currentTarget).forEach((x) => x.classList.toggle('on', x === b));
          draw();
        });
      },
    });
  };
})();
