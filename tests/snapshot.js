// 基準出力（スナップショット）の保存・照合スクリプト
//
// なぜ必要か：通常版と幸浦版を1つのHTMLに統合する作業（feature/unify）では、
// 「表に整理しただけで出力は1文字も変わっていない」ことを確かめながら進める必要がある。
// 目で見比べると見落とすため、決まった入力で生成したヤフオクHTMLと自社記録メモを
// tests/snapshots/ に保存しておき、作り替えた後に同じ入力で生成して照合する。
//
// 使い方：
//   node tests/snapshot.js            … 現在のファイルから基準出力を作り直して保存する
//   node tests/snapshot.js --check    … 保存済みの基準出力と照合する（違いがあれば終了コード1）
//   node tests/snapshot.js --check --unified
//                                     … 統合版 index.html の各拠点（?store=sachiura 含む）を、
//                                        統合前の基準出力と照合する
//   --only=<対象名>                   … 対象を1つに絞る（例：--only=sachiura）
//   --out=<フォルダ>                  … 保存先を tests/snapshots/ 以外にする（基準出力を上書きせずに、
//                                        今の出力と基準出力の違いを git diff --no-index で見比べるため）
//   --check --gas                     … GAS版の流れ全体（シートを作る → シートを読む → gas/Index.html に渡す）で
//                                        生成した出力を、同じ基準出力と照合する（tests/gas-harness.js の偽のGASを使う）。
//                                        ?store= などは GAS と同じく URL ではなく doGet のパラメータで渡す
//
// 前提：npm install 済み（jsdom を使う）

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const OUT = (args.find(a => a.startsWith('--out=')) || '').slice('--out='.length);
const SNAP_DIR = OUT ? path.resolve(OUT) : path.join(__dirname, 'snapshots');
const CHECK = args.includes('--check');
const UNIFIED = args.includes('--unified');
const ONLY = (args.find(a => a.startsWith('--only=')) || '').slice('--only='.length);
const GAS = args.includes('--gas');
// GAS版：シートを1回だけ作り、以後の読み込みはすべてそのシートから（実際のGASと同じ流れ）
let gasEnv = null;
function gasPageHtml(query) {
  if (!gasEnv) {
    const { createGas } = require('./gas-harness');
    gasEnv = createGas();
    gasEnv.gas.setupMasterSheets();
  }
  const parameter = Object.fromEntries(new URLSearchParams(query));
  const out = gasEnv.gas.doGet({ parameter });
  if (/シートの書き方に誤り/.test(out.getContent())) throw new Error('GAS版がシートの誤りで開けません');
  return out.getContent();
}

// 照合の対象。file/query は統合前の場所。unified は統合後に同じ出力が出るはずの場所。
const TARGETS = {
  'ishikawa': {
    file: 'index.html', query: '?store=ishikawa',
    unified: { file: 'index.html', query: '?store=ishikawa' },
    normalCarrier: 'ゆうパック',
    carriers: ['ゆうパック', '佐川急便', 'ヤマト運輸', 'JITBOX', '直接引取のみ'],
    ranks: ['A', 'B', 'C', 'D', 'G', 'J'],
  },
  'osaka': {
    file: 'index.html', query: '?store=osaka',
    unified: { file: 'index.html', query: '?store=osaka' },
    normalCarrier: 'ゆうパック',
    carriers: ['ゆうパック', '佐川急便', 'ヤマト運輸', 'JITBOX', '直接引取のみ', '西濃運輸'],
    ranks: ['A', 'B', 'C', 'D', 'G', 'J'],
  },
  // 幸浦：手順3までは統合前の幸浦版（legacy/sachiura_oldtpl.html）から基準出力を作っていた。
  // 手順4で出力を意図して変えた（2026-12-16 アキヒロ確認）ため、以後は統合版の出力を基準にする
  'sachiura': {
    file: 'index.html', query: '?store=sachiura',
    unified: { file: 'index.html', query: '?store=sachiura' },
    normalCarrier: 'ヤマト運輸',
    // 佐川急便は幸浦では画面に出していない（2026-12-11〜）ため対象外
    carriers: ['ヤマト運輸', 'JITBOX', '直接引取のみ'],
    ranks: ['A', 'B', 'C', 'D', 'G', 'J'],
  },
  'sachiura-newrank': {
    file: 'index.html', query: '?store=sachiura&ranks=new',
    unified: { file: 'index.html', query: '?store=sachiura&ranks=new' },
    normalCarrier: 'ヤマト運輸',
    carriers: ['ヤマト運輸'],
    ranks: ['S', 'A', 'B', 'G', 'J'],
    ranksOnly: true, // 新ランク体系はランク別の出力だけ見れば足りる
  },
};

// ===== ページ操作の部品（画面のボタンを押したのと同じ関数を呼ぶ） =====
async function load(file, query) {
  const html = GAS ? gasPageHtml(query) : fs.readFileSync(path.join(ROOT, file), 'utf-8');
  const vc = new VirtualConsole(); // ページ内のconsole出力はテスト結果に混ぜない
  // GAS版のページはGoogleの枠の中（URLにパラメータが付かない場所）で開かれる
  const url = GAS ? 'https://n-test.googleusercontent.com/userCodeAppPanel' : `https://example.test/${query}`;
  const dom = new JSDOM(html, { url, runScripts: 'dangerously', virtualConsole: vc });
  dom.window.alert = () => {};
  dom.window.confirm = () => true;
  if (dom.window.document.readyState !== 'complete') {
    await new Promise(res => dom.window.addEventListener('load', res));
  }
  return dom;
}
const $ = (dom, sel) => dom.window.document.querySelector(sel);
const $$ = (dom, sel) => [...dom.window.document.querySelectorAll(sel)];

function selCat(dom, v) { dom.window.selCat($(dom, `.cat-btn[data-v="${v}"]`)); }
function selRank(dom, v) { dom.window.selRank($(dom, `.btn.rank-${v}, .btn-rare.rank-${v}`)); }
function setCarrier(dom, value) {
  $$(dom, 'input[name=carrier]').forEach(r => { r.checked = false; });
  $(dom, `input[name=carrier][value="${value}"]`).checked = true;
  dom.window.onCarrierChange();
  if (dom.window.updateCarrierColor) dom.window.updateCarrierColor();
}
// サイズ欄はプルダウン（実在サイズのみ）か自由入力（西濃運輸）。どちらでも100相当を入れる
function setSize(el, preferred = '100') {
  if (el.tagName === 'SELECT') {
    const vals = [...el.options].map(o => o.value).filter(Boolean);
    el.value = vals.includes(preferred) ? preferred : vals[0];
  } else {
    el.value = preferred === '100' ? '150' : preferred;
  }
}
function check(dom, id, toggleFn) {
  $(dom, `#${id}`).checked = true;
  if (toggleFn && dom.window[toggleFn]) dom.window[toggleFn]();
}
function val(dom, id, v) { $(dom, `#${id}`).value = v; }

// 外観・動作に代表的な入力を入れる（どの版にもある項目だけを使う）
function fillDetails(dom) {
  const ach = $$(dom, '.ach').find(c => !c.closest('.loc-row')) || $(dom, '.ach');
  if (ach) ach.checked = true;
  const free = $(dom, '.app-free-input');
  if (free) free.value = '外観の自由記入テスト';
  const och = $(dom, '.och');
  if (och) och.checked = true;
  const opFree = $(dom, '.op-free-input');
  if (opFree) opFree.value = '動作の自由記入テスト';
}

// ===== ケース一覧 =====
function buildCases(t, dom) {
  const cases = [];
  const base = (d) => { setCarrier(d, t.normalCarrier); setSize($(d, '#size-input')); };

  t.ranks.forEach(r => cases.push({ name: `rank-${r}`, run: d => { selCat(d, 'audio'); selRank(d, r); base(d); } }));
  if (t.ranksOnly) return cases;

  // カテゴリはページにあるボタンから拾う（版によってカテゴリが増減しても追従する）
  const cats = $$(dom, '.cat-btn[data-v]').map(b => b.dataset.v);
  cats.forEach(c => cases.push({ name: `cat-${c}`, run: d => {
    selCat(d, c); base(d);
    if (c === 'cymbal') val(d, 'cymbal-diameter-input', '40');
  } }));

  t.carriers.forEach(cr => cases.push({ name: `carrier-${cr}`, run: d => {
    selCat(d, 'audio'); setCarrier(d, cr);
    if (cr === 'JITBOX' || cr === '直接引取のみ') {
      val(d, 'jitbox-h', '500'); val(d, 'jitbox-w', '400'); val(d, 'jitbox-d', '300');
      check(d, 'jitbox-weight-chk', 'toggleJitboxWeight'); val(d, 'jitbox-weight-input', '25');
    } else {
      setSize($(d, '#size-input'));
    }
  } }));

  cases.push({ name: 'dims-weight', run: d => {
    selCat(d, 'audio'); base(d);
    check(d, 'normal-dims-chk', 'toggleNormalDims');
    val(d, 'normal-dim-h', '120'); val(d, 'normal-dim-w', '430'); val(d, 'normal-dim-d', '350');
    check(d, 'weight-chk', 'toggleWeight'); val(d, 'weight-input', '12.5');
  } });
  cases.push({ name: 'multi', run: d => {
    selCat(d, 'audio'); setCarrier(d, t.normalCarrier);
    check(d, 'multi-chk', 'toggleMulti');
    const row = $(d, '.multi-size-row');
    setSize(row.querySelector('.multi-size-input'));
    d.window.incGroupCount(row.querySelector('.step-btn-sm:nth-of-type(2)') || row.querySelectorAll('.step-btn-sm')[1]);
  } });
  ['G', 'J'].forEach(r => cases.push({ name: `full-${r}`, run: d => {
    selCat(d, 'audio'); selRank(d, r); base(d); fillDetails(d);
  } }));
  cases.push({ name: 'no-op-check', run: d => {
    selCat(d, 'audio'); selRank(d, 'G'); base(d); check(d, 'op-toggle', 'toggleOpSection');
  } });
  cases.push({ name: 'accessories', run: d => {
    selCat(d, 'audio'); base(d); fillDetails(d);
    $(d, '#acc-photo').checked = true; val(d, 'acc-free', '電源ケーブルが付属します。');
  } });
  return cases;
}

// ===== 実行 =====
async function generateCase(file, query, c) {
  const dom = await load(file, query);
  c.run(dom);
  dom.window.generate();
  const yahoo = $(dom, '#out-yahoo').textContent;
  const memoCompact = $(dom, '#out-internal').textContent;
  dom.window.setInternalFormat('legacy');
  const memoLegacy = $(dom, '#out-internal').textContent;
  dom.window.close();
  return { yahoo, memo: `${memoCompact}\n----- 旧9行形式 -----\n${memoLegacy}\n` };
}

function firstDiff(a, b) {
  const la = a.split('\n'), lb = b.split('\n');
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) return `  ${i + 1}行目\n    基準：${la[i] ?? '(なし)'}\n    今回：${lb[i] ?? '(なし)'}`;
  }
  return '';
}

(async () => {
  let ng = 0, okCount = 0, written = 0;
  for (const [name, t] of Object.entries(TARGETS)) {
    if (ONLY && ONLY !== name) continue;
    const src = UNIFIED ? t.unified : t;
    const probe = await load(src.file, src.query);
    const cases = buildCases(t, probe);
    probe.window.close();
    const dir = path.join(SNAP_DIR, name);
    if (!CHECK) fs.mkdirSync(dir, { recursive: true });
    for (const c of cases) {
      let out;
      try { out = await generateCase(src.file, src.query, c); }
      catch (e) { ng++; console.error(`NG ${name}/${c.name}: 生成中にエラー ${e.message}`); continue; }
      const files = { [`${c.name}.html`]: out.yahoo, [`${c.name}.memo.txt`]: out.memo };
      for (const [fn, text] of Object.entries(files)) {
        const p = path.join(dir, fn);
        if (CHECK) {
          if (!fs.existsSync(p)) { ng++; console.error(`NG ${name}/${fn}: 基準出力がない`); continue; }
          const expected = fs.readFileSync(p, 'utf-8');
          if (expected === text) okCount++;
          else { ng++; console.error(`NG ${name}/${fn}\n${firstDiff(expected, text)}`); }
        } else {
          fs.writeFileSync(p, text, 'utf-8'); written++;
        }
      }
    }
  }
  if (CHECK) {
    console.log(`\n照合結果${GAS ? '（GAS版の流れ）' : ''}：一致 ${okCount} ／ 不一致・エラー ${ng}`);
    process.exit(ng ? 1 : 0);
  } else {
    console.log(`基準出力を ${written} ファイル保存しました（${path.relative(ROOT, SNAP_DIR)}）。エラー ${ng}`);
    process.exit(ng ? 1 : 0);
  }
})();
