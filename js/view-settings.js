/* ============================================================
 * 页面：设置（个人信息、用药与剂量、提醒、指标管理、数据备份）
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  function icsContent() {
    const S = A.D.settings;
    const [h, m] = S.remindTime.split(':');
    const start = U.addDays(U.today(), 1).replace(/-/g, '') + `T${h}${m}00`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Butterfly Health//CN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:butterfly-med-${Date.now()}@local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      'DURATION:PT10M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:服用${S.medName.replace(/（.*）|\(.*\)/g, '')}`,
      'DESCRIPTION:空腹服药，服药后打开「蝴蝶」网页记录一下。',
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:该吃药啦', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
  }

  function csvContent() {
    const inds = A.D.indicators.filter((i) => A.D.visits.some((v) => v.values && v.values[i.id] != null));
    const tk = Object.keys(A.TEXT_LABELS);
    const q = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
    const head = ['日期', '医院', '备注'].concat(inds.map((i) => `${i.abbr}${i.unit ? '(' + i.unit + ')' : ''}`), tk.map((k) => A.TEXT_LABELS[k]));
    const rows = A.visitsAsc().map((v) => [v.date, v.hospital, v.note]
      .concat(inds.map((i) => (v.values[i.id] != null ? v.values[i.id] : '')), tk.map((k) => (v.texts || {})[k] || '')));
    return '\uFEFF' + [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n');
  }

  function indEditor(cat) {
    const inds = A.indsOf(cat, true);
    const f = (i, k, ph) => `<input data-f="${k}" data-i="${i.id}" type="text" value="${i[k] != null ? U.esc(i[k]) : ''}" placeholder="${ph}">`;
    return inds.map((i) => `
      <div class="ind-edit ${i.hidden ? 'is-hidden' : ''}">
        <div class="ie-head">
          <div><b>${U.esc(i.abbr)}</b> <span class="muted">${U.esc(i.name)}</span>${i.builtin ? '' : ' <span class="tag">自定义</span>'}</div>
          <div class="ie-actions">
            <label class="switch-txt"><input type="checkbox" data-hide="${i.id}" ${i.hidden ? '' : 'checked'}> 显示</label>
            ${i.builtin ? '' : `<button class="icon-btn sm" data-delind="${i.id}" title="删除">${ic.trash}</button>`}
          </div>
        </div>
        <div class="ie-grid">
          ${i.builtin ? '' : `<label>名称${f(i, 'name', '名称', 'text')}</label><label>缩写${f(i, 'abbr', '缩写', 'text')}</label>`}
          <label>单位${f(i, 'unit', '单位', 'text')}</label>
          <label>参考下限${f(i, 'low', '无')}</label>
          <label>参考上限${f(i, 'high', '无')}</label>
          <label class="blue">目标下限${f(i, 'tLow', '可选')}</label>
          <label class="blue">目标上限${f(i, 'tHigh', '可选')}</label>
          <label>小数位${f(i, 'dec', '2')}</label>
        </div>
      </div>`).join('');
  }

  A.views.settings = function (v) {
    const S = A.D.settings;
    const doses = A.doseList().slice().reverse();
    const notifyState = !('Notification' in window) ? '当前浏览器不支持' : Notification.permission === 'granted' ? '已开启' : Notification.permission === 'denied' ? '已被浏览器禁止' : '未开启';

    v.innerHTML = `
      <div class="page-head"><div><h2>设置</h2><p class="muted">修改后自动保存。</p></div></div>
      <div class="settings-grid">
        ${A.syncCardHTML()}
        <section class="card">
          <div class="card-head"><h3>个人信息</h3></div>
          <div class="form-grid two">
            <label class="field">姓名 / 称呼<input data-s="patientName" value="${U.esc(S.patientName)}" placeholder="显示在就诊总览上"></label>
            <label class="field">手术日期<input type="date" data-s="surgeryDate" value="${U.esc(S.surgeryDate)}"></label>
          </div>
          <label class="field">诊断<input data-s="diagnosis" value="${U.esc(S.diagnosis)}"></label>
          <label class="field">下次复查日期<input type="date" data-s="nextVisit" value="${U.esc(S.nextVisit)}"></label>
        </section>

        <section class="card">
          <div class="card-head"><h3>用药</h3></div>
          <label class="field">药物名称<input data-s="medName" value="${U.esc(S.medName)}"></label>
          <div class="form-grid three">
            <label class="field">每日服药时间<input type="time" data-s="remindTime" value="${U.esc(S.remindTime)}"></label>
            <label class="field">准时范围（±分钟）<input type="number" min="5" max="180" data-s="windowMin" value="${U.esc(S.windowMin)}"></label>
            <label class="field">剂量单位<input data-s="doseUnit" value="${U.esc(S.doseUnit)}"></label>
          </div>
          <label class="field">每片规格（${U.esc(S.doseUnit)}/片）<input data-s="tabletStrength" inputmode="decimal" value="${U.esc(S.tabletStrength)}" placeholder="如 50"></label>
          <h4>剂量记录 <span class="muted sm">（医生调药后在这里添加，趋势图会显示每次检查时的剂量）</span></h4>
          <div class="dose-add">
            <label class="field">开始日期<input type="date" data-dose-from value="${U.today()}"></label>
            <label class="field">每日片数<input inputmode="decimal" data-dose-tabs placeholder="如 1.5"><small class="muted" data-dose-eq></small></label>
            <label class="field">说明<input data-dose-note placeholder="可选，如：TSH 偏高，加量"></label>
            <button class="btn primary" data-dose-add>${ic.plus}添加</button>
          </div>
          ${doses.length ? `<div class="table-wrap"><table class="simple"><thead><tr><th>开始日期</th><th>剂量</th><th>说明</th><th></th></tr></thead><tbody>
            ${doses.map((d) => `<tr><td>${U.dot(d.from)}</td><td><b>${U.esc(A.doseText(d))}</b></td><td>${U.esc(d.note || '')}</td><td><button class="icon-btn sm" data-dose-del="${d.from}|${U.esc(d.dose)}">${ic.trash}</button></td></tr>`).join('')}
          </tbody></table></div>` : '<p class="muted sm">还没有剂量记录，请添加当前剂量。</p>'}
        </section>

        <section class="card">
          <div class="card-head"><h3>${ic.bell}服药提醒</h3></div>
          <div class="remind-item">
            <div><b>手机日历提醒（推荐）</b><p class="muted sm">下载后用手机/电脑日历打开导入，每天 ${U.esc(S.remindTime)} 系统会准时提醒，不需要打开网页。</p></div>
            <button class="btn" data-ics>${ic.down}下载日历提醒</button>
          </div>
          <div class="remind-item">
            <div><b>浏览器通知</b><p class="muted sm">网页处于打开状态时到点弹出通知。当前：${notifyState}</p></div>
            <button class="btn" data-notify ${notifyState !== '未开启' ? 'disabled' : ''}>${ic.bell}开启通知</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h3>${ic.scan}报告单识别</h3></div>
          <label class="field">识别方式
            <select data-s="ocrEngine">
              <option value="local" ${S.ocrEngine !== 'gemini' ? 'selected' : ''}>本地识别（免费，数据不出本机）</option>
              <option value="gemini" ${S.ocrEngine === 'gemini' ? 'selected' : ''}>Gemini AI 识别（更准确，需 API Key）</option>
            </select>
          </label>
          <p class="muted sm">本地识别：文字版 PDF 直接提取文字，最准确；照片和扫描件用本机 OCR，拍得越正、越清晰越准。首次使用会加载约 12MB 的识别组件，之后会缓存。</p>
          <div data-gemini ${S.ocrEngine === 'gemini' ? '' : 'hidden'}>
            <div class="form-grid two">
              <label class="field">Gemini API Key<input type="password" data-s="geminiKey" value="${U.esc(S.geminiKey)}" placeholder="在 aistudio.google.com 免费申请" autocomplete="off"></label>
              <label class="field">模型<input data-s="geminiModel" value="${U.esc(S.geminiModel)}" placeholder="gemini-2.5-flash"></label>
            </div>
            <p class="muted sm">⚠️ 使用 AI 识别时，报告单图片 / PDF 会发送给 Google 处理；需要能访问 Google 的网络环境。API Key 只保存在本机，不会写入备份文件。</p>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h3>数据备份</h3></div>
          <p class="muted sm">所有数据只保存在<b>当前设备的当前浏览器</b>中。电脑和手机的数据不会自动同步；清理浏览器数据可能导致丢失，请定期导出备份。${S.lastBackup ? `上次备份：${U.dot(S.lastBackup)}` : '尚未备份过。'}</p>
          <div class="btn-row">
            <button class="btn primary" data-export>${ic.down}导出完整备份（含附件）</button>
            <label class="btn">${ic.up}导入备份<input type="file" accept=".json,application/json" data-import hidden></label>
            <button class="btn" data-csv>${ic.down}导出表格 (CSV/Excel)</button>
          </div>
          <p class="muted sm">在另一台设备上“导入备份”即可把数据迁移过去（会覆盖该设备上的数据）。</p>
          <div class="danger-zone"><button class="btn ghost danger-text" data-clear>${ic.trash}清空全部数据</button></div>
        </section>

        <section class="card span2">
          <div class="card-head"><h3>指标管理</h3></div>
          <p class="muted sm">按您医院报告单修改参考区间；<span class="blue">目标范围</span>用于填写医生给出的控制目标（如 TSH 抑制目标），填写后图表会显示蓝色目标区，并按目标判断是否达标。取消“显示”可隐藏不需要的指标。</p>
          <div class="seg scroll" data-setcat>${A.cats.map((c) => `<button data-c="${c.id}" class="${c.id === A.ui.setCat ? 'on' : ''}">${c.name}</button>`).join('')}</div>
          <div class="ind-edit-list">${indEditor(A.ui.setCat)}</div>
          <details class="add-ind">
            <summary>${ic.plus}添加自定义指标到「${A.cat(A.ui.setCat).name}」</summary>
            <div class="ie-grid">
              <label>名称 *<input data-new="name" placeholder="如：甲状腺过氧化物酶抗体"></label>
              <label>缩写 *<input data-new="abbr" placeholder="如：TPOAb"></label>
              <label>单位<input data-new="unit" placeholder="如：IU/mL"></label>
              <label>参考下限<input data-new="low" inputmode="decimal"></label>
              <label>参考上限<input data-new="high" inputmode="decimal"></label>
              <label>小数位<input data-new="dec" inputmode="decimal" value="2"></label>
            </div>
            <button class="btn primary" data-addind>${ic.plus}添加指标</button>
          </details>
        </section>
      </div>
      <p class="muted sm about">蝴蝶 · 甲状腺健康记录 · 数据仅保存在本机，不会上传任何服务器。</p>`;

    // 基础设置
    U.$$('[data-s]', v).forEach((inp) => {
      inp.addEventListener('change', () => {
        const k = inp.dataset.s;
        let val = inp.value.trim();
        if (k === 'windowMin') val = Math.max(5, Math.min(180, parseInt(val, 10) || 30));
        if (k === 'remindTime' && !val) val = '08:00';
        S[k] = val;
        A.save(); A.toast('已保存');
        if (k === 'remindTime') A.scheduleNotify();
        if (k === 'ocrEngine') v.querySelector('[data-gemini]').hidden = val !== 'gemini';
      });
    });

    // 剂量
    const dt = v.querySelector('[data-dose-tabs]');
    dt.addEventListener('input', () => {
      const d = A.calcDose(U.num(dt.value), U.num(S.tabletStrength) || 50);
      v.querySelector('[data-dose-eq]').textContent = d != null ? `= ${A.fmtN(d)} ${S.doseUnit}` : '';
    });
    v.querySelector('[data-dose-add]').onclick = () => {
      const from = v.querySelector('[data-dose-from]').value;
      const tabs = U.num(v.querySelector('[data-dose-tabs]').value);
      const strength = U.num(S.tabletStrength) || 50;
      const dose = tabs != null ? A.fmtN(A.calcDose(tabs, strength)) : '';
      const note = v.querySelector('[data-dose-note]').value.trim();
      if (!from || !dose) { A.toast('请填写开始日期和每日片数'); return; }
      S.doseHistory = S.doseHistory.filter((d) => d.from !== from);
      S.doseHistory.push({ from, dose, tablets: tabs, strength, note });
      A.save(); A.toast('已添加剂量记录'); A.render();
    };
    v.addEventListener('click', (e) => {
      const dd = e.target.closest('[data-dose-del]');
      if (dd) {
        const [from] = dd.dataset.doseDel.split('|');
        A.confirm(`删除 ${from} 起的剂量记录？`, '删除', true).then((ok) => {
          if (ok) { S.doseHistory = S.doseHistory.filter((d) => d.from !== from); A.save(); A.render(); }
        });
      }
    });

    // 提醒
    v.querySelector('[data-ics]').onclick = () => { U.download('每日服药提醒.ics', icsContent(), 'text/calendar;charset=utf-8'); A.toast('已下载，请用日历打开'); };
    v.querySelector('[data-notify]').onclick = () => {
      Notification.requestPermission().then((p) => {
        if (p === 'granted') { new Notification('通知已开启', { body: `每天 ${S.remindTime} 网页打开时会提醒您服药` }); A.scheduleNotify(); }
        A.render();
      });
    };

    // 数据
    v.querySelector('[data-export]').onclick = async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const recs = await Files.all().catch(() => []);
        const files = [];
        for (const f of recs) files.push({ id: f.id, name: f.name, type: f.type, size: f.size, created: f.created, data: await Files.blobToBase64(f.blob) });
        S.lastBackup = U.today();
        A.save();
        const out = JSON.parse(JSON.stringify(A.D));
        out.settings.geminiKey = '';
        out.files = files;
        U.download(`蝴蝶健康备份-${U.today().replace(/-/g, '')}.json`, JSON.stringify(out), 'application/json');
        A.toast(`已导出备份${files.length ? `（含 ${files.length} 个附件）` : ''}`); A.render();
      } catch (err) { btn.disabled = false; A.toast('导出失败：' + (err.message || err)); }
    };
    v.querySelector('[data-csv]').onclick = () => {
      if (!A.D.visits.length) { A.toast('还没有检查记录'); return; }
      U.download(`检查记录-${U.today().replace(/-/g, '')}.csv`, csvContent(), 'text/csv;charset=utf-8');
    };
    v.querySelector('[data-import]').onchange = (e) => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        let data;
        try { data = JSON.parse(reader.result); } catch (err) { A.toast('文件格式不正确'); return; }
        if (!data || !data.settings || !Array.isArray(data.visits)) { A.toast('这不是有效的备份文件'); return; }
        const files = Array.isArray(data.files) ? data.files : [];
        A.confirm(`备份中有 ${data.visits.length} 次检查、${Object.keys(data.meds || {}).length} 天服药记录、${(data.surgeries || []).length + (data.rai || []).length + (data.docs || []).length} 条病历档案、${files.length} 个附件。导入将覆盖当前设备上的数据，确定吗？`, '导入并覆盖', true).then(async (ok) => {
          if (!ok) return;
          const key = S.geminiKey;
          delete data.files;
          A.D = Store.migrate(data);
          if (!A.D.settings.geminiKey) A.D.settings.geminiKey = key;
          A.save();
          try {
            await Files.clear();
            for (const f of files) await Files.restore({ id: f.id, name: f.name, type: f.type, size: f.size, created: f.created, blob: Files.base64ToBlob(f.data, f.type) });
          } catch (err) { A.toast('附件恢复失败：' + (err.message || err)); }
          A.toast('导入成功'); A.render();
        });
      };
      reader.readAsText(file);
      e.target.value = '';
    };
    A.mountSyncCard(v);
    v.querySelector('[data-clear]').onclick = () => {
      A.confirm('将删除本机的所有服药记录、检查记录、病历档案、附件和设置（如开启了云同步，会先断开本机同步，云端和其他设备的数据不受影响），且无法恢复。建议先导出备份。确定清空吗？', '清空', true).then((ok) => {
        if (!ok) return;
        A.confirm('再次确认：真的要清空全部数据吗？', '确认清空', true).then((ok2) => {
          if (!ok2) return;
          // 只清空本机：先断开同步，避免把“清空”同步到其他设备和云端
          const finish = () => { A.D = Store.defaultData(); Store.save(A.D, { raw: true }); Files.clear().catch(() => {}); A.toast('已清空本机数据'); A.render(); };
          if (window.Sync && Sync.enabled) Sync.disconnect().then(finish); else finish();
        });
      });
    };

    // 指标管理
    v.querySelector('[data-setcat]').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      A.ui.setCat = b.dataset.c; A.render();
    });
    U.$$('[data-f]', v).forEach((inp) => {
      inp.addEventListener('change', () => {
        const ind = A.ind(inp.dataset.i), k = inp.dataset.f;
        const raw = inp.value.trim();
        if (['low', 'high', 'tLow', 'tHigh', 'dec'].includes(k)) {
          const n = U.num(raw);
          if (raw !== '' && n == null) { A.toast('请输入数字'); inp.value = ind[k] != null ? ind[k] : ''; return; }
          ind[k] = k === 'dec' ? (n == null ? 2 : Math.max(0, Math.min(4, Math.round(n)))) : n;
        } else {
          if ((k === 'name' || k === 'abbr') && !raw) { inp.value = ind[k]; return; }
          ind[k] = raw;
        }
        A.save(); A.toast('已保存');
      });
    });
    U.$$('[data-hide]', v).forEach((cb) => {
      cb.addEventListener('change', () => {
        A.ind(cb.dataset.hide).hidden = !cb.checked;
        cb.closest('.ind-edit').classList.toggle('is-hidden', !cb.checked);
        A.save();
      });
    });
    v.addEventListener('click', (e) => {
      const b = e.target.closest('[data-delind]'); if (!b) return;
      const ind = A.ind(b.dataset.delind);
      const used = A.D.visits.filter((x) => x.values[ind.id] != null).length;
      A.confirm(`删除指标「${U.esc(ind.abbr)}」？${used ? `它在 ${used} 次检查中有数据，这些数据也会一并删除。` : ''}`, '删除', true).then((ok) => {
        if (!ok) return;
        A.D.indicators = A.D.indicators.filter((x) => x.id !== ind.id);
        A.D.visits.forEach((x) => { delete x.values[ind.id]; if (x.refs) delete x.refs[ind.id]; });
        A.save(); A.render();
      });
    });
    v.querySelector('[data-addind]').onclick = () => {
      const g = (k) => v.querySelector(`[data-new="${k}"]`).value.trim();
      if (!g('name') || !g('abbr')) { A.toast('请填写名称和缩写'); return; }
      const dec = U.num(g('dec'));
      A.D.indicators.push({
        id: 'C_' + U.uid(), cat: A.ui.setCat, name: g('name'), abbr: g('abbr'), unit: g('unit'),
        low: U.num(g('low')), high: U.num(g('high')), dec: dec == null ? 2 : Math.max(0, Math.min(4, Math.round(dec))), builtin: false,
      });
      A.save(); A.toast('已添加指标'); A.render();
    };
  };
})();
