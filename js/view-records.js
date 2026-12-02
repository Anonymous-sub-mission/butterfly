/* ============================================================
 * 页面：检查记录（列表 + 新增/编辑表单）
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  const TEXT_LABELS = {
    us_status: '彩超结论分类',
    us_bed: '甲状腺区（术区）所见',
    us_ln: '颈部淋巴结所见',
    us_conc: '超声提示 / 结论',
    bone_note: '骨密度结论',
    heart_note: '心电图 / 心脏彩超结论',
  };
  A.TEXT_LABELS = TEXT_LABELS;

  function hasCat(v, cat) {
    return A.indsOf(cat, true).some((i) => v.values && v.values[i.id] != null);
  }
  function hasUS(v) { const t = v.texts || {}; return !!(t.us_status || t.us_bed || t.us_ln || t.us_conc); }

  /** 统一大小的检查卡片：固定分区，内容过多时显示“+N”，完整内容点“查看详情” */
  function visitCard(v) {
    const MAX_ABN = 4;
    const cats = A.cats.map((c) => {
      const n = A.indsOf(c.id, true).filter((i) => v.values && v.values[i.id] != null).length;
      return n ? `<span class="chip">${c.name} ${n}</span>` : '';
    }).join('') + (hasUS(v) ? `<span class="chip">彩超</span>` : '');

    const abn = [];
    A.D.indicators.forEach((i) => {
      const val = v.values && v.values[i.id];
      if (val == null) return;
      const ev = A.evaluate(i, val, v);
      if (ev.level === 'abnormal') abn.push(`<span class="chip red">${U.esc(i.abbr)} ${A.fmt(i, val)}${ev.arrow}</span>`);
    });
    const t = v.texts || {};
    if (t.us_status && t.us_status !== Store.US_STATUS[0]) abn.push(`<span class="chip amber">彩超：${U.esc(t.us_status)}</span>`);
    const total = Object.keys(v.values || {}).length;
    const abnHTML = abn.length
      ? abn.slice(0, MAX_ABN).join('') + (abn.length > MAX_ABN ? `<span class="chip more">+${abn.length - MAX_ABN}</span>` : '')
      : `<span class="chip green">✓ ${total ? '均在范围内' : '无异常提示'}</span>`;
    const files = v.files || [];
    const meta = [v.hospital, v.note].filter(Boolean).map(U.esc).join(' · ');

    return `
      <article class="card visit vc" data-id="${v.id}">
        <div class="visit-head">
          <div class="visit-date"><b>${U.dot(v.date)}</b><span>${U.week(v.date)} · ${U.ago(v.date)}</span></div>
          <div class="visit-actions">
            <button class="icon-btn sm" data-edit="${v.id}" title="编辑">${ic.edit}</button>
            <button class="icon-btn sm" data-del="${v.id}" title="删除">${ic.trash}</button>
          </div>
        </div>
        <div class="vc-meta" title="${meta}">${meta || '<span class="muted">未填写医院 / 备注</span>'}</div>
        <div class="vc-row"><span class="vc-label">项目</span><div class="vc-chips">${cats || '<span class="muted sm">未填写数值</span>'}</div></div>
        <div class="vc-row"><span class="vc-label">关注</span><div class="vc-chips">${abnHTML}</div></div>
        <div class="vc-row"><span class="vc-label">药量</span><div class="vc-chips">${v.med && (v.med.tablets != null || v.med.dose)
          ? `<span class="chip">${U.esc(medText(v.med))}</span>${v.med.adjust ? `<span class="chip ${v.med.adjust.dose > (v.med.dose || 0) ? 'amber' : 'soft'}">调药 → ${A.fmtN(v.med.adjust.tablets)} 片</span>` : ''}`
          : '<span class="muted sm">未记录</span>'}</div></div>
        <div class="vc-row"><span class="vc-label">报告单</span><div class="vc-chips">${files.length
          ? `<button type="button" class="att" data-view-file="${files[0].id}" title="${U.esc(files[0].name)}">${Files.isPdf(files[0]) ? ic.file : ic.image}<span>${U.esc(files[0].name)}</span></button>${files.length > 1 ? `<span class="chip more">+${files.length - 1}</span>` : ''}`
          : '<span class="muted sm">无附件</span>'}</div></div>
        <div class="vc-foot">
          <span class="muted sm">共 ${total} 项${abn.length ? ` · <span class="red">${abn.length} 项需关注</span>` : ''}</span>
          <button class="btn sm" data-detail="${v.id}">查看详情</button>
        </div>
      </article>`;
  }

  /** 详情弹窗：全部数值 + 结论 + 附件 */
  function openDetail(v) {
    const m = A.modal({
      title: `${U.cn(v.date)} 检查详情`,
      wide: true,
      body: `
        ${v.hospital || v.note ? `<p class="muted">${[v.hospital, v.note].filter(Boolean).map(U.esc).join(' · ')}</p>` : ''}
        ${v.med && (v.med.tablets != null || v.med.note) ? `<h4>用药 / 药量</h4><div class="text-row"><span>检查时每日</span><p>${U.esc(medText(v.med) || '—')}${v.med.note ? `（${U.esc(v.med.note)}）` : ''}</p></div>${v.med.adjust ? `<div class="text-row"><span>复查后调药</span><p>${A.fmtN(v.med.adjust.tablets)} 片 · ${A.fmtN(v.med.adjust.dose)} ${U.esc(A.D.settings.doseUnit)}，${U.dot(v.med.adjust.from || v.date)} 起</p></div>` : ''}` : ''}
        ${v.files && v.files.length ? `<h4>报告单原件</h4>${A.attChips(v.files)}` : ''}
        <div class="visit-detail">${detailHTML(v)}</div>`,
      foot: `<button class="btn ghost" data-close>关闭</button><button class="btn primary" data-edit-in>${ic.edit}编辑</button>`,
      onMount(el, api) {
        el.querySelector('[data-edit-in]').onclick = () => { api.close(); setTimeout(() => openForm(v), 200); };
      },
    });
    return m;
  }

  function detailHTML(v) {
    let html = '';
    A.cats.forEach((c) => {
      const inds = A.indsOf(c.id, true).filter((i) => v.values && v.values[i.id] != null);
      if (!inds.length) return;
      html += `<h4>${c.full}</h4><div class="table-wrap"><table class="simple"><thead><tr><th>项目</th><th>结果</th><th>单位</th><th>参考区间</th></tr></thead><tbody>`;
      inds.forEach((i) => {
        const ev = A.evaluate(i, v.values[i.id], v);
        const r = A.refOf(i, v);
        html += `<tr><td>${U.esc(i.name)} <span class="muted">${U.esc(i.abbr)}</span></td><td class="${ev.level}"><b>${A.fmt(i, v.values[i.id])}</b> ${ev.arrow}</td><td>${U.esc(i.unit)}</td><td>${A.refText(r.low, r.high)}</td></tr>`;
      });
      html += '</tbody></table></div>';
    });
    const t = v.texts || {};
    const textRows = Object.keys(TEXT_LABELS).filter((k) => t[k]).map((k) => `<div class="text-row"><span>${TEXT_LABELS[k]}</span><p>${U.esc(t[k])}</p></div>`).join('');
    if (textRows) html += `<h4>影像 / 其他结论</h4>${textRows}`;
    return html || '<p class="muted">无数据</p>';
  }

  /* ---------- 药量 ---------- */
  /** 某日期正在服用的药量（来自剂量记录），换算成 片数/规格 */
  function medFromHistory(date) {
    const S = A.D.settings;
    const d = A.doseOn(date);
    const strength = (d && U.num(d.strength)) || U.num(S.tabletStrength) || 50;
    if (!d) return { tablets: '', strength };
    let tablets = d.tablets != null && d.tablets !== '' ? d.tablets : '';
    const dose = U.num(d.dose);
    if (tablets === '' && dose != null) {
      const t = dose / strength;
      if (Math.abs(t * 4 - Math.round(t * 4)) < 1e-6) tablets = +t.toFixed(2); // 能整除到 1/4 片才换算
    }
    return { tablets, strength };
  }
  function medText(m) {
    if (!m || m.tablets == null || m.tablets === '') return m && m.dose ? `${m.dose} ${A.D.settings.doseUnit}` : '';
    return `${A.fmtN(m.tablets)} 片${m.dose != null ? ` · ${A.fmtN(m.dose)} ${A.D.settings.doseUnit}` : ''}`;
  }
  A.medText = medText;

  /** 保存检查记录时，把药量同步进“剂量记录”（调药会出现在趋势图上） */
  function syncDoseHistory(rec) {
    const S = A.D.settings;
    S.doseHistory = (S.doseHistory || []).filter((d) => d.src !== rec.id);
    const m = rec.med;
    if (!m) return;
    const upsert = (e) => {
      const i = S.doseHistory.findIndex((d) => d.from === e.from);
      if (i >= 0) {
        if (S.doseHistory[i].src || U.num(S.doseHistory[i].dose) !== U.num(e.dose)) S.doseHistory[i] = e; // 同一天以检查记录为准
      } else S.doseHistory.push(e);
    };
    if (m.dose != null) {
      const cur = A.doseOn(rec.date);
      if (!cur || U.num(cur.dose) !== m.dose) {
        upsert({ from: rec.date, dose: A.fmtN(m.dose), tablets: m.tablets, strength: m.strength, note: '检查时记录', src: rec.id });
      }
    }
    if (m.adjust && m.adjust.dose != null) {
      upsert({ from: m.adjust.from || rec.date, dose: A.fmtN(m.adjust.dose), tablets: m.adjust.tablets, strength: m.adjust.strength, note: `复查后调药（${U.dot(rec.date)} 检查）`, src: rec.id });
    }
  }
  A.syncDoseHistory = syncDoseHistory;

  function medSectionHTML(v) {
    const S = A.D.settings;
    const pre = v.med && v.med.tablets != null ? v.med : medFromHistory(v.date);
    const strength = (v.med && v.med.strength) || pre.strength || S.tabletStrength || 50;
    const adj = (v.med && v.med.adjust) || null;
    return `
      <details class="fsec" open data-sec="med">
        <summary><span>用药 / 药量</span><span class="count" data-med-count></span></summary>
        <div class="med-box">
          <div class="med-row">
            <span class="med-label">检查时每日服用</span>
            <span class="med-inputs">
              <input name="med_tabs" inputmode="decimal" value="${U.esc(pre.tablets != null ? pre.tablets : '')}" placeholder="片数">
              <span>片 ×</span>
              <input name="med_str" inputmode="decimal" value="${U.esc(strength)}">
              <span>${U.esc(S.doseUnit)}/片</span>
              <b class="med-eq" data-eq1></b>
            </span>
          </div>
          <label class="med-check"><input type="checkbox" name="med_adj" ${adj ? 'checked' : ''}> 本次复查后医生<b>调药</b>了</label>
          <div class="med-row adj" data-adj ${adj ? '' : 'hidden'}>
            <span class="med-label">调整为每日</span>
            <span class="med-inputs">
              <input name="adj_tabs" inputmode="decimal" value="${U.esc(adj ? adj.tablets : '')}" placeholder="片数">
              <span>片</span>
              <b class="med-eq" data-eq2></b>
              <span class="med-from">从 <input type="date" name="adj_from" value="${U.esc((adj && adj.from) || v.date)}"> 开始</span>
            </span>
          </div>
          <label class="field">用药备注<input name="med_note" value="${U.esc((v.med && v.med.note) || '')}" placeholder="可选，如：一三五 1.5 片、二四六日 1 片"></label>
          <p class="hint">药量会自动记入「剂量记录」；调药后，甲功趋势图上会用橙色竖线标出“加量 / 减量”。</p>
        </div>
      </details>`;
  }

  /* ---------- 表单 ---------- */
  function prevValue(indId, beforeDate, excludeId) {
    const vs = A.visitsDesc();
    for (const v of vs) {
      if (v.id === excludeId) continue;
      if (v.date < beforeDate && v.values && v.values[indId] != null) return { v: v.values[indId], date: v.date };
    }
    return null;
  }

  function rowHTML(i, v) {
    const val = v.values[i.id];
    const r = A.refOf(i, v.values[i.id] != null ? v : null);
    const prev = prevValue(i.id, v.date, v.id);
    const neg = (i.low != null && i.low < 0) || i.cat === 'bone';
    return `
      <div class="ind-row" data-row="${i.id}">
        <label class="ind-name" for="f_${i.id}"><b>${U.esc(i.abbr)}</b><span>${U.esc(i.name)}</span></label>
        <div class="ind-input">
          <input id="f_${i.id}" name="${i.id}" ${neg ? 'type="number" step="any"' : 'type="text" inputmode="decimal"'} autocomplete="off" value="${val != null ? val : ''}" placeholder="${prev ? '上次 ' + A.fmt(i, prev.v) : ''}">
          <span class="unit">${U.esc(i.unit)}</span>
          <span class="flag"></span>
        </div>
        <div class="ind-ref">参考 ${A.refText(r.low, r.high)}${A.targetText(i) ? ` · <span class="blue">目标 ${A.targetText(i)}</span>` : ''}${prev ? ` · 上次 ${A.fmt(i, prev.v)}` : ''}</div>
      </div>`;
  }

  function textArea(key, v, ph) {
    return `<label class="field">${TEXT_LABELS[key]}<textarea name="${key}" rows="2" placeholder="${ph || ''}">${U.esc((v.texts || {})[key] || '')}</textarea></label>`;
  }

  function openForm(visit, prefill) {
    const last = A.visitsDesc()[0];
    const v = visit
      ? JSON.parse(JSON.stringify(visit))
      : { id: U.uid(), date: U.today(), hospital: last ? last.hospital : '', note: '', values: {}, refs: {}, texts: {} };
    if (prefill) { v.values = Object.assign({}, prefill.values); v.note = prefill.note || ''; if (prefill.hospital) v.hospital = prefill.hospital; }
    v.texts = v.texts || {};
    const hospitals = Array.from(new Set(A.D.visits.map((x) => x.hospital).filter(Boolean)));

    const sections = A.cats.map((c) => {
      const inds = A.indsOf(c.id).concat(A.indsOf(c.id, true).filter((i) => i.hidden && v.values[i.id] != null));
      const filled = inds.filter((i) => v.values[i.id] != null).length;
      const open = c.id === 'thyroid' || filled > 0;
      let extra = '';
      if (c.id === 'bone') extra = textArea('bone_note', v, '如：骨量减少 / 骨质疏松 / 正常');
      if (c.id === 'heart') extra = textArea('heart_note', v, '如：窦性心律，未见明显异常');
      return `
        <details class="fsec" ${open ? 'open' : ''} data-sec="${c.id}">
          <summary><span>${c.full}</span><span class="count" data-count>${filled ? `已填 ${filled} 项` : ''}</span></summary>
          <div class="ind-rows">${inds.map((i) => rowHTML(i, v)).join('')}</div>
          ${extra}
        </details>`;
    }).join('');

    const t = v.texts;
    const usOpen = hasUS(v);
    const usSec = `
      <details class="fsec" ${usOpen ? 'open' : ''} data-sec="us">
        <summary><span>颈部彩超</span><span class="count">${usOpen ? '已填写' : ''}</span></summary>
        <div class="field">${TEXT_LABELS.us_status}
          <div class="seg wrap" data-us-status>
            ${Store.US_STATUS.map((s) => `<button type="button" data-s="${U.esc(s)}" class="${t.us_status === s ? 'on' : ''}">${U.esc(s)}</button>`).join('')}
          </div>
        </div>
        ${textArea('us_bed', v, '如：甲状腺切除术后，双侧甲状腺区未见明显异常回声')}
        ${textArea('us_ln', v, '如：双侧颈部未见明显肿大淋巴结 / 左侧IV区见…大小约…')}
        ${textArea('us_conc', v, '报告单上的“超声提示”')}
      </details>`;

    const m = A.modal({
      title: visit ? '编辑检查记录' : '新增检查记录',
      wide: true,
      full: true,
      persistent: true,
      body: `
        <form class="visit-form" autocomplete="off" onsubmit="return false">
          <div class="scan-box">
            <div class="scan-top">
              <div class="scan-ic">${ic.scan}</div>
              <div class="scan-txt"><b>上传报告单，自动识别填写</b><span>拍照或选择图片 / PDF，可多选（如甲功、肝肾功分开的几张）。识别结果会标黄，请逐项与报告单核对后再保存。</span></div>
            </div>
            <div class="scan-btns">
              <label class="btn primary">${ic.scan}拍照 / 选择报告单<input type="file" accept="image/*,application/pdf" multiple hidden data-scan-input></label>
              <span class="muted sm">识别方式：${A.D.settings.ocrEngine === 'gemini' && A.D.settings.geminiKey ? 'Gemini AI' : '本地识别（不上传）'}（可在「设置」中更改）</span>
            </div>
            <div class="scan-progress" hidden><div class="pbar"><i></i></div><span></span></div>
            <div class="scan-result" hidden></div>
          </div>
          <div class="field">报告单原件 / 附件<div data-att></div></div>
          <div class="form-grid two">
            <label class="field">检查日期 *<input type="date" name="date" value="${v.date}" max="${U.today()}" required></label>
            <label class="field">医院 / 科室<input type="text" name="hospital" value="${U.esc(v.hospital || '')}" list="hospital-list" placeholder="如：XX医院 甲状腺外科"></label>
          </div>
          <datalist id="hospital-list">${hospitals.map((h) => `<option value="${U.esc(h)}">`).join('')}</datalist>
          <label class="field">备注<input type="text" name="note" value="${U.esc(v.note || '')}" placeholder="如：调药后第 6 周复查 / 医生建议…"></label>
          <p class="hint">只需填写本次做了的项目，空着的不会记录。数值异常会自动标红，参考区间可在「设置 → 指标管理」中按您的报告单修改。</p>
          ${medSectionHTML(v)}
          ${sections}
          ${usSec}
        </form>`,
      foot: `<span class="grow muted sm" data-total></span><button class="btn ghost" data-close>取消</button><button class="btn primary" data-save>${ic.check}保存</button>`,
      onMount(el, api) {
        const form = el.querySelector('form');
        let usStatus = t.us_status || '';

        const att = A.attachField(el.querySelector('[data-att]'), v.files || [], { label: '添加附件' });

        // —— 药量 ——
        const unit = A.D.settings.doseUnit;
        let medTouched = !!visit;
        function medCalc() {
          const tabs = U.num(form.med_tabs.value), str = U.num(form.med_str.value);
          const d1 = A.calcDose(tabs, str);
          el.querySelector('[data-eq1]').textContent = d1 != null ? `= ${A.fmtN(d1)} ${unit}` : '';
          const adjOn = form.med_adj.checked;
          el.querySelector('[data-adj]').hidden = !adjOn;
          const t2 = U.num(form.adj_tabs.value), d2 = A.calcDose(t2, str);
          el.querySelector('[data-eq2]').textContent = d2 != null ? `= ${A.fmtN(d2)} ${unit}${d1 != null && d2 !== d1 ? (d2 > d1 ? '（加量）' : '（减量）') : ''}` : '';
          el.querySelector('[data-med-count]').textContent = d1 != null ? `${A.fmtN(tabs)} 片${adjOn && d2 != null ? ` → ${A.fmtN(t2)} 片` : ''}` : '';
        }
        medCalc();
        el.querySelector('[data-sec="med"]').addEventListener('input', (e) => { if (e.target.name !== 'adj_from') medTouched = true; medCalc(); });
        el.querySelector('[data-sec="med"]').addEventListener('change', medCalc);
        form.date.addEventListener('change', () => {
          if (medTouched) return;
          const p = medFromHistory(form.date.value || U.today());
          form.med_tabs.value = p.tablets; form.med_str.value = p.strength;
          if (!form.med_adj.checked) form.adj_from.value = form.date.value;
          medCalc();
        });

        // —— 扫描识别 ——
        const scanIn = el.querySelector('[data-scan-input]');
        const prog = el.querySelector('.scan-progress');
        const resBox = el.querySelector('.scan-result');
        scanIn.addEventListener('change', () => {
          const files = Array.from(scanIn.files || []);
          scanIn.value = '';
          if (!files.length) return;
          att.add(files);
          runScan(files);
        });
        async function runScan(files) {
          prog.hidden = false; resBox.hidden = true;
          const bar = prog.querySelector('i'), txt = prog.querySelector('span');
          bar.style.width = '3%'; txt.textContent = '准备识别…';
          try {
            const r = await Ocr.recognize(files, A.D.indicators, (m) => {
              if (m.status) txt.textContent = m.status;
              if (m.progress != null) bar.style.width = Math.max(3, Math.round(m.progress * 100)) + '%';
            });
            applyScan(r);
          } catch (err) {
            console.error(err);
            resBox.hidden = false;
            resBox.className = 'scan-result err';
            resBox.innerHTML = `识别失败：${U.esc(err.message || err)}<br><span class="sm">首次使用本地识别需要联网下载识别组件；也可以直接手动填写。</span>`;
          } finally { prog.hidden = true; }
        }
        function applyScan(r) {
          const filled = [], same = [], conflicts = [];
          Object.keys(r.values).forEach((id) => {
            const inp = form.querySelector(`.ind-row input[name="${id}"]`);
            if (!inp) return;
            const ind = A.ind(id);
            const cur = U.num(inp.value);
            const row = inp.closest('.ind-row');
            if (inp.value.trim() === '') { inp.value = r.values[id]; filled.push(ind.abbr); }
            else if (cur === r.values[id]) same.push(ind.abbr);
            else { conflicts.push(`${U.esc(ind.abbr)}：已填 ${cur} / 识别 ${r.values[id]}`); return; }
            row.classList.add('ocr');
            refresh(inp);
            const d = row.closest('details'); if (d) d.open = true;
          });
          Object.keys(r.texts || {}).forEach((k) => {
            const f = form.querySelector(`[name=${k}]`);
            if (f && !f.value.trim()) {
              f.value = r.texts[k]; f.classList.add('ocr');
              const d = f.closest('details'); if (d) d.open = true;
            }
          });
          let dateMsg = '';
          if (r.date && r.date !== form.date.value) {
            if (!visit && form.date.value === U.today()) { form.date.value = r.date; form.date.dispatchEvent(new Event('change')); dateMsg = `检查日期已设为 <b>${r.date}</b>（来自报告单）`; }
            else dateMsg = `报告单上的日期为 ${r.date}，与当前填写不同，请确认`;
          }
          if (r.hospital && !form.hospital.value.trim()) form.hospital.value = r.hospital;
          counts();
          // 重点核对：超出参考范围的、与相关指标计算不一致的（常见于 OCR 把 4 认成 1）
          const val = (id) => { const i = form.querySelector(`.ind-row input[name="${id}"]`); return i ? U.num(i.value) : null; };
          const suspects = [];
          const check = (id, exp, how) => {
            const v0 = val(id);
            if (v0 == null || exp == null || !isFinite(exp) || !filled.includes(A.ind(id).abbr)) return;
            if (Math.abs(v0 - exp) > Math.max(0.06, Math.abs(exp) * 0.04)) suspects.push({ id, msg: `${A.ind(id).abbr} 识别为 ${v0}，但按 ${how} 应约为 ${+exp.toFixed(2)}` });
          };
          const g = (id) => val(id);
          if (g('TP') != null && g('GLB') != null) check('ALB', g('TP') - g('GLB'), '总蛋白 − 球蛋白');
          if (g('TBIL') != null && g('DBIL') != null) check('IBIL', g('TBIL') - g('DBIL'), '总胆红素 − 直接胆红素');
          if (g('AST') != null && g('ALT')) check('AST_ALT', g('AST') / g('ALT'), 'AST ÷ ALT');
          if (g('ALB') != null && g('GLB') && !suspects.some((x) => x.id === 'ALB')) check('AG', g('ALB') / g('GLB'), '白蛋白 ÷ 球蛋白');
          Object.keys(r.values).forEach((id) => {
            const row = form.querySelector(`.ind-row[data-row="${id}"]`);
            if (row && row.classList.contains('ocr') && row.classList.contains('abnormal') && !suspects.some((s) => s.id === id)) {
              suspects.push({ id, msg: `${A.ind(id).abbr} ${val(id)} 超出参考范围` });
            }
          });
          suspects.forEach((s) => { const row = form.querySelector(`.ind-row[data-row="${s.id}"]`); if (row) row.classList.add('suspect'); });
          resBox.hidden = false;
          const n = filled.length + same.length;
          resBox.className = 'scan-result ' + (n ? 'ok' : 'warn');
          resBox.innerHTML = (n
            ? `<b>✓ 识别完成（${U.esc(r.engine)}）：填入 ${filled.length} 项${same.length ? `，${same.length} 项与已填一致` : ''}</b><p>已用<span class="ocr-mark">黄色</span>标出，请与报告单逐项核对，有错直接修改。</p>`
            : `<b>没有识别到指标</b><p>请尽量正对报告单拍摄、保证清晰和光线均匀；也可以在「设置」中开启 AI 识别，或直接手动填写。</p>`)
            + (suspects.length ? `<div class="suspects"><b>⚠️ 请重点核对以下 ${suspects.length} 项：</b><ul>${suspects.map((s) => `<li>${U.esc(s.msg)}</li>`).join('')}</ul></div>` : '')
            + (dateMsg ? `<p>${dateMsg}</p>` : '')
            + (conflicts.length ? `<p class="red">以下项目已有数值，未覆盖：${conflicts.join('；')}</p>` : '')
            + (r.rawText ? `<details><summary>查看识别原文</summary><pre>${U.esc(r.rawText.slice(0, 6000))}</pre></details>` : '');
        }

        function refresh(input) {
          const ind = A.ind(input.name);
          const row = input.closest('.ind-row');
          const n = U.num(input.value);
          const flag = row.querySelector('.flag');
          row.classList.remove('abnormal', 'filled', 'invalid');
          flag.textContent = '';
          if (input.value.trim() === '') return;
          if (n == null) { row.classList.add('invalid'); flag.textContent = '?'; return; }
          row.classList.add('filled');
          const ev = A.evaluate(ind, n, visit);
          if (ev.level === 'abnormal') row.classList.add('abnormal');
          flag.textContent = ev.arrow;
        }
        function counts() {
          let total = 0;
          U.$$('details[data-sec]', form).forEach((d) => {
            const c = U.$$('.ind-row input', d).filter((x) => U.num(x.value) != null).length;
            total += c;
            const el2 = d.querySelector('[data-count]');
            if (el2) el2.textContent = c ? `已填 ${c} 项` : '';
          });
          el.querySelector('[data-total]').textContent = total ? `共填写 ${total} 项` : '';
        }
        U.$$('.ind-row input', form).forEach((inp) => refresh(inp));
        counts();
        form.addEventListener('input', (e) => {
          const row = e.target.closest('.ind-row');
          if (row) { row.classList.remove('ocr', 'suspect'); refresh(e.target); counts(); }
          else e.target.classList.remove('ocr');
        });
        // 回车跳到下一个输入框（手机输入更顺手）
        form.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
          e.preventDefault();
          const all = U.$$('input, textarea', form).filter((x) => x.offsetParent);
          const i = all.indexOf(e.target);
          if (all[i + 1]) all[i + 1].focus();
        });
        el.querySelector('[data-us-status]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          usStatus = usStatus === b.dataset.s ? '' : b.dataset.s;
          U.$$('[data-us-status] button', el).forEach((x) => x.classList.toggle('on', x.dataset.s === usStatus));
        });

        el.querySelector('[data-save]').onclick = async (ev) => {
          const date = form.date.value;
          if (!date) { A.toast('请填写检查日期'); form.date.focus(); return; }
          const values = {}, refs = {};
          let bad = null;
          U.$$('.ind-row input', form).forEach((inp) => {
            if (inp.value.trim() === '') return;
            const n = U.num(inp.value);
            if (n == null) { bad = bad || inp; return; }
            values[inp.name] = n;
            const ind = A.ind(inp.name);
            // 保存当时的参考区间快照（不同医院区间可能不同）
            const old = visit && visit.refs && visit.refs[inp.name];
            refs[inp.name] = old || [ind.low, ind.high];
          });
          if (bad) { A.toast('有数值格式不正确，请检查标“?”的项目'); bad.focus(); return; }
          const texts = { us_status: usStatus };
          ['us_bed', 'us_ln', 'us_conc', 'bone_note', 'heart_note'].forEach((k) => {
            const f = form.querySelector(`[name=${k}]`);
            if (f && f.value.trim()) texts[k] = f.value.trim();
          });
          if (!Object.keys(values).length && !Object.values(texts).some(Boolean) && !att.dirty && !(v.files || []).length && U.num(form.med_tabs.value) == null) {
            A.toast('还没有填写任何检查结果'); return;
          }
          const btn = ev.currentTarget;
          btn.disabled = true;
          let files;
          try { files = await att.commit(); } catch (err) { btn.disabled = false; A.toast('附件保存失败：' + (err.message || err)); return; }
          const rec = { id: v.id, date, hospital: form.hospital.value.trim(), note: form.note.value.trim(), values, refs, texts, files };
          // 药量
          const mTabs = U.num(form.med_tabs.value), mStr = U.num(form.med_str.value) || U.num(A.D.settings.tabletStrength) || 50;
          const mNote = form.med_note.value.trim();
          if (mTabs != null || mNote) {
            rec.med = { tablets: mTabs, strength: mStr, dose: A.calcDose(mTabs, mStr), note: mNote };
            const aTabs = U.num(form.adj_tabs.value);
            if (form.med_adj.checked && aTabs != null) rec.med.adjust = { tablets: aTabs, strength: mStr, dose: A.calcDose(aTabs, mStr), from: form.adj_from.value || date };
          }
          syncDoseHistory(rec);
          const idx = A.D.visits.findIndex((x) => x.id === v.id);
          if (idx >= 0) A.D.visits[idx] = rec; else A.D.visits.push(rec);
          A.save();
          api._force = true;
          api.close();
          A.toast(visit ? '已更新' : '已保存检查记录');
          A.render();
        };

        // 关闭前确认
        const close0 = api.close;
        api.close = () => {
          const dirty = att.dirty || U.$$('input[name], textarea', form).some((x) => x.value !== x.defaultValue);
          if (dirty && !api._force) {
            A.confirm('有未保存的内容，确定关闭吗？', '不保存，关闭', true).then((ok) => { if (ok) { api._force = true; close0(); } });
          } else close0();
        };
      },
    });
    return m;
  }
  A.openVisitForm = openForm;

  A.views.records = function (v) {
    const vs = A.visitsDesc();
    v.innerHTML = `
      <div class="page-head">
        <div><h2>检查记录</h2><p class="muted">共 ${vs.length} 次检查${vs.length ? ` · 最近一次 ${U.dot(vs[0].date)}` : ''}</p></div>
        <button class="btn primary" data-new>${ic.plus}新增检查</button>
      </div>
      ${vs.length ? `<div class="visit-list uniform">${vs.map(visitCard).join('')}</div>` : `
        <div class="card empty">
          ${ic.clip}
          <h3>还没有检查记录</h3>
          <p>每次复查（甲功、颈部彩超、肝肾功、骨密度、心脏等）后，在这里填写结果，就能自动生成趋势图。</p>
          <div class="empty-actions">
            <button class="btn primary" data-new>${ic.plus}新增检查</button>
          </div>
          <p class="hint">在新增检查里可以直接拍照 / 上传报告单，自动识别填写。</p>
        </div>`}`;

    v.addEventListener('click', (e) => {
      if (e.target.closest('[data-new]')) return openForm();
      const dt = e.target.closest('[data-detail]');
      if (dt) return openDetail(A.D.visits.find((x) => x.id === dt.dataset.detail));
      const ed = e.target.closest('[data-edit]');
      if (ed) return openForm(A.D.visits.find((x) => x.id === ed.dataset.edit));
      const del = e.target.closest('[data-del]');
      if (del) {
        const rec = A.D.visits.find((x) => x.id === del.dataset.del);
        A.confirm(`确定删除 ${U.cn(rec.date)} 的检查记录吗？删除后无法恢复。`, '删除', true).then((ok) => {
          if (!ok) return;
          A.D.visits = A.D.visits.filter((x) => x.id !== rec.id);
          A.D.settings.doseHistory = (A.D.settings.doseHistory || []).filter((d) => d.src !== rec.id);
          A.deleteFiles(rec.files);
          A.save(); A.toast('已删除'); A.render();
        });
      }
    });
  };
})();
