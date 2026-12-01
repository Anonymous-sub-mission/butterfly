/* ============================================================
 * 页面：病历档案（手术记录 / 碘131 治疗 / 其他资料，可上传 PDF / 图片）
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  const TYPES = {
    surgeries: {
      title: '手术记录', icon: 'scalpel', add: '添加手术记录',
      desc: '记录手术日期、术式、病理结果，并上传手术记录 / 病理报告 / 出院小结 PDF。',
      fields: [
        { k: 'date', label: '手术日期', type: 'date', req: true },
        { k: 'name', label: '手术名称', req: true, ph: '如：甲状腺全切 + 中央区淋巴结清扫 + 右颈侧区淋巴结清扫' },
        { k: 'hospital', label: '医院 / 科室' },
        { k: 'surgeon', label: '主刀医生' },
        { k: 'pathology', label: '病理结果', type: 'textarea', ph: '如：甲状腺乳头状癌，右叶，最大径 1.2cm；中央区淋巴结 3/8 转移…' },
        { k: 'note', label: '备注', type: 'textarea', ph: '如：术后声音、血钙情况等' },
      ],
    },
    rai: {
      title: '碘131 治疗', icon: 'atom', add: '添加服碘记录',
      desc: '服碘日期会在甲功趋势图上以紫色竖线标出，方便医生对照 TG、TSH 的变化。',
      fields: [
        { k: 'date', label: '服碘日期', type: 'date', req: true },
        { k: 'dose', label: '剂量（mCi）', req: true, num: true, ph: '如 100' },
        { k: 'hospital', label: '医院 / 科室' },
        { k: 'prep', label: '准备方式', type: 'select', options: ['', '停服优甲乐', '注射 rhTSH（重组人 TSH）', '其他'] },
        { k: 'preTSH', label: '服碘前 TSH（mIU/L）', num: true, half: true },
        { k: 'preTG', label: '服碘前 TG（ng/mL）', num: true, half: true },
        { k: 'preTGAb', label: '服碘前 TGAb（IU/mL）', num: true, half: true },
        { k: 'scan', label: '服碘后全身显像结果', type: 'textarea', ph: '如：甲状腺床区少许残留，未见远处转移灶' },
        { k: 'note', label: '备注', type: 'textarea', ph: '如：隔离天数、低碘饮食情况、不适反应等' },
      ],
    },
    docs: {
      title: '其他资料', icon: 'folder', add: '添加资料',
      desc: '病理报告、出院小结、CT / 核医学报告、基因检测等，都可以存在这里随时查看。',
      fields: [
        { k: 'date', label: '日期', type: 'date', req: true },
        { k: 'title', label: '标题', req: true, ph: '如：术后病理报告' },
        { k: 'kind', label: '类型', type: 'select', options: ['病理报告', '出院小结', '影像报告', '核医学报告', '基因检测', '其他'] },
        { k: 'note', label: '备注', type: 'textarea' },
      ],
    },
  };
  A.ARCHIVE_TYPES = TYPES;
  const SCAN_HINT = {
    surgeries: '上传手术记录 / 出院小结 / 病理报告，自动识别手术日期、术式、主刀医生、病理结果',
    rai: '上传核医学出院记录 / 治疗单，自动识别服碘日期、剂量、准备方式、服碘前 TSH/TG、全身显像结果',
    docs: '上传报告，自动识别日期、标题、类型和诊断结论',
  };

  function sorted(type) { return (A.D[type] || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)); }

  function raiIndex(r) { return A.raiSorted().findIndex((x) => x.id === r.id) + 1; }

  function cardHTML(type, r) {
    const T = TYPES[type];
    let head = '', body = '';
    if (type === 'surgeries') {
      head = `<div class="ar-title"><b>${U.esc(r.name || '手术')}</b></div>`;
      body = row('医院', r.hospital) + row('主刀医生', r.surgeon) + row('病理结果', r.pathology) + row('备注', r.note);
    } else if (type === 'rai') {
      head = `<div class="ar-title"><span class="chip purple">第 ${raiIndex(r)} 次</span><b class="rai-dose">${U.esc(r.dose || '–')}<small> mCi</small></b></div>`;
      const pre = [['TSH', r.preTSH, 'mIU/L'], ['TG', r.preTG, 'ng/mL'], ['TGAb', r.preTGAb, 'IU/mL']].filter((x) => x[1] !== '' && x[1] != null)
        .map((x) => `${x[0]} <b>${U.esc(x[1])}</b> <small>${x[2]}</small>`).join('　');
      body = row('医院', r.hospital) + row('准备方式', r.prep) + (pre ? `<div class="text-row"><span>服碘前</span><p>${pre}</p></div>` : '') + row('全身显像', r.scan) + row('备注', r.note);
    } else {
      head = `<div class="ar-title">${r.kind ? `<span class="chip">${U.esc(r.kind)}</span>` : ''}<b>${U.esc(r.title || '资料')}</b></div>`;
      body = row('备注', r.note);
    }
    return `
      <article class="card ar-card ar-${type}">
        <div class="visit-head">
          <div class="visit-date"><b>${U.dot(r.date)}</b><span>${U.ago(r.date)}</span></div>
          <div class="visit-actions">
            <button class="icon-btn sm" data-ar-edit="${type}:${r.id}" title="编辑">${ic.edit}</button>
            <button class="icon-btn sm" data-ar-del="${type}:${r.id}" title="删除">${ic.trash}</button>
          </div>
        </div>
        ${head}
        ${body}
        ${r.files && r.files.length ? A.attChips(r.files) : `<p class="muted sm">未上传附件</p>`}
      </article>`;
    function row(k, v) { return v ? `<div class="text-row"><span>${k}</span><p>${U.esc(v)}</p></div>` : ''; }
    void T;
  }
  A.archiveCard = cardHTML;

  function openForm(type, rec, autoScan) {
    const T = TYPES[type];
    const r = rec ? JSON.parse(JSON.stringify(rec)) : { id: U.uid(), date: U.today(), files: [] };
    const fieldHTML = (f) => {
      const val = r[f.k] != null ? r[f.k] : '';
      if (f.type === 'textarea') return `<label class="field">${f.label}<textarea name="${f.k}" rows="3" placeholder="${f.ph || ''}">${U.esc(val)}</textarea></label>`;
      if (f.type === 'select') return `<label class="field ${f.half ? 'half' : ''}">${f.label}<select name="${f.k}">${f.options.map((o) => `<option value="${U.esc(o)}" ${o === val ? 'selected' : ''}>${o || '（未选择）'}</option>`).join('')}</select></label>`;
      return `<label class="field ${f.half ? 'half' : ''}">${f.label}${f.req ? ' *' : ''}<input name="${f.k}" type="${f.type || 'text'}" ${f.num ? 'inputmode="decimal"' : ''} ${f.type === 'date' ? `max="${U.today()}"` : ''} value="${U.esc(val)}" placeholder="${f.ph || ''}"></label>`;
    };
    const halves = T.fields.filter((f) => f.half);
    const m = A.modal({
      title: (rec ? '编辑' : '添加') + T.title,
      wide: true,
      persistent: true,
      body: `<form class="ar-form" onsubmit="return false" autocomplete="off">
        <div class="scan-box">
          <div class="scan-top">
            <div class="scan-ic">${ic.scan}</div>
            <div class="scan-txt"><b>扫描识别，自动填写</b><span>${SCAN_HINT[type]}。可多选图片 / PDF，识别结果标黄，请核对后保存。</span></div>
          </div>
          <div class="scan-btns">
            <label class="btn primary">${ic.scan}拍照 / 选择文件<input type="file" accept="image/*,application/pdf" multiple hidden data-scan-input></label>
            <span class="muted sm">识别方式：${A.D.settings.ocrEngine === 'gemini' && A.D.settings.geminiKey ? 'Gemini AI' : '本地识别（不上传）'}</span>
          </div>
          <div class="scan-progress" hidden><div class="pbar"><i></i></div><span></span></div>
          <div class="scan-result" hidden></div>
        </div>
        ${T.fields.filter((f) => !f.half).slice(0, 4).map(fieldHTML).join('')}
        ${halves.length ? `<div class="form-grid three">${halves.map(fieldHTML).join('')}</div>` : ''}
        ${T.fields.filter((f) => !f.half).slice(4).map(fieldHTML).join('')}
        <div class="field">附件（PDF / 图片，可多选）<div data-att></div></div>
      </form>`,
      foot: `<button class="btn ghost" data-close>取消</button><button class="btn primary" data-save>${ic.check}保存</button>`,
      onMount(el, api) {
        const form = el.querySelector('form');
        const att = A.attachField(el.querySelector('[data-att]'), r.files || [], { label: '上传 PDF / 图片' });
        const snap = () => U.$$('[name]', form).map((x) => x.value).join('\u0001');
        const init = snap();
        const initVals = {};
        T.fields.forEach((f) => { initVals[f.k] = form.elements[f.k].value; });

        // —— 扫描识别 ——
        const scanIn = el.querySelector('[data-scan-input]');
        const prog = el.querySelector('.scan-progress');
        const resBox = el.querySelector('.scan-result');
        scanIn.addEventListener('change', async () => {
          const files = Array.from(scanIn.files || []);
          scanIn.value = '';
          if (!files.length) return;
          att.add(files);
          prog.hidden = false; resBox.hidden = true;
          const bar = prog.querySelector('i'), txt = prog.querySelector('span');
          bar.style.width = '3%'; txt.textContent = '准备识别…';
          try {
            const r2 = await Ocr.recognizeDoc(files, type, (m) => {
              if (m.status) txt.textContent = m.status;
              if (m.progress != null) bar.style.width = Math.max(3, Math.round(m.progress * 100)) + '%';
            });
            applyScan(r2);
          } catch (err) {
            console.error(err);
            resBox.hidden = false; resBox.className = 'scan-result err';
            resBox.innerHTML = `识别失败：${U.esc(err.message || err)}<br><span class="sm">可以直接手动填写；附件已添加，保存后可随时查看。</span>`;
          } finally { prog.hidden = true; }
        });
        if (autoScan) scanIn.click();

        function applyScan(r2) {
          const filled = [], skipped = [];
          T.fields.forEach((f) => {
            const v = r2.fields[f.k];
            if (v == null || v === '') return;
            const inp = form.elements[f.k];
            const label = f.label.replace(/（.*）/, '');
            if (f.type === 'select') {
              const opt = Array.from(inp.options).find((o) => o.value && (o.value === v || o.value.includes(v) || v.includes(o.value.replace(/（.*）/, '').trim())));
              if (!opt) return;
              if (inp.value === initVals[f.k] && inp.value !== opt.value) { inp.value = opt.value; inp.classList.add('ocr'); filled.push(label); }
              return;
            }
            if (f.type === 'date') {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > U.today()) return;
              if (inp.value === initVals[f.k] && (!rec || !inp.value)) { inp.value = v; inp.classList.add('ocr'); filled.push(label); }
              else if (inp.value !== v) skipped.push(`${label}：识别为 ${v}`);
              return;
            }
            if (!inp.value.trim()) { inp.value = v; inp.classList.add('ocr'); filled.push(label); }
            else if (inp.value.trim() !== v) skipped.push(`${label}：识别为 ${U.esc(v).slice(0, 40)}`);
          });
          resBox.hidden = false;
          resBox.className = 'scan-result ' + (filled.length ? 'ok' : 'warn');
          resBox.innerHTML = (filled.length
            ? `<b>✓ 识别完成（${U.esc(r2.engine)}）：填入 ${filled.length} 项</b><p>${filled.map(U.esc).join('、')}。已用<span class="ocr-mark">黄色</span>标出，请与原件核对，有错直接修改。</p>`
            : `<b>没有识别到可填写的信息</b><p>请确认文件清晰、端正；也可以在「设置」中开启 AI 识别，或手动填写。附件已添加。</p>`)
            + (skipped.length ? `<p class="muted">以下项目已有内容，未覆盖：${skipped.join('；')}</p>` : '')
            + (r2.rawText ? `<details><summary>查看识别原文</summary><pre>${U.esc(r2.rawText.slice(0, 6000))}</pre></details>` : '');
        }
        form.addEventListener('input', (e) => e.target.classList.remove('ocr'));
        form.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') e.target.classList.remove('ocr'); });
        el.querySelector('[data-save]').onclick = async (ev) => {
          const out = { id: r.id };
          for (const f of T.fields) {
            const v = (form.elements[f.k].value || '').trim();
            if (f.req && !v) { A.toast(`请填写「${f.label.replace(/（.*）/, '')}」`); form.elements[f.k].focus(); return; }
            if (f.num && v && U.num(v) == null) { A.toast(`「${f.label}」请填写数字`); form.elements[f.k].focus(); return; }
            out[f.k] = v;
          }
          const btn = ev.currentTarget; btn.disabled = true;
          try { out.files = await att.commit(); } catch (err) { btn.disabled = false; A.toast('附件保存失败：' + (err.message || err)); return; }
          const list = A.D[type];
          const i = list.findIndex((x) => x.id === r.id);
          if (i >= 0) list[i] = out; else list.push(out);
          if (type === 'surgeries' && !A.D.settings.surgeryDate) A.D.settings.surgeryDate = A.surgeriesSorted()[0].date;
          A.save();
          api._force = true; api.close();
          A.toast('已保存'); A.render();
        };
        const close0 = api.close;
        api.close = () => {
          const dirty = att.dirty || snap() !== init;
          if (dirty && !api._force) A.confirm('有未保存的内容，确定关闭吗？', '不保存，关闭', true).then((ok) => { if (ok) { api._force = true; close0(); } });
          else close0();
        };
      },
    });
    return m;
  }
  A.openArchiveForm = openForm;

  A.views.archive = function (v) {
    const rai = A.raiSorted();
    const total = rai.reduce((s, r) => s + (U.num(r.dose) || 0), 0);
    const surg = A.surgeriesSorted();
    v.innerHTML = `
      <div class="page-head">
        <div><h2>病历档案</h2><p class="muted">手术、碘131 治疗和各类报告集中保存，复查时随时调出来给医生看。</p></div>
      </div>
      <div class="ar-summary">
        <div class="stat"><b>${surg.length}<small>次</small></b><span>手术${surg.length ? ' · ' + U.dot(surg[surg.length - 1].date) : ''}</span></div>
        <div class="stat purple"><b>${rai.length}<small>次</small></b><span>碘131${rai.length ? ` · 累计${+total.toFixed(1)}mCi` : ''}</span></div>
        <div class="stat"><b>${A.D.docs.length}<small>份</small></b><span>其他资料</span></div>
      </div>
      ${Object.keys(TYPES).map((type) => {
        const T = TYPES[type];
        const list = sorted(type);
        return `
        <section class="ar-sec">
          <div class="ar-sec-head">
            <div><h3>${ic[T.icon]}${T.title}</h3><p class="muted sm">${T.desc}</p></div>
            <div class="ar-btns">
              <button class="btn sm" data-ar-scan="${type}">${ic.scan}扫描识别</button>
              <button class="btn primary sm" data-ar-add="${type}">${ic.plus}${T.add}</button>
            </div>
          </div>
          ${list.length ? `<div class="visit-list">${list.map((r) => cardHTML(type, r)).join('')}</div>` : `<div class="card empty sm"><p>还没有${T.title}。</p></div>`}
        </section>`;
      }).join('')}
      <p class="muted sm about">文件保存在本机浏览器中；导出备份时会一并打包。</p>`;

    v.addEventListener('click', (e) => {
      const add = e.target.closest('[data-ar-add]');
      if (add) return openForm(add.dataset.arAdd);
      const sc = e.target.closest('[data-ar-scan]');
      if (sc) return openForm(sc.dataset.arScan, null, true);
      const ed = e.target.closest('[data-ar-edit]');
      if (ed) { const [t, id] = ed.dataset.arEdit.split(':'); return openForm(t, A.D[t].find((x) => x.id === id)); }
      const del = e.target.closest('[data-ar-del]');
      if (del) {
        const [t, id] = del.dataset.arDel.split(':');
        const rec = A.D[t].find((x) => x.id === id);
        A.confirm(`确定删除 ${U.cn(rec.date)} 的${TYPES[t].title}吗？${rec.files && rec.files.length ? `附带的 ${rec.files.length} 个文件也会删除。` : ''}`, '删除', true).then((ok) => {
          if (!ok) return;
          A.D[t] = A.D[t].filter((x) => x.id !== id);
          A.deleteFiles(rec.files);
          A.save(); A.toast('已删除'); A.render();
        });
      }
    });
  };
})();
