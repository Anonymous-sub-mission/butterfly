/* ============================================================
 * 设置页：云同步卡片
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  function statusHTML() {
    const st = Sync.state;
    const c = Sync.cfg;
    return `
      <div class="sync-status ${st.c}">
        <b>${st.t}</b>
        <span>${st.status === 'ok' || st.status === 'idle' ? (c && c.lastSync ? `上次同步：${Sync.ago(c.lastSync)}` : '') : U.esc(st.msg || '')}</span>
      </div>`;
  }

  A.syncCardHTML = function () {
    const c = Sync.cfg;
    if (c) {
      return `
      <section class="card span2 sync-card">
        <div class="card-head"><h3>${ic.cloud || ''}云同步（手机 / 电脑）</h3></div>
        <div data-sync-status>${statusHTML()}</div>
        <div class="kv-grid sync-kv">
          <div class="kv"><span>GitHub 仓库</span><b>${U.esc(c.owner)}/${U.esc(c.repo)}<small>${c.private ? '私有仓库 ✓' : '⚠️ 公开仓库（内容已加密，但建议改为私有）'}</small></b></div>
          <div class="kv"><span>加密方式</span><b>AES-256 端到端加密<small>只有知道同步密码的设备能解开</small></b></div>
        </div>
        <div class="btn-row">
          <button class="btn primary" data-sync-now>${ic.check}立即同步</button>
          <button class="btn" data-sync-code>复制「手机配置码」</button>
          <button class="btn ghost danger-text" data-sync-off>断开本机同步</button>
        </div>
        <p class="muted sm">在另一台设备的「设置 → 云同步」里粘贴配置码，再输入同一个同步密码即可。配置码含 Token、不含密码，请用 AirDrop 或苹果“通用剪贴板”传递，不要发到聊天软件。</p>
      </section>`;
    }
    return `
      <section class="card span2 sync-card">
        <div class="card-head"><h3>${ic.cloud || ''}云同步（手机 / 电脑）</h3></div>
        <p class="muted sm">开启后，电脑和手机打开网页就会自动合并最新数据（含附件）。数据先在本机用你的<b>同步密码</b>加密，再存到你自己的 GitHub 私有仓库，GitHub 和任何人都看不到内容。没网时照常使用，联网后自动补同步。</p>
        <details class="sync-guide">
          <summary>第一次使用：如何准备 GitHub 仓库和 Token（约 5 分钟）</summary>
          <ol>
            <li>注册 / 登录 <a href="https://github.com" target="_blank" rel="noopener">github.com</a>。</li>
            <li>右上角 “+” → New repository，名称填 <code>butterfly-data</code>，选择 <b>Private（私有）</b>，创建。</li>
            <li>头像 → Settings → Developer settings → Personal access tokens → <b>Fine-grained tokens</b> → Generate new token：
              <br>· Repository access 选 <b>Only select repositories</b> → 选 butterfly-data
              <br>· Permissions → Repository permissions → <b>Contents</b> 选 <b>Read and write</b>
              <br>· 有效期选最长，生成后复制 Token（以 github_pat_ 开头）。</li>
            <li>回到这里填写下面的信息，设置一个<b>同步密码</b>（请牢记，忘记后云端数据无法解开），点“连接并同步”。</li>
          </ol>
        </details>
        <div class="form-grid two">
          <label class="field">GitHub 用户名<input data-sf="owner" autocomplete="off" autocapitalize="off" placeholder="你的 GitHub 用户名"></label>
          <label class="field">数据仓库名<input data-sf="repo" autocomplete="off" autocapitalize="off" value="butterfly-data"></label>
        </div>
        <label class="field">Token<input data-sf="token" type="password" autocomplete="off" placeholder="github_pat_…"></label>
        <div class="form-grid two">
          <label class="field">同步密码<input data-sf="pass" type="password" autocomplete="new-password" placeholder="至少 6 位"></label>
          <label class="field">确认同步密码（第一台设备设置时需要）<input data-sf="pass2" type="password" autocomplete="new-password"></label>
        </div>
        <div class="btn-row">
          <button class="btn primary" data-sync-connect>${ic.check}连接并同步</button>
          <button class="btn" data-sync-paste>粘贴「手机配置码」</button>
        </div>
        <div data-sync-msg></div>
      </section>`;
  };

  A.mountSyncCard = function (v) {
    const card = v.querySelector('.sync-card');
    if (!card) return;
    const onState = () => {
      const box = card.querySelector('[data-sync-status]');
      if (box && box.isConnected) box.innerHTML = statusHTML();
      else document.removeEventListener('sync-state', onState);
    };
    document.addEventListener('sync-state', onState);

    const q = (s) => card.querySelector(s);
    if (q('[data-sync-now]')) q('[data-sync-now]').onclick = () => Sync.sync();
    if (q('[data-sync-code]')) q('[data-sync-code]').onclick = async () => {
      const code = Sync.configCode();
      try { await navigator.clipboard.writeText(code); A.toast('已复制配置码'); }
      catch (e) {
        A.modal({ title: '手机配置码', body: `<p class="muted sm">请长按 / 全选复制：</p><textarea class="code-box" readonly rows="4">${U.esc(code)}</textarea>`, onMount(el) { const t = el.querySelector('textarea'); t.focus(); t.select(); } });
      }
    };
    if (q('[data-sync-off]')) q('[data-sync-off]').onclick = () => {
      A.confirm('断开后本机不再同步（本机数据保留，云端数据不受影响）。确定吗？', '断开').then(async (ok) => {
        if (!ok) return;
        await Sync.disconnect(); A.toast('已断开同步'); A.render();
      });
    };
    if (q('[data-sync-paste]')) q('[data-sync-paste]').onclick = async () => {
      let text = '';
      try { text = await navigator.clipboard.readText(); } catch (e) { text = ''; }
      let p = Sync.parseCode(text);
      if (!p) {
        text = prompt('请粘贴配置码（以 BF1- 开头）：') || '';
        p = Sync.parseCode(text);
      }
      if (!p) { if (text) A.toast('配置码格式不正确'); return; }
      q('[data-sf="owner"]').value = p.owner;
      q('[data-sf="repo"]').value = p.repo;
      q('[data-sf="token"]').value = p.token;
      q('[data-sf="pass"]').focus();
      A.toast('已填入，请输入同步密码');
    };
    if (q('[data-sync-connect]')) q('[data-sync-connect]').onclick = async (e) => {
      const g = (k) => q(`[data-sf="${k}"]`).value;
      const msg = q('[data-sync-msg]');
      if (!g('owner').trim() || !g('repo').trim() || !g('token').trim()) { A.toast('请填写用户名、仓库名和 Token'); return; }
      if (!g('pass')) { A.toast('请输入同步密码'); return; }
      const btn = e.currentTarget;
      btn.disabled = true;
      msg.innerHTML = '<p class="muted sm">正在连接…（首次加密计算需要几秒）</p>';
      try {
        const r = await Sync.connect({ owner: g('owner'), repo: g('repo'), token: g('token'), pass: g('pass'), pass2: g('pass2') });
        A.toast(r.isNew ? '已开启云同步' : '已连接，数据已合并');
        A.render();
      } catch (err) {
        btn.disabled = false;
        msg.innerHTML = `<p class="scan-result err">连接失败：${U.esc(err.message || err)}</p>`;
      }
    };
  };
})();
