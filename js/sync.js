/* ============================================================
 * 云同步（端到端加密）
 *  - 数据先在本机用“同步密码”加密（AES-256-GCM，PBKDF2 派生密钥），
 *    再存到你自己的 GitHub 私有仓库；GitHub 和任何人都看不到内容。
 *  - 本地优先：没网也能正常使用，联网后自动合并（按记录合并，不会整份覆盖）。
 *  - 每台设备只需配置一次：用户名 / 仓库名 / Token / 同步密码。
 *
 * 云端文件：
 *   meta.json            盐值 + 密码校验（不含任何数据）
 *   data.enc             加密后的全部文字数据
 *   files/<id>.enc       加密后的附件（PDF / 图片）
 * ============================================================ */
(function () {
  'use strict';

  const CFG_KEY = 'butterfly-sync';
  const API = localStorage.getItem('butterfly-sync-api') || 'https://api.github.com'; // 测试时可指向模拟服务
  const PBKDF2_ITER = 310000;
  const te = new TextEncoder(), td = new TextDecoder();

  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { cfg = null; }
  let key = null; // CryptoKey（不可导出，保存在本机 IndexedDB）
  let running = false, pending = false, timer = null;
  const state = { status: cfg ? 'idle' : 'off', msg: '', last: cfg && cfg.lastSync };

  function saveCfg() { if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); else localStorage.removeItem(CFG_KEY); }

  /* ---------- 密钥存储（IndexedDB） ---------- */
  function kdb() {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open('butterfly-sync', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async function kvGet(k) {
    const d = await kdb();
    return new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  }
  async function kvSet(k, v) {
    const d = await kdb();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite');
      if (v === undefined) t.objectStore('kv').delete(k); else t.objectStore('kv').put(v, k);
      t.oncomplete = () => res(); t.onerror = () => rej(t.error);
    });
  }

  /* ---------- 加密 ---------- */
  function needCrypto() {
    if (!window.crypto || !crypto.subtle) throw new Error('当前打开方式不支持加密，请通过 https 网址或「启动蝴蝶」打开');
  }
  async function deriveKey(pass, salt) {
    needCrypto();
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: PBKDF2_ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(k, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes));
    const out = new Uint8Array(12 + ct.length);
    out.set(iv); out.set(ct, 12);
    return out;
  }
  async function decrypt(k, bytes) {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, k, bytes.slice(12)));
  }
  function b64enc(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64dec(str) {
    const bin = atob(String(str).replace(/\s/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function blobB64(bytes) { return Files.blobToBase64(new Blob([bytes])); }

  /* ---------- GitHub API ---------- */
  function ghError(status, message) {
    if (status === 401) return 'Token 无效或已过期，请重新生成 Token';
    if (status === 403) return /rate limit/i.test(message) ? 'GitHub 请求过于频繁，请稍后再试' : '没有权限：请确认 Token 授权了该仓库的 Contents 读写权限';
    if (status === 404) return '找不到仓库，请检查用户名和仓库名，以及 Token 是否授权了这个仓库';
    if (status === 409) return '云端数据刚被另一台设备更新';
    return `GitHub 返回错误 ${status}${message ? '：' + message : ''}`;
  }
  async function gh(c, path, opts) {
    opts = opts || {};
    let res;
    try {
      res = await fetch(`${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${path}`, {
        method: opts.method || 'GET',
        cache: 'no-store',
        headers: Object.assign({
          Authorization: `Bearer ${c.token}`,
          Accept: opts.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        }, opts.body ? { 'Content-Type': 'application/json' } : {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
    } catch (e) {
      const err = new Error('网络不通，联网后会自动同步');
      err.offline = true;
      throw err;
    }
    if (res.status === 404 && opts.allow404) return null;
    if (!res.ok) {
      let m = '';
      try { m = (await res.json()).message || ''; } catch (e) { /* ignore */ }
      const err = new Error(ghError(res.status, m));
      err.status = res.status;
      throw err;
    }
    if (opts.raw) return new Uint8Array(await res.arrayBuffer());
    return res.status === 204 ? null : res.json();
  }
  async function getFile(c, path) {
    const meta = await gh(c, `/contents/${path}`, { allow404: true });
    if (!meta) return null;
    const bytes = meta.content && meta.encoding === 'base64' ? b64dec(meta.content) : await gh(c, `/contents/${path}`, { raw: true });
    return { sha: meta.sha, bytes };
  }
  async function putFile(c, path, bytes, sha, message) {
    return gh(c, `/contents/${path}`, {
      method: 'PUT',
      body: Object.assign({ message: message || `update ${path}`, content: await blobB64(bytes) }, sha ? { sha } : {}),
    });
  }

  /* ---------- 合并 ---------- */
  const COLS = Store.COLLECTIONS;
  const LOCAL = Store.LOCAL_KEYS;

  function canon(o) {
    if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
    if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}';
    return JSON.stringify(o === undefined ? null : o);
  }
  function shareable(D) {
    const c = JSON.parse(JSON.stringify(D));
    LOCAL.forEach((k) => { delete c.settings[k]; });
    return c;
  }

  function merge(L, R) {
    const out = JSON.parse(JSON.stringify(L));
    const del = Object.assign({}, L._del || {});
    Object.keys(R._del || {}).forEach((k) => { if (!del[k] || del[k] < R._del[k]) del[k] = R._del[k]; });
    const pick = (a, b) => (!a ? b : !b ? a : ((b.u || 0) > (a.u || 0) ? b : a));

    // 每日服药
    const meds = {};
    new Set(Object.keys(L.meds || {}).concat(Object.keys(R.meds || {}))).forEach((k) => {
      const p = pick((L.meds || {})[k], (R.meds || {})[k]);
      const d = del['meds:' + k];
      if (d && d >= (p.u || 0)) return;
      meds[k] = p;
    });
    out.meds = meds;

    // 记录类（按 id 合并，保持本机顺序，云端新增的追加在后）
    COLS.forEach((c) => {
      const lm = new Map((L[c] || []).map((r) => [r.id, r]));
      const rm = new Map((R[c] || []).map((r) => [r.id, r]));
      const order = (L[c] || []).map((r) => r.id).concat((R[c] || []).map((r) => r.id).filter((id) => !lm.has(id)));
      out[c] = [];
      order.forEach((id) => {
        const p = pick(lm.get(id), rm.get(id));
        const d = del[c + ':' + id];
        if (d && d >= (p.u || 0)) return;
        out[c].push(p);
      });
    });

    // 设置：逐项取较新的；本机专属设置保留本机
    const lu = L._u || {}, ru = R._u || {};
    const u = Object.assign({}, lu);
    Object.keys(R.settings || {}).forEach((k) => {
      if (LOCAL.includes(k)) return;
      const lt = lu['s:' + k] || 0, rt = ru['s:' + k] || 0;
      if (rt > lt || (!(k in out.settings) && rt >= lt)) { out.settings[k] = R.settings[k]; u['s:' + k] = rt; }
    });
    out._u = u;

    // 清理一年以前的删除记录
    const cutoff = Date.now() - 400 * 86400000;
    Object.keys(del).forEach((k) => { if (del[k] < cutoff) delete del[k]; });
    out._del = del;
    return out;
  }

  /* ---------- 状态显示 ---------- */
  function setState(status, msg) {
    state.status = status;
    state.msg = msg || '';
    renderBadge();
    document.dispatchEvent(new CustomEvent('sync-state'));
  }
  function ago(ts) {
    if (!ts) return '';
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.round(s / 60) + ' 分钟前';
    if (s < 86400) return Math.round(s / 3600) + ' 小时前';
    return Math.round(s / 86400) + ' 天前';
  }
  function label() {
    switch (state.status) {
      case 'off': return { t: '未开启同步', c: 'off' };
      case 'syncing': return { t: '同步中…', c: 'busy' };
      case 'ok': return { t: '已同步', c: 'ok' };
      case 'offline': return { t: '离线', c: 'warn' };
      case 'error': return { t: '同步出错', c: 'err' };
      case 'locked': return { t: '需输入同步密码', c: 'warn' };
      default: return { t: '待同步', c: 'idle' };
    }
  }
  function renderBadge() {
    const el = document.getElementById('sync-badge');
    if (!el) return;
    const l = label();
    el.className = 'sync-badge ' + l.c;
    el.title = state.msg || (state.last ? `上次同步：${ago(state.last)}` : l.t);
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>${l.c === 'ok' ? '<path d="m9.5 14 2 2 3.5-4"/>' : l.c === 'err' || l.c === 'warn' ? '<path d="M13 11v3M13 17h.01"/>' : ''}</svg><span>${l.t}</span>`;
  }

  /* ---------- 同步主流程 ---------- */
  async function syncFiles(c, M) {
    const refs = new Map();
    ['visits', 'surgeries', 'rai', 'docs'].forEach((col) => (M[col] || []).forEach((r) => (r.files || []).forEach((f) => refs.set(f.id, f))));
    if (!refs.size) return;
    const list = (await gh(c, '/contents/files', { allow404: true })) || [];
    const remote = new Set(list.map((x) => x.name.replace(/\.enc$/, '')));
    const local = new Set(await Files.keys().catch(() => []));
    for (const [id, meta] of refs) {
      if (local.has(id) && !remote.has(id)) {
        const rec = await Files.get(id);
        if (!rec) continue;
        setState('syncing', `上传附件 ${meta.name}`);
        const bytes = new Uint8Array(await rec.blob.arrayBuffer());
        await putFile(c, `files/${id}.enc`, await encrypt(key, bytes), null, 'add file');
      } else if (!local.has(id) && remote.has(id)) {
        setState('syncing', `下载附件 ${meta.name}`);
        await fetchFile(id, meta);
      }
    }
  }

  /** 从云端下载一个附件到本机（预览时找不到本地文件也会调用） */
  async function fetchFile(id, meta) {
    if (!cfg || !key) return null;
    const bytes = await gh(cfg, `/contents/files/${id}.enc`, { raw: true, allow404: true });
    if (!bytes) return null;
    const plain = await decrypt(key, bytes);
    const rec = { id, name: meta.name, type: meta.type, size: plain.length, created: new Date().toISOString(), blob: new Blob([plain], { type: meta.type }) };
    await Files.restore(rec);
    return rec;
  }

  async function syncOnce() {
    const c = cfg;
    const startJSON = localStorage.getItem(Store.STORE_KEY) || '';
    const L = Store.migrate(JSON.parse(startJSON || '{}'));
    const remote = await getFile(c, 'data.enc');
    let R = null;
    if (remote) {
      try { R = Store.migrate(JSON.parse(td.decode(await decrypt(key, remote.bytes)))); } catch (e) { throw new Error('无法解密云端数据：同步密码不一致'); }
    }
    const M = R ? merge(L, R) : L;
    const mC = canon(shareable(M));
    if (!R || mC !== canon(shareable(R))) {
      try {
        await putFile(c, 'data.enc', await encrypt(key, te.encode(JSON.stringify(shareable(M)))), remote && remote.sha, 'sync');
      } catch (e) {
        if (e.status === 409 || e.status === 422) { const err = new Error('retry'); err.retry = true; throw err; }
        throw e;
      }
    }
    if (mC !== canon(shareable(L))) {
      // 同步期间本机又有修改：放弃这次写入，稍后重新合并
      if ((localStorage.getItem(Store.STORE_KEY) || '') !== startJSON) { const err = new Error('retry'); err.retry = true; throw err; }
      LOCAL.forEach((k) => { M.settings[k] = L.settings[k]; });
      Store.save(M, { raw: true });
      App.D = Store.load();
      if (!document.querySelector('#modal-root .modal-mask')) App.render();
    }
    await syncFiles(c, M);
  }

  async function sync() {
    if (!cfg) return;
    if (!key) { setState('locked', '本机还没有输入同步密码'); return; }
    if (running) { pending = true; return; }
    running = true;
    setState('syncing');
    try {
      for (let i = 0; i < 4; i++) {
        try { await syncOnce(); break; } catch (e) { if (!e.retry || i === 3) throw e; await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
      }
      cfg.lastSync = Date.now(); state.last = cfg.lastSync; saveCfg();
      setState('ok');
    } catch (e) {
      console.warn('同步失败', e);
      setState(e.offline ? 'offline' : 'error', e.message);
    } finally {
      running = false;
      if (pending) { pending = false; schedule(1500); }
    }
  }

  function schedule(ms) {
    if (!cfg) return;
    clearTimeout(timer);
    timer = setTimeout(sync, ms == null ? 2500 : ms);
  }

  /* ---------- 连接 / 断开 ---------- */
  /**
   * 连接仓库：首次（云端还没有 meta.json）会初始化；否则校验同步密码
   * opts = {owner, repo, token, pass, pass2}
   */
  async function connect(opts) {
    needCrypto();
    const c = { owner: opts.owner.trim(), repo: opts.repo.trim(), token: opts.token.trim() };
    const info = await gh(c, '');
    const meta = await getFile(c, 'meta.json');
    let k, isNew = false;
    if (!meta) {
      if (!opts.pass || opts.pass.length < 6) throw new Error('同步密码至少 6 位');
      if (opts.pass !== opts.pass2) throw new Error('首次设置：请在“确认同步密码”中再输入一次相同的密码');
      const salt = crypto.getRandomValues(new Uint8Array(16));
      k = await deriveKey(opts.pass, salt);
      const check = await encrypt(k, te.encode('butterfly-ok'));
      const m = { app: 'butterfly', v: 1, kdf: 'PBKDF2-SHA256', iter: PBKDF2_ITER, salt: b64enc(salt), check: b64enc(check), created: new Date().toISOString() };
      await putFile(c, 'meta.json', te.encode(JSON.stringify(m, null, 2)), null, 'init butterfly sync');
      isNew = true;
    } else {
      const m = JSON.parse(td.decode(meta.bytes));
      k = await deriveKey(opts.pass, b64dec(m.salt));
      try {
        const ok = td.decode(await decrypt(k, b64dec(m.check)));
        if (ok !== 'butterfly-ok') throw new Error();
      } catch (e) { throw new Error('同步密码不正确（需与第一台设备设置的一致）'); }
    }
    key = k;
    await kvSet('key', k);
    seedStamps();
    cfg = Object.assign(c, { lastSync: 0, private: !!info.private, since: Date.now() });
    saveCfg();
    setState('idle');
    await sync();
    return { isNew, private: !!info.private };
  }

  /**
   * 旧数据（加入同步功能之前保存的）没有修改时间。连接时把“与默认值不同”的设置和指标标记为已修改，
   * 这样新手机（全是默认值）合并时不会把电脑上的真实设置覆盖掉。
   */
  function seedStamps() {
    const D = Store.load();
    const def = Store.defaultData();
    const now = Date.now();
    D._u = D._u || {};
    Object.keys(D.settings).forEach((k) => {
      if (LOCAL.includes(k) || D._u['s:' + k]) return;
      if (JSON.stringify(D.settings[k]) !== JSON.stringify(def.settings[k])) D._u['s:' + k] = now;
    });
    const F = ['name', 'abbr', 'unit', 'low', 'high', 'tLow', 'tHigh', 'dec', 'hidden'];
    D.indicators.forEach((i) => {
      if (i.u) return;
      const b = def.indicators.find((x) => x.id === i.id);
      if (!b || F.some((f) => JSON.stringify(i[f] == null ? null : i[f]) !== JSON.stringify(b[f] == null ? null : b[f]))) i.u = now;
    });
    Store.save(D, { raw: true });
    App.D = Store.load();
  }

  async function disconnect() {
    cfg = null; key = null; saveCfg();
    await kvSet('key', undefined).catch(() => {});
    setState('off');
  }

  /** 配置码：让第二台设备免去手输 Token（不含同步密码） */
  function configCode() {
    if (!cfg) return '';
    const s = b64enc(te.encode(JSON.stringify({ o: cfg.owner, r: cfg.repo, t: cfg.token })));
    return 'BF1-' + s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function parseCode(code) {
    const m = String(code || '').trim().match(/BF1-([A-Za-z0-9_-]+)/);
    if (!m) return null;
    try {
      let s = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const j = JSON.parse(td.decode(b64dec(s)));
      return { owner: j.o, repo: j.r, token: j.t };
    } catch (e) { return null; }
  }

  async function init() {
    renderBadge();
    if (!cfg) return;
    try { key = await kvGet('key'); } catch (e) { key = null; }
    if (!key) { setState('locked', '本机还没有输入同步密码'); return; }
    setState('idle');
    schedule(800);
    setInterval(() => { if (!document.hidden) schedule(0); }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(300); });
    window.addEventListener('online', () => schedule(300));
  }

  window.Sync = {
    init, sync, schedule, connect, disconnect, configCode, parseCode, fetchFile, merge,
    get enabled() { return !!cfg; },
    get cfg() { return cfg ? { owner: cfg.owner, repo: cfg.repo, private: cfg.private, lastSync: cfg.lastSync } : null; },
    get state() { return Object.assign({}, state, label()); },
    ago,
  };
})();
