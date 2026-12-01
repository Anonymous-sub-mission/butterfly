/* ============================================================
 * 附件存储：PDF / 图片保存在浏览器 IndexedDB 中
 * （localStorage 只有约 5MB，不适合存文件）
 * ============================================================ */
(function () {
  'use strict';

  const DB_NAME = 'butterfly-files';
  const STORE = 'files';
  let dbp = null;

  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('当前浏览器不支持文件存储')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }

  function tx(mode, fn) {
    return db().then((d) => new Promise((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const st = t.objectStore(STORE);
      let result;
      const r = fn(st);
      if (r) r.onsuccess = () => { result = r.result; };
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('存储失败（空间可能不足）'));
    }));
  }

  /** 图片压缩后再存（长边 ≤ 2400px），PDF 原样保存 */
  function compressImage(file, maxSide, quality) {
    maxSide = maxSide || 2400;
    quality = quality || 0.86;
    return new Promise((resolve) => {
      if (!/^image\/(jpeg|png|webp|bmp)/.test(file.type)) { resolve(file); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        if (s === 1 && file.size < 1.5 * 1024 * 1024) { resolve(file); return; }
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s);
        c.height = Math.round(img.naturalHeight * s);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => resolve(b && b.size < file.size ? b : file), 'image/jpeg', quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  const Files = {
    /** 保存文件，返回元数据 {id, name, type, size} */
    async put(file, opts) {
      opts = opts || {};
      const blob = opts.raw ? file : await compressImage(file);
      const rec = {
        id: 'f_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: file.name || '文件',
        type: blob.type || file.type || 'application/octet-stream',
        size: blob.size,
        created: new Date().toISOString(),
        blob,
      };
      await tx('readwrite', (st) => st.put(rec));
      return { id: rec.id, name: rec.name, type: rec.type, size: rec.size };
    },
    get(id) { return tx('readonly', (st) => st.get(id)); },
    del(id) { return tx('readwrite', (st) => st.delete(id)); },
    all() { return tx('readonly', (st) => st.getAll()); },
    keys() { return tx('readonly', (st) => st.getAllKeys()); },
    clear() { return tx('readwrite', (st) => st.clear()); },
    async restore(rec) { await tx('readwrite', (st) => st.put(rec)); },

    blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] || '');
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      });
    },
    base64ToBlob(b64, type) {
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: type || 'application/octet-stream' });
    },
    sizeText(n) {
      if (n == null) return '';
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
      return (n / 1024 / 1024).toFixed(1) + ' MB';
    },
    isPdf(meta) { return /pdf/i.test(meta.type || '') || /\.pdf$/i.test(meta.name || ''); },
  };

  window.Files = Files;
})();
