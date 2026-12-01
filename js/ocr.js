/* ============================================================
 * 报告单识别
 *  - 文字版 PDF：直接提取文字（最准确）
 *  - 图片 / 扫描版 PDF：本地 OCR（Tesseract.js，中文+英文，不上传任何数据）
 *  - 可选：Gemini AI 识别（需在设置中填写 API Key，准确率更高，会把文件发送给 Google）
 * 识别结果只会“填入表单”，必须由本人核对后保存。
 * ============================================================ */
(function () {
  'use strict';

  const TESS_VER = '5.1.1';
  const PDF_VER = '3.11.174';
  const isHttp = /^https?:$/.test(location.protocol);
  const abs = (p) => new URL(p, location.href).href;

  // 本地 vendor 优先（需通过 http(s) 访问）；否则使用 CDN
  const SOURCES = {
    tesseract: [
      isHttp && { js: abs('vendor/tesseract/tesseract.min.js'), worker: abs('vendor/tesseract/worker.min.js'), core: abs('vendor/tesseract-core/'), lang: abs('vendor/lang') },
      { js: `https://cdn.jsdelivr.net/npm/tesseract.js@${TESS_VER}/dist/tesseract.min.js`, worker: `https://cdn.jsdelivr.net/npm/tesseract.js@${TESS_VER}/dist/worker.min.js`, core: `https://cdn.jsdelivr.net/npm/tesseract.js-core@${TESS_VER}`, lang: null },
      { js: `https://registry.npmmirror.com/tesseract.js/${TESS_VER}/files/dist/tesseract.min.js`, worker: `https://registry.npmmirror.com/tesseract.js/${TESS_VER}/files/dist/worker.min.js`, core: `https://registry.npmmirror.com/tesseract.js-core/${TESS_VER}/files`, lang: null },
    ].filter(Boolean),
    pdf: [
      isHttp && { js: abs('vendor/pdfjs/pdf.min.js'), worker: abs('vendor/pdfjs/pdf.worker.min.js') },
      { js: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_VER}/build/pdf.min.js`, worker: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_VER}/build/pdf.worker.min.js` },
      { js: `https://registry.npmmirror.com/pdfjs-dist/${PDF_VER}/files/build/pdf.min.js`, worker: `https://registry.npmmirror.com/pdfjs-dist/${PDF_VER}/files/build/pdf.worker.min.js` },
    ].filter(Boolean),
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => { s.remove(); reject(new Error('加载失败 ' + src)); };
      document.head.appendChild(s);
    });
  }
  async function loadFirst(list, globalName) {
    for (const src of list) {
      if (window[globalName]) return src;
      try { await loadScript(src.js); if (window[globalName]) return src; } catch (e) { /* 试下一个 */ }
    }
    throw new Error('识别组件加载失败，请检查网络后重试');
  }

  /* ---------- PDF ---------- */
  let pdfSrc = null;
  async function pdfLib() {
    if (!pdfSrc) {
      pdfSrc = await loadFirst(SOURCES.pdf, 'pdfjsLib');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = pdfSrc.worker;
    }
    return window.pdfjsLib;
  }

  /** 按行还原 PDF 文本 */
  async function pdfText(pdf) {
    const out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const rows = [];
      tc.items.forEach((it) => {
        if (!it.str || !it.str.trim()) return;
        const y = it.transform[5], x = it.transform[4];
        let row = rows.find((r) => Math.abs(r.y - y) < Math.max(3, (it.height || 10) * 0.45));
        if (!row) { row = { y, items: [] }; rows.push(row); }
        row.items.push({ x, s: it.str });
      });
      rows.sort((a, b) => b.y - a.y);
      rows.forEach((r) => out.push(r.items.sort((a, b) => a.x - b.x).map((i) => i.s).join(' ')));
    }
    return out.join('\n');
  }
  async function pdfToCanvases(pdf, maxPages) {
    const list = [];
    for (let p = 1; p <= Math.min(pdf.numPages, maxPages || 6); p++) {
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale: 2.2 });
      const c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      list.push(c);
    }
    return list;
  }

  /* ---------- 本地 OCR ---------- */
  let workerP = null;
  let progressCb = null;
  function getWorker() {
    if (workerP) return workerP;
    workerP = (async () => {
      const src = await loadFirst(SOURCES.tesseract, 'Tesseract');
      const opts = {
        workerPath: src.worker,
        corePath: src.core,
        logger: (m) => { if (progressCb) progressCb(m); },
      };
      if (src.lang) { opts.langPath = src.lang; opts.gzip = false; } // 本地字库为未压缩文件，避免服务器自动 gzip 造成的问题
      const w = await window.Tesseract.createWorker(['chi_sim', 'eng'], 1, opts);
      await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      return w;
    })();
    workerP.catch(() => { workerP = null; });
    return workerP;
  }

  /** 预处理：灰度 + 小图放大，提升识别率 */
  function prepImage(src) {
    return new Promise((resolve, reject) => {
      const draw = (img, w, h) => {
        const s = Math.max(1, Math.min(2.5, 2000 / Math.max(w, h)));
        const c = document.createElement('canvas');
        c.width = Math.round(w * s); c.height = Math.round(h * s);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.filter = 'grayscale(1) contrast(1.25)';
        g.drawImage(img, 0, 0, c.width, c.height);
        resolve(c);
      };
      if (src instanceof HTMLCanvasElement) { draw(src, src.width, src.height); return; }
      const url = URL.createObjectURL(src);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); draw(img, img.naturalWidth, img.naturalHeight); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片无法读取（如为 HEIC 格式，请先转为 JPG）')); };
      img.src = url;
    });
  }

  async function ocrImage(src, onP) {
    const w = await getWorker();
    const canvas = await prepImage(src);
    progressCb = onP;
    const { data } = await w.recognize(canvas);
    progressCb = null;
    return data.text || '';
  }

  /* ---------- 文本解析 ---------- */
  const ALIASES = {
    TSH: ['TSH', 'sTSH', 'hTSH', 'uTSH', '促甲状腺激素', '促甲状腺素', '超敏促甲状腺激素'],
    FT3: ['FT3', 'F-T3', '游离三碘甲状腺原氨酸', '游离T3', '游离三碘甲腺原氨酸'],
    FT4: ['FT4', 'F-T4', '游离甲状腺素', '游离T4'],
    TG: ['TG', 'Tg', 'hTG', '甲状腺球蛋白'],
    TGAb: ['TGAb', 'TG-Ab', 'TgAb', 'A-TG', 'ATG', 'anti-TG', 'Anti-TG', '抗甲状腺球蛋白抗体'],
    ALT: ['ALT', 'GPT', '丙氨酸氨基转移酶', '谷丙转氨酶'],
    AST: ['AST', 'GOT', '天门冬氨酸氨基转移酶', '天冬氨酸氨基转移酶', '谷草转氨酶'],
    AST_ALT: ['AST/ALT', '谷草/谷丙'],
    TP: ['TP', '总蛋白'],
    ALB: ['ALB', '白蛋白'],
    GLB: ['GLB', 'GLO', '球蛋白'],
    AG: ['ALB/GLB', 'A/G', '白球比', '白蛋白/球蛋白'],
    GGT: ['GGT', 'γ-GT', 'r-GT', 'Y-GT', 'γ-谷氨酰基转移酶', '谷氨酰基转移酶', '谷氨酰转肽酶', '谷氨酰转移酶'],
    TBIL: ['TBIL', 'T-BIL', 'TBiL', '总胆红素'],
    DBIL: ['DBIL', 'D-BIL', 'DBiL', '直接胆红素', '结合胆红素'],
    IBIL: ['IBIL', 'I-BIL', 'IBiL', '间接胆红素', '非结合胆红素'],
    ALP: ['ALP', 'AKP', '碱性磷酸酶'],
    UREA: ['UREA', 'Urea', 'BUN', '尿素氮', '尿素'],
    CREA: ['CREA', 'Crea', 'CRE', 'SCr', '肌酐'],
    UA: ['UA', 'URIC', '尿酸'],
    CYSC: ['Cys-C', 'CysC', 'CYSC', 'Cys C', '胱抑素C', '胱抑素'],
    EGFR_CR: ['eGFR cr', 'eGFR-cr', 'eGFRcr', 'eGFR(cr)'],
    EGFR_CRCYS: ['eGFR cr-cysc', 'eGFR cr-cys', 'eGFRcr-cys', 'eGFR cr-cysC'],
    CA: ['Ca', '血钙', '总钙'],
    PTH: ['PTH', 'iPTH', '甲状旁腺激素', '甲状旁腺素'],
    HR: ['心率'],
    SBP: ['收缩压'],
    DBP: ['舒张压'],
    WEIGHT: ['体重'],
  };
  const CJK = '[\\u3400-\\u9fff]';
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function normLine(l) {
    return l
      .replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[：]/g, ':').replace(/[／]/g, '/')
      .replace(/[，]/g, ',').replace(/[。．]/g, '.').replace(/[－—–]/g, '-').replace(/[\u00a0\u3000]/g, ' ')
      .replace(new RegExp(`(${CJK})\\s+(?=${CJK})`, 'g'), '$1')
      .replace(/(\d)\s*\.\s+(\d)/g, '$1.$2')
      .replace(/(\d)\s+\.(\d)/g, '$1.$2')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  function buildMatchers(indicators) {
    const ms = [];
    indicators.forEach((ind) => {
      const al = new Set((ALIASES[ind.id] || []).concat([ind.abbr, ind.name]).filter((x) => x && x.length >= 2));
      al.forEach((a) => {
        const ascii = /^[\x00-\x7f]+$/.test(a.replace(/[γ]/g, 'g'));
        let re;
        if (ascii || /[A-Za-z]/.test(a)) {
          const body = reEsc(a).replace(/\\ |\s/g, '\\s?').replace(/-/g, '[-\\s]?');
          const flags = a.replace(/[^A-Za-z]/g, '').length <= 3 ? 'g' : 'gi';
          re = new RegExp(`(?<![A-Za-z0-9/])${body}(?![A-Za-z/\\-])`, flags);
        } else {
          re = new RegExp(reEsc(a), 'g');
        }
        ms.push({ ind, alias: a, re });
      });
    });
    return ms;
  }

  const NUM_RE = /(?<![\d.])-?\d+(?:\.\d+)?/g;
  function firstNumber(seg) {
    NUM_RE.lastIndex = 0;
    let m;
    while ((m = NUM_RE.exec(seg))) {
      const after = seg.slice(m.index + m[0].length, m.index + m[0].length + 3);
      if (/^\s?-\s?\d/.test(after)) return null; // 碰到参考范围“9.00-50.00”说明结果缺失
      return parseFloat(m[0]);
    }
    return null;
  }

  function findDate(text, prefer) {
    const re = /(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/g;
    const today = App.U.today();
    const found = [];
    let m;
    while ((m = re.exec(text))) {
      const d = `${m[1]}-${App.U.pad2(+m[2])}-${App.U.pad2(+m[3])}`;
      if (+m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || d > today) continue;
      const before = text.slice(Math.max(0, m.index - 14), m.index);
      let score = 0;
      if (prefer && prefer.test(text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 16).replace(/(出院|入院|出生|报告)日期/g, ''))) score = 5;
      else if (/采样|采集|收样|标本|送检|检查日期|检查时间/.test(before)) score = 3;
      else if (/报告|审核|检验日期|日期|时间/.test(before)) score = 2;
      if (/出生/.test(before)) score = -1;
      found.push({ d, score });
    }
    if (!found.length) return '';
    found.sort((a, b) => b.score - a.score || (a.d < b.d ? 1 : -1));
    return found[0].score >= 0 ? found[0].d : '';
  }

  function section(text, heads, max) {
    const re = new RegExp(`(?:${heads.join('|')})\\s*[:：]?\\s*([\\s\\S]{2,${max || 400}}?)(?=\\n\\s*(?:超声提示|超声诊断|诊断意见|检查提示|提示|检查医师|报告医师|审核|医师|记录者|诊断医生|签名|日期|备注|注[:：])|$)`);
    const m = text.match(re);
    return m ? m[1].replace(/\s+\n/g, '\n').replace(/\n{2,}/g, '\n').trim().slice(0, max || 400) : '';
  }

  /** 从文字中解析指标 */
  function parseText(raw, indicators) {
    const lines = String(raw || '').split(/\r?\n/).map(normLine).filter(Boolean);
    const text = lines.join('\n');
    const matchers = buildMatchers(indicators);
    const values = {};
    lines.forEach((line) => {
      if (!matchLine(line)) rangeFallback(line);
    });

    /** 按名称 / 缩写匹配，返回是否成功填入 */
    function matchLine(line) {
      let assigned = false;
      const cands = [];
      matchers.forEach((m) => {
        m.re.lastIndex = 0;
        let r;
        while ((r = m.re.exec(line))) cands.push({ ind: m.ind, start: r.index, end: r.index + r[0].length, len: r[0].length });
      });
      if (!cands.length) return false;
      cands.sort((a, b) => b.len - a.len || a.start - b.start);
      const acc = [];
      cands.forEach((c) => { if (!acc.some((a) => c.start < a.end && c.end > a.start)) acc.push(c); });
      acc.sort((a, b) => a.start - b.start);
      // 合并相邻的同一指标（中文名 + 缩写）
      const merged = [];
      acc.forEach((c) => {
        const last = merged[merged.length - 1];
        if (last && last.ind.id === c.ind.id && !/\d/.test(line.slice(last.end, c.start))) last.end = c.end;
        else merged.push(Object.assign({}, c));
      });
      merged.forEach((c, i) => {
        const id = c.ind.id;
        if (values[id] != null) return;
        if (id === 'TG' && /甘油三酯|三酰甘油|mmol/i.test(line)) return;
        if ((id === 'CA' || id === 'UA') && /CA\d|CA-?\d{2,3}|糖类抗原/i.test(line)) return;
        const seg = line.slice(c.end, i + 1 < merged.length ? merged[i + 1].start : line.length);
        const v = firstNumber(seg);
        if (v != null && isFinite(v)) { values[id] = v; assigned = true; }
      });
      return assigned;
    }

    /**
     * 兜底：名称被识别错时，用“参考区间”反查指标（参考区间与设置中一致即可匹配）
     * 例：“14 肌人时 CRFA 91.11 mol/L 57.00-97.00” → 57-97 对应肌酐
     */
    function rangeFallback(line) {
      const nums = [];
      const re = /(?<![\d.])\d+(?:\.\d+)?/g;
      let m;
      while ((m = re.exec(line))) nums.push({ v: parseFloat(m[0]), i: m.index, e: m.index + m[0].length, dec: m[0].includes('.') });
      if (nums.length < 2) return;
      const eq = (a, b) => a != null && Math.abs(a - b) < 1e-9;
      const open = indicators.filter((ind) => values[ind.id] == null && (ind.low != null || ind.high != null));
      let target = null, at = -1;
      for (let k = 0; k < nums.length && !target; k++) {
        const a = nums[k], b = nums[k + 1];
        if (b && /^\s*[-~～]?\s*$/.test(line.slice(a.e, b.i))) {
          const hit = open.filter((ind) => eq(ind.low, a.v) && eq(ind.high, b.v));
          if (hit.length === 1) { target = hit[0]; at = k; break; }
        }
        const pre = line.slice(Math.max(0, a.i - 2), a.i);
        if (/[≤<=三]\s*$/.test(pre)) {
          const hit = open.filter((ind) => ind.low == null && eq(ind.high, a.v));
          if (hit.length === 1) { target = hit[0]; at = k; break; }
        }
        if (/[≥>三]\s*$/.test(pre)) {
          const hit = open.filter((ind) => ind.high == null && eq(ind.low, a.v));
          if (hit.length === 1) { target = hit[0]; at = k; break; }
        }
      }
      if (!target || at < 1) return;
      // 结果 = 参考区间之前的数字（跳过行首序号），优先带小数的
      const before = nums.slice(0, at).filter((n, idx) => !(idx === 0 && !n.dec && /^\s*$/.test(line.slice(0, n.i))));
      if (!before.length) return;
      const decs = before.filter((n) => n.dec);
      const pick = (decs.length ? decs : before)[(decs.length ? decs : before).length - 1];
      values[target.id] = pick.v;
    }

    const texts = {};
    // 文字结论保留原始标点，只去掉汉字间多余空格
    const light = String(raw || '').split(/\r?\n/).map((l) => l.replace(new RegExp(`(${CJK})\\s+(?=${CJK})`, 'g'), '$1').trim()).filter(Boolean).join('\n');
    if (/超声|彩超|B超/.test(text)) {
      const conc = section(light, ['超声提示', '超声诊断', '诊断意见', '检查提示', '印象', '提示'], 300);
      const seen = section(light, ['超声所见', '超声描述', '检查所见', '描述'], 600);
      if (conc) texts.us_conc = conc;
      if (seen) texts.us_bed = seen;
    }
    if (/骨密度|T值|T-score/i.test(text)) {
      const c = section(light, ['诊断', '结论', '印象', '提示'], 200);
      if (c) texts.bone_note = c;
    }
    const hm = text.replace(/\n/g, ' ').match(/([\u4e00-\u9fa5]{2,24}(?:医院|医学中心|卫生院|妇幼保健院))/);
    return { values, date: findDate(text), hospital: hm ? hm[1] : '', texts, rawText: text };
  }

  /* ---------- Gemini（可选） ---------- */
  async function geminiExtract(files, indicators, S, onP) {
    const list = indicators.map((i) => `${i.id} | ${i.name} | ${i.abbr} | ${i.unit || '-'}`).join('\n');
    const prompt = `你是医学检验报告单录入助手。请从附件（检验报告单图片或PDF，可能有多张）中提取检验结果，只输出 JSON，不要任何解释。
需要提取的指标（ID | 中文名 | 缩写 | 单位）：
${list}
输出格式：
{"date":"采样/检查日期 YYYY-MM-DD，没有则为空字符串","hospital":"医院名称或空","values":{"指标ID":数字},"texts":{"us_bed":"颈部彩超-甲状腺区所见","us_ln":"颈部彩超-淋巴结所见","us_conc":"颈部彩超-超声提示","bone_note":"骨密度结论","heart_note":"心电图/心脏彩超结论"},"others":[{"name":"列表外的项目","value":"结果","unit":"单位"}]}
要求：
1. values 只填报告中明确出现的“检验结果”数值，不要填参考区间；不确定的不要填，绝不猜测。
2. 结果带“↑↓HL”等标记的，只取数字。骨密度取 T 值。
3. texts 没有的字段留空字符串。`;
    const data = await geminiCall(files, prompt, S, onP);
    const ids = new Set(indicators.map((i) => i.id));
    const values = {};
    Object.keys(data.values || {}).forEach((k) => {
      const n = App.U.num(data.values[k]);
      if (ids.has(k) && n != null) values[k] = n;
    });
    const texts = {};
    Object.keys(data.texts || {}).forEach((k) => { if (data.texts[k] && App.TEXT_LABELS[k]) texts[k] = String(data.texts[k]).trim(); });
    const others = (data.others || []).map((o) => `${o.name} ${o.value} ${o.unit || ''}`).join('\n');
    return { values, texts, date: /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') ? data.date : '', hospital: data.hospital || '', rawText: others ? '列表外项目：\n' + others : '' };
  }

  async function geminiCall(files, prompt, S, onP) {
    const parts = [{ text: prompt }];
    for (const f of files) {
      onP && onP({ status: `准备文件 ${f.name}`, progress: 0.1 });
      parts.push({ inline_data: { mime_type: f.type || 'image/jpeg', data: await Files.blobToBase64(f) } });
    }
    onP && onP({ status: 'AI 识别中…', progress: 0.5 });
    const model = (S.geminiModel || 'gemini-2.5-flash').trim();
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.geminiKey.trim() },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
    });
    if (!res.ok) {
      let msg = res.status + '';
      try { const j = await res.json(); msg = (j.error && j.error.message) || msg; } catch (e) { /* ignore */ }
      throw new Error('AI 识别失败：' + msg);
    }
    const j = await res.json();
    const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map((p) => p.text || '').join('');
    let data;
    try { data = JSON.parse(txt.replace(/^```json|```$/g, '').trim()); } catch (e) { throw new Error('AI 返回内容无法解析'); }
    return data;
  }

  /* ---------- 对外接口 ---------- */
  /**
   * files: File[]，onP({status, progress, file, index, total})
   * 返回 {values, texts, date, hospital, rawText, engine}
   */
  async function recognize(files, indicators, onP) {
    const S = App.D.settings;
    if (S.ocrEngine === 'gemini' && S.geminiKey) {
      const r = await geminiExtract(files, indicators, S, onP);
      r.engine = 'Gemini AI';
      return r;
    }
    const ex = await extractText(files, onP);
    const r = parseText(ex.text, indicators);
    r.engine = ex.engine;
    return r;
  }

  /** 本地：PDF 提取文字 / 图片 OCR，返回 {text, engine} */
  async function extractText(files, onP) {
    let all = '';
    let usedOcr = false, usedPdfText = false;
    for (let k = 0; k < files.length; k++) {
      const f = files[k];
      const tag = files.length > 1 ? `第 ${k + 1}/${files.length} 个文件` : '';
      const P = (status, progress) => onP && onP({ status: `${tag} ${status}`.trim(), progress });
      if (Files.isPdf(f)) {
        P('读取 PDF…', 0.05);
        const lib = await pdfLib();
        const pdf = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
        const t = await pdfText(pdf);
        if (t.replace(/\s/g, '').length > 40) { all += '\n' + t; usedPdfText = true; continue; }
        P('扫描版 PDF，转为图片识别…', 0.1);
        const canvases = await pdfToCanvases(pdf, 6);
        for (let p = 0; p < canvases.length; p++) {
          all += '\n' + await ocrImage(canvases[p], (m) => P(stLabel(m, `第 ${p + 1} 页`), m.progress));
          usedOcr = true;
        }
      } else {
        all += '\n' + await ocrImage(f, (m) => P(stLabel(m), m.progress));
        usedOcr = true;
      }
    }
    return { text: all, engine: usedOcr ? (usedPdfText ? 'PDF 文字 + 本地 OCR' : '本地 OCR') : 'PDF 文字提取' };
  }

  /* ---------- 病历档案识别（手术记录 / 碘131 / 其他资料） ---------- */
  const lightText = (raw) => String(raw || '').split(/\r?\n/)
    .map((l) => l.replace(new RegExp(`(${CJK})\\s+(?=${CJK})`, 'g'), '$1').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[：]/g, ':').trim())
    .filter(Boolean).join('\n');
  const LABEL_RE = /\s+[\u4e00-\u9fa5]{2,6}\s*:|(麻醉方式|麻醉医师|麻醉|一助|二助|助手|第一助手|术者|主刀|手术日期|手术时间|术前诊断|术后诊断|器械护士|巡回护士|洗手护士|记录者|记录医师|手术经过|出血量|病理诊断)/;

  /** 取“标签：内容”同一行内的内容（遇到下一个“xx：”截断） */
  function lineAfter(text, heads, max) {
    const re = new RegExp(`(?:${heads.join('|')})\\s*:?\\s*([^\\n]{1,${max || 80}})`);
    const m = text.match(re);
    if (!m) return '';
    let v = m[1];
    const cut = v.slice(1).search(LABEL_RE);
    if (cut >= 0) v = v.slice(0, cut + 1);
    return v.replace(/^[:\s]+/, '').trim();
  }
  /** 取多行段落：从标题开始，到下一个“标题：”行为止 */
  function block(text, heads, max) {
    // 按优先顺序找标题，优先“标题：”形式
    let m = null;
    for (const colon of [true, false]) {
      for (const h of heads) {
        m = new RegExp(`${h}\\s*${colon ? ':' : ':?'}\\s*`).exec(text);
        if (m && !(!colon && /^\s*(报告|单)/.test(text.slice(m.index + m[0].length)))) break;
        m = null;
      }
      if (m) break;
    }
    if (!m) return '';
    const rest = text.slice(m.index + m[0].length).split('\n');
    const out = [];
    for (let i = 0; i < rest.length; i++) {
      if (i > 0 && /^[\u4e00-\u9fa5]{2,8}\s*:/.test(rest[i])) break;
      if (i > 0 && /^(医师|签名|记录|审核|报告医师|主治医师|住院医师)/.test(rest[i])) break;
      out.push(rest[i]);
      if (out.join('\n').length > (max || 400)) break;
    }
    return out.join('\n').trim().slice(0, max || 400);
  }

  function parseDoc(type, raw) {
    const t = lightText(raw);
    const flat = t.replace(/\n/g, ' ');
    const f = {};
    const hm = flat.match(/([\u4e00-\u9fa5]{2,24}(?:医院|医学中心|卫生院|肿瘤医院|妇幼保健院))/);
    if (hm) f.hospital = hm[1];
    if (type === 'surgeries') {
      f.date = findDate(t, /手术日期|手术时间|手术开始|手术于|术日/);
      f.name = lineAfter(t, ['手术名称', '实施手术', '已行手术', '手术方式', '术式', '拟施手术', '拟行手术', '手术:'], 80);
      const sg = lineAfter(t, ['主刀医师', '主刀医生', '主刀', '术者', '手术医师', '手术者'], 30);
      if (sg) f.surgeon = (sg.match(/[\u4e00-\u9fa5]{2,4}/) || [sg])[0];
      f.pathology = block(t, ['病理诊断', '术后病理', '病理结果', '石蜡病理', '冰冻病理', '病理报告'], 600);
    } else if (type === 'rai') {
      f.date = findDate(t, /服碘|口服|131I|131 I|碘131|碘-131|治疗日期|给药日期|治疗时间/);
      let m = flat.match(/(\d+(?:\.\d+)?)\s*(?:mCi|mci|MCI|毫居)/);
      if (m) f.dose = m[1];
      else if ((m = flat.match(/(\d+(?:\.\d+)?)\s*GBq/i))) f.dose = String(+(parseFloat(m[1]) * 27.027).toFixed(1));
      else if ((m = flat.match(/(\d{3,5}(?:\.\d+)?)\s*MBq/i))) f.dose = String(+(parseFloat(m[1]) / 37).toFixed(1));
      if (/rhTSH|重组人(促甲状腺|TSH)/i.test(flat)) f.prep = '注射 rhTSH（重组人 TSH）';
      else if (/停(服|用|药)[^。]{0,12}(优甲乐|左甲状腺素|L-?T4|甲状腺素)|(优甲乐|左甲状腺素)[^。]{0,8}停/.test(flat)) f.prep = '停服优甲乐';
      const th = App.D.indicators.filter((i) => ['TSH', 'TG', 'TGAb'].includes(i.id));
      const v = parseText(raw, th).values;
      if (v.TSH != null) f.preTSH = String(v.TSH);
      if (v.TG != null) f.preTG = String(v.TG);
      if (v.TGAb != null) f.preTGAb = String(v.TGAb);
      f.scan = block(t, ['全身显像', '全身扫描', 'Rx-WBS', 'WBS', '显像所见', '显像结果', '显像诊断', '检查结论', '影像诊断', '诊断意见', '印象'], 400);
    } else {
      f.date = findDate(t, /报告日期|检查日期|出院日期|签发日期|日期/);
      const titleLine = t.split('\n').find((l) => l.length <= 30 && /(报告|小结|记录|证明|报告单)$/.test(l.replace(/\s/g, '')));
      if (titleLine) f.title = titleLine.replace(/^.*?(医院|中心)/, '').trim() || titleLine.trim();
      if (/病理/.test(flat)) f.kind = '病理报告';
      else if (/出院(小结|记录)/.test(flat)) f.kind = '出院小结';
      else if (/核医学|ECT|SPECT|PET|显像|骨扫描/.test(flat)) f.kind = '核医学报告';
      else if (/基因|突变|BRAF|TERT|RET/.test(flat)) f.kind = '基因检测';
      else if (/CT|MRI|核磁|磁共振|超声|彩超|X线|影像/.test(flat)) f.kind = '影像报告';
      if (!f.title && f.kind) f.title = f.kind;
      f.note = block(t, ['出院诊断', '病理诊断', '诊断意见', '影像诊断', '检查结论', '结论', '印象', '诊断'], 300);
    }
    Object.keys(f).forEach((k) => {
      // 清理 OCR 常见的杂散引号 / 符号
      if (typeof f[k] === 'string') f[k] = f[k].replace(/[”“"'‘’`|]/g, '').replace(/^[\s,，.。:;；]+|[\s,，:;；]+$/g, '').trim();
      if (!f[k]) delete f[k];
    });
    return f;
  }

  const DOC_SCHEMA = {
    surgeries: '{"date":"手术日期 YYYY-MM-DD","name":"手术名称/术式","hospital":"医院","surgeon":"主刀医生姓名","pathology":"术后病理诊断（含癌种、大小、淋巴结转移情况等，原文摘录）","note":"其他重要信息，如术后并发症"}',
    rai: '{"date":"服碘(碘131治疗)日期 YYYY-MM-DD","dose":"剂量，单位换算为 mCi 的数字","hospital":"医院","prep":"停服优甲乐 或 注射 rhTSH（重组人 TSH） 或 其他 或空","preTSH":"服碘前 TSH 数值","preTG":"服碘前 TG 数值","preTGAb":"服碘前 TGAb 数值","scan":"服碘后全身显像结果（原文摘录）","note":"其他重要信息"}',
    docs: '{"date":"报告/文件日期 YYYY-MM-DD","title":"文件标题，如 术后病理报告","kind":"病理报告/出院小结/影像报告/核医学报告/基因检测/其他 之一","note":"诊断或结论（原文摘录，300字以内）"}',
  };

  /** 识别病历资料，返回 {fields, rawText, engine} */
  async function recognizeDoc(files, type, onP) {
    const S = App.D.settings;
    if (S.ocrEngine === 'gemini' && S.geminiKey) {
      const prompt = `你是病历资料录入助手。请从附件（图片或PDF，可能多张）中提取信息，只输出 JSON，不要解释。找不到的字段填空字符串，绝不猜测。格式：\n${DOC_SCHEMA[type]}`;
      const data = await geminiCall(files, prompt, S, onP);
      const fields = {};
      Object.keys(data || {}).forEach((k) => { if (data[k] != null && String(data[k]).trim()) fields[k] = String(data[k]).trim(); });
      if (fields.date && !/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) delete fields.date;
      return { fields, rawText: '', engine: 'Gemini AI' };
    }
    const ex = await extractText(files, onP);
    return { fields: parseDoc(type, ex.text), rawText: lightText(ex.text), engine: ex.engine };
  }

  function stLabel(m, extra) {
    const map = {
      'loading tesseract core': '加载识别引擎…',
      'initializing tesseract': '初始化识别引擎…',
      'loading language traineddata': '加载中英文字库（首次使用需下载约 5MB）…',
      'initializing api': '准备识别…',
      'recognizing text': '正在识别文字…',
    };
    return `${extra ? extra + ' ' : ''}${map[m.status] || m.status || ''}`;
  }

  window.Ocr = { recognize, recognizeDoc, parseText, parseDoc, ALIASES, pdfLib };
})();
