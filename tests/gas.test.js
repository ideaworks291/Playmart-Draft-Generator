// GAS版（スプレッドシートの拠点マスタ・文言マスタ）のテスト
//
// 確かめること：
//   1. シートに書き出して読み戻すと、元の拠点・文言・他店舗リンクと同じになる（写し間違いがない）
//   2. シートを直すと、ツールの説明文にその通り反映される
//   3. シートの書き間違い（差し込みの名前の打ち間違い・閉じ忘れ・TRUE/FALSE以外・配送方法の誤り等）は
//      ツールを開かせずに、どこが悪いかを出す（間違った文言のまま出品する事故を防ぐ）
//   4. シートを作る処理は、すでにあるシートを上書きしない
//   5. GAS版のページで ?store= ?ranks= がパラメータ経由で効く・トップページのタイルがWebアプリのURLへ移る
// 前提：npm run build:gas 済み（gas/Index.html・gas/Defaults.gs が最新）

const { JSDOM, VirtualConsole } = require('jsdom');
const { createGas, BASE_URL } = require('./gas-harness');

let ok = 0, ng = 0;
function check(label, cond, detail = '') {
  if (cond) ok++;
  else { ng++; console.error(`NG ${label}${detail ? `\n    ${detail}` : ''}`); }
}
const plain = v => JSON.parse(JSON.stringify(v)); // vm の中で作ったものを普通の値にそろえる

// 空欄・FALSE・空の一覧・null と「項目なし」を同じとみなして比べる（シートでは区別できないため）
function normStores(stores) {
  const out = {};
  for (const [k, s] of Object.entries(stores)) {
    out[k] = {};
    // 列の並び（シートの列順）と元の書き順は違ってよいので、名前順にそろえて比べる
    for (const [f, v] of Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (v === '' || v === false || v === null || (Array.isArray(v) && !v.length)) continue;
      out[k][f] = v;
    }
  }
  return out;
}

async function openPage(html) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const dom = new JSDOM(html, { url: 'https://n-test.googleusercontent.com/userCodeAppPanel', runScripts: 'dangerously', virtualConsole: vc });
  dom.window.alert = () => {};
  dom.window.confirm = () => true;
  if (dom.window.document.readyState !== 'complete') await new Promise(res => dom.window.addEventListener('load', res));
  return { w: dom.window, d: dom.window.document, errors };
}
function generateAudio(p) {
  const { w, d } = p;
  w.selCat(d.querySelector('.cat-btn[data-v="audio"]'));
  const st = w.eval('STORE');
  d.querySelectorAll('input[name=carrier]').forEach(r => { r.checked = r.value === st.defaultCarrier; });
  w.onCarrierChange();
  const sel = d.getElementById('size-input');
  sel.value = [...sel.options].map(o => o.value).filter(Boolean).includes('100') ? '100' : [...sel.options].map(o => o.value).filter(Boolean)[0];
  w.generate();
  return w.eval('yahooHTML');
}
const isErrorPage = out => /シートの書き方に誤り/.test(out.getContent());

(async () => {
  // ===== 1. 書き出し → 読み戻しで元と同じ =====
  {
    const { gas } = createGas();
    const D = gas.DEFAULT_MASTERS;
    const problems = [], warnings = [];
    const stores = plain(gas.tableToStores(gas.storesToTable(D.stores, D.stores), D.stores, problems));
    const wording = plain(gas.tableToWording(gas.wordingToTable(D.wording), D.wording, problems, warnings));
    const links = plain(gas.tableToLinks(gas.linksToTable(D.otherStoreLinks), problems));
    check('読み戻し：書き方の誤りなし', problems.length === 0 && warnings.length === 0, problems.concat(warnings).join(' / '));
    check('読み戻し：拠点マスタが元と同じ', JSON.stringify(normStores(stores)) === JSON.stringify(normStores(plain(D.stores))));
    check('読み戻し：文言マスタが元と同じ（空白・改行も含めて）', JSON.stringify(wording) === JSON.stringify(plain(D.wording)));
    check('読み戻し：他店舗リンクが元と同じ', JSON.stringify(links) === JSON.stringify(plain(D.otherStoreLinks)));
    check('既定の内容に入力チェックの誤りがない', plain(gas.validateMasters({ stores, wording, otherStoreLinks: links })).length === 0,
      plain(gas.validateMasters({ stores, wording, otherStoreLinks: links })).join(' / '));
  }

  // ===== 4. シートを作る：初回は3枚作る、2回目は触らない =====
  {
    const { gas, ss, logs } = createGas();
    const before = gas.doGet({ parameter: { store: 'ishikawa' } });
    check('シートを作る前でも既定の内容で開ける', !isErrorPage(before) && before.getContent().includes('window.__PLAYMART_ENV__ = {'));
    const msg1 = gas.setupMasterSheets();
    check('初回：3枚のシートを作る', ['拠点マスタ', '文言マスタ', '他店舗リンク'].every(n => ss.getSheetByName(n)), msg1);
    check('作ったシートは書式なしテキスト・2行目まで固定', ss.getSheetByName('拠点マスタ').formats.some(f => f.f === '@') && ss.getSheetByName('拠点マスタ').frozen === 2);
    ss.getSheetByName('文言マスタ').setCell('warranty', 'text', '手で直した文');
    const msg2 = gas.setupMasterSheets();
    check('2回目：すでにあるシートは上書きしない', ss.getSheetByName('文言マスタ').cells.some(r => r && r[1] === '手で直した文') && /触っていない/.test(msg2), msg2);
    check('画面が使えないときは実行ログに結果を出す', logs.some(l => /作ったシート/.test(l)));
  }

  // ===== 2. シートを直すと説明文に反映される =====
  {
    const { gas, ss } = createGas();
    gas.setupMasterSheets();
    ss.getSheetByName('拠点マスタ').setCell('ishikawa', 'freqHz', '50');
    ss.getSheetByName('拠点マスタ').setCell('ishikawa', 'hasConveniPayment', 'FALSE');
    ss.getSheetByName('文言マスタ').setCell('warranty', 'text', '・テスト用の保証文（{{shippingArea}}）');
    ss.getSheetByName('他店舗リンク').setCell('横浜店', 'url', 'https://auctions.yahoo.co.jp/seller/TESTURL');
    const out = gas.doGet({ parameter: { store: 'ishikawa' } });
    check('直したシートで開ける', !isErrorPage(out));
    const p = await openPage(out.getContent());
    const html = generateAudio(p);
    check('反映：周波数（拠点マスタ）', html.includes('電源周波数：50Hzエリア'));
    check('反映：コンビニ決済なし（拠点マスタの TRUE/FALSE）', !html.includes('コンビニ決済'));
    check('反映：保証文と差し込み（文言マスタ）', html.includes('・テスト用の保証文（石川県）'));
    check('反映：他店舗リンク', html.includes('seller/TESTURL'));
    check('ページの読み込みでエラーなし', p.errors.length === 0, p.errors.join(' / '));
    p.w.close();
  }

  // ===== 3. 書き間違いはツールを開かせず、場所を出す =====
  const mistakes = [
    ['差し込みの名前の打ち間違い', ss => ss.getSheetByName('文言マスタ').setCell('tradeFlow', 'text', '連絡先：{{contactEmali}}'), /contactEmali.*拠点マスタにない名前/],
    ['出し分けの閉じ忘れ', ss => ss.getSheetByName('文言マスタ').setCell('payment', 'text', '{{#hasConveniPayment}}コンビニ'), /閉じる/],
    ['{{ }} の中に空白', ss => ss.getSheetByName('文言マスタ').setCell('payment', 'text', '{{ contactEmail }}'), /書き方が崩れて/],
    ['TRUE/FALSE の列に別の言葉', ss => ss.getSheetByName('拠点マスタ').setCell('osaka', 'hasConveniPayment', 'たぶん'), /TRUE か FALSE/],
    ['ツールにない配送方法', ss => ss.getSheetByName('拠点マスタ').setCell('sachiura', 'carriers', 'ヤマト運輸、福山通運'), /福山通運/],
    ['最初の配送方法が一覧にない', ss => ss.getSheetByName('拠点マスタ').setCell('sachiura', 'defaultCarrier', 'ゆうパック'), /defaultCarrier/],
    ['店舗名が空欄', ss => ss.getSheetByName('拠点マスタ').setCell('osaka', 'storeName', ''), /storeName/],
    ['配送グループ番号に数字以外', ss => ss.getSheetByName('拠点マスタ').setCell('ishikawa', 'shippingGroup.ゆうパック', '2番'), /数字だけ/],
    ['周波数が50/60以外', ss => ss.getSheetByName('拠点マスタ').setCell('ishikawa', 'freqHz', '55'), /freqHz/],
    ['質問対応が decline/accept 以外', ss => ss.getSheetByName('拠点マスタ').setCell('ishikawa', 'questionPolicy', 'ok'), /questionPolicy/],
    ['他店舗リンクのURLが https でない', ss => ss.getSheetByName('他店舗リンク').setCell('高松店', 'url', 'auctions.yahoo.co.jp/x'), /https/],
  ];
  for (const [label, breakIt, expect] of mistakes) {
    const { gas, ss } = createGas();
    gas.setupMasterSheets();
    breakIt(ss);
    const out = gas.doGet({ parameter: { store: 'ishikawa' } });
    check(`書き間違い：${label} → 開かせずに場所を出す`, isErrorPage(out) && expect.test(out.getContent()), out.getContent().replace(/<[^>]+>/g, ' ').slice(0, 300));
    check(`書き間違い：${label} → メニューのチェックでも出る`, expect.test(gas.checkMasters()));
  }
  { // 使っていないキーは開けるが注意を出す（打ち間違いの気づき用）
    const { gas, ss } = createGas();
    gas.setupMasterSheets();
    const sh = ss.getSheetByName('文言マスタ');
    sh.cells.push(['warrantyy', 'ゴミ', '']);
    check('使っていない文言キー → 開けるが注意を出す', !isErrorPage(gas.doGet({ parameter: {} })) && /warrantyy.*使っていない/.test(gas.checkMasters()));
  }

  // ===== 5. GAS版のページ：パラメータ・トップページ =====
  {
    const { gas } = createGas();
    gas.setupMasterSheets();
    const p1 = await openPage(gas.doGet({ parameter: { store: 'sachiura', ranks: 'new' } }).getContent());
    check('GAS版：?store= がパラメータで効く', p1.d.getElementById('header-store-name').textContent === 'ESR幸浦用');
    check('GAS版：?ranks=new がパラメータで効く', !!p1.d.querySelector('.rank-S'));
    p1.w.close();
    const p2 = await openPage(gas.doGet({ parameter: {} }).getContent());
    check('GAS版：店舗なしはトップページ', p2.d.getElementById('landing-overlay').style.display === 'flex');
    const tile = [...p2.d.querySelectorAll('#landing-tiles > *')].find(t => t.textContent === '大阪門真店');
    tile.click(); // jsdom は画面の移動をしないため、移動しようとした先を記録から確かめる
    check('GAS版：タイルでWebアプリのURL（?store=osaka）へ移ろうとする',
      p2.errors.some(e => /navigation/i.test(e)) && p2.w.eval('PAGE_ENV.baseUrl') === BASE_URL, p2.errors.join(' / '));
    p2.w.close();
    const p3 = await openPage(gas.doGet({ parameter: { store: 'nosuch' } }).getContent());
    check('GAS版：未登録の店舗は警告付きトップページ', !p3.d.getElementById('landing-warning').classList.contains('hidden'));
    p3.w.close();
  }

  console.log(`\nGAS版（スプレッドシート）：合格 ${ok} ／ 不合格 ${ng}`);
  process.exit(ng ? 1 : 0);
})();
