/* ============================================================
 * 入口：导航、路由、提醒
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  const ROUTES = [
    { id: 'today', name: '每日服药', short: '服药', icon: 'pill' },
    { id: 'records', name: '检查记录', short: '记录', icon: 'clip' },
    { id: 'archive', name: '病历档案', short: '档案', icon: 'folder' },
    { id: 'trends', name: '趋势图表', short: '趋势', icon: 'chart' },
    { id: 'doctor', name: '就诊总览', short: '就诊', icon: 'doctor' },
    { id: 'settings', name: '设置', short: '设置', icon: 'gear' },
  ];

  function current() {
    const id = location.hash.replace(/^#\/?/, '').split('?')[0];
    return ROUTES.some((r) => r.id === id) ? id : 'today';
  }

  function buildNav() {
    const links = (cls) => ROUTES.map((r) => `<a href="#/${r.id}" data-r="${r.id}" class="${cls}">${ic[r.icon]}<span class="full">${r.name}</span><span class="short">${r.short}</span></a>`).join('');
    U.$('#topnav').innerHTML = links('nav-link');
    U.$('#tabbar').innerHTML = links('tab-link');
    U.$('#brand-logo').innerHTML = ic.butterfly;
  }

  let lastRoute = null;
  A.render = function () {
    Charts.hideTip();
    const r = current();
    U.$$('[data-r]').forEach((a) => a.classList.toggle('active', a.dataset.r === r));
    const old = U.$('#view');
    const v = old.cloneNode(false); // 新节点，避免事件重复绑定
    v.className = 'view view-' + r;
    old.replaceWith(v);
    try { A.views[r](v); } catch (e) { console.error(e); v.innerHTML = `<div class="card empty"><h3>页面出错了</h3><p class="muted">${U.esc(e.message)}</p></div>`; }
    if (r !== lastRoute) { window.scrollTo(0, 0); lastRoute = r; }
    const route = ROUTES.find((x) => x.id === r);
    document.title = `${route.name} · 蝴蝶`;
  };

  /* ---------- 浏览器通知（网页打开时） ---------- */
  let timer = null;
  A.scheduleNotify = function () {
    clearTimeout(timer);
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const S = A.D.settings;
    if (A.D.meds[U.today()]) return;
    const [h, m] = S.remindTime.split(':').map(Number);
    const at = new Date(); at.setHours(h, m, 0, 0);
    const ms = at - new Date();
    if (ms <= 0) return;
    timer = setTimeout(() => {
      if (A.D.meds[U.today()]) return;
      try {
        const n = new Notification('该吃药啦 💊', { body: `${S.medName} · 服药后打开网页点一下“我已服药”`, tag: 'med' });
        n.onclick = () => { window.focus(); location.hash = '#/today'; n.close(); };
      } catch (e) { /* 部分手机浏览器不支持页面内通知 */ }
      if (current() === 'today') A.render();
    }, ms);
  };

  window.addEventListener('hashchange', () => {
    A.render();
    // 切换页面时，若距上次同步超过 30 秒，顺便拉取一次
    if (window.Sync && Sync.enabled && Date.now() - ((Sync.cfg && Sync.cfg.lastSync) || 0) > 30000) Sync.schedule(0);
  });
  // 每分钟刷新一次首页（倒计时 / 跨天）
  let lastDay = U.today();
  setInterval(() => {
    const d = U.today();
    if (d !== lastDay) { lastDay = d; A.scheduleNotify(); }
    if (current() === 'today' && !U.$('#modal-root').children.length && !document.hidden) A.render();
  }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && current() === 'today' && !U.$('#modal-root').children.length) A.render();
  });
  // 其他标签页修改了数据时同步
  window.addEventListener('storage', (e) => {
    if (e.key === Store.STORE_KEY) { A.D = Store.load(); A.render(); }
  });

  buildNav();
  A.render();
  A.scheduleNotify();
  if (window.Sync) Sync.init();

  // 离线可用（仅 https 网址下启用，例如 GitHub Pages）
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW 注册失败', e));
  }
})();
