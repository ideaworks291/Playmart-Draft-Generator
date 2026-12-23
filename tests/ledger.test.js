// 商品台帳（GAS版の確定リスト）のテスト。設計：docs/ledger-design.md
//
// 確かめること：
//   A. 台帳の読み書き（gas/Ledger.gs を直接呼ぶ）
//      保存・重複の確認・上書き・取消・CSV出力の確定・同じCSVの作り直し・入力の確認・列の並びが崩れたとき止まる
//   B. ツールの画面から（偽の google.script.run 経由。2人が同じ台帳を使う）
//      見立価格・登録者の表示・他の人の登録を知らせる・CSVがブラウザ保存版と1文字も違わない・
//      二度押し・通信エラーで入力を失わない・取消・GitHub Pages版は今までどおり
// 前提：npm run build:gas 済み

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { createGas, installScriptRun } = require('./gas-harness');

let ok = 0, ng = 0;
function check(label, cond, detail = '') {
  if (cond) ok++;
  else { ng++; console.error(`NG ${label}${detail ? `\n    ${detail}` : ''}`); }
}
const flush = async () => { for (let i = 0; i < 15; i++) await new Promise(r => setTimeout(r, 2)); };

const BASE_ITEM = {
  mgmtNumber: '1001', store: 'sachiura', title: 'テスト商品', category: 'オーディオ', rank: 'B', pattern: 'A',
  startPrice: '3000', estimatePrice: '', carrier: 'ヤマト運輸', shippingSize: '100', shippingGroup: '',
  yahooState: '目立った傷や汚れなし', memo: '商品ランク：B', description: '<b>説明</b>',
};
const item = o => Object.assign({}, BASE_ITEM, o);
const plain = v => JSON.parse(JSON.stringify(v));
function ledgerRows(ss) {
  const sh = ss.getSheetByName('商品台帳');
  const keys = sh.cells[0];
  return sh.cells.slice(2).filter(r => r && r[0]).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] || ''])));
}
const rowOf = (ss, no) => ledgerRows(ss).find(r => r.mgmtNumber === no);
function throwsWith(fn, re) { try { fn(); return false; } catch (e) { return re.test(e.message); } }

// ===== ページを開く部品 =====
async function openLedgerPage(g, { user, store = 'sachiura', offline, confirmAnswers } = {}) {
  const html = g.gas.doGet({ parameter: { store } }).getContent();
  const alerts = [], confirms = [];
  let calls;
  const vc = new VirtualConsole();
  const errors = [];
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const dom = new JSDOM(html, {
    url: 'https://n-test.googleusercontent.com/userCodeAppPanel', runScripts: 'dangerously', virtualConsole: vc,
    beforeParse(win) {
      calls = installScriptRun(win, g, { user, offline });
      win.alert = m => alerts.push(String(m));
      win.confirm = m => { confirms.push(String(m)); return confirmAnswers && confirmAnswers.length ? confirmAnswers.shift() : true; };
    },
  });
  const w = dom.window;
  if (w.document.readyState !== 'complete') await new Promise(res => w.addEventListener('load', res));
  await flush();
  return { w, d: w.document, alerts, confirms, calls, errors };
}
async function openPagesVersion(store = 'sachiura') {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf-8');
  const dom = new JSDOM(html, { url: `https://example.test/?store=${store}`, runScripts: 'dangerously', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.alert = () => {}; w.confirm = () => true;
  if (w.document.readyState !== 'complete') await new Promise(res => w.addEventListener('load', res));
  return { w, d: w.document };
}
// 商品を1つ入力する（オーディオ・その拠点の最初の配送方法・100サイズ）
function fill(p, no, title, est = '') {
  const { w, d } = p;
  w.resetAll();
  w.selCat(d.querySelector('.cat-btn[data-v="audio"]'));
  const st = w.eval('STORE');
  d.querySelectorAll('input[name=carrier]').forEach(r => { r.checked = r.value === st.defaultCarrier; });
  w.onCarrierChange();
  d.getElementById('size-input').value = '100';
  d.getElementById('mgmt-number-input').value = no;
  d.getElementById('yahoo-title-input').value = title;
  d.getElementById('estimate-price-input').value = est;
}
// CSVのダウンロードを横取りして中身（文字）を返す。CSVを出す操作 action を実行する
async function captureCsv(p, action) {
  const { w } = p;
  const files = [];
  w.Blob = function (parts) { files.push(Buffer.from(parts[0].buffer || parts[0]).toString('utf-8')); return {}; };
  w.URL.createObjectURL = () => 'blob://test';
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () {};
  await action();
  await flush();
  return files;
}
const visible = (d, id) => !d.getElementById(id).classList.contains('hidden');

(async () => {
  // ================= A. 台帳の読み書き =================
  {
    const g = createGas();
    const { gas, ss, state } = g;
    const first = plain(gas.ledgerList('sachiura'));
    const sh = ss.getSheetByName('商品台帳');
    check('A 最初に読むと台帳シートを作る（空のリスト）', sh && first.items.length === 0);
    check('A 台帳シートは1行目＝列名・2行目＝説明・書式なしテキスト・2行目まで固定',
      sh.cells[0][0] === 'mgmtNumber' && sh.cells[1][0] === '管理番号' && sh.formats.some(f => f.f === '@') && sh.frozen === 2);

    g.setUser('tanaka@example.test');
    const r1 = plain(gas.ledgerSave(item({ estimatePrice: '15000' }), { overwrite: false }));
    const row1 = rowOf(ss, '1001');
    check('A 保存：1行できる（下書き済・登録者・日時・見立価格）', r1.ok && row1.status === '下書き済' && row1.createdBy === 'tanaka@example.test'
      && row1.createdAt.startsWith('2026-12-16') && row1.estimatePrice === '15000' && row1.description === '<b>説明</b>', JSON.stringify(row1));
    check('A ツールから来た登録者・状態は使わない', (() => {
      gas.ledgerSave(item({ mgmtNumber: '1009', createdBy: 'うそ', status: '落札' }), {});
      const r = rowOf(ss, '1009'); return r.createdBy === 'tanaka@example.test' && r.status === '下書き済';
    })());

    g.setUser('suzuki@example.test');
    const c1 = plain(gas.ledgerSave(item({ title: '別の内容' }), { overwrite: false }));
    check('A 同じ管理番号：上書きの了承がなければ書かずに、登録者・日時・状態を返す',
      c1.conflict && c1.conflict.createdBy === 'tanaka@example.test' && c1.conflict.status === '下書き済' && rowOf(ss, '1001').title === 'テスト商品');
    const o1 = plain(gas.ledgerSave(item({ title: '別の内容' }), { overwrite: true }));
    const row1b = rowOf(ss, '1001');
    check('A 上書き：内容と更新者が変わり、登録者は残る', o1.ok && o1.overwritten && row1b.title === '別の内容'
      && row1b.createdBy === 'tanaka@example.test' && row1b.updatedBy === 'suzuki@example.test' && ledgerRows(ss).filter(r => r.mgmtNumber === '1001').length === 1);

    gas.ledgerSave(item({ mgmtNumber: '1002', store: 'osaka', title: '大阪の商品' }), {});
    check('A 一覧はその拠点の分だけ', plain(gas.ledgerList('sachiura')).items.map(i => i.mgmtNumber).join() === '1001,1009'
      && plain(gas.ledgerList('osaka')).items.map(i => i.mgmtNumber).join() === '1002');
    check('A 一覧に説明HTML・メモも入る（CSVを作れる）', plain(gas.ledgerList('sachiura')).items[0].description === '<b>説明</b>');

    gas.ledgerSave(item({ mgmtNumber: '1003', title: '=SUM(1,2)' }), {});
    check('A 「=」で始まる値も式にならず、そのまま読み戻せる', rowOf(ss, '1003').title === '=SUM(1,2)');

    check('A 入力の確認：タイトルが空', throwsWith(() => gas.ledgerSave(item({ mgmtNumber: '1100', title: ' ' }), {}), /タイトル/));
    check('A 入力の確認：見立価格が数字でない', throwsWith(() => gas.ledgerSave(item({ mgmtNumber: '1100', estimatePrice: '1万' }), {}), /見立価格/));
    check('A 入力の確認：管理番号に空白', throwsWith(() => gas.ledgerSave(item({ mgmtNumber: '11 00' }), {}), /管理番号/));
    check('A 入力の確認：拠点がおかしい', throwsWith(() => gas.ledgerSave(item({ mgmtNumber: '1100', store: 'X!' }), {}), /拠点/));
    check('A 入力の確認：説明HTMLが1セルに入らない', throwsWith(() => gas.ledgerSave(item({ mgmtNumber: '1100', description: 'あ'.repeat(50001) }), {}), /長すぎ/));
    check('A 入力の確認で止めたときは何も書かない', !rowOf(ss, '1100'));

    // 取消
    const list = plain(gas.ledgerList('sachiura')).items;
    const it1003 = list.find(i => i.mgmtNumber === '1003');
    check('A 取消：画面を出した後に他の人が直していたら止める', plain(gas.ledgerCancel('1003', '2000-01-01 00:00:00.000')).conflict && rowOf(ss, '1003').status === '下書き済');
    check('A 取消：行は残して「取消」にする', plain(gas.ledgerCancel('1003', it1003.updatedAt)).ok && rowOf(ss, '1003').status === '取消'
      && !plain(gas.ledgerList('sachiura')).items.some(i => i.mgmtNumber === '1003'));
    gas.ledgerSave(item({ mgmtNumber: '1003', title: '戻した' }), { overwrite: true });
    check('A 取消した番号はもう一度追加すると下書き済に戻る', rowOf(ss, '1003').status === '下書き済');

    // CSV出力
    ['1101', '1102', '1103'].forEach(no => gas.ledgerSave(item({ mgmtNumber: no, title: '出力' + no }), {}));
    const seen = plain(gas.ledgerList('sachiura')).items.filter(i => i.mgmtNumber.startsWith('11'));
    gas.ledgerSave(item({ mgmtNumber: '1102', title: '後から直した' }), { overwrite: true });
    gas.ledgerSave(item({ mgmtNumber: '1104', title: '後から追加' }), {});
    g.setUser('sato@example.test');
    const ex = plain(gas.ledgerExport('sachiura', seen.map(i => ({ mgmtNumber: i.mgmtNumber, updatedAt: i.updatedAt }))));
    check('A CSV出力：画面に出ていた内容のものだけ出す（後から直した・追加した分は出さない）',
      ex.items.map(i => i.mgmtNumber).join() === '1101,1103' && ex.skipped.length === 1 && /直しました/.test(ex.skipped[0].reason)
      && !ex.items.some(i => i.mgmtNumber === '1104'), JSON.stringify(ex.skipped));
    check('A CSV出力：出した行は CSV出力済・出力の回・出力者・日時', ['1101', '1103'].every(no => {
      const r = rowOf(ss, no); return r.status === 'CSV出力済' && r.exportId === ex.exportId && r.exportedBy === 'sato@example.test' && r.exportedAt;
    }) && rowOf(ss, '1102').status === '下書き済' && rowOf(ss, '1104').status === '下書き済');
    check('A CSV出力：返す行に説明HTMLが入っている', ex.items.every(i => i.description === '<b>説明</b>'));
    const ex2 = plain(gas.ledgerExport('sachiura', seen.map(i => ({ mgmtNumber: i.mgmtNumber, updatedAt: i.updatedAt }))));
    check('A CSV出力：同じ行をもう一度出そうとしても出さない（2人がほぼ同時に押しても二重出品しない）',
      ex2.items.length === 0 && ex2.skipped.some(s => /先に「CSV出力済」/.test(s.reason)));
    const batch = plain(gas.ledgerExportBatch(ex.exportId));
    check('A 同じCSVの作り直し：同じ回の行を同じ順で返す', JSON.stringify(batch.items) === JSON.stringify(ex.items));
    check('A CSV出力済を上書きすると下書き済に戻り、出力の記録は消える', (() => {
      gas.ledgerSave(item({ mgmtNumber: '1101', title: '直した' }), { overwrite: true });
      const r = rowOf(ss, '1101'); return r.status === '下書き済' && r.exportId === '' && r.createdBy === 'suzuki@example.test';
    })());

    // 出品後は上書きできない
    const sh2 = ss.getSheetByName('商品台帳');
    const r1103 = sh2.cells.findIndex(r => r && r[0] === '1103');
    sh2.cells[r1103][sh2.cells[0].indexOf('status')] = '出品済';
    const refused = plain(gas.ledgerSave(item({ mgmtNumber: '1103' }), { overwrite: true }));
    check('A 出品済の行は上書きを断る', refused.refused && /出品済/.test(refused.refused) && rowOf(ss, '1103').title === '出力1103');

    // 列の並びが崩れたら止まる・ロックは必ず解放
    sh2.cells[0][3] = 'category';
    check('A 列の並びが変わっていたら書かずに止める', throwsWith(() => gas.ledgerSave(item({ mgmtNumber: '1200' }), {}), /列の名前/) && !rowOf(ss, '1200'));
    check('A エラーで止まってもロックは解放される（次の人が待たされ続けない）', state.lockHeld === false);
    sh2.cells[0][3] = 'title';
  }

  // ================= B. ツールの画面から =================
  {
    // GitHub Pages版は今までどおり（台帳の画面部品は出ない）
    const pages = await openPagesVersion();
    check('B Pages版：見立価格の欄は出ない', !visible(pages.d, 'estimate-price-area'));
    check('B Pages版：登録者の列・読み直しボタンは出ない、全消去は出る',
      !visible(pages.d, 'confirmed-col-by') && !visible(pages.d, 'ledger-refresh-btn') && visible(pages.d, 'confirmed-clear-btn'));
    // カードごと隠れていないかも見る（中の部品だけ見ると、画面に出ていないことに気づけない。2026-12-23 に実際に起きた）
    const cardShown = (p, id) => p.w.getComputedStyle(p.d.getElementById(id)).display !== 'none';
    check('B Pages版：CSV連携は一時停止のまま（出品情報・確定リストのカードを出さない）',
      !cardShown(pages, 'yahoo-listing-card') && !cardShown(pages, 'confirmed-list-container'));
    pages.w.close();

    const g = createGas();
    g.gas.setupMasterSheets();
    const tanaka = await openLedgerPage(g, { user: 'tanaka@example.test' });
    check('B GAS版：台帳の画面部品が出る（見立価格・登録者の列・読み直し）、全消去は出ない',
      visible(tanaka.d, 'estimate-price-area') && visible(tanaka.d, 'confirmed-col-by') && visible(tanaka.d, 'ledger-refresh-btn') && !visible(tanaka.d, 'confirmed-clear-btn'));
    check('B GAS版：出品情報（管理番号・タイトル）と確定リストのカードが画面に出る', cardShown(tanaka, 'yahoo-listing-card') && cardShown(tanaka, 'confirmed-list-container'));
    check('B GAS版：開くと台帳を読む', tanaka.calls.some(c => c.name === 'ledgerList' && c.args[0] === 'sachiura') && /台帳から読み込みました/.test(tanaka.d.getElementById('ledger-status').textContent));
    check('B GAS版：ページの読み込みでエラーなし', tanaka.errors.length === 0, tanaka.errors.join(' / '));

    fill(tanaka, '2001', 'テストアンプ 2001', '１５,０００円');
    tanaka.w.addToConfirmedList();
    await flush();
    const r2001 = rowOf(g.ss, '2001');
    check('B 追加：台帳に保存（見立価格は全角・カンマ・円を直して数字に）', r2001 && r2001.estimatePrice === '15000' && r2001.createdBy === 'tanaka@example.test', JSON.stringify(r2001 && r2001.estimatePrice));
    check('B 追加：台帳にメモ・カテゴリ・配送方法・開始価格・説明HTMLも残る', r2001.memo.startsWith('商品ランク：') && r2001.category === 'オーディオ'
      && r2001.carrier === 'ヤマト運輸' && r2001.startPrice === '3000' && r2001.description === tanaka.w.eval('yahooHTML'));
    check('B 追加：リストに出る（登録者つき）', tanaka.d.getElementById('confirmed-count').textContent === '1' && /tanaka/.test(tanaka.d.getElementById('confirmed-list-tbody').textContent));
    // 「次の商品へ」の確認（v2026.12.18-memofix5）と台帳への保存の組み合わせ
    const touch = p => p.d.getElementById('yahoo-title-input').dispatchEvent(new p.w.Event('input', { bubbles: true }));
    const asks = p => { const n = p.confirms.length; p.w.confirmReset(); return p.confirms.length > n; };
    fill(tanaka, '2001', 'テストアンプ 2001', '15000');
    touch(tanaka);
    check('B 次の商品へ：台帳に保存していない入力があれば確認する', asks(tanaka));
    tanaka.w.addToConfirmedList();
    check('B 次の商品へ：保存の結果を待っている間は確認する', asks(tanaka));
    await flush();
    check('B 次の商品へ：台帳に保存した後は確認しない', !asks(tanaka) && rowOf(g.ss, '2001').title === 'テストアンプ 2001');
    touch(tanaka);
    tanaka.w.addToConfirmedList();
    touch(tanaka);
    await flush();
    check('B 次の商品へ：保存を待つ間に触った入力は「未コピー」のまま', asks(tanaka));
    tanaka.w.resetAll();
    check('B リセットで見立価格も空になる', tanaka.d.getElementById('estimate-price-input').value === '');

    fill(tanaka, '2009', 'だめな見立価格', '1万');
    const before = tanaka.calls.length;
    tanaka.w.addToConfirmedList();
    await flush();
    check('B 見立価格が数字でなければ保存しない', tanaka.alerts.some(a => /見立価格/.test(a)) && tanaka.calls.length === before && !rowOf(g.ss, '2009'));

    // 2人目
    const suzuki = await openLedgerPage(g, { user: 'suzuki@example.test', confirmAnswers: [false] });
    check('B 2人目：開くと1人目の追加分が見える（拠点の全員で共有）', suzuki.d.getElementById('confirmed-count').textContent === '1');
    fill(suzuki, '2001', '別の人が同じ番号', '');
    touch(suzuki);
    suzuki.w.addToConfirmedList();
    await flush();
    check('B 2人目：同じ管理番号は、誰がいつ登録したかを見せて上書きするか聞く', /tanaka さんが .*登録済み/.test(suzuki.confirms[0] || '') && /上書きしますか/.test(suzuki.confirms[0] || ''), suzuki.confirms[0]);
    check('B 2人目：上書きしないと答えたら台帳は変わらない', rowOf(g.ss, '2001').title === 'テストアンプ 2001');
    check('B 次の商品へ：上書きをやめたとき（保存していない）は確認する', asks(suzuki));

    // 同時に追加（別の番号）
    fill(tanaka, '2002', '同時A', '');
    tanaka.w.addToConfirmedList();
    fill(suzuki, '2003', '同時B', '8000');
    suzuki.w.addToConfirmedList();
    await flush();
    check('B 2人がほぼ同時に追加しても両方残る', rowOf(g.ss, '2002') && rowOf(g.ss, '2003') && ledgerRows(g.ss).length === 3 && g.state.lockHeld === false);

    // CSV：ブラウザ保存版と1文字も違わない
    await suzuki.w.ledgerRefresh();
    const pages2 = await openPagesVersion();
    for (const [no, title, est] of [['2001', 'テストアンプ 2001', ''], ['2002', '同時A', ''], ['2003', '同時B', '']]) {
      fill(pages2, no, title, est);
      pages2.w.addToConfirmedList();
    }
    const pagesCsv = await captureCsv(pages2, async () => pages2.w.downloadConfirmedCsv());
    pages2.w.close();
    const exportCalls = () => suzuki.calls.filter(c => c.name === 'ledgerExport').length;
    const ledgerCsv = await captureCsv(suzuki, async () => { suzuki.w.downloadConfirmedCsv(); suzuki.w.downloadConfirmedCsv(); });
    check('B CSV：二度押ししても台帳への出力は1回だけ', exportCalls() === 1 && ledgerCsv.length === 1);
    check('B CSV：中身がある（見出し＋3件、各53列の説明HTML入り）', !!ledgerCsv[0] && ledgerCsv[0].split('\r\n').length === 4
      && ['2001', '2002', '2003'].every(no => ledgerCsv[0].includes('\r\n' + no + ',')) && ledgerCsv[0].includes('<'));
    check('B CSV：台帳から作ったCSVが、ブラウザ保存版のCSVと1文字も違わない', !!pagesCsv[0] && ledgerCsv[0] === pagesCsv[0],
      `台帳版 ${ledgerCsv[0] && ledgerCsv[0].length}文字／Pages版 ${pagesCsv[0] && pagesCsv[0].length}文字`);
    check('B CSV：出した後はリストが空になり、台帳は CSV出力済', suzuki.d.getElementById('confirmed-count').textContent === '0'
      && ['2001', '2002', '2003'].every(no => rowOf(g.ss, no).status === 'CSV出力済'));
    check('B CSV：「同じCSVをもう一度」が出る', visible(suzuki.d, 'ledger-redownload'));
    const again = await captureCsv(suzuki, async () => suzuki.w.ledgerRedownload());
    check('B 同じCSVをもう一度ダウンロードすると同じ中身', again[0] === ledgerCsv[0]);
    await tanaka.w.ledgerRefresh();
    check('B 1人目も読み直すと空（他の人の出力が反映される）', tanaka.d.getElementById('confirmed-count').textContent === '0');

    // 通信エラー
    let offline = true;
    const sato = await openLedgerPage(g, { user: 'sato@example.test', offline: () => offline });
    check('B 通信エラー：開いたときに読めなければ知らせる', /台帳を読み込めませんでした/.test(sato.d.getElementById('ledger-status').textContent));
    fill(sato, '2004', '通信エラー中', '5000');
    touch(sato);
    sato.w.addToConfirmedList();
    await flush();
    check('B 通信エラー：保存できなかったと知らせ、入力をブラウザに残して赤字で出す', sato.alerts.some(a => /保存できませんでした/.test(a))
      && visible(sato.d, 'ledger-pending') && sato.d.getElementById('ledger-pending-numbers').textContent === '2004' && !rowOf(g.ss, '2004'));
    check('B 次の商品へ：通信エラーでもブラウザに残した商品は確認しない', !asks(sato));
    offline = false;
    await sato.w.ledgerResendPending();
    await flush();
    check('B 通信が戻って「もう一度保存する」で台帳に入り、赤字が消える', rowOf(g.ss, '2004') && rowOf(g.ss, '2004').estimatePrice === '5000' && !visible(sato.d, 'ledger-pending'));

    // 取消
    const idx = sato.w.eval('confirmedItems').findIndex(i => i.mgmtNumber === '2004');
    sato.w.removeConfirmedItem(idx);
    await flush();
    check('B 削除ボタン：確認のうえ台帳では「取消」（行は残る）', /取消/.test(sato.confirms[0] || '') && rowOf(g.ss, '2004').status === '取消' && sato.d.getElementById('confirmed-count').textContent === '0');

    [tanaka, suzuki, sato].forEach(p => p.w.close());
  }

  // ================= C. 集計シート =================
  // 式の計算そのものは本物のスプレッドシートでしか確かめられない。ここでは「正しい列・状態を参照しているか」
  // 「人が直した内容を消さないか」を確かめる（列の並びがずれると、別の列を数える見えない事故になるため）
  {
    const { gas, ss } = createGas();
    const msg = gas.setupSummarySheet();
    const sh = ss.getSheetByName('集計');
    check('C 集計シートを作る（参照先の商品台帳も先に作る）', sh && ss.getSheetByName('商品台帳') && /作ったシート：集計、結果集計、要対応/.test(msg));
    const stores = plain(gas.readMasters_().masters.stores);
    const keys = Object.keys(stores);
    const mapRows = keys.map((k, i) => [sh.get(5 + i, 1), sh.get(5 + i, 2)]);
    check('C 拠点の表示名の表：全拠点・短い名前', keys.length >= 3 && mapRows.every((r, i) => r[0] === keys[i] && r[1] === (stores[keys[i]].shortName || stores[keys[i]].storeName)),
      JSON.stringify(mapRows));
    const tableRow = 5 + keys.length + 2;
    const total = sh.get(tableRow, 1), byStore = sh.get(tableRow, 5);
    check('C 左の表（日付・全拠点合計）と右の表（拠点別）の式が同じ行にある（エラーは隠さない）', /^=IF\(COUNTA\(.*QUERY\(/.test(total) && /^=IF\(COUNTA\(.*QUERY\(/.test(byStore) && /pivot Col2/.test(byStore));
    // 並べ替えに使う列を select で取り出していないと、本物のシートで #VALUE! になる（2026-12-23 に実際に起きた）
    const res = ss.getSheetByName('結果集計');
    check('C 日付順に並べる式は、日付の列も取り出している（全部の表）',
      [total, byStore, res.get(4, 1), res.get(4, 6)].every(f => /order by Col1 desc/.test(f) && /"select Col1, /.test(f)));
    // 台帳の1行目から列の位置を求め、式の参照と照らし合わせる
    const ledger = ss.getSheetByName('商品台帳');
    const letterOf = key => { for (let c = 1; c <= 40; c++) if (ledger.get(1, c) === key) return String.fromCharCode(64 + c); return '?'; };
    const refOk = f => [['exportedAt', 'LEFT('], ['listedAt', 'LEFT('], ['store', 'VLOOKUP('], ['estimatePrice', 'VALUE('], ['status', 'MATCH(']]
      .every(([k, fn]) => f.includes(`${fn}'商品台帳'!${letterOf(k)}3:${letterOf(k)}`));
    check('C 式が台帳の正しい列（CSV出力日・拠点・見立価格・状態）を参照している', refOk(total) && refOk(byStore), `${letterOf('exportedAt')} ${letterOf('estimatePrice')}`);
    check('C 数える状態は CSV出力済・出品済・落札・未落札（下書き済・取消は数えない）',
      [total, byStore].every(f => f.includes('{"CSV出力済","出品済","落札","未落札"}') && !f.includes('下書き済') && !f.includes('取消')));
    check('C 表示名の表の範囲が全拠点を含む', total.includes(`$A$5:$B$${4 + keys.length}`) && byStore.includes(`$A$5:$B$${4 + keys.length}`));
    const balanced = f => { let d = 0; for (const ch of f.replace(/"[^"]*"/g, '')) { if (ch === '(') d++; if (ch === ')') d--; if (d < 0) return false; } return d === 0 && (f.match(/"/g) || []).length % 2 === 0; };
    check('C 式のかっこ・引用符が閉じている', balanced(total) && balanced(byStore));
    check('C 式のセルは書式なしテキストにしない（式が文字のまま出るのを防ぐ）',
      !sh.formats.some(fm => fm.f === '@' && tableRow >= fm.r && tableRow < fm.r + fm.nr && (fm.c <= 5 && 5 < fm.c + fm.nc || fm.c === 1)));
    sh.set(5, 2, '幸浦（直した名前）');
    const again = gas.setupSummarySheet();
    check('C もう一度実行しても、すでにある集計シートは触らない（直した表示名が残る）', /触っていない/.test(again) && sh.get(5, 2) === '幸浦（直した名前）');
    check('C スプレッドシートの外（FY27販売進捗など）を開く処理がない', !/openById|openByUrl/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'Ledger.gs'), 'utf8')));
  }

  console.log(`\n商品台帳：合格 ${ok} ／ 不合格 ${ng}`);
  process.exit(ng ? 1 : 0);
})();
