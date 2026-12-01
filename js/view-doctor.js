/* ============================================================
 * 页面：医生查看（就诊时给医生看的一页式总览，可打印 / 存 PDF）
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  function since(date) {
    const n = U.diffDays(date, U.today());
    if (n < 0) return '';
    const y = Math.floor(n / 365.25), m = Math.floor((n - y * 365.25) / 30.44);
    return `术后 ${y ? y + ' 年 ' : ''}${m} 个月`;
  }

  function historyTable(cat, visits) {
    const inds = A.indsOf(cat, true).filter((i) => visits.some((v) => v.values && v.values[i.id] != null));
    if (!inds.length) return '';
    const cols = visits.filter((v) => inds.some((i) => v.values[i.id] != null));
    const head = cols.map((v, k) => `<th class="${k === cols.length - 1 ? 'latest' : ''}">${U.dot(v.date)}</th>`).join('');
    const rows = inds.map((i) => {
      const tds = cols.map((v, k) => {
        const val = v.values[i.id];
        if (val == null) return `<td class="${k === cols.length - 1 ? 'latest' : ''}">–</td>`;
        const ev = A.evaluate(i, val, v);
        return `<td class="${ev.level} ${k === cols.length - 1 ? 'latest' : ''}">${A.fmt(i, val)}${ev.arrow ? `<i>${ev.arrow}</i>` : ''}</td>`;
      }).join('');
      const t = A.targetText(i);
      return `<tr><th class="sticky"><b>${U.esc(i.abbr)}</b><span>${U.esc(i.unit)}</span></th><td class="ref">${A.refText(i.low, i.high)}${t ? `<br><span class="blue">目标 ${t}</span>` : ''}</td>${tds}</tr>`;
    }).join('');
    return `
      <section class="card doc-sec">
        <div class="card-head"><h3>${A.cat(cat).full}</h3><span class="muted sm">${cols.length} 次</span></div>
        <div class="table-wrap hscroll"><table class="hist">
          <thead><tr><th class="sticky">项目</th><th class="ref">参考区间</th>${head}</tr></thead>
          <tbody>${rows}</tbody></table></div>
      </section>`;
  }

  function treatmentHTML(surg, rai) {
    const items = [];
    surg.forEach((s) => items.push({ date: s.date, html: `
      <span class="ev-key ev-surgery">手术</span>
      <div class="tx-body"><b>${U.esc(s.name || '手术')}</b>${s.hospital ? `<span class="muted sm"> · ${U.esc(s.hospital)}</span>` : ''}
        ${s.pathology ? `<p><span class="muted">病理：</span>${U.esc(s.pathology)}</p>` : ''}
        ${s.note ? `<p class="muted sm">${U.esc(s.note)}</p>` : ''}${A.attChips(s.files)}</div>` }));
    rai.forEach((r, i) => {
      const pre = [['TSH', r.preTSH], ['TG', r.preTG], ['TGAb', r.preTGAb]].filter((x) => x[1]).map((x) => `${x[0]} ${U.esc(x[1])}`).join(' · ');
      items.push({ date: r.date, html: `
      <span class="ev-key ev-rai">碘131 第${i + 1}次</span>
      <div class="tx-body"><b>${U.esc(r.dose || '–')} mCi</b>${r.prep ? `<span class="muted sm"> · ${U.esc(r.prep)}</span>` : ''}${r.hospital ? `<span class="muted sm"> · ${U.esc(r.hospital)}</span>` : ''}
        ${pre ? `<p><span class="muted">服碘前：</span>${pre}</p>` : ''}
        ${r.scan ? `<p><span class="muted">全身显像：</span>${U.esc(r.scan)}</p>` : ''}
        ${r.note ? `<p class="muted sm">${U.esc(r.note)}</p>` : ''}${A.attChips(r.files)}</div>` });
    });
    (A.D.docs || []).forEach((d) => items.push({ date: d.date, html: `
      <span class="ev-key ev-doc">${U.esc(d.kind || '资料')}</span>
      <div class="tx-body"><b>${U.esc(d.title || '')}</b>${d.note ? `<p class="muted sm">${U.esc(d.note)}</p>` : ''}${A.attChips(d.files)}</div>` }));
    if (!items.length) return '';
    items.sort((a, b) => (a.date < b.date ? -1 : 1));
    return `
      <section class="card doc-sec">
        <div class="card-head"><h3>治疗经过与病历资料</h3><a class="link-more sm" href="#/archive">管理 →</a></div>
        <div class="tx-list">${items.map((it) => `<div class="tx-row"><span class="tx-date">${U.dot(it.date)}</span>${it.html}</div>`).join('')}</div>
      </section>`;
  }

  A.views.doctor = function (v) {
    const S = A.D.settings;
    const visits = A.visitsAsc();
    const last = visits[visits.length - 1];
    const dose = A.doseOn(U.today());
    const s30 = A.medStats(30), s90 = A.medStats(90);
    const doses = A.doseList();
    const surg = A.surgeriesSorted();
    const rai = A.raiSorted();
    const raiTotal = rai.reduce((s, r) => s + (U.num(r.dose) || 0), 0);
    const sDate = S.surgeryDate || (surg[0] || {}).date || '';

    const keyIds = ['TSH', 'FT4', 'FT3', 'TG', 'TGAb'];
    const keyCharts = keyIds.map((id) => A.ind(id)).filter(Boolean).map((i) => [i, A.seriesOf(i, visits)]).filter(([, s]) => s.length);

    const info = (k, val) => `<div class="kv"><span>${k}</span><b>${val}</b></div>`;

    v.innerHTML = `
      <div class="page-head">
        <div><h2>就诊总览</h2><p class="muted">复查时打开此页给医生查看：用药、服药依从性、甲功趋势与历次检查结果一目了然。</p></div>
        <button class="btn" data-print>${ic.print}打印 / 存为 PDF</button>
      </div>

      <section class="card doc-profile">
        <div class="doc-title">
          <div class="logo-sm">${ic.butterfly}</div>
          <div><h3>${U.esc(S.patientName || '患者')} 的甲状腺随访记录</h3><p>${U.esc(S.diagnosis || '')}</p></div>
          <span class="muted sm print-date">生成于 ${U.dot(U.today())}</span>
        </div>
        <div class="kv-grid">
          ${info('手术日期', sDate ? `${U.dot(sDate)}<small>${since(sDate)}${surg.length > 1 ? ` · 共 ${surg.length} 次手术` : ''}</small>` : '未填写')}
          ${info('碘131 治疗', rai.length ? `${rai.length} 次<small>累计 ${+raiTotal.toFixed(1)} mCi · 最近 ${U.dot(rai[rai.length - 1].date)}</small>` : '无记录')}
          ${info('当前用药', `${U.esc(S.medName)}<small>${A.doseText(dose)} · 每日 ${U.esc(S.remindTime)}</small>`)}
          ${info('近30天服药', s30 ? `${s30.takenPct}%<small>准时 ${s30.ontimePct}% · ${s30.taken}/${s30.total} 天</small>` : '暂无记录')}
          ${info('近90天服药', s90 ? `${s90.takenPct}%<small>准时 ${s90.ontimePct}% · ${s90.taken}/${s90.total} 天</small>` : '暂无记录')}
          ${info('最近检查', last ? `${U.dot(last.date)}<small>${U.ago(last.date)}${last.hospital ? ' · ' + U.esc(last.hospital) : ''}</small>` : '暂无')}
          ${info('检查次数', `${visits.length} 次${visits.length ? `<small>自 ${U.dot(visits[0].date)} 起</small>` : ''}`)}
        </div>
      </section>

      ${treatmentHTML(surg, rai)}

      ${doses.length ? `
      <section class="card doc-sec">
        <div class="card-head"><h3>剂量调整记录</h3></div>
        <div class="table-wrap"><table class="simple">
          <thead><tr><th>开始日期</th><th>剂量</th><th>说明</th></tr></thead>
          <tbody>${doses.slice().reverse().map((d) => `<tr><td>${U.dot(d.from)}</td><td><b>${U.esc(d.dose)} ${U.esc(S.doseUnit)}</b></td><td>${U.esc(d.note || '')}</td></tr>`).join('')}</tbody>
        </table></div>
      </section>` : ''}

      ${keyCharts.length ? `
      <section class="doc-sec">
        <h3 class="sec-title">甲功关键指标趋势</h3>
        <div class="chart-grid">${keyCharts.map(([i, s]) => A.chartCard(i, s, { noTip: false })).join('')}</div>
      </section>` : `<div class="card empty sm"><p>还没有甲功检查数据。</p></div>`}

      <h3 class="sec-title">历次检查结果</h3>
      <p class="muted sm">从左到右按时间排列，最右列为最近一次。<span class="abnormal-txt">红色</span>为超出参考区间（或不在目标范围）。</p>
      ${A.cats.map((c) => historyTable(c.id, visits)).join('') || '<div class="card empty sm"><p>暂无数据</p></div>'}

      <section class="doc-sec">
        <h3 class="sec-title">颈部彩超</h3>
        ${A.usTimeline(visits)}
      </section>
      ${A.notesList(visits, 'bone_note', '骨密度结论')}
      ${A.notesList(visits, 'heart_note', '心电图 / 心脏彩超结论')}
      <p class="muted sm disclaimer">本页面数据由患者本人记录，仅供参考，请以医院正式报告为准。</p>`;

    keyCharts.forEach(([i, s]) => A.mountChart(v.querySelector(`[data-chart="${i.id}"]`), i, s, 'line', 200));
    U.$$('.hscroll', v).forEach((w) => { w.scrollLeft = w.scrollWidth; });
    v.querySelector('[data-print]').onclick = () => window.print();
    v.addEventListener('click', (e) => {
      const b = e.target.closest('[data-expand]');
      if (b) A.expandChart(b.dataset.expand, visits);
    });
  };
})();
