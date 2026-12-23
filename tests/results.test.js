// 出品結果の取り込み（gas/Results.gs・gas/Import.html）のテスト
//
// 画面に一覧を貼る／CSVを選ぶ → プレビュー → 反映 → 台帳、の流れ全体を偽のGASで確かめる。
// 貼る文字は、2026-12-23 に競りナビの「終了分」を実際にコピーした並び（IDの前が特殊な空白 nbsp）をまねたダミー。

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { createGas, installScriptRun } = require('./gas-harness');

let ok = 0, ng = 0;
function check(label, cond, detail = '') {
  if (cond) ok++; else { ng++; console.log(`  不合格：${label}${detail ? `\n    ${detail}` : ''}`); }
}
const plain = v => JSON.parse(JSON.stringify(v));
const settle = () => new Promise(r => setTimeout(r, 40));
const NB = '\u00a0';

function rowOf(ss, no) {
  const sh = ss.getSheetByName('商品台帳'), keys = sh.cells[0];
  const r = sh.cells.slice(2).find(x => x && x[0] === no);
  return r && Object.fromEntries(keys.map((k, i) => [k, r[i] || '']));
}
const set = (ss, no, obj) => Object.entries(obj).forEach(([k, v]) => ss.getSheetByName('商品台帳').setCell(no, k, v));
// 台帳に商品を入れてCSVを出した状態にする（出力日時は 2026-12-16 10:00台）
function seed(g, numbers) {
  numbers.forEach(no => g.gas.ledgerSave({ mgmtNumber: no, store: 'sachiura', title: `テスト商品 ${no}`, category: 'オーディオ', rank: 'C', pattern: 'A',
    startPrice: '3000', estimatePrice: '5000', carrier: 'ヤマト運輸', memo: `メモ${no}`, description: `<b>${no}</b>` }, {}));
  const items = plain(g.gas.ledgerList('sachiura')).items;
  g.gas.ledgerExport('sachiura', items.map(i => ({ mgmtNumber: i.mgmtNumber, updatedAt: i.updatedAt })));
}
const split = d => { const [ymd, hm] = d.split(' '), [y, m, dd] = ymd.split('-'); return `${y}\n\n${m}/${dd}\n\n${hm}`; };
// 競りナビの一覧をページごとコピーした文字
function listText(kind, items, { total = items.length, from = 1, shown = items.length } = {}) {
  return `ストアクリエイターPro\nストア名：テスト店\t\nYahoo!オークション競りナビ - ${kind}\n出品データ一覧\n出品予約中\n出品中\n終了分\n落札分\n${total}件中${from}〜${from + shown - 1}件を表示しています。\n画像\t\nタイトル並び替え\n\n`
    + items.map(i => `【G】${i.title || 'ギター 2026 1円'} ${i.no}\n\nオークションID${NB}${i.id}\n\n管理番号${NB}${i.no}\n\n再出品\n削除\n3,300円\t1\t0\t14\t\n`
      + (i.start ? `${split(i.start)}\n\n${split(i.end)}\n\n\n` : '\n')).join('')
    + `最初\n前\n1\n2\n次\n最後\n${total}件中${from}〜${from + shown - 1}件を表示しています。\n© LY Corporation\n`;
}
async function openImport(g, opts = {}) {
  let calls;
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, '..', 'gas', 'Import.html'), 'utf-8'), {
    runScripts: 'dangerously', virtualConsole: vc,
    beforeParse(w) { calls = installScriptRun(w, g, { user: 'tanaka@example.test', ...opts }); w.TextDecoder = TextDecoder; },
  });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  return {
    w, calls, errors, $,
    msg: () => $('message').textContent, sum: () => $('summary').textContent, canApply: () => !$('apply').classList.contains('hidden'),
    async paste(t) { w.startOver(); $('paste').value = t; $('paste').dispatchEvent(new w.Event('input')); await settle(); },
    async file(buf) {
      w.startOver();
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      Object.defineProperty($('file'), 'files', { configurable: true, value: [{ arrayBuffer: async () => new Uint8Array(ab).buffer }] });
      $('file').dispatchEvent(new w.Event('change')); await settle();
    },
    async apply() { $('apply').click(); await settle(); },
  };
}
const HEAD = 'LineId,ItemId,Title,UnitPrice,Quantity,OrderTime';
const csv = (rows, head = HEAD) => Buffer.from([head, ...rows].join('\r\n') + '\r\n', 'utf-8');

(async () => {
  // ================= A. 終了分 =================
  {
    const g = createGas(), { ss } = g;
    seed(g, ['3300001', '3300002', '3300003', '3300004']);
    const p = await openImport(g);
    const closed = [
      { no: '3300001', id: 'o1200000001', start: '2026-12-17 14:50', end: '2026-12-20 22:47' },
      { no: '3300002', id: 'w1200000002', start: '2026-12-17 14:51', end: '2026-12-20 22:48', title: '商品 1/2 サイズ' },
      { no: '3300004', id: 'w1100000004', start: '2026-11-01 10:00', end: '2026-11-05 22:00' }, // 前に出品したときの記録
      { no: '9999999', id: 'x1200000009', start: '2026-12-17 14:51', end: '2026-12-20 22:48' },
    ];
    await p.paste(listText('終了分', closed, { total: 191 }));
    check('A 画面のエラーなし', p.errors.length === 0, p.errors.join(' / '));
    check('A プレビュー：件数と内訳が出て、まだ台帳は変わらない', p.canApply() && /「未落札」にする：2 件/.test(p.sum()) && /台帳に無い.*1 件.*9999999/.test(p.sum()) && /変わらない.*1 件/.test(p.sum())
      && rowOf(ss, '3300001').status === 'CSV出力済', p.msg() + p.sum());
    check('A 続きのページがあることを知らせる', /191 件のうち 1〜4 件目/.test(p.sum()));
    const sent = JSON.stringify(p.calls);
    check('A 送るのは番号と日時だけ（商品名・ストア名は送らない）', !/ギター|サイズ|テスト店|3,300/.test(sent)
      && Object.keys(p.calls[0].args[1][0]).sort().join() === 'auctionId,endAt,listedAt,mgmtNumber', sent.slice(0, 200));
    await p.apply();
    const r1 = rowOf(ss, '3300001');
    check('A 反映：未落札・最初の出品日・終了日・オークションID・取込日時・更新者', r1.status === '未落札' && r1.listedAt === '2026-12-17 14:50' && r1.endAt === '2026-12-20 22:47'
      && r1.auctionId === 'o1200000001' && r1.resultAt && r1.updatedBy === 'tanaka@example.test' && r1.relistCount === '', JSON.stringify(r1));
    check('A 反映：ほかの列（タイトル・見立価格・メモ・説明HTML・CSV出力の記録）は変わらない', r1.title === 'テスト商品 3300001' && r1.estimatePrice === '5000' && r1.memo === 'メモ3300001' && r1.description === '<b>3300001</b>' && r1.exportId);
    check('A CSVを出す前に終わった記録では変えない', rowOf(ss, '3300004').status === 'CSV出力済' && rowOf(ss, '3300004').auctionId === '');
    check('A 台帳に無い番号の行は作らない', !rowOf(ss, '9999999'));
    await p.paste(listText('終了分', closed));
    check('A 同じものをもう一度取り込んでも変わらない', !p.canApply() && /変わるところはありません/.test(p.sum()));

    // 再出品
    await p.paste(listText('出品中', [{ no: '3300001', id: 'o1200000001' }, { no: '3300003', id: 'o1200000003' }]));
    await p.apply();
    check('A 出品中：未落札→出品済（再出品1回）、CSV出力済→出品済（0回）', rowOf(ss, '3300001').status === '出品済' && rowOf(ss, '3300001').relistCount === '1'
      && rowOf(ss, '3300003').status === '出品済' && rowOf(ss, '3300003').relistCount === '');
    await p.paste(listText('終了分', closed));
    check('A 再出品した後に、古い終了分を取り込んでも未落札に戻らない', !p.canApply() && rowOf(ss, '3300001').status === '出品済');
    await p.paste(listText('終了分', [
      { no: '3300001', id: 'o1200000001', start: '2026-12-17 14:50', end: '2026-12-20 22:47' },
      { no: '3300001', id: 'o1200000077', start: '2026-12-21 09:00', end: '2026-12-25 22:00' }]));
    await p.apply();
    const again = rowOf(ss, '3300001');
    check('A 同じ番号が2行：新しく終わった方で決め、出品日は最初のまま・再出品の回数が増える', again.status === '未落札' && again.endAt === '2026-12-25 22:00' && again.auctionId === 'o1200000077'
      && again.listedAt === '2026-12-17 14:50' && again.relistCount === '2', JSON.stringify(again));

    // 読み取りの誤りで止まる
    const stops = async (label, text, re) => { const n = p.calls.length; await p.paste(text); check(`A 止まる：${label}`, re.test(p.msg()) && !p.canApply() && p.calls.length === n, p.msg()); };
    const one = [closed[0]];
    await stops('どの画面か分からない（一部だけコピー）', listText('終了分', one).replace(/.*競りナビ.*\n/, ''), /どの画面/);
    await stops('落札分の一覧', listText('落札分', one), /落札分/);
    await stops('商品が無い', listText('出品中', []).replace(/0件中.*\n/g, ''), /1件も見つかりません/);
    await stops('画面の件数と読めた件数が違う', listText('終了分', one, { total: 5, shown: 5 }), /5 件あるのに、1 件/);
    await stops('終了日が読めない', listText('終了分', one).replace('22:47', '--'), /終了日を読み取れません/);
    await stops('管理番号の表示が変わった', listText('終了分', closed).replace('管理番号', '番号'), /4件中 3件だけ/);
    await p.paste(listText('終了分', [closed[0], { no: '', id: 'z1200000055', start: '2026-12-17 14:50', end: '2026-12-20 22:47' }]));
    check('A 管理番号が空の商品は飛ばして知らせる（次の文字を番号と間違えない）', /空の商品が 1 件/.test(p.sum()) && !/再出品/.test(JSON.stringify(p.calls.at(-1).args)), p.msg() + p.sum());
    p.w.close();
  }

  // ================= B. 注文データ（落札） =================
  {
    const g = createGas(), { ss } = g;
    seed(g, ['3300011', '3300012', '3300013', '3300014', '3300015', '3300016']);
    set(ss, '3300012', { auctionId: 'w1200000012', status: '出品済' });
    set(ss, '3300013', { auctionId: 'w1200000013', status: '未落札', endAt: '2026-12-18 22:00' });
    g.gas.ledgerSave({ mgmtNumber: '3300017', store: 'sachiura', title: '下書き 3300017', pattern: 'A', description: 'x' }, {});
    const p = await openImport(g);
    const rows = [
      '1,AUCTIONo1200000011,"ギター, ""美品"" 3300011",12000,1,2026/12/20 22:47:10',
      '1,AUCTIONw1200000012,番号なしの商品名,3000.0,2,2026/12/21 9:05:00',
      '1,AUCTIONw1200000013,別の番号 3300014,5000,1,2026/12/21 09:05:00',
      '1,AUCTIONw1200000015,ギター ３３０００１５,0,1,2026/12/21 09:05:00',
      '1,AUCTIONw1200000017,下書き 3300017,4000,1,2026/12/21 09:05:00',
      '1,AUCTIONw1200000099,よその商品 8888888,4000,1,2026/12/21 09:05:00',
      '1,shop-item-1,ショッピングの商品,900,1,2026/12/21 09:05:00',
    ];
    await p.file(csv(rows));
    check('B プレビュー：落札2・確認3・台帳に無い1・オークション以外1', /「落札」にする：2 件/.test(p.sum()) && /確認が必要.*3 件/.test(p.sum()) && /台帳に無い.*1 件.*8888888/.test(p.sum()) && /オークション以外の商品が 1 件/.test(p.sum()), p.msg() + p.sum());
    check('B 食い違い・価格0・下書き済は確認に回す', /3300013：.*食い違/.test(p.sum()) && /3300015：.*0です/.test(p.sum()) && /3300017：.*下書き済/.test(p.sum()));
    check('B 商品名は送らない', !/ギター|美品|番号なし/.test(JSON.stringify(p.calls)));
    await p.apply();
    const a = rowOf(ss, '3300011'), b = rowOf(ss, '3300012');
    check('B 商品名の末尾の番号で照合：落札・価格・日時・オークションID', a.status === '落札' && a.soldPrice === '12000' && a.endAt === '2026-12-20 22:47' && a.auctionId === 'o1200000011', JSON.stringify(a));
    check('B オークションIDで照合：価格×個数、時刻の桁をそろえる', b.status === '落札' && b.soldPrice === '6000' && b.endAt === '2026-12-21 09:05', JSON.stringify(b));
    check('B 確認が必要な商品は変えない', rowOf(ss, '3300013').status === '未落札' && rowOf(ss, '3300014').status === 'CSV出力済' && rowOf(ss, '3300015').status === 'CSV出力済' && rowOf(ss, '3300017').status === '下書き済');
    await p.file(csv(rows.slice(0, 2)));
    check('B 同じCSVをもう一度：変わらない', !p.canApply() && /変わらない.*2 件/.test(p.sum()));
    check('B 落札の行はツールから上書きできない', plain(g.gas.ledgerSave({ mgmtNumber: '3300011', store: 'sachiura', title: 'x 3300011', pattern: 'A', description: 'x' }, { overwrite: true })).refused);

    await p.paste(listText('終了分', [{ no: '3300011', id: 'o1200000011', start: '2026-12-17 14:50', end: '2026-12-20 22:47' }, { no: '3300012', id: 'w1100000012', start: '2026-12-17 14:50', end: '2026-12-18 22:47' }]));
    check('B 落札なのに終了分にある：確認に回す。前の出品の記録なら何もしない', !p.canApply() && /確認が必要.*1 件.*3300011/.test(p.sum()) && /変わらない.*1 件/.test(p.sum()), p.sum());
    await p.paste(listText('出品中', [{ no: '3300012', id: 'w1200000088' }]));
    check('B 落札なのに出品中にある：確認に回す', !p.canApply() && /確認が必要.*3300012/.test(p.sum()));

    // 注文日時が無い・Shift_JIS・日本語の列名
    const sjis = Buffer.concat([Buffer.from([0x8f, 0xa4, 0x95, 0x69, 0x83, 0x52, 0x81, 0x5b, 0x83, 0x68]), Buffer.from(','), Buffer.from([0x8f, 0xa4, 0x95, 0x69, 0x96, 0xbc]), // 商品コード,商品名
      Buffer.from(',UnitPrice,Quantity\r\nAUCTIONw1200000016,'), Buffer.from([0x8f, 0xa4, 0x95, 0x69]), Buffer.from(' 3300016,7000,1\r\n')]);
    await p.file(sjis);
    check('B Shift_JIS・日本語の列名でも読める。注文日時が無ければ知らせる', p.canApply() && /取り込んだ日を入れます/.test(p.sum()), p.msg());
    await p.apply();
    check('B 注文日時が無ければ終了日は取り込んだ日', rowOf(ss, '3300016').status === '落札' && rowOf(ss, '3300016').endAt === '2026-12-16', rowOf(ss, '3300016').endAt);

    // 止まる
    const stops = async (label, buf, re) => { const n = p.calls.length; await p.file(buf); check(`B 止まる：${label}`, re.test(p.msg()) && !p.canApply() && p.calls.length === n, p.msg()); };
    for (const h of ['ShipName', 'BillPhoneNumber', 'ShipAddress1', 'BillMailAddress', 'お届け先氏名'])
      await stops(`落札者の情報の列（${h}）`, csv(['1,AUCTIONo1200000011,x 3300011,100,1,,秘密'], `${HEAD},${h}`), /落札者の情報/);
    await stops('要る列が無い', csv(['1,2'], 'OrderId,Total'), /商品系情報/);
    await stops('価格が数字でない', csv(['1,AUCTIONo1200000011,x 3300011,abc,1,']), /2行目.*数字ではありません/);
    await stops('途中で切れたCSV', csv(['1,AUCTIONo1200000011,"x 3300011']), /途中で切れ/);
    await stops('オークションの商品が無い', csv(['1,shop-1,x,100,1,']), /オークションの商品/);
    p.w.close();
  }

  // ================= C. 同時操作・通信エラー・入力の確認 =================
  {
    const g = createGas(), { ss, gas, state } = g;
    seed(g, ['3300021', '3300022', '3300023']);
    let offline = false;
    const p = await openImport(g, { offline: () => offline });
    await p.paste(listText('出品中', [{ no: '3300021', id: 'o1200000021' }, { no: '3300022', id: 'o1200000022' }]));
    set(ss, '3300021', { status: '落札', soldPrice: '9000', auctionId: 'o1200000021' }); // 確認している間に、別の人が落札を取り込んだ
    await p.apply();
    check('C 確認している間に台帳が変わったら、書かずに見せ直す', /まだ反映していません/.test(p.msg()) && rowOf(ss, '3300021').status === '落札' && rowOf(ss, '3300022').status === 'CSV出力済' && p.canApply());
    await p.apply();
    check('C もう一度押すと、新しい内容で反映', rowOf(ss, '3300022').status === '出品済' && rowOf(ss, '3300021').status === '落札');
    await p.paste(listText('出品中', [{ no: '3300023', id: 'o1200000023' }]));
    offline = true;
    await p.apply();
    check('C 通信エラー：反映できたか分からないと伝え、やり直し方を出す', /反映できたか分かりません/.test(p.msg()) && rowOf(ss, '3300023').status === 'CSV出力済');
    offline = false;
    const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };
    check('C おかしな値は止める', throws(() => gas.resultsPreview('closed', [{ mgmtNumber: '1', auctionId: 'o1200000023', listedAt: 'x', endAt: 'y' }]), /1件目/)
      && throws(() => gas.resultsPreview('なに', [{}]), /種類/) && throws(() => gas.resultsPreview('sold', []), /ありません/));
    check('C 余分な値（名前など）が来ても捨てる', !JSON.stringify(gas.resultsClean_('selling', [{ mgmtNumber: '3300023', auctionId: 'o1200000023', name: '秘密' }])).includes('秘密'));
    check('C ロックは解放されている', state.lockHeld === false);
    p.w.close();

    // 量：1000件の台帳に200件
    const big = createGas();
    big.gas.ledgerSheet_();
    const sh = big.ss.getSheetByName('商品台帳'), keys = sh.cells[0];
    for (let i = 0; i < 1000; i++) sh.cells[2 + i] = keys.map(k => ({ mgmtNumber: String(4400000 + i), store: 'sachiura', status: 'CSV出力済', exportedAt: '2026-12-16 10:00:00.000' }[k] || ''));
    const q = await openImport(big);
    await q.paste(listText('終了分', Array.from({ length: 200 }, (_, i) => ({ no: String(4400000 + i * 5), id: `o13${String(i).padStart(8, '0')}`, start: '2026-12-17 14:50', end: '2026-12-20 22:47' }))));
    await q.apply();
    check('C 200件をまとめて反映', sh.cells.slice(2).filter(r => r[2] === '未落札').length === 200 && /200 件を台帳に/.test(q.msg()), q.msg());
    q.w.close();
  }

  // ================= D. 台帳の列・集計の式 =================
  {
    const { gas, ss } = createGas();
    check('D まとめて書く6列が、台帳でも隣どうし・同じ順', plain(gas.LEDGER_KEYS).join().includes(plain(gas.RESULT_BLOCK_KEYS).join()));
    check('D 更新者・更新日時が隣どうし', gas.LEDGER_KEYS.indexOf('updatedAt') === gas.LEDGER_KEYS.indexOf('updatedBy') + 1);
    check('D 長い2列（メモ・説明HTML）は最後のまま', plain(gas.LEDGER_KEYS).slice(-2).join() === 'memo,description');
    gas.setupSummarySheet();
    const header = ss.getSheetByName('商品台帳').cells[0];
    const nameAt = L => header[[...L].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1];
    const refs = f => [...new Set([...f.matchAll(/'商品台帳'!([A-Z]+)3:([A-Z]+)/g)].map(m => (m[1] === m[2] ? nameAt(m[1]) : '範囲の誤り')))].sort().join();
    const balanced = f => { let n = 0; for (const c of f.replace(/"[^"]*"/g, '')) { if (c === '(' || c === '{') n++; if (c === ')' || c === '}') n--; if (n < 0) return false; } return n === 0; };
    const res = ss.getSheetByName('結果集計'), act = ss.getSheetByName('要対応');
    check('D 結果集計の式：終了日・拠点・状態・落札価格を参照し、表示名は「集計」の表を使う', [res.get(4, 1), res.get(4, 6)].every(f => refs(f) === 'endAt,soldPrice,status,store' && balanced(f) && f.includes("'集計'!$A$5:$B$7")), res.get(4, 1));
    check('D 要対応の式：参照する列', refs(act.get(4, 1)) === 'exportedAt,exportedBy,mgmtNumber,status,store,title' && refs(act.get(4, 7)) === 'auctionId,endAt,estimatePrice,mgmtNumber,relistCount,status,store,title' && [act.get(4, 1), act.get(4, 7)].every(balanced));
    check('D どの式も、エラーを「なし」と見せかけない（IFERROR で全体を包まない）', [res.get(4, 1), res.get(4, 6), act.get(4, 1), act.get(4, 7)].every(f => f && !f.startsWith('=IFERROR')));
    // 「集計」だけ先にあるとき（拠点を1行足していた場合も、その表の終わりまで使う）
    delete ss.sheets['結果集計'];
    ss.getSheetByName('集計').set(8, 1, 'nagoya'); ss.getSheetByName('集計').set(8, 2, '名古屋');
    check('D 足りないシートだけ作る', /作ったシート：結果集計/.test(gas.setupSummarySheet()) && ss.getSheetByName('結果集計').get(4, 1).includes('$B$8'));
    const code = fs.readFileSync(path.join(__dirname, '..', 'gas', 'Code.gs'), 'utf8');
    const items = [...code.matchAll(/addItem\('[^']+', '(\w+)'\)/g)].map(m => m[1]);
    check('D メニューの関数がすべてある', items.includes('showImportDialog') && items.every(n => typeof gas[n] === 'function'), items.join());
    const src = fs.readFileSync(path.join(__dirname, '..', 'gas', 'Results.gs'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'gas', 'Import.html'), 'utf8');
    check('D 外のスプレッドシート・外部サイトにつなぐ処理がない', !/openById|openByUrl|UrlFetch|fetch\(|https?:\/\//.test(src));
  }

  console.log(`\n出品結果の取り込み：合格 ${ok} ／ 不合格 ${ng}`);
  process.exit(ng ? 1 : 0);
})();
