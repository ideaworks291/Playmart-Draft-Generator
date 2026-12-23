// GAS（Google Apps Script）の代わりをする、テスト用の小さな仕掛け
//
// なぜ必要か：GASの許可が出る前でも、「シートを作る → シートを読む → ツールに渡す → 説明文を作る」の流れ全体を
// このPCで確かめたい。そのため gas/ のコード（Masters.gs・Defaults.gs・Code.gs）を、GASと同じく
// 1つの共通の場所で読み込み、SpreadsheetApp・HtmlService などを「偽物」に差し替えて動かす。
// 偽物は Code.gs が使う機能だけを持つ（Code.gs で新しい機能を使ったら、ここにも足す）。

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const BASE_URL = 'https://script.google.com/a/macros/example.test/s/TEST/exec';

class FakeRange {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  setNumberFormat(f) { this.sheet.formats.push({ r: this.r, c: this.c, nr: this.nr, nc: this.nc, f }); return this; }
  setValues(vals) {
    if (vals.length !== this.nr || vals.some(row => row.length !== this.nc)) throw new Error('setValues：範囲と値の大きさが合いません（GASでもエラーになる）');
    vals.forEach((row, i) => row.forEach((v, j) => this.sheet.set(this.r + i, this.c + j, v)));
    return this;
  }
  // 書式なしテキストのセルに文字で入れているため、表示される値＝入れた文字
  getDisplayValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) row.push(this.sheet.get(this.r + i, this.c + j));
      out.push(row);
    }
    return out;
  }
  setFontWeight() { return this; }
  setFontColor() { return this; }
  setWrap() { return this; }
}
class FakeSheet {
  constructor(name) { this.name = name; this.cells = []; this.formats = []; this.frozen = 0; }
  // 先頭の ' は「文字として入れる」印で、スプレッドシートでは表示されない（本物と同じく取り除いて持つ）
  set(r, c, v) {
    let s = v === null || v === undefined ? '' : String(v);
    if (s.startsWith("'")) s = s.slice(1);
    (this.cells[r - 1] = this.cells[r - 1] || [])[c - 1] = s;
  }
  getLastRow() {
    for (let i = this.cells.length - 1; i >= 0; i--) if ((this.cells[i] || []).some(v => v !== '' && v !== undefined)) return i + 1;
    return 0;
  }
  get(r, c) { const row = this.cells[r - 1]; return row && row[c - 1] !== undefined ? row[c - 1] : ''; }
  getRange(r, c, nr = 1, nc = 1) { return new FakeRange(this, r, c, nr, nc); }
  getDataRange() {
    const nr = this.cells.length, nc = Math.max(0, ...this.cells.map(row => (row || []).length));
    return new FakeRange(this, 1, 1, nr, nc);
  }
  setFrozenRows(n) { this.frozen = n; }
  // テストでセルを書き換えるとき用（1行目＝列名の行から数えた位置で探す）
  setCell(rowKey, colName, value) {
    const header = this.cells[0];
    const col = header.indexOf(colName);
    const row = this.cells.findIndex((r, i) => i >= 2 && r && r[0] === rowKey);
    if (col < 0 || row < 0) throw new Error(`セルが見つかりません：${rowKey} / ${colName}`);
    this.cells[row][col] = value;
  }
}
class FakeSpreadsheet {
  constructor() { this.sheets = {}; }
  getSheetByName(name) { return this.sheets[name] || null; }
  insertSheet(name) {
    if (this.sheets[name]) throw new Error('同じ名前のシートがあります');
    return (this.sheets[name] = new FakeSheet(name));
  }
}
class FakeHtmlOutput {
  constructor(html) { this.html = html; this.title = ''; this.meta = {}; }
  setTitle(t) { this.title = t; return this; }
  addMetaTag(n, c) { this.meta[n] = c; return this; }
  getContent() { return this.html; }
}

// 時計：呼ぶたびに1秒進む（テストの操作は速すぎて同じ時刻になり、「後から直されたか」の確認が試せなくなるため）
function makeClock() {
  let t = Date.UTC(2026, 11, 16, 1, 0, 0); // 2026-12-16 10:00:00（日本時間）
  const RealDate = Date;
  class ClockDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else { t += 1000; super(t); } }
    static now() { t += 1000; return t; }
  }
  return ClockDate;
}
// Utilities.formatDate の代わり（日本時間固定。使っている書式だけ）
function formatDate(date, tz, fmt) {
  const d = new Date(date.getTime() + 9 * 3600 * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return fmt.replace('yyyy', d.getUTCFullYear()).replace('MM', p(d.getUTCMonth() + 1)).replace('dd', p(d.getUTCDate()))
    .replace('HH', p(d.getUTCHours())).replace('mm', p(d.getUTCMinutes())).replace('ss', p(d.getUTCSeconds()))
    .replace('SSS', p(d.getUTCMilliseconds(), 3));
}

// gas/ のコードを読み込んだ「GASの代わり」を作る。ss を渡せば、そのスプレッドシートを使う
// state.user：今の操作をしている人のメール（setUser で切り替える）。state.lockHeld：同時実行の検出用
function createGas(ss = new FakeSpreadsheet()) {
  const logs = [];
  const state = { user: 'tanaka@example.test', lockHeld: false, lockCount: 0 };
  const sandbox = {
    Date: makeClock(),
    Math,
    Utilities: { formatDate },
    Session: { getActiveUser: () => ({ getEmail: () => state.user }) },
    LockService: {
      getScriptLock: () => ({
        waitLock() {
          if (state.lockHeld) throw new Error('ロックが解放されていない（同時に2つの書き込みが走った）');
          state.lockHeld = true; state.lockCount++;
        },
        releaseLock() { state.lockHeld = false; },
      }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      // スクリプトの画面から実行したときと同じく、画面（UI）は使えない扱いにする
      getUi: () => { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); },
    },
    HtmlService: {
      createTemplateFromFile(name) {
        const src = fs.readFileSync(path.join(ROOT, 'gas', `${name}.html`), 'utf-8');
        const t = {
          evaluate() {
            // GASのテンプレート：<?!= 式 ?> は値をそのまま埋め込む。ここでは envJson だけを使っている
            const html = src.replace(/<\?!=\s*(\w+)\s*\?>/g, (_, k) => {
              if (!(k in t)) throw new Error(`テンプレートの ${k} が渡されていません`);
              return String(t[k]);
            });
            if (html.includes('<?')) throw new Error('テンプレートに未処理の <? が残っています');
            return new FakeHtmlOutput(html);
          },
        };
        return t;
      },
      createHtmlOutput: html => new FakeHtmlOutput(html),
    },
    ScriptApp: { getService: () => ({ getUrl: () => BASE_URL }) },
    Logger: { log: m => logs.push(String(m)) },
    console,
  };
  vm.createContext(sandbox);
  for (const f of ['Masters.gs', 'Defaults.gs', 'Ledger.gs', 'Results.gs', 'Code.gs']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'gas', f), 'utf-8'), sandbox, { filename: `gas/${f}` });
  }
  return { gas: sandbox, ss, logs, state, setUser: u => { state.user = u; } };
}

// ページ（jsdom）に google.script.run の代わりを入れる。JSDOM の beforeParse で呼ぶ。
// 本物と同じく、呼び出しは後で（非同期に）実行され、引数と戻り値はJSONとして受け渡される（関数・Dateは渡らない）。
// opts.user：このページを開いている人。opts.offline()：true を返す間は通信エラーにする
function installScriptRun(win, g, opts = {}) {
  const calls = [];
  const makeRunner = (ok, ng) => new Proxy({}, {
    get(_, name) {
      if (name === 'withSuccessHandler') return f => makeRunner(f, ng);
      if (name === 'withFailureHandler') return f => makeRunner(ok, f);
      return (...args) => {
        const sent = JSON.parse(JSON.stringify(args));
        calls.push({ name, args: sent, user: opts.user });
        setTimeout(() => {
          if (opts.offline && opts.offline()) { if (ng) ng(new win.Error('NetworkError: 通信できません')); return; }
          if (typeof g.gas[name] !== 'function' || name.endsWith('_')) { if (ng) ng(new win.Error(`Script function not found: ${name}`)); return; }
          let result;
          try {
            if (opts.user) g.setUser(opts.user);
            result = g.gas[name](...sent);
          } catch (e) { if (ng) ng(new win.Error(e.message)); return; }
          if (ok) ok(result === undefined ? undefined : JSON.parse(JSON.stringify(result)));
        }, 0);
      };
    },
  });
  win.google = { script: { run: makeRunner(null, null) } };
  return calls;
}

module.exports = { createGas, installScriptRun, FakeSpreadsheet, BASE_URL };
