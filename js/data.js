/* ============================================================
 * 数据层：指标定义 + 本地存储
 * 以后新增指标 / 分类，只需要在 BUILTIN_INDICATORS 中追加，
 * 旧数据会自动合并，不会丢失。
 * ============================================================ */
(function () {
  'use strict';

  const STORE_KEY = 'butterfly-health-v1';
  const DATA_VERSION = 1;

  /** 检查分类 */
  const CATEGORIES = [
    { id: 'thyroid', name: '甲功', full: '甲状腺功能' },
    { id: 'liver', name: '肝功', full: '肝功能' },
    { id: 'kidney', name: '肾功', full: '肾功能' },
    { id: 'bone', name: '骨密度', full: '骨密度' },
    { id: 'heart', name: '心脏', full: '心脏 / 血压' },
    { id: 'other', name: '其他', full: '血钙 / 甲旁腺 / 体征' },
  ];

  /**
   * 内置指标
   * low/high：参考区间（null 表示无下限/上限）
   * tLow/tHigh：医生设定的目标范围（可在“设置”中填写，如 TSH 抑制目标）
   * lowIsGood：低于参考值不算异常（例如全切术后的 TG）
   * dec：显示小数位
   */
  const BUILTIN_INDICATORS = [
    // —— 甲功 ——
    { id: 'TSH', cat: 'thyroid', name: '促甲状腺激素', abbr: 'TSH', unit: 'mIU/L', low: 0.55, high: 4.78, dec: 3,
      tip: '全切术后通常需要 TSH 抑制治疗，可在「设置 → 指标管理」中填写医生给出的目标范围。' },
    { id: 'FT3', cat: 'thyroid', name: '游离三碘甲状腺原氨酸', abbr: 'FT3', unit: 'pmol/L', low: 3.5, high: 6.5, dec: 2 },
    { id: 'FT4', cat: 'thyroid', name: '游离甲状腺素', abbr: 'FT4', unit: 'pmol/L', low: 11.5, high: 22.7, dec: 2 },
    { id: 'TG', cat: 'thyroid', name: '甲状腺球蛋白', abbr: 'TG', unit: 'ng/mL', low: 0.97, high: 29.58, dec: 2, lowIsGood: true,
      tip: '甲状腺全切术后 TG 是复发监测的重要指标，一般越低越好；低于参考下限通常不视为异常。' },
    { id: 'TGAb', cat: 'thyroid', name: '抗甲状腺球蛋白抗体', abbr: 'TGAb', unit: 'IU/mL', low: null, high: 4.5, dec: 2 },

    // —— 肝功 ——
    { id: 'ALT', cat: 'liver', name: '丙氨酸氨基转移酶', abbr: 'ALT', unit: 'U/L', low: 9, high: 50, dec: 2 },
    { id: 'AST', cat: 'liver', name: '天门冬氨酸氨基转移酶', abbr: 'AST', unit: 'U/L', low: 15, high: 40, dec: 2 },
    { id: 'AST_ALT', cat: 'liver', name: '谷草/谷丙比值', abbr: 'AST/ALT', unit: '', low: 0.5, high: 1.5, dec: 2 },
    { id: 'TP', cat: 'liver', name: '总蛋白', abbr: 'TP', unit: 'g/L', low: 65, high: 85, dec: 2 },
    { id: 'ALB', cat: 'liver', name: '白蛋白', abbr: 'ALB', unit: 'g/L', low: 40, high: 55, dec: 2 },
    { id: 'GLB', cat: 'liver', name: '球蛋白', abbr: 'GLB', unit: 'g/L', low: 20, high: 40, dec: 2 },
    { id: 'AG', cat: 'liver', name: '白蛋白/球蛋白', abbr: 'ALB/GLB', unit: '', low: 1.2, high: 2.4, dec: 2 },
    { id: 'GGT', cat: 'liver', name: 'γ-谷氨酰基转移酶', abbr: 'GGT', unit: 'U/L', low: 10, high: 60, dec: 2 },
    { id: 'TBIL', cat: 'liver', name: '总胆红素', abbr: 'TBIL', unit: 'μmol/L', low: null, high: 26, dec: 2 },
    { id: 'DBIL', cat: 'liver', name: '直接胆红素', abbr: 'DBIL', unit: 'μmol/L', low: null, high: 8, dec: 2 },
    { id: 'IBIL', cat: 'liver', name: '间接胆红素', abbr: 'IBIL', unit: 'μmol/L', low: null, high: 18, dec: 2 },
    { id: 'ALP', cat: 'liver', name: '碱性磷酸酶', abbr: 'ALP', unit: 'U/L', low: 45, high: 125, dec: 2 },

    // —— 肾功 ——
    { id: 'UREA', cat: 'kidney', name: '尿素', abbr: 'UREA', unit: 'mmol/L', low: 3.1, high: 8.0, dec: 2 },
    { id: 'CREA', cat: 'kidney', name: '肌酐', abbr: 'CREA', unit: 'μmol/L', low: 57, high: 97, dec: 2 },
    { id: 'UA', cat: 'kidney', name: '尿酸', abbr: 'UA', unit: 'μmol/L', low: 208, high: 428, dec: 2 },
    { id: 'CYSC', cat: 'kidney', name: '胱抑素C', abbr: 'Cys-C', unit: 'mg/L', low: 0.55, high: 1.05, dec: 2 },
    { id: 'EGFR_CR', cat: 'kidney', name: '估算肾小球滤过率(肌酐)', abbr: 'eGFR cr', unit: 'mL/min/1.73m²', low: 90, high: null, dec: 2 },
    { id: 'EGFR_CRCYS', cat: 'kidney', name: '估算肾小球滤过率(肌酐-胱抑素)', abbr: 'eGFR cr-cys', unit: 'mL/min/1.73m²', low: 90, high: null, dec: 2 },

    // —— 骨密度 ——
    { id: 'BMD_L', cat: 'bone', name: '腰椎 L1-L4 T值', abbr: 'L1-L4 T', unit: '', low: -1.0, high: null, dec: 1,
      tip: 'T 值 ≥ -1.0 为正常；-1.0 ~ -2.5 为骨量减少；≤ -2.5 为骨质疏松。' },
    { id: 'BMD_FN', cat: 'bone', name: '股骨颈 T值', abbr: '股骨颈 T', unit: '', low: -1.0, high: null, dec: 1 },
    { id: 'BMD_TH', cat: 'bone', name: '全髋 T值', abbr: '全髋 T', unit: '', low: -1.0, high: null, dec: 1 },

    // —— 心脏 ——
    { id: 'HR', cat: 'heart', name: '静息心率', abbr: 'HR', unit: '次/分', low: 60, high: 100, dec: 0 },
    { id: 'SBP', cat: 'heart', name: '收缩压', abbr: 'SBP', unit: 'mmHg', low: 90, high: 139, dec: 0 },
    { id: 'DBP', cat: 'heart', name: '舒张压', abbr: 'DBP', unit: 'mmHg', low: 60, high: 89, dec: 0 },

    // —— 其他 ——
    { id: 'CA', cat: 'other', name: '血钙', abbr: 'Ca', unit: 'mmol/L', low: 2.11, high: 2.52, dec: 2,
      tip: '参考区间为常用值，请按您医院报告单在设置中修改。' },
    { id: 'PTH', cat: 'other', name: '甲状旁腺激素', abbr: 'PTH', unit: 'pg/mL', low: 15, high: 65, dec: 2,
      tip: '参考区间为常用值，请按您医院报告单在设置中修改。' },
    { id: 'WEIGHT', cat: 'other', name: '体重', abbr: '体重', unit: 'kg', low: null, high: null, dec: 1 },
  ];

  /** 文本类检查项目（彩超、结论等） */
  const US_STATUS = ['未见明显异常', '需定期随访', '可疑 / 需进一步检查', '其他'];

  function defaultData() {
    return {
      version: DATA_VERSION,
      settings: {
        patientName: '',
        diagnosis: '甲状腺癌 · 淋巴结转移 · 甲状腺全切术后',
        surgeryDate: '',
        nextVisit: '',
        medName: '优甲乐（左甲状腺素钠片）',
        remindTime: '08:00',
        windowMin: 30,
        doseUnit: 'μg',
        doseHistory: [], // [{from:'2026-01-01', dose:'100', tablets:2, strength:50, note:'', src:'visitId'}]
        tabletStrength: 50, // 每片规格（μg），用于“片数 × 规格”自动换算
        ocrEngine: 'local', // local | gemini
        geminiKey: '',
        geminiModel: 'gemini-2.5-flash',
      },
      indicators: BUILTIN_INDICATORS.map((x) => ({ ...x, builtin: true })),
      meds: {}, // 'YYYY-MM-DD' => {t:'08:01', dose:'100', note:''} | {missed:true, note:''}
      visits: [], // [{id, date, hospital, note, values:{}, refs:{}, texts:{}, files:[]}]
      surgeries: [], // 手术记录 [{id, date, name, hospital, surgeon, pathology, note, files:[]}]
      rai: [], // 碘131 治疗 [{id, date, dose, hospital, prep, preTSH, preTG, preTGAb, scan, note, files:[]}]
      docs: [], // 其他资料 [{id, date, title, kind, note, files:[]}]
      _u: {}, // 同步用：设置项修改时间 {'s:键名': 毫秒}
      _del: {}, // 同步用：删除记录 {'visits:id': 毫秒}
    };
  }

  /** 合并：保留用户修改，补充新增的内置指标 */
  function migrate(data) {
    const def = defaultData();
    const out = Object.assign({}, def, data);
    out.settings = Object.assign({}, def.settings, data.settings || {});
    out.meds = data.meds || {};
    out.visits = Array.isArray(data.visits) ? data.visits : [];
    ['surgeries', 'rai', 'docs'].forEach((k) => { out[k] = Array.isArray(data[k]) ? data[k] : []; });
    const list = Array.isArray(data.indicators) ? data.indicators : [];
    const ids = new Set(list.map((x) => x.id));
    BUILTIN_INDICATORS.forEach((b) => {
      if (!ids.has(b.id)) list.push({ ...b, builtin: true });
    });
    // 内置提示文字始终跟随代码更新
    list.forEach((x) => {
      const b = BUILTIN_INDICATORS.find((y) => y.id === x.id);
      if (b) { x.tip = b.tip; x.builtin = true; if (x.lowIsGood == null) x.lowIsGood = b.lowIsGood; }
    });
    out.indicators = list;
    out._u = data._u && typeof data._u === 'object' ? data._u : {};
    out._del = data._del && typeof data._del === 'object' ? data._del : {};
    out.version = DATA_VERSION;
    return out;
  }

  /* ---------- 同步用的修改追踪 ----------
   * 每次保存时与上一次保存的内容比较：
   *  - 有变化的记录打上修改时间 u
   *  - 被删除的记录写入 _del（墓碑），合并时据此删除其他设备上的同一条
   *  - 设置项按“键”分别记录修改时间，避免一台设备改了提醒时间就覆盖另一台的其他设置
   */
  const COLLECTIONS = ['visits', 'surgeries', 'rai', 'docs', 'indicators'];
  const LOCAL_KEYS = ['geminiKey', 'geminiModel', 'ocrEngine', 'lastBackup']; // 仅本机有效，不同步
  const strip = (o) => { if (!o) return ''; const c = Object.assign({}, o); delete c.u; return JSON.stringify(c); };

  function stamp(cur, prev) {
    const now = Date.now();
    cur._u = cur._u || {};
    cur._del = cur._del || {};
    if (!prev) return;
    const pm = prev.meds || {};
    Object.keys(cur.meds || {}).forEach((k) => {
      if (strip(cur.meds[k]) !== strip(pm[k])) { cur.meds[k].u = now; delete cur._del['meds:' + k]; }
    });
    Object.keys(pm).forEach((k) => { if (!(k in cur.meds)) cur._del['meds:' + k] = now; });
    COLLECTIONS.forEach((c) => {
      const pmap = {};
      (prev[c] || []).forEach((r) => { pmap[r.id] = r; });
      const seen = new Set();
      (cur[c] || []).forEach((r) => {
        seen.add(r.id);
        if (strip(r) !== strip(pmap[r.id])) { r.u = now; delete cur._del[c + ':' + r.id]; }
      });
      Object.keys(pmap).forEach((id) => { if (!seen.has(id)) cur._del[c + ':' + id] = now; });
    });
    const ps = prev.settings || {};
    Object.keys(cur.settings || {}).forEach((k) => {
      if (LOCAL_KEYS.includes(k)) return;
      if (JSON.stringify(cur.settings[k]) !== JSON.stringify(ps[k])) cur._u['s:' + k] = now;
    });
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultData();
      return migrate(JSON.parse(raw));
    } catch (e) {
      console.error('读取数据失败', e);
      return defaultData();
    }
  }

  /** opts.raw：同步合并后的写入，不重新打时间戳 */
  function save(data, opts) {
    try {
      if (!(opts && opts.raw)) {
        let prev = null;
        try { prev = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { prev = null; }
        stamp(data, prev);
      }
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error('保存失败', e);
      alert('保存失败：浏览器存储空间不足或被禁用。请先导出备份。');
      return false;
    }
  }

  window.Store = { STORE_KEY, CATEGORIES, BUILTIN_INDICATORS, US_STATUS, COLLECTIONS, LOCAL_KEYS, defaultData, migrate, load, save };
})();
