/* ============================================================
 * 附件组件：上传、列表、预览（PDF / 图片）
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U;

  A.icon.file = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>';
  A.icon.image = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>';
  A.icon.clip2 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  A.icon.scan = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>';
  A.icon.atom = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/></svg>';
  A.icon.folder = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  A.icon.cloud = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>';
  A.icon.scalpel = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 9 15l-3 0 0-3L18 0"/><path d="M3 21c3 0 6-3 6-6"/></svg>';

  function fileIcon(meta) { return Files.isPdf(meta) ? A.icon.file : A.icon.image; }

  /** 附件小标签（点击预览） */
  A.attChips = function (files) {
    if (!files || !files.length) return '';
    return `<div class="att-chips">${files.map((f) => `<button type="button" class="att" data-view-file="${f.id}" title="${U.esc(f.name)}">${fileIcon(f)}<span>${U.esc(f.name)}</span></button>`).join('')}</div>`;
  };

  /** 全局：点击带 data-view-file 的元素即可预览 */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-view-file]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    A.viewFile(b.dataset.viewFile);
  }, true);

  /** 预览：id（已存储）或 {file: File}（未保存） */
  A.viewFile = async function (idOrObj) {
    let blob, name, type;
    if (typeof idOrObj === 'string') {
      let rec = await Files.get(idOrObj).catch(() => null);
      if (!rec && window.Sync && Sync.enabled) {
        const meta = findMeta(idOrObj);
        if (meta) {
          A.toast('正在从云端下载附件…');
          rec = await Sync.fetchFile(idOrObj, meta).catch(() => null);
        }
      }
      if (!rec) { A.toast('文件不存在或已被删除'); return; }
      blob = rec.blob; name = rec.name; type = rec.type;
    } else { blob = idOrObj.file; name = blob.name; type = blob.type; }
    const url = URL.createObjectURL(blob);
    const pdf = Files.isPdf({ type, name });
    const m = A.modal({
      title: U.esc(name),
      wide: true,
      body: pdf
        ? `<div class="viewer pdf" data-pdf><p class="muted sm pdf-loading">正在加载 PDF…</p></div>`
        : `<div class="viewer img"><img src="${url}" alt="${U.esc(name)}"></div>`,
      onMount(el) { if (pdf) renderPdf(el.querySelector('[data-pdf]'), blob, url, name); },
      foot: `<span class="grow muted sm">${Files.sizeText(blob.size)}</span>
        <a class="btn" href="${url}" target="_blank" rel="noopener">${A.icon.expand}新窗口打开</a>
        <a class="btn primary" href="${url}" download="${U.esc(name)}">${A.icon.down}下载</a>`,
    });
    const close0 = m.close;
    m.close = () => { close0(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  };

  /** 用 pdf.js 逐页渲染（各浏览器 / 手机显示一致），失败时退回浏览器自带查看器 */
  async function renderPdf(box, blob, url, name) {
    try {
      const lib = await Ocr.pdfLib();
      const pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      box.innerHTML = `<p class="muted sm pdf-pages">共 ${pdf.numPages} 页</p>`;
      const maxPages = Math.min(pdf.numPages, 50);
      for (let p = 1; p <= maxPages; p++) {
        if (!box.isConnected) return;
        const page = await pdf.getPage(p);
        const w = Math.max(300, box.clientWidth - 16);
        const base = page.getViewport({ scale: 1 });
        const scale = (w / base.width) * Math.min(2, window.devicePixelRatio || 1);
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        c.className = 'pdf-page';
        box.appendChild(c);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      }
      if (pdf.numPages > maxPages) box.insertAdjacentHTML('beforeend', `<p class="muted sm">仅显示前 ${maxPages} 页，完整内容请点“新窗口打开”。</p>`);
    } catch (e) {
      console.warn('pdf.js 渲染失败，改用浏览器查看器', e);
      box.innerHTML = `<iframe src="${url}" title="${U.esc(name)}"></iframe><p class="hint">如果显示不完整，请点下方“新窗口打开”。</p>`;
    }
  }

  function findMeta(id) {
    let m = null;
    ['visits', 'surgeries', 'rai', 'docs'].forEach((c) => (A.D[c] || []).forEach((r) => (r.files || []).forEach((f) => { if (f.id === id) m = f; })));
    return m;
  }

  A.deleteFiles = function (files) {
    return Promise.all((files || []).map((f) => Files.del(f.id).catch(() => {})));
  };

  /**
   * 附件上传字段
   * mount(container, existing) -> { add(files), pending, commit(): Promise<metas> , discard() }
   */
  A.attachField = function (container, existing, opts) {
    opts = opts || {};
    const st = { keep: (existing || []).slice(), removed: [], pending: [] };
    const accept = opts.accept || 'application/pdf,image/*';
    container.innerHTML = `
      <div class="att-field">
        <div class="att-list"></div>
        <label class="btn sm att-add">${A.icon.clip2}${opts.label || '添加 PDF / 图片'}<input type="file" accept="${accept}" multiple hidden></label>
      </div>`;
    const list = container.querySelector('.att-list');
    function draw() {
      const items = st.keep.map((f) => ({ k: 'keep', id: f.id, name: f.name, size: f.size, meta: f }))
        .concat(st.pending.map((f, i) => ({ k: 'new', i, name: f.name, size: f.size, meta: { type: f.type, name: f.name } })));
      list.innerHTML = items.length ? items.map((it) => `
        <div class="att-item">
          <button type="button" class="att-open" ${it.k === 'keep' ? `data-view-file="${it.id}"` : `data-view-new="${it.i}"`}>${fileIcon(it.meta)}<span class="nm">${U.esc(it.name)}</span><span class="sz">${Files.sizeText(it.size)}${it.k === 'new' ? ' · 待保存' : ''}</span></button>
          <button type="button" class="icon-btn sm" data-rm="${it.k}:${it.k === 'keep' ? it.id : it.i}" title="移除">${A.icon.x}</button>
        </div>`).join('') : '<p class="muted sm att-empty">暂无附件</p>';
    }
    draw();
    container.querySelector('input[type=file]').addEventListener('change', (e) => {
      api.add(Array.from(e.target.files || []));
      e.target.value = '';
    });
    container.addEventListener('click', (e) => {
      const nv = e.target.closest('[data-view-new]');
      if (nv) { A.viewFile({ file: st.pending[+nv.dataset.viewNew] }); return; }
      const rm = e.target.closest('[data-rm]');
      if (rm) {
        const [k, v] = rm.dataset.rm.split(':');
        if (k === 'keep') { const f = st.keep.find((x) => x.id === v); st.keep = st.keep.filter((x) => x.id !== v); if (f) st.removed.push(f); }
        else st.pending.splice(+v, 1);
        draw();
        if (opts.onChange) opts.onChange();
      }
    });
    const api = {
      add(files) {
        files.forEach((f) => {
          if (f.size > 30 * 1024 * 1024) { A.toast(`${f.name} 超过 30MB，未添加`); return; }
          st.pending.push(f);
        });
        draw();
        if (opts.onChange) opts.onChange();
      },
      get dirty() { return st.pending.length > 0 || st.removed.length > 0; },
      async commit() {
        const saved = [];
        for (const f of st.pending) saved.push(await Files.put(f));
        await A.deleteFiles(st.removed);
        if (saved.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        st.keep = st.keep.concat(saved); st.pending = []; st.removed = [];
        return st.keep.slice();
      },
    };
    return api;
  };

  /* ---------- 治疗事件（用于趋势图标记） ---------- */
  A.treatmentEvents = function () {
    const ev = [];
    (A.D.surgeries || []).forEach((s) => s.date && ev.push({ date: s.date, label: '手术', cls: 'ev-surgery', title: `手术 ${s.date}${s.name ? ' · ' + s.name : ''}` }));
    (A.D.rai || []).forEach((r) => r.date && ev.push({ date: r.date, label: '碘131', cls: 'ev-rai', title: `碘131 ${r.date}${r.dose ? ' · ' + r.dose + ' mCi' : ''}` }));
    A.doseChanges().forEach((c) => ev.push({ date: c.date, label: c.up ? '加量' : '减量', cls: 'ev-dose', title: `调药 ${c.date}：${A.doseText(c.from)} → ${A.doseText(c.to)}` }));
    return ev.sort((a, b) => (a.date < b.date ? -1 : 1));
  };
  A.raiSorted = () => (A.D.rai || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  A.surgeriesSorted = () => (A.D.surgeries || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  /** 某日期之前最近一次碘131 */
  A.lastRaiBefore = function (date) {
    let r = null;
    A.raiSorted().forEach((x) => { if (x.date <= date) r = x; });
    return r;
  };
})();
