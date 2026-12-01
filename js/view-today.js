/* ============================================================
 * 页面：每日服药
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  function greeting() {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 13) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  }

  function hero() {
    const S = A.D.settings, t = U.today(), e = A.D.meds[t];
    const dose = A.doseOn(t);
    const dateLine = `${U.cn(t)} · ${U.week(t)}`;
    const nowMin = U.hm2min(U.nowHM());
    const rMin = U.hm2min(S.remindTime);
    const win = +S.windowMin || 30;

    if (e && !e.missed) {
      const st = A.medStatus(t);
      return `
      <div class="card hero done">
        <div class="hero-top"><span>${greeting()}${S.patientName ? '，' + U.esc(S.patientName) : ''}</span><span>${dateLine}</span></div>
        <div class="hero-main">
          <div class="big-check">${ic.check}</div>
          <div>
            <div class="hero-title">今日已服药</div>
            <div class="hero-sub">${U.esc(e.t)} 服用 · <span class="badge st-${st}">${A.medLabel[st]}</span>${e.dose ? ` · ${U.esc(e.dose)} ${U.esc(S.doseUnit)}` : ''}</div>
            ${e.note ? `<div class="hero-note">${U.esc(e.note)}</div>` : ''}
          </div>
        </div>
        <div class="hero-actions">
          <button class="btn ghost light" data-act="edit-today">${ic.edit}修改</button>
          <button class="btn ghost light" data-act="undo-today">撤销</button>
        </div>
      </div>`;
    }

    let msg, state;
    if (e && e.missed) { state = 'missed'; msg = '今天已标记为漏服，如已补服可点击下方按钮更正'; }
    else if (nowMin < rMin - win) {
      state = 'wait';
      const left = rMin - nowMin;
      msg = `距离 <b>${S.remindTime}</b> 服药还有 <b>${Math.floor(left / 60) ? Math.floor(left / 60) + ' 小时 ' : ''}${left % 60} 分钟</b>`;
    } else if (nowMin <= rMin + win) { state = 'now'; msg = `现在是服药时间（${S.remindTime}），服药后点一下记录`; }
    else { state = 'late'; msg = `已过 ${S.remindTime}，还没有记录今天的服药`; }

    return `
      <div class="card hero ${state}">
        <div class="hero-top"><span>${greeting()}${S.patientName ? '，' + U.esc(S.patientName) : ''}</span><span>${dateLine}</span></div>
        <div class="hero-med">${ic.pill}<div><b>${U.esc(S.medName)}</b><span>${dose ? '当前剂量 ' + A.doseText(dose) : '尚未设置剂量，可在「设置」中添加'}</span></div></div>
        <div class="hero-msg">${msg}</div>
        <button class="btn take" data-act="take">${ic.check}我已服药</button>
        <div class="hero-links">
          <button class="link" data-act="take-other">选择其他时间补记</button>
          ${e && e.missed ? '' : '<button class="link" data-act="mark-missed">标记今日漏服</button>'}
        </div>
      </div>`;
  }

  function stats() {
    const s30 = A.medStats(30), s90 = A.medStats(90);
    const dose = A.doseOn(U.today());
    const box = (v, l, cls) => `<div class="stat ${cls || ''}"><b>${v}</b><span>${l}</span></div>`;
    return `
      <div class="stats">
        ${box(A.streak() + '<small>天</small>', '连续服药')}
        ${box(s30 ? s30.takenPct + '<small>%</small>' : '—', '近30天服药率')}
        ${box(s30 ? s30.ontimePct + '<small>%</small>' : '—', '近30天准时率')}
        ${box(s90 ? s90.takenPct + '<small>%</small>' : '—', '近90天服药率')}
      </div>`;
  }

  function calendar() {
    const ym = A.ui.calMonth || U.today().slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startW = (first.getDay() + 6) % 7; // 周一开始
    const days = new Date(y, m, 0).getDate();
    const t = U.today();
    let cells = '';
    for (let i = 0; i < startW; i++) cells += '<span class="cal-cell empty"></span>';
    let taken = 0, ontime = 0, counted = 0;
    for (let d = 1; d <= days; d++) {
      const ds = `${y}-${U.pad2(m)}-${U.pad2(d)}`;
      const st = A.medStatus(ds);
      const future = ds > t;
      if (st) { counted++; if (st !== 'missed' && st !== 'none') { taken++; if (st === 'ontime') ontime++; } }
      const e = A.D.meds[ds];
      const title = st ? `${ds} ${A.medLabel[st]}${e && e.t ? ' ' + e.t : ''}` : ds;
      cells += `<button class="cal-cell st-${st || 'blank'} ${ds === t ? 'today' : ''}" ${future ? 'disabled' : ''} data-day="${ds}" title="${title}">
        <span class="n">${d}</span>${e && e.t ? `<span class="t">${e.t}</span>` : st === 'missed' ? '<span class="t">漏服</span>' : ''}</button>`;
    }
    const isCur = ym === t.slice(0, 7);
    return `
      <div class="card cal-card">
        <div class="card-head">
          <h3>${ic.cal}服药日历</h3>
          <div class="cal-nav">
            <button class="icon-btn sm" data-cal="-1" aria-label="上个月">${ic.left}</button>
            <span>${y}年${m}月</span>
            <button class="icon-btn sm" data-cal="1" ${isCur ? 'disabled' : ''} aria-label="下个月">${ic.right}</button>
          </div>
        </div>
        <div class="cal-sum">本月已服 <b>${taken}</b> 天 · 准时 <b>${ontime}</b> 天${counted - taken > 0 ? ` · 漏服/未记录 <b class="red">${counted - taken}</b> 天` : ''}</div>
        <div class="cal-grid">
          ${['一', '二', '三', '四', '五', '六', '日'].map((w) => `<span class="cal-w">${w}</span>`).join('')}
          ${cells}
        </div>
        <div class="legend">
          <span><i class="st-ontime"></i>准时</span><span><i class="st-late"></i>提前/偏晚</span>
          <span><i class="st-missed"></i>漏服</span><span><i class="st-none"></i>未记录</span>
        </div>
        <p class="hint">点击日期可补记或修改当天的服药情况。</p>
      </div>`;
  }

  function nextVisitCard() {
    const S = A.D.settings, t = U.today();
    const last = A.visitsDesc()[0];
    let main;
    if (S.nextVisit) {
      const n = U.diffDays(t, S.nextVisit);
      main = n > 0 ? `<div class="nv-num">${n}<small>天后</small></div>`
        : n === 0 ? `<div class="nv-num red">今天</div>` : `<div class="nv-num red">已过 ${-n}<small>天</small></div>`;
      main += `<div class="nv-date">${U.cn(S.nextVisit)} · ${U.week(S.nextVisit)}</div>`;
    } else main = '<div class="nv-empty">还没有设置下次复查日期</div>';
    return `
      <div class="card nv-card">
        <div class="card-head"><h3>${ic.clock}下次复查</h3></div>
        ${main}
        <label class="inline-field">设置日期 <input type="date" data-nextvisit value="${S.nextVisit || ''}"></label>
        <div class="nv-last">${last ? `上次检查：${U.dot(last.date)}（${U.ago(last.date)}）` : '暂无检查记录'}</div>
      </div>`;
  }

  function latestThyroid() {
    const vs = A.visitsDesc();
    const inds = A.indsOf('thyroid');
    const v = vs.find((x) => inds.some((i) => x.values && x.values[i.id] != null));
    if (!v) {
      return `<div class="card"><div class="card-head"><h3>${ic.wave}最近甲功</h3></div>
        <p class="muted">还没有检查记录。</p><a class="btn primary sm" href="#/records">去添加检查</a></div>`;
    }
    const rows = inds.filter((i) => v.values[i.id] != null).map((i) => {
      const ev = A.evaluate(i, v.values[i.id], v);
      return `<div class="lt-row"><span class="lt-name">${U.esc(i.abbr)}</span><span class="lt-val ${ev.level}">${A.fmt(i, v.values[i.id])} ${ev.arrow}</span><span class="lt-unit">${U.esc(i.unit)}</span></div>`;
    }).join('');
    return `<div class="card">
      <div class="card-head"><h3>${ic.wave}最近甲功</h3><span class="muted sm">${U.dot(v.date)}</span></div>
      <div class="lt">${rows}</div>
      <a class="link-more" href="#/trends">查看趋势图 →</a></div>`;
  }

  function backupHint() {
    const S = A.D.settings;
    const hasData = A.D.visits.length || Object.keys(A.D.meds).length > 7;
    if (!hasData) return '';
    const last = S.lastBackup;
    if (last && U.diffDays(last, U.today()) < 30) return '';
    return `<div class="card notice">${ic.info}<div><b>建议备份数据</b><p>数据只保存在当前浏览器中，${last ? '距上次备份已超过 30 天' : '还没有备份过'}。可在「设置 → 数据备份」导出。</p></div><a class="btn sm" href="#/settings">去备份</a></div>`;
  }

  function tips() {
    return `<div class="card tips">
      <div class="card-head"><h3>${ic.info}服药小贴士</h3></div>
      <ul>
        <li>每天固定时间、早晨空腹服用，服药后约 30–60 分钟再吃早餐。</li>
        <li>与钙片、铁剂、豆制品等间隔开（通常约 4 小时）。</li>
        <li>不要自行增减剂量，调药请遵医嘱；漏服后如何补服请咨询医生。</li>
      </ul></div>`;
  }

  /* ---------- 补记 / 修改弹窗 ---------- */
  function openDay(date) {
    const S = A.D.settings;
    const e = A.D.meds[date] || {};
    const dose = e.dose || (A.doseOn(date) || {}).dose || '';
    const missed = !!e.missed;
    const m = A.modal({
      title: `${U.cn(date)} ${U.week(date)}`,
      body: `
        <div class="seg block" data-kind>
          <button data-k="taken" class="${!missed ? 'on' : ''}">${ic.check}已服药</button>
          <button data-k="missed" class="${missed ? 'on' : ''}">漏服</button>
        </div>
        <div class="form-grid two" data-taken-fields ${missed ? 'hidden' : ''}>
          <label class="field">服药时间<input type="time" name="t" value="${e.t || (date === U.today() ? U.nowHM() : S.remindTime)}"></label>
          <label class="field">剂量（${U.esc(S.doseUnit)}）<input type="text" inputmode="decimal" name="dose" value="${U.esc(dose)}" placeholder="如 100"></label>
        </div>
        <label class="field">备注<input type="text" name="note" value="${U.esc(e.note || '')}" placeholder="可选，如：出差 / 胃不舒服"></label>`,
      foot: `${A.D.meds[date] ? `<button class="btn ghost danger-text" data-del>${ic.trash}删除记录</button>` : ''}<span class="grow"></span>
        <button class="btn ghost" data-close>取消</button><button class="btn primary" data-save>保存</button>`,
      onMount(el, api) {
        let kind = missed ? 'missed' : 'taken';
        el.querySelector('[data-kind]').addEventListener('click', (ev) => {
          const b = ev.target.closest('button'); if (!b) return;
          kind = b.dataset.k;
          U.$$('[data-kind] button', el).forEach((x) => x.classList.toggle('on', x === b));
          el.querySelector('[data-taken-fields]').hidden = kind === 'missed';
        });
        el.querySelector('[data-save]').onclick = () => {
          const note = el.querySelector('[name=note]').value.trim();
          if (kind === 'missed') A.D.meds[date] = { missed: true, note };
          else {
            const t = el.querySelector('[name=t]').value || S.remindTime;
            A.D.meds[date] = { t, dose: el.querySelector('[name=dose]').value.trim(), note };
          }
          A.save(); api.close(); A.toast('已保存'); A.render();
        };
        const del = el.querySelector('[data-del]');
        if (del) del.onclick = () => { delete A.D.meds[date]; A.save(); api.close(); A.toast('已删除'); A.render(); };
      },
    });
    return m;
  }
  A.openMedDay = openDay;

  A.views.today = function (v) {
    v.innerHTML = `
      <div class="today-grid">
        <div class="col-main">
          ${hero()}
          ${stats()}
          ${calendar()}
        </div>
        <div class="col-side">
          ${backupHint()}
          ${nextVisitCard()}
          ${latestThyroid()}
          ${tips()}
        </div>
      </div>`;

    v.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act],[data-cal],[data-day]');
      if (!b) return;
      const t = U.today();
      if (b.dataset.act === 'take') {
        A.D.meds[t] = { t: U.nowHM(), dose: (A.doseOn(t) || {}).dose || '', note: '' };
        A.save(); A.toast('已记录，今天也很棒 ✓'); A.render();
      } else if (b.dataset.act === 'take-other' || b.dataset.act === 'edit-today') openDay(t);
      else if (b.dataset.act === 'mark-missed') { A.D.meds[t] = { missed: true, note: '' }; A.save(); A.render(); }
      else if (b.dataset.act === 'undo-today') {
        A.confirm('确定撤销今天的服药记录吗？', '撤销').then((ok) => { if (ok) { delete A.D.meds[t]; A.save(); A.render(); } });
      } else if (b.dataset.cal) {
        const [y, m] = (A.ui.calMonth || t.slice(0, 7)).split('-').map(Number);
        const d = new Date(y, m - 1 + (+b.dataset.cal), 1);
        A.ui.calMonth = `${d.getFullYear()}-${U.pad2(d.getMonth() + 1)}`;
        A.render();
      } else if (b.dataset.day) openDay(b.dataset.day);
    });
    const nv = v.querySelector('[data-nextvisit]');
    nv.addEventListener('change', () => { A.D.settings.nextVisit = nv.value; A.save(); A.toast('已保存复查日期'); A.render(); });
  };
})();
