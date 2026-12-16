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
  set(r, c, v) { (this.cells[r - 1] = this.cells[r - 1] || [])[c - 1] = v === null || v === undefined ? '' : String(v); }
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

// gas/ のコードを読み込んだ「GASの代わり」を作る。ss を渡せば、そのスプレッドシートを使う
function createGas(ss = new FakeSpreadsheet()) {
  const logs = [];
  const sandbox = {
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
  for (const f of ['Masters.gs', 'Defaults.gs', 'Code.gs']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'gas', f), 'utf-8'), sandbox, { filename: `gas/${f}` });
  }
  return { gas: sandbox, ss, logs };
}

module.exports = { createGas, FakeSpreadsheet, BASE_URL };
