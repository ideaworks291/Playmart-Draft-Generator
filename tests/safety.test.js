// 事故防止の仕組みのテスト（全拠点）
//
// なぜ必要か：統合で拠点ごとの分岐（配送方法の一覧・既定のモード・直接引取の三辺など）が増えた。
// 既存の事故防止の仕組みが、新しく入った幸浦（?store=sachiura）を含むどの拠点でも効いているかを確かめる。
//   1. 未登録の ?store= は石川小松として動かさず、店舗選択のトップページを出す
//   2. syncUIOnLoad：ブラウザが選択状態だけ復元した（onchange が走らない）状態でも、表示が選択に合う
//   3. 入力値の範囲チェック：範囲外・未入力は生成を止め、clearOutputsWithError で前の出力を残さない
//   4. カテゴリを変えると外観・動作の自由記入が消える（同じカテゴリを押し直しても消えない）
//   5. resetAll：何を入れた後でも、リセット後の生成結果が「開いた直後」と1文字も違わない
//   6. ③メモ貼付と公開文の事故防止（2026-12-17 追加）：取りこぼしたらコピーしない・止まった理由を出す・
//      読点入りの項目や場所2つの外装が往復で崩れない・二重文や「?mm」「約kg」を公開文に出さない
//   7. 入力の取りこぼし（2026-12-18 追加）：知らないカテゴリ・自由記入の「|」「／」・全角数字とカンマ・
//      動作が空の警告・コピーの失敗
//   8. 付属品チェック（三線・三味線）と複数個口の三辺が③で戻る（2026-12-18 追加）
//   9. 西濃運輸の個口サイズは数字だけ・自由記入の注意のツールチップ・見出しのタグの並び（2026-12-18 追加）
//  10. 使いにくさ：コピー前だけリセットを確認・出音の矛盾の警告・押し直しや種別切替でチェックを残す・
//      サイズのエラー文・「と見受けられます」・数字キーボード（2026-12-18 追加）
//  11. 黙って変わる・抜ける：ランク変更で動作が既定に戻らない・「動作：なし」・知らない傷の場所・
//      バイオリンのサイズなし・個口サイズの空欄・今の体系に無いランク・重量「2.4.5」（2026-12-24 追加）
//  12. 点検で見つけた5件：基本と追加の「出音しませんでした。」の取り違え・直径のインチ・重量の単位・
//      矛盾する動作・チェックだけの空欄（2026-12-24 追加）
//  13. 2回目の点検で見つけた6件：コピーボタンの文字・JITBOX 2台の重量・切り替えで外れた項目・
//      メモ2件の貼付・矛盾する動作の残り・リセット後の橙の注意（2026-12-24 追加）
//  14. 寸法・サイズの小数点（「50.5」が505になる）・小さい直径のインチ（2026-12-24 追加）
//  15. 自由記入の「おります」の言い換え：「なおります」「とおります」を変えない（2026-12-24 追加）
//  16. 出品文を読む側から見つけた物：欠品と確認済・動確不要品のままの動作・付属の「写真の通りです」・
//      「なし」だけの自由記入・鍵盤の文（2026-12-24 追加）
//  17. 重量の「05」「2.」「.5」を整える・メモの読み取れない行を注意に出す（2026-12-24 追加）
//  18. 新旧のランク体系をまたぐメモ・出品文のタグの対応・店舗名・句点・シンバルの直径（2026-12-24 追加）
//
// 使い方：node tests/safety.test.js   （npm run test:safety）

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf-8');
const STORES = ['ishikawa', 'osaka', 'sachiura'];

async function load(query) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const dom = new JSDOM(HTML, { url: `https://example.test/${query}`, runScripts: 'dangerously', virtualConsole: vc });
  dom.window.alert = () => {};
  dom.window.confirm = () => true;
  if (dom.window.document.readyState !== 'complete') {
    await new Promise(res => dom.window.addEventListener('load', res));
  }
  const w = dom.window, d = w.document;
  return {
    w, d, errors,
    $: sel => d.querySelector(sel),
    $$: sel => [...d.querySelectorAll(sel)],
    g: name => w.eval(name), // スクリプト内の let 変数（yahooHTML など）を読む
    hidden: id => d.getElementById(id).classList.contains('hidden'),
  };
}

let ok = 0, ng = 0;
function check(label, cond, detail = '') {
  if (cond) { ok++; }
  else { ng++; console.error(`NG ${label}${detail ? `\n    ${detail}` : ''}`); }
}

// 画面の操作と同じ関数を呼ぶ部品
function setCarrier(p, value) {
  p.$$('input[name=carrier]').forEach(r => { r.checked = false; });
  p.$(`input[name=carrier][value="${value}"]`).checked = true;
  p.w.onCarrierChange();
}
function selCat(p, v) { p.w.selCat(p.$(`.cat-btn[data-v="${v}"]`)); }
function selRank(p, v) { p.w.selRank(p.$(`.rank-${v}`)); }
function setSize(p, preferred = '100') {
  const el = p.$('#size-input');
  if (el.tagName === 'SELECT') {
    const vals = [...el.options].map(o => o.value).filter(Boolean);
    el.value = vals.includes(preferred) ? preferred : vals[0];
  } else el.value = preferred;
}
// 正常に生成できる状態を作って生成する（前の出力が残っている状況を作るため）
function generateValid(p, store) {
  setCarrier(p, p.g('STORE').defaultCarrier); setSize(p); p.w.generate();
  return p.g('yahooHTML');
}

(async () => {
  // ===== 1. 未登録の ?store= =====
  for (const [q, label, expectWarn] of [['', 'パラメータなし', false], ['?store=yokohama', '未登録のキー', true], ['?store=ISHIKAWA2', '打ち間違い', true]]) {
    const p = await load(q);
    // トップページは style.display='flex' で出す（店舗が確定したときは出さない）
    check(`トップページ：${label}で店舗選択を出す`, p.$('#landing-overlay').style.display === 'flex');
    check(`トップページ：${label}の警告表示`, p.hidden('landing-warning') === !expectWarn, p.$('#landing-warning').textContent);
    const tiles = p.$$('#landing-tiles > *').map(t => t.textContent);
    check(`トップページ：${label}のタイルは販売拠点だけ（石川小松は出さない）`, tiles.join() === '大阪門真店,ESR幸浦用', tiles.join(', '));
    p.w.close();
  }
  { // 表記ゆれ（大文字・前後の空白）は吸収する
    const p = await load('?store=%20Sachiura%20');
    check('?store= の表記ゆれを吸収（ Sachiura ）', p.$('#header-store-name').textContent === 'ESR幸浦用' && p.$('#landing-overlay').style.display !== 'flex');
    p.w.close();
  }

  for (const store of STORES) {
    const q = `?store=${store}`;
    const tag = `[${store}]`;

    { // 読込時のエラー
      const p = await load(q);
      check(`${tag} 読込時のエラーなし`, p.errors.length === 0, p.errors.join(' / '));
      // 拠点で使わない配送方法は「実際に画面から消えている」こと（class だけでなく計算後の display で見る）。
      // CSSの順番で .hidden が負け、幸浦に西濃・ゆうパックが出ていた不具合（2026-12-16 プレビューで発見）の再発防止
      const shown = p.$$('#carrier-group input[name=carrier]')
        .filter(r => p.w.getComputedStyle(r.closest('label')).display !== 'none').map(r => r.value);
      const want = p.g('STORE').carriers;
      check(`${tag} 画面に出る配送方法が拠点の設定どおり`, shown.length === want.length && want.every(v => shown.includes(v)),
        `画面：${shown.join(',')} ／ 設定：${want.join(',')}`);
      p.w.close();
    }
    { // 外観欄の「固定文」の見本が、どのランクでも実際の出力（◆外観◆の1行目）と同じ文であること。
      // 画面だけ旧文言のまま残っていた（2026-12-16 発見）ため、全ランクで出力と突き合わせる
      for (const ranks of ['', '&ranks=new']) {
        const p = await load(q + ranks);
        const bad = [];
        const check1 = (rank, when) => {
          const note = p.$('#app-fixed-note').textContent;
          const lead = note.replace(/^固定文：/, '');
          setCarrier(p, p.g('STORE').defaultCarrier); setSize(p); p.w.generate();
          if (!note.startsWith('固定文：') || !lead || !p.g('yahooHTML').includes(`${lead}<BR>`)) bad.push(`${rank}（${when}）：${note}`);
        };
        check1(p.g('currentRank'), '開いた直後');
        for (const btn of p.$$('#rank-main .btn, .btn-rare')) { selRank(p, btn.dataset.v); check1(btn.dataset.v, 'ランク切替'); }
        p.w.resetAll(); check1(p.g('currentRank'), 'リセット後');
        check(`${tag}${ranks} 外観の固定文の見本が出力と同じ（全ランク・リセット後も）`, bad.length === 0, bad.join(' / '));
        p.w.close();
      }
    }
    { // 弦高の入力欄：チェックに合わせて本当に出たり消えたりすること（style の display:flex で .hidden が効かなかった不具合の再発防止）
      const p = await load(q);
      selCat(p, 'guitar');
      const disp = () => p.w.getComputedStyle(p.$('#string-height-input-area')).display;
      const onAtFirst = p.$('#string-height-chk').checked && disp() !== 'none';
      p.$('#string-height-chk').checked = false; p.w.toggleStringHeight();
      const offHidden = disp() === 'none';
      p.$('#string-height-chk').checked = true; p.w.toggleStringHeight();
      check(`${tag} 弦高：チェックを外すと入力欄が消え、付けると出る`, onAtFirst && offHidden && disp() !== 'none');
      // 画面全体でも、.hidden が付いているのに表示されている部品が無いこと（同じ種類の不具合の見落とし防止）
      const leaks = p.$$('.hidden').filter(e => p.w.getComputedStyle(e).display !== 'none').map(e => e.id || e.className);
      check(`${tag} .hidden なのに表示されている部品が無い`, leaks.length === 0, leaks.join(', '));
      p.w.close();
    }

    // ===== 2. syncUIOnLoad =====
    { // JITBOXが復元された（onchange なし）→ JITBOXの入力欄だけ見える
      const p = await load(q);
      p.$$('input[name=carrier]').forEach(r => { r.checked = r.value === 'JITBOX'; });
      p.w.syncUIOnLoad();
      check(`${tag} 復元：JITBOX → JITBOX欄を表示・通常サイズ欄を隠す`, !p.hidden('size-jitbox-area') && p.hidden('size-normal-area'));
      p.w.close();
    }
    { // 直接引取のみが復元 → 三辺欄は見え、2台梱包は隠れてOFF
      const p = await load(q);
      p.$('#jitbox-double-chk').checked = true;
      p.$$('input[name=carrier]').forEach(r => { r.checked = r.value === '直接引取のみ'; });
      p.w.syncUIOnLoad();
      check(`${tag} 復元：直接引取のみ → 三辺欄を表示・2台梱包を隠してOFF`,
        !p.hidden('size-jitbox-area') && p.hidden('size-normal-area') && p.hidden('jitbox-double-option') && !p.$('#jitbox-double-chk').checked);
      p.w.close();
    }
    { // 複数個口・三辺・重量のチェックだけ復元 → 入力欄が見える
      const p = await load(q);
      ['multi-chk', 'normal-dims-chk', 'weight-chk'].forEach(id => { p.$(`#${id}`).checked = true; });
      p.w.syncUIOnLoad();
      check(`${tag} 復元：複数個口・三辺・重量のチェック → 入力欄を表示`,
        !p.hidden('multi-area') && !p.hidden('normal-dims-area') && !p.hidden('weight-input'));
      p.w.close();
    }

    // ===== 3. 範囲チェックと clearOutputsWithError =====
    const rangeCases = [
      ['重量 0kg', p => { p.$('#weight-chk').checked = true; p.w.toggleWeight(); p.$('#weight-input').value = '0'; }],
      ['重量 101kg', p => { p.$('#weight-chk').checked = true; p.w.toggleWeight(); p.$('#weight-input').value = '101'; }],
      ['シンバルの直径が未入力', p => { selCat(p, 'cymbal'); }],
      ['シンバルの直径 5cm', p => { selCat(p, 'cymbal'); p.$('#cymbal-diameter-input').value = '5'; }],
      ['ドラムの直径 80cm', p => { selCat(p, 'drum'); p.$('#drum-diameter-chk').checked = true; p.w.toggleDrumDiameter(); p.$('#drum-diameter-input').value = '80'; }],
      ['サイズ未入力', p => { p.$('#size-input').value = ''; }],
    ];
    if (store === 'osaka') rangeCases.push(['西濃のサイズ 300', p => { setCarrier(p, '西濃運輸'); p.$('#size-input').value = '300'; }]);
    for (const [label, breakIt] of rangeCases) {
      const p = await load(q);
      const first = generateValid(p, store);
      const hadItem = p.g('lastGeneratedItem') !== null;
      breakIt(p);
      p.w.generate();
      check(`${tag} 範囲チェック：${label} → 生成を止めて前の出力を消す`,
        first && hadItem && p.g('yahooHTML') === '' && p.g('internalTextCompact') === '' && p.g('lastGeneratedItem') === null
          && p.$('#out-yahoo').textContent.startsWith('⚠') && p.$('#out-internal').textContent.startsWith('⚠'),
        `出力：${p.$('#out-yahoo').textContent.slice(0, 60)}`);
      // 止めた理由は①②の出力欄に赤の太字で出し、コピーしていないことも書く。直して生成・リセットすれば消える（2026-12-24 追加）
      const red = () => ['#out-yahoo', '#out-internal'].map(id => {
        const st = p.w.getComputedStyle(p.$(id));
        return st.color === 'rgb(204, 0, 0)' && ['bold', '700'].includes(st.fontWeight);
      });
      check(`${tag} 範囲チェック：${label} → 理由を赤の太字で出し、コピーしていないと書く`,
        red().every(Boolean) && ['#out-yahoo', '#out-internal'].every(id => p.$(id).textContent.includes('コピーしていません')),
        p.$('#out-yahoo').textContent.slice(0, 80));
      p.w.resetAll();
      check(`${tag} 範囲チェック：${label} → リセットで赤が消える`, red().every(x => !x));
      p.w.generate();
      const redAgain = red().every(Boolean); // サイズが空なので、また止まる
      p.w.selCat(p.$('.cat-btn[data-v="audio"]')); // リセットではカテゴリが残る（シンバルは直径が要る）
      const again = generateValid(p, store);
      check(`${tag} 範囲チェック：${label} → 直して生成すれば赤が消える`, redAgain && again && red().every(x => !x),
        p.$('#out-yahoo').textContent.slice(0, 80));
      p.w.close();
    }

    // ===== 4. カテゴリ切替で自由記入を消す =====
    {
      const p = await load(q);
      selCat(p, 'audio');
      p.$('#app-free-list .free-row input').value = '外観メモ';
      p.$('#op-free-list .free-row input').value = '動作メモ';
      selCat(p, 'audio'); // 同じカテゴリの押し直しでは消さない
      check(`${tag} 同じカテゴリの押し直しでは自由記入を残す`, p.$('#app-free-list .free-row input').value === '外観メモ');
      selCat(p, 'guitar');
      const vals = p.$$('#app-free-list .free-row input, #op-free-list .free-row input').map(i => i.value);
      check(`${tag} カテゴリ切替で外観・動作の自由記入を消す`, vals.every(v => v === ''), vals.join(','));
      p.w.close();
    }

    // ===== 5. resetAll =====
    {
      // 開いた直後に生成した結果（基準）
      const fresh = await load(q);
      setSize(fresh); fresh.w.generate();
      const want = { yahoo: fresh.g('yahooHTML'), memo: fresh.g('internalTextCompact') };
      fresh.w.close();

      // いろいろ入れて生成 → リセット → 同じ操作で生成
      const p = await load(q);
      selRank(p, 'G');
      p.$$('input[name=condition]').forEach(r => { r.checked = r.value === '全体的に状態が悪い'; });
      p.$$('.ach').slice(0, 2).forEach(c => { c.checked = true; });
      p.$$('.och').slice(0, 1).forEach(c => { c.checked = true; });
      p.$('#app-free-list .free-row input').value = '外観メモ';
      p.$('#op-free-list .free-row input').value = '動作メモ';
      p.$('#acc-free').value = '付属メモ';
      p.$('#acc-photo').checked = false;
      p.$('#mgmt-number-input').value = '3301234';
      p.$('#yahoo-title-input').value = 'テスト商品';
      p.w.selPattern && p.w.selPattern(p.$('#pattern-group .btn[data-v="C"]'));
      p.$('#normal-dims-chk').checked = true; p.w.toggleNormalDims();
      p.$('#normal-dim-h').value = '100';
      p.$('#weight-chk').checked = true; p.w.toggleWeight(); p.$('#weight-input').value = '5';
      setCarrier(p, 'JITBOX');
      p.$('#jitbox-h').value = '500'; p.$('#jitbox-weight-chk').checked = true; p.w.toggleJitboxWeight(); p.$('#jitbox-weight-input').value = '30';
      p.$('#jitbox-double-chk').checked = true; p.w.toggleJitboxDouble(); p.$('#jitbox2-h').value = '400';
      setCarrier(p, '直接引取のみ'); // 2台梱包の欄が隠れた状態でリセットする
      p.w.generate();
      p.w.resetAll();

      const st = p.g('STORE');
      check(`${tag} リセット：配送方法が拠点の既定に戻る`, p.$('input[name=carrier]:checked').value === st.defaultCarrier);
      check(`${tag} リセット：通常サイズ欄を表示・JITBOX欄と2台梱包の入力を戻す`,
        !p.hidden('size-normal-area') && p.hidden('size-jitbox-area') && !p.hidden('jitbox-double-option') && !p.$('#jitbox-double-chk').checked);
      check(`${tag} リセット：管理番号・タイトル・出品パターンを戻す`,
        p.$('#mgmt-number-input').value === '' && p.$('#yahoo-title-input').value === '' && p.g('currentPattern') === 'A');
      check(`${tag} リセット：出力を消す`, p.g('yahooHTML') === '' && p.$('#out-yahoo').textContent.startsWith('←'));

      setSize(p); p.w.generate();
      const got = { yahoo: p.g('yahooHTML'), memo: p.g('internalTextCompact') };
      check(`${tag} リセット後の生成が「開いた直後」と同じ（ヤフオクHTML）`, got.yahoo === want.yahoo && !!want.yahoo);
      check(`${tag} リセット後の生成が「開いた直後」と同じ（自社記録メモ）`, got.memo === want.memo, `\n      開いた直後：${want.memo.split('\n')[0]}\n      リセット後：${got.memo.split('\n')[0]}`);
      p.w.close();
    }
  }

  // ===== 6. ③メモ貼付と公開文の事故防止 =====
  for (const store of STORES) for (const ranks of ['', '&ranks=new']) {
    const p = await load(`?store=${store}${ranks}`);
    const tag = `[${store}${ranks ? '・新ランク' : ''}]`;
    let copies = 0; p.w.copyToClipboard = () => { copies++; return true; };
    const res = () => p.$('#parse-result');
    const red = () => ['rgb(204, 0, 0)', '#c00'].includes(res().style.color);
    const A = t => { const c = p.$$('.ach, .grp-b').find(c => c.value === t); c.checked = true; return c; };
    const mk = (cat, f) => { p.w.resetAll(); selCat(p, cat); setSize(p); f && f(); p.w.generate(); return { memo: p.g('internalTextCompact'), html: p.g('yahooHTML') }; };
    const paste = memo => { p.$('#paste-input').value = memo; const c0 = copies; p.w.parseAndCopy(); return { copied: copies > c0, kept: p.$('#paste-input').value === memo }; };

    let g = mk('audio', () => { const c = A('擦りキズ'); p.w.toggleLocBtns(c); [...c.closest('.loc-row').querySelectorAll('.loc-btn')].slice(1, 3).forEach(b => p.w.toggleLoc(b)); });
    let r = paste(g.memo);
    check(`${tag} ③ 場所2つの外装が往復で同じ出品文になり、コピーされる`, r.copied && !red() && p.g('yahooHTML') === g.html, res().textContent);
    check(`${tag} ③ 解析後も貼付欄にメモが残る`, r.kept);
    g = mk('drum', () => { p.$$('.och').find(c => c.value.startsWith('ペダル')).checked = true; });
    r = paste(g.memo);
    check(`${tag} ③ 読点入りの動作文（ドラム）が往復で崩れない`, r.copied && p.g('yahooHTML') === g.html, res().textContent);
    g = mk('guitar'); selCat(p, 'other'); r = paste(g.memo);
    check(`${tag} ③ 直前に「その他」を選んでいても◆動作◆が消えない`, r.copied && p.g('yahooHTML') === g.html, res().textContent);
    r = paste(`商品ランク：A${ranks ? '（新体系）' : ''}` + ' | カテゴリ：オーディオ | 状態：やや傷や汚れあり\n外装：謎のキズ | 外装自由記入：なし\n動作：出音確認済です。 | 動作自由記入：なし\nサイズ：ヤマト運輸140サイズ | 付属：写真の通り');
    check(`${tag} ③ 復元できない項目があればコピーせず赤で知らせる`, !r.copied && red() && res().textContent.includes('謎のキズ'), res().textContent);
    g = mk('guitar'); r = paste(g.memo.replace(/サイズ：/, 'サイズ：約150kg '));
    check(`${tag} ③ 生成が止まったらコピーせず理由を出す`, !r.copied && red() && res().textContent.includes('生成できなかった'), res().textContent);

    p.w.resetAll(); selCat(p, 'guitar'); p.$('input[name="guitar-type"][value="acoustic"]').checked = true; p.w.onGuitarTypeChange();
    A('サドルに摩耗があります。'); setSize(p); p.w.generate();
    check(`${tag} 公開文：アコギの項目が「があります。があります。」にならない`, p.g('yahooHTML').includes('・★サドルに摩耗があります。<') && !p.g('yahooHTML').includes('があります。があります'));
    p.w.resetAll(); selCat(p, 'tube'); A('外装に汚れ'); setSize(p); p.w.generate();
    check(`${tag} 公開文：「外装に外装に」にならない`, p.g('yahooHTML').includes('・★外装に汚れがあります。') && !p.g('yahooHTML').includes('外装に外装に'));
    p.w.resetAll(); selCat(p, 'wind'); p.$('#kotchaku-chk').checked = true; p.$('#modori-chk').checked = true;
    selCat(p, 'audio'); p.$('#no-sound-chk').checked = true; selCat(p, 'guitar'); setSize(p); p.w.generate();
    check(`${tag} 公開文：カテゴリを変えると隠れた動作欄（固着・戻り・出音しない）が出ない`, !!p.g('yahooHTML') && !/固着|戻り|出音しませんでした/.test(p.g('yahooHTML')));
    p.w.resetAll(); selCat(p, 'audio'); setSize(p); p.$('#normal-dims-chk').checked = true; p.w.toggleNormalDims(); p.$('#normal-dim-h').value = '300'; p.w.generate();
    check(`${tag} 公開文：三辺が一部だけなら止める（「W約?mm」を出さない）`, p.g('yahooHTML') === '');
    if (p.g('STORE').carriers.includes('JITBOX')) {
      p.w.resetAll(); selCat(p, 'speaker'); setCarrier(p, 'JITBOX');
      ['jitbox-h', 'jitbox-w', 'jitbox-d'].forEach(id => { p.$('#' + id).value = '500'; });
      p.$('#jitbox-weight-chk').checked = true; p.w.toggleJitboxWeight(); p.$('#jitbox-weight-input').value = 'abc'; p.w.generate();
      check(`${tag} 公開文：JITBOXの重量が数字でなければ止める（「約kg」を出さない）`, p.g('yahooHTML') === '');
      p.$('#jitbox-weight-input').value = '8,5'; p.w.generate();
      check(`${tag} 公開文：JITBOXの重量のカンマは止める（「85」にしない）`, p.g('yahooHTML') === '');
      p.$('#jitbox-weight-input').value = '８５'; p.w.generate();
      check(`${tag} 入力：JITBOXの重量の全角数字は半角にして通す`, p.g('yahooHTML').includes('約85kg') && p.$('#jitbox-weight-input').value === '85');
      p.$('#jitbox-weight-input').value = '120'; p.w.generate();
      check(`${tag} 公開文：JITBOXの重量は100kg超でも通す`, p.g('yahooHTML').includes('約120kg'));
    }
    check(`${tag} 6. のあいだにスクリプトのエラーが出ない`, p.errors.length === 0, p.errors.join(' / '));
    p.w.close();
  }

  // ===== 7. 入力の取りこぼし（2026-12-18 追加：改善案 10・12・16・21・24番） =====
  for (const store of STORES) for (const ranks of ['', '&ranks=new']) {
    const p = await load(`?store=${store}${ranks}`);
    const tag = `[${store}${ranks ? '・新ランク' : ''}]`;
    let copyOk = true, copies = 0;
    p.w.copyToClipboard = () => { copies++; return copyOk; };
    const res = () => p.$('#parse-result');
    const red = () => ['rgb(204, 0, 0)', '#c00'].includes(res().style.color);
    const orange = () => ['rgb(204, 102, 0)', '#c60'].includes(res().style.color);
    const mk = (cat, f) => { p.w.resetAll(); selCat(p, cat); setSize(p); f && f(); p.w.generate(); return { memo: p.g('internalTextCompact'), html: p.g('yahooHTML') }; };
    const paste = memo => { p.$('#paste-input').value = memo; const c0 = copies; p.w.parseAndCopy(); return copies > c0; };

    // 10：知らないカテゴリ名
    let g = mk('audio');
    let copied = paste(g.memo.replace('カテゴリ：オーディオ', 'カテゴリ：ハープ'));
    check(`${tag} ③ 知らないカテゴリ名はギターにせず、赤で止める`, !copied && red() && res().textContent.includes('ハープ'), res().textContent);

    // 21：自由記入の「|」「／」
    g = mk('audio', () => {
      const inp = p.$('.app-free-input'); inp.value = 'RCA|XLR端子に汚れ／ツマミにキズがあります。';
    });
    check(`${tag} 自由記入の「|」「／」はメモの区切りと別の字になる`, g.html.includes('RCA｜XLR端子に汚れ/ツマミにキズがあります。') && !/外装自由記入：[^\n]*\|/.test(g.memo));
    copied = paste(g.memo);
    check(`${tag} ③ 「|」「／」入りの自由記入が往復で崩れない`, copied && p.g('yahooHTML') === g.html, res().textContent);

    // 12：全角数字・カンマ
    p.w.resetAll(); selCat(p, 'audio'); setSize(p);
    p.$('#weight-chk').checked = true; p.w.toggleWeight(); p.$('#weight-input').value = '２．４'; p.w.generate();
    check(`${tag} 入力：重量の全角「２．４」は半角にして通す`, p.g('yahooHTML').includes('約2.4kg') && p.$('#weight-input').value === '2.4');
    p.$('#weight-input').value = '2,4'; p.w.generate();
    check(`${tag} 入力：重量の「2,4」は「24」にせず止める`, p.g('yahooHTML') === '');
    if (p.g('STORE').showStringHeightField) {
      p.w.resetAll(); selCat(p, 'guitar'); setSize(p);
      p.$('#string-height-chk').checked = true; p.w.toggleStringHeight();
      p.$('#string-height-1-input').value = '１．５'; p.w.generate();
      check(`${tag} 入力：弦高の全角「１．５」は半角にして出す`, p.g('yahooHTML').includes('1弦 12フレット 約1.5mm'));
      p.$('#string-height-1-input').value = '1,5'; p.w.generate();
      check(`${tag} 入力：弦高の「1,5」は止める`, p.g('yahooHTML') === '');
    }

    // 16：動作が空
    g = mk('wind');
    check(`${tag} 動作の項目が無いと警告を出す（出力は変えない）`, !!g.html && !p.hidden('gen-warning') && p.$('#gen-warning').textContent.includes('動作'));
    copied = paste(g.memo);
    check(`${tag} ③ 動作が空のメモはコピーしつつ橙で知らせる`, copied && orange() && res().textContent.includes('◆動作◆'), res().textContent);
    mk('audio');
    check(`${tag} 動作の項目があれば警告は出ない`, p.hidden('gen-warning'));

    // 24：コピーの失敗
    g = mk('audio'); copyOk = false;
    copied = paste(g.memo);
    check(`${tag} ③ コピーに失敗したら赤で知らせる`, copied && red() && res().textContent.includes('コピーできませんでした'), res().textContent);
    copyOk = true;

    check(`${tag} 7. のあいだにスクリプトのエラーが出ない`, p.errors.length === 0, p.errors.join(' / '));
    p.w.close();
  }

  // ===== 8. 付属品チェックと複数個口の三辺の復元（2026-12-18 追加：改善案 18・19番） =====
  for (const store of STORES) for (const ranks of ['', '&ranks=new']) {
    const p = await load(`?store=${store}${ranks}`);
    const tag = `[${store}${ranks ? '・新ランク' : ''}]`;
    let copies = 0; p.w.copyToClipboard = () => { copies++; return true; };
    const res = () => p.$('#parse-result');
    const roundTrip = () => {
      p.w.generate();
      const want = { html: p.g('yahooHTML'), memo: p.g('internalTextCompact') };
      p.$('#paste-input').value = want.memo; const c0 = copies; p.w.parseAndCopy();
      return { want, copied: copies > c0, same: p.g('yahooHTML') === want.html && p.g('internalTextCompact') === want.memo };
    };

    // 18：三線・三味線の付属品チェック＋自由記入
    for (const type of ['shamisen', 'sanshin']) {
      p.w.resetAll(); selCat(p, 'shamisen');
      p.$(`input[name="shamisen-type"][value="${type}"]`).checked = true; p.w.onShamisenTypeChange();
      setCarrier(p, p.g('STORE').defaultCarrier); setSize(p);
      const opts = p.$$('.acc-cat-chk');
      [0, 1, 4].forEach(i => { opts[i].checked = true; });
      p.$('#acc-free').value = '譜面台、教本';
      const r = roundTrip();
      check(`${tag} ③ 付属品チェック（${type}）が往復で戻る`, r.copied && r.same && p.$$('.acc-cat-chk:checked').length === 3 && p.$('#acc-free').value === '譜面台、教本',
        `${res().textContent}\n      元：${r.want.memo.split('\n').pop()}`);
    }

    // 19：複数個口＋三辺
    p.w.resetAll(); selCat(p, 'audio'); setCarrier(p, p.g('STORE').defaultCarrier);
    p.$('#multi-chk').checked = true; p.w.toggleMulti();
    const pick = (row, i) => { const el = row.querySelector('.multi-size-input'); const vals = el.tagName === 'SELECT' ? [...el.options].map(o => o.value).filter(Boolean) : ['140', '160']; el.value = vals[i]; return vals[i]; };
    pick(p.$$('.multi-size-row')[0], 0);
    p.w.addMultiGroupRow(); pick(p.$$('.multi-size-row')[1], 1);
    p.$('#normal-dims-chk').checked = true; p.w.toggleNormalDims();
    p.$('#normal-dim-h').value = '300'; p.$('#normal-dim-w').value = '200'; p.$('#normal-dim-d').value = '100';
    let r = roundTrip();
    check(`${tag} ③ 複数個口の三辺が往復で戻る`, r.copied && r.same && p.$('#normal-dim-h').value === '300', `${res().textContent}\n      元：${r.want.memo.split('\n').pop()}`);
    if (p.$('.multi-size-input').tagName === 'SELECT') {
      p.$('#paste-input').value = r.want.memo.replace(/サイズ：.*?\d+サイズ×/, m => m.replace(/\d+サイズ×$/, '999サイズ×'));
      p.w.parsePastedMemo();
      check(`${tag} ③ 選択肢に無い個口サイズは警告する`, res().textContent.includes('個口のサイズ「999サイズ」'), res().textContent);
    }
    check(`${tag} 8. のあいだにスクリプトのエラーが出ない`, p.errors.length === 0, p.errors.join(' / '));
    p.w.close();
  }

  // ===== 9. 西濃運輸の個口サイズ・自由記入の注意・タグの並び（2026-12-18 追加：改善案 17・23・25番） =====
  for (const store of STORES) {
    const p = await load(`?store=${store}`);
    const tag = `[${store}]`;
    // 17：西濃運輸（使える拠点だけ）の複数個口のサイズ欄は数字だけ
    if (p.g('STORE').carriers.includes('西濃運輸')) {
      p.w.resetAll(); selCat(p, 'audio'); setCarrier(p, '西濃運輸');
      p.$('#multi-chk').checked = true; p.w.toggleMulti();
      const el = p.$('.multi-size-row .multi-size-input');
      el.value = 'ab１４０'; el.dispatchEvent(new p.w.Event('input'));
      check(`${tag} 西濃運輸の個口サイズは数字だけになる（全角は半角に）`, el.tagName === 'INPUT' && el.value === '140', el.value);
      const one = p.$('#size-input'); one.value = 'ｘ２００'; one.dispatchEvent(new p.w.Event('input'));
      check(`${tag} 西濃運輸の単一サイズも全角を半角にする`, one.value === '200', one.value);
    }
    // 23：自由記入の欄にツールチップ（追加した行にも）
    p.w.resetAll();
    p.w.addFreeRow('app-free-list', 'app-free-input');
    const tips = [...p.$$('.app-free-input'), ...p.$$('.op-free-input'), p.$('#acc-free')].map(i => i.title);
    check(`${tag} 自由記入の欄に「<」などの注意のツールチップがある`, tips.length >= 4 && tips.every(t => t.includes('「<」') && t.includes('「&」')), tips.join(' | '));
    // 25：見出し・注意文のタグの並び
    for (const carrier of ['JITBOX', '直接引取のみ']) {
      if (!p.g('STORE').carriers.includes(carrier)) continue;
      p.w.resetAll(); selCat(p, 'speaker'); setCarrier(p, carrier);
      ['jitbox-h', 'jitbox-w', 'jitbox-d'].forEach(id => { p.$('#' + id).value = '500'; });
      p.w.generate();
      const h = p.g('yahooHTML');
      check(`${tag} ${carrier}：「</FONT></B>」の並べ間違いが無い`, !!h && !h.includes('】の場合</FONT></B>') && !h.includes('負担となります。<BR></FONT></B>'), h ? '' : p.$('#out-yahoo').textContent);
    }
    p.w.close();
  }

  // ===== 10. 使いにくさの修正（2026-12-18 追加） =====
  for (const store of STORES) {
    const p = await load(`?store=${store}`);
    const tag = `[${store}]`;
    let asked = 0, answer = true;
    p.w.confirm = () => { asked++; return answer; };
    // jsdom ではクリップボードが使えないので、コピー成功のときと同じく「コピー済み」にするだけの代わりを置く
    p.w.copyToClipboard = () => { p.w.eval('unsavedInput = false'); return true; };
    const click = el => el.dispatchEvent(new p.w.MouseEvent('click', { bubbles: true }));
    const nextBtn = p.$('.float-reset');

    // 「次の商品へ」：コピーしていない入力があるときだけ確認
    p.w.resetAll(); asked = 0;
    click(nextBtn);
    check(`${tag} 入力が無ければ「次の商品へ」で確認しない`, asked === 0);
    click(p.$('.cat-btn[data-v="speaker"]'));
    answer = false; click(nextBtn);
    check(`${tag} コピーしていない入力があれば確認し、「キャンセル」なら消さない`, asked === 1 && p.g('currentCat') === 'speaker' && p.g('unsavedInput') === true);
    setSize(p); p.w.generate(); p.w.copyToClipboard(p.g('yahooHTML'), 'btn-yahoo');
    asked = 0; answer = true; click(nextBtn);
    check(`${tag} コピーした後は確認しないで消える`, asked === 0 && p.g('unsavedInput') === false);

    // 出音の矛盾（部位なしのときだけ警告）
    p.w.resetAll(); selCat(p, 'audio'); selRank(p, 'G'); setSize(p);
    p.$$('.op-base-chk').forEach(c => { c.checked = c.value === '出音確認済です。' || c.value === '出音しませんでした。'; });
    p.w.generate();
    check(`${tag} 「出音確認済」と「出音しませんでした」が両方なら警告`, !!p.g('yahooHTML') && p.$('#gen-warning').textContent.includes('出音確認済'));
    p.$$('.op-base-chk').forEach(c => { c.checked = c.value === '出音確認済です。'; });
    p.$('#no-sound-chk').checked = true; p.w.toggleNoSound(); p.$('#no-sound-part').value = '右チャンネル'; p.w.generate();
    check(`${tag} 部位付きの「出音しませんでした」なら警告しない`, !p.$('#gen-warning').textContent.includes('出音確認済'));

    // 同じカテゴリの押し直し・種別の切替でチェックが残る
    p.w.resetAll(); selCat(p, 'guitar');
    p.$('input[name="guitar-type"][value="acoustic"]').checked = true; p.w.onGuitarTypeChange();
    const keep = p.$$('.ach')[0]; keep.checked = true;
    selCat(p, 'guitar');
    check(`${tag} 同じカテゴリを押し直してもチェックと種別が残る`, keep.isConnected && keep.checked && p.g('guitarType') === 'acoustic');
    const v = keep.value;
    p.$('input[name="guitar-type"][value="electric"]').checked = true; p.w.onGuitarTypeChange();
    const after = p.$$('.ach').find(c => c.value === v);
    check(`${tag} 種別を切り替えても同じ項目のチェックは残る`, !after || after.checked, v);

    // プルダウンのときのサイズのエラー文
    p.w.resetAll(); selCat(p, 'audio'); setCarrier(p, p.g('STORE').defaultCarrier); p.$('#size-input').value = ''; p.w.generate();
    const sizeMsg = p.$('#out-yahoo').textContent;
    check(`${tag} サイズ未選択のエラー文が欄の形に合う`, p.$('#size-input').tagName === 'SELECT' ? sizeMsg.includes('選んで') : sizeMsg.includes('入力して'), sizeMsg);

    // 自由記入の言い換え
    check(`${tag} 「〜と見受けられます」は言い換えない`, p.w.normalizeFreeText('使用に問題ないと見受けられます') === '使用に問題ないと見受けられます'
      && p.w.normalizeFreeText('傷が見受けられます') === '傷があります' && p.w.normalizeFreeText('劣化しているように見られます') === '劣化しているように見られます');

    // 数字キーボード
    const numIds = ['size-input', 'weight-input', 'normal-dim-h', 'jitbox-h', 'jitbox-weight-input', 'cymbal-diameter-input'];
    check(`${tag} 数値の欄に inputmode が付いている`, numIds.filter(id => p.$('#' + id).tagName === 'INPUT').every(id => ['numeric', 'decimal'].includes(p.$('#' + id).inputMode || p.$('#' + id).getAttribute('inputmode'))),
      numIds.map(id => `${id}=${p.$('#' + id).getAttribute('inputmode')}`).join(' '));
    p.w.close();
  }

  // ===== 11. 黙って変わる・抜ける（2026-12-24 追加） =====
  for (const store of STORES) for (const ranks of ['', '&ranks=new']) {
    const p = await load(`?store=${store}${ranks}`);
    const tag = `[${store}${ranks}]`;
    const base = () => p.$$('.op-base-chk:checked').map(c => c.value);
    const pick = v => p.$$('.op-base-chk').find(c => c.value === v).click(); // 人の操作と同じく change も起きる
    const setCat = c => {
      p.w.resetAll(); selCat(p, c);
      p.$('#op-toggle').checked = false; p.w.toggleOpSection();
      setSize(p);
      if (c === 'cymbal') p.$('#cymbal-diameter-input').value = '40';
    };
    const rankKeys = p.$$('#rank-main .btn, .btn-rare').map(b => b.dataset.v);
    const auto = p.g('RANK_CFG').autoCheckFirst;
    const stem = v => v.replace('動作未確認となります。', '動作未確認です。');

    // 全カテゴリ×全ランクの組：選んだ動作はそのまま残るか、残せないときは全部外れて注意が出る。別の動作には変わらない
    const bad = [];
    let n = 0;
    for (const c of p.$$('#cat-group .cat-btn').map(b => b.dataset.v)) for (const a of rankKeys) {
      setCat(c); selRank(p, a);
      const vals = p.$$('.op-base-chk').map(x => x.value);
      for (const b of rankKeys) {
        if (a === b) continue;
        for (const v of vals) {
          selRank(p, a); p.w.buildOpBase(); // 既定に戻してから選ぶ
          if (base().includes(v)) continue; // 既定のままの物は下で別に見る
          pick(v); selRank(p, b); n++;
          const now = base();
          const kept = now.length === 1 && stem(now[0]) === stem(v);
          const told = now.length === 0 && !p.hidden('op-base-note') && !p.$$('.op-base-chk').some(x => stem(x.value) === stem(v));
          if (!kept && !told) bad.push(`${c} ${a}→${b} ${v} → ${now.join(',') || 'なし'}`);
        }
      }
    }
    check(`${tag} ランクを変えても選んだ動作が別の動作に変わらない（${n}通り）`, n > 0 && bad.length === 0, bad.slice(0, 5).join('\n    '));

    // 触っていなければ、今までどおりランクごとの既定になる
    setCat('audio'); selRank(p, 'G'); p.w.buildOpBase();
    const g = base(); selRank(p, auto[0]);
    const c1 = base(); selRank(p, 'G');
    check(`${tag} 動作を触っていなければランクごとの既定のまま`, g.length === 0 && c1.join() === '出音確認済です。' && base().length === 0, `${g} / ${c1} / ${base()}`);
    // 既定のチェックを自分で外したら、ランクを変えても勝手に付かない
    setCat('audio'); selRank(p, auto[0]); pick('出音確認済です。'); selRank(p, auto[1]);
    check(`${tag} 外した「出音確認済です。」がランク変更で付き直さない`, base().length === 0, base().join());
    // 1つしか選べないランクへ2つ選んだまま移ったら、推測せず外して注意を出す。選び直すと消える
    setCat('audio'); selRank(p, 'G'); pick('通電確認済です。'); pick('出音しませんでした。'); selRank(p, auto[0]); p.w.generate();
    check(`${tag} 引き継げない2つの選択は外して、欄と出力の上に注意を出す`,
      base().length === 0 && !p.hidden('op-base-note') && p.$('#gen-warning').textContent.includes('通電確認済です。'), p.$('#gen-warning').textContent);
    pick('出音しませんでした。'); p.w.generate();
    check(`${tag} 選び直すと注意が消える`, p.hidden('op-base-note') && !p.$('#gen-warning').textContent.includes('引き継げません'));
    // シンバルのランク変更で外装のチェックと場所が残る
    setCat('cymbal'); selRank(p, auto[0]); p.$('.loc-row .loc-btn').click();
    const item = p.$('.ach:checked').value, loc = p.$('.loc-btn.active').dataset.loc;
    selRank(p, auto[1]);
    check(`${tag} シンバルのランクを変えても外装と場所が残る`,
      p.$$('.ach:checked').map(x => x.value).join() === item && p.$$('.loc-btn.active').map(x => x.dataset.loc).join() === loc);

    // ③メモ貼付
    let copied = 0;
    p.w.copyToClipboard = () => { copied++; return true; };
    const paste = m => { copied = 0; p.$('#paste-input').value = m; p.w.parseAndCopy(); return p.$('#parse-result').textContent; };
    const memo = o => `商品ランク：${auto[0]}${ranks ? '（新体系）' : ''} | カテゴリ：${o.c || 'オーディオ'}\n外装：${o.a || 'なし'} | 外装自由記入：なし\n`
      + `動作：${o.o || 'なし'} | 動作自由記入：なし\nサイズ：${o.s || ''}${p.g('STORE').defaultCarrier}100サイズ | 付属：写真の通り`;
    let msg = paste(memo({}));
    check(`${tag} ③「動作：なし」で「出音確認済です。」が出ない（注意は出る）`,
      copied === 1 && !p.g('yahooHTML').includes('出音確認済') && msg.includes('動作の項目が1つも'), msg);
    setCat('audio');
    const row = p.$$('.loc-row').find(r => r.querySelector('.ach').value === 'サビ');
    const known = row.querySelector('.loc-btn:not([data-loc="全体的に"])').dataset.loc;
    msg = paste(memo({ a: `[${known}、謎の場所]サビ`, o: '出音確認済です。' }));
    check(`${tag} ③知らない傷の場所があればコピーを止めて知らせる`, copied === 0 && msg.includes('謎の場所'), msg);
    msg = paste(memo({ a: `[${known}]サビ`, o: '出音確認済です。' }));
    check(`${tag} ③知っている場所だけなら今までどおりコピーする`, copied === 1 && p.g('yahooHTML').includes(`${known}にサビ`), msg);
    for (const [s, label] of [['', 'サイズなし'], ['バイオリン9/9 ', '選択肢に無いサイズ'], ['バイオリン4/4（弓9/9） ', '選択肢に無い弓のサイズ']]) {
      msg = paste(memo({ c: 'バイオリン', s, o: '出音確認済です。' }));
      check(`${tag} ③バイオリン：${label}ならコピーを止める`, copied === 0 && msg.includes('サイズ「'), msg);
    }
    msg = paste(memo({ c: 'バイオリン', s: 'バイオリン3/4 ', o: '出音確認済です。' }));
    check(`${tag} ③バイオリン：サイズがあれば今までどおり戻る`, copied === 1 && p.g('yahooHTML').includes('バイオリン3/4'), msg);

    // 今の体系に無いランク（前は既定のランクにしてコピーしていた）
    const memoR = r => paste(memo({ o: '出音確認済です。' }).replace(/^商品ランク：[^ ]+/, `商品ランク：${r}`));
    for (const r of ranks ? ['C', 'D', 'Z', ''] : ['S', 'Z', '']) {
      msg = memoR(r);
      check(`${tag} ③今の体系に無いランク「${r}」ならコピーを止める`, copied === 0 && !p.g('yahooHTML') && msg.includes(`ランク「${r}」`), msg);
    }
    for (const r of rankKeys) {
      msg = memoR(r + (ranks ? '（新体系）' : ''));
      check(`${tag} ③ランク「${r}」は今までどおり戻る`, copied === 1 && p.g('currentRank') === r, msg);
    }
    msg = paste(memo({ o: '出音確認済です。' }).replace(/^商品ランク：[^|]+\| /, ''));
    check(`${tag} ③ランクの行が無い古いメモは、既定のランク＋注意のまま`, copied === 1 && p.g('currentRank') === auto[0] && msg.includes('商品ランク'), msg);

    // 重量
    const weigh = (v, id = 'weight') => {
      p.$(`#${id}-chk`).checked = true; p.$(`#${id}-input`).value = v; p.w.generate();
      return p.g('yahooHTML');
    };
    for (const v of ['2.4.5', '2..4', '2-4', '.']) {
      setCat('guitar');
      check(`${tag} 重量「${v}」は止める`, !weigh(v) && p.$('#out-yahoo').textContent.includes('重量'), p.$('#out-yahoo').textContent.slice(0, 80));
    }
    for (const v of ['2.4', '15', '2.4kg', '約2.4']) {
      setCat('guitar');
      check(`${tag} 重量「${v}」は今までどおり通る`, (weigh(v) || '').includes(`約${v.replace(/[^0-9.]/g, '')}kg`), p.$('#out-yahoo').textContent.slice(0, 80));
    }
    setCat('audio'); setCarrier(p, '直接引取のみ');
    ['jitbox-h', 'jitbox-w', 'jitbox-d'].forEach(id => { p.$('#' + id).value = '500'; });
    check(`${tag} 直接引取のみの重量「85.5.1」も止め、「150」は通る`, !weigh('85.5.1', 'jitbox-weight') && !!weigh('150', 'jitbox-weight'), p.$('#out-yahoo').textContent.slice(0, 80));

    // 赤い枠は、打ち直す・直して生成する・リセットする のどれでも消える（前は重量などで残っていた）
    const redCases = [
      ['重量', 'audio', null, () => { p.$('#weight-chk').checked = true; }, 'weight-input', '2.4.5', '2.4'],
      ['直接引取の重量', 'audio', '直接引取のみ', () => { ['h', 'w', 'd'].forEach(k => { p.$('#jitbox-' + k).value = '500'; }); p.$('#jitbox-weight-chk').checked = true; }, 'jitbox-weight-input', '8.5.1', '85'],
      ['三辺', 'audio', null, () => { p.$('#normal-dims-chk').checked = true; p.$('#normal-dim-h').value = p.$('#normal-dim-w').value = '500'; }, 'normal-dim-d', '', '500'],
      ['サイズ', 'audio', null, () => {}, 'size-input', '', '140'],
      ['シンバルの直径', 'cymbal', null, () => {}, 'cymbal-diameter-input', '5', '40'],
    ];
    if (p.g('STORE').showStringHeightField) redCases.push(['弦高', 'guitar', null, () => { p.$('#string-height-chk').checked = true; }, 'string-height-1-input', 'abc', '2.0']);
    for (const [label, cat, carrier, prep, id, bad, good] of redCases) {
      const isRed = () => p.$('#' + id).style.backgroundColor === 'rgb(255, 240, 240)';
      const breakIt = () => { setCat(cat); if (carrier) setCarrier(p, carrier); prep(); p.$('#' + id).value = bad; p.w.generate(); return isRed(); };
      const fix = {
        打ち直す: () => { p.$('#' + id).value = good; p.$('#' + id).dispatchEvent(new p.w.Event('input', { bubbles: true })); },
        直して生成する: () => { p.$('#' + id).value = good; p.w.generate(); return !!p.g('yahooHTML'); },
        リセットする: () => { p.w.resetAll(); },
      };
      for (const [how, act] of Object.entries(fix)) {
        const was = breakIt();
        const ok = act();
        check(`${tag} 赤い枠（${label}）：${how}と消える`, was && ok !== false && !isRed(), `赤くなった=${was} 生成=${ok}`);
      }
    }
    p.w.resetAll();

    // 複数個口の空欄
    setCat('audio');
    p.$('#multi-chk').checked = true; p.w.toggleMulti();
    p.$('.multi-size-input').value = '100'; p.w.addMultiGroupRow(); p.w.generate();
    check(`${tag} 個口サイズに空欄があれば止めて、どの行かを知らせる`,
      !p.g('yahooHTML') && p.$('#out-yahoo').textContent.includes('個口2'), p.$('#out-yahoo').textContent);
    p.$$('.multi-size-input')[1].value = '100'; p.w.generate();
    check(`${tag} 埋めれば生成でき、合計個口数が合う`,
      p.g('internalText').includes('合計2個口') && !p.$$('.multi-size-input')[1].style.borderColor, p.g('internalText'));
    setCarrier(p, '直接引取のみ');
    ['jitbox-h', 'jitbox-w', 'jitbox-d'].forEach(id => { p.$('#' + id).value = '500'; });
    p.$$('.multi-size-input').forEach(e => { e.value = ''; });
    p.w.generate();
    check(`${tag} 直接引取のみなら、隠れた個口欄の空欄では止まらない`, !!p.g('yahooHTML'), p.$('#out-yahoo').textContent);
    p.w.close();
  }

  // ===== 12. 点検で見つけた5件（2026-12-24 追加） =====
  for (const q of ['?store=ishikawa', '?store=osaka', '?store=sachiura', '?store=sachiura&ranks=new']) {
    const p = await load(q), tag = `[${q.slice(7)}] 点検`;
    let copied = 0; p.w.copyToClipboard = () => { copied++; return true; };
    const start = (cat, rank) => {
      p.w.resetAll(); selCat(p, cat); if (rank) selRank(p, rank);
      setCarrier(p, p.g('STORE').defaultCarrier); setSize(p);
      if (cat === 'cymbal') p.$('#cymbal-diameter-input').value = '40';
      p.$('#op-toggle').checked = false; p.w.toggleOpSection();
    };
    const gen = () => { p.w.generate(); return p.g('yahooHTML'); };
    const warn = () => p.$('#gen-warning').textContent;
    const stop = () => p.$('#out-yahoo').textContent;
    const shown = id => p.$('#' + id).style.display !== 'none';

    // ①② → メモ → ③ で、基本の動作と「出音しませんでした。」が両方戻る（全カテゴリ・全ランク・新旧の書式）
    const ranks = p.$$('#rank-main .btn, .btn-rare').map(b => b.dataset.v);
    for (const cat of p.$$('.cat-btn').map(b => b.dataset.v)) for (const rank of ranks) {
      start(cat, rank);
      if (!shown('no-sound-area')) continue;
      const bases = p.$$('.op-base-chk').map(c => c.value);
      const bad = [];
      for (const base of [null, ...bases]) for (const extra of [false, true]) {
        start(cat, rank);
        p.$$('.op-base-chk').forEach(c => { c.checked = c.value === base; });
        if (extra && p.$('.och')) p.$('.och').checked = true;
        p.$('#no-sound-chk').checked = true; p.w.toggleNoSound();
        const before = gen(), memos = [p.g('internalTextCompact'), p.g('internalTextLegacy')];
        for (const m of memos) {
          copied = 0; p.$('#paste-input').value = m; p.w.parseAndCopy();
          if (!before || p.g('yahooHTML') !== before || copied !== 1) bad.push(`${base}${extra ? '＋追加' : ''}`);
        }
      }
      check(`${tag} ${cat}/${rank} 基本の動作＋「出音しませんでした。」が③でも同じ出品文になる`, !bad.length, [...new Set(bad)].join('、'));
    }
    // 1つしか選べない欄に2つ書かれたメモは、片方を黙って捨てずに止める
    start('guitar'); p.$$('.op-base-chk').forEach(c => { c.checked = c.value === '通電確認済です。'; }); gen();
    copied = 0; p.$('#paste-input').value = p.g('internalTextCompact').replace('通電確認済です。', '通電確認済です。、動作未確認です。'); p.w.parseAndCopy();
    check(`${tag} ③基本の動作が2つあるメモはコピーを止める`, copied === 0 && p.$('#parse-result').textContent.includes('動作未確認です。'), p.$('#parse-result').textContent);

    // 直径
    for (const cat of ['cymbal', 'drum']) {
      const dia = v => { start(cat); if (cat === 'drum') p.$('#drum-diameter-chk').checked = true; p.$(`#${cat}-diameter-input`).value = v; return gen(); };
      for (const v of ['16インチ', '14"', '40,5', '40.5.1', '40-5']) check(`${tag} ${cat}の直径「${v}」は止める`, !dia(v) && stop().includes('直径'), stop().slice(0, 90));
      for (const [v, n] of [['40', '40'], ['40cm', '40'], ['約40.5', '40.5'], ['４０', '40']]) check(`${tag} ${cat}の直径「${v}」は通る`, (dia(v) || '').includes(`／${n}cm】`), stop().slice(0, 90));
    }
    // 重量
    const weigh = v => { start('audio'); p.$('#weight-chk').checked = true; p.$('#weight-input').value = v; return gen(); };
    for (const v of ['90g', '1kg5', '2 4', '2kg500', '2.4lb']) check(`${tag} 重量「${v}」は止める`, !weigh(v) && stop().includes('重量'), stop().slice(0, 90));
    for (const v of ['3kg', '3 kg', '3KG', '3㎏', '3ｋｇ', '3キロ', '約3', '約３kg']) check(`${tag} 重量「${v}」は通る`, (weigh(v) || '').includes('・約3kg<BR>'), stop().slice(0, 90));
    start('audio'); setCarrier(p, '直接引取のみ'); p.$('#jitbox-weight-chk').checked = true; p.$('#jitbox-weight-input').value = '900g';
    check(`${tag} 直接引取のみの重量「900g」も止める`, !gen() && stop().includes('重量'), stop().slice(0, 90));

    // 矛盾する動作（止めずに注意）
    const pickBase = vals => p.$$('.op-base-chk').forEach(c => { c.checked = vals.some(v => c.value.startsWith(v)); });
    for (const [cat, rank] of [['keyboard', null], ['audio', 'G']]) {
      start(cat, rank); pickBase(['出音確認済', '動作未確認']);
      check(`${tag} ${cat} 確認済と動作未確認の両方なら注意を出す`, !!gen() && warn().includes('動作未確認'), warn());
      start(cat, rank); pickBase(['通電確認済', '動作未確認']);
      check(`${tag} ${cat} 通電確認済と動作未確認だけなら注意しない`, !!gen() && !warn().includes('動作未確認'), warn());
    }
    start('wind'); p.$('#no-kotchaku-chk').checked = true;
    check(`${tag} 固着なしだけなら注意しない`, !!gen() && !warn(), warn());
    p.$('#kotchaku-chk').checked = true;
    check(`${tag} 固着のありとなしの両方なら注意を出す`, !!gen() && warn().includes('固着'), warn());

    // チェックだけ入れて空欄（止めずに注意）
    const empty = (cat, id, word, carrier) => {
      start(cat); if (carrier) setCarrier(p, carrier); gen();
      const quiet = !warn().includes('値が空'); p.$('#' + id).checked = true;
      check(`${tag} ${carrier || ''}${word}のチェックだけで空欄なら注意を出す`, quiet && !!gen() && warn().includes(`「${word}」`) && warn().includes('値が空'), warn() || stop().slice(0, 90));
    };
    empty('audio', 'weight-chk', '重量'); empty('audio', 'normal-dims-chk', '三辺サイズ'); empty('drum', 'drum-diameter-chk', '直径');
    empty('audio', 'jitbox-weight-chk', '重量', '直接引取のみ');
    start('guitar'); p.$('#weight-chk').checked = true; p.$('#weight-input').value = ''; gen();
    p.$('#paste-input').value = p.g('internalTextCompact'); p.w.parseAndCopy();
    check(`${tag} ③重量の無いギターのメモでは、空欄の注意を出さない`, !!p.g('yahooHTML') && !p.$('#parse-result').textContent.includes('値が空'), p.$('#parse-result').textContent);
    start('audio'); p.$('#weight-chk').checked = true; setCarrier(p, '直接引取のみ');
    check(`${tag} 隠れた重量欄の空欄では注意しない`, !!gen() && !warn().includes('値が空'), warn());
    p.w.close();
  }

  // ===== 13. 2回目の点検で見つけた6件（2026-12-24 追加） =====
  for (const q of ['?store=ishikawa', '?store=osaka', '?store=sachiura', '?store=sachiura&ranks=new']) {
    const p = await load(q), tag = `[${q.slice(7)}] 点検2`;
    let copied = null, timers = [];
    p.d.execCommand = () => { copied = p.d.activeElement.value; return true; };
    // 待たずに確かめられるように、タイマーを手で進める
    p.w.setTimeout = f => { timers.push(f); return timers.length; };
    p.w.clearTimeout = id => { if (id) timers[id - 1] = null; };
    const fire = () => { const t = timers; timers = []; t.forEach(f => f && f()); };
    const start = (cat, rank) => {
      p.w.resetAll(); selCat(p, cat); if (rank) selRank(p, rank);
      setCarrier(p, p.g('STORE').defaultCarrier); setSize(p);
      if (cat === 'cymbal') p.$('#cymbal-diameter-input').value = '40';
      p.$('#op-toggle').checked = false; p.w.toggleOpSection();
    };
    const gen = () => { p.w.generate(); return p.g('yahooHTML'); };
    const warn = () => p.$('#gen-warning').textContent;
    const paste = m => { copied = null; p.$('#paste-input').value = m; p.w.parseAndCopy(); return p.$('#parse-result').textContent; };

    // コピーボタンの文字
    for (const [id, copy] of [['btn-yahoo', 'copyYahoo'], ['btn-internal', 'copyInternal']]) {
      start('audio'); const b = p.$('#' + id), label = b.textContent;
      p.w[copy](); const done = b.textContent; p.w[copy](); fire();
      check(`${tag} ${id} 続けて2回押しても元の文字に戻る`, done === 'コピーしました！' && b.textContent === label && !b.classList.contains('btn-ok'), b.textContent);
      p.w[copy](); p.$('#size-input').value = ''; p.w[copy]();
      check(`${tag} ${id} 止まったら「コピーしました！」を残さない`, b.textContent === label && !p.g('yahooHTML'), b.textContent);
      fire();
    }
    start('audio'); gen(); const one = p.g('internalTextCompact'), pl = p.$('#btn-parse-copy').textContent;
    paste(one); paste(one); fire();
    check(`${tag} ③のボタンも元の文字に戻る`, p.$('#btn-parse-copy').textContent === pl, p.$('#btn-parse-copy').textContent);
    paste(one); paste('ただの文');
    check(`${tag} ③で止まったら「コピーしました！」を残さない`, p.$('#btn-parse-copy').textContent === pl, p.$('#btn-parse-copy').textContent);

    // JITBOX 2台：寸法と重量のどの組み合わせでも③で同じ出品文になる
    if (p.g('STORE').carriers.includes('JITBOX')) {
      const bad = [];
      for (let bits = 0; bits < 16; bits++) {
        start('audio'); setCarrier(p, 'JITBOX'); p.$('#jitbox-double-chk').checked = true; p.w.toggleJitboxDouble();
        [['', 1, 4, '10'], ['2', 2, 8, '20']].forEach(([n, dim, wt, kg]) => {
          if (bits & dim) ['h', 'w', 'd'].forEach(k => { p.$(`#jitbox${n}-${k}`).value = '500'; });
          if (bits & wt) { p.$(`#jitbox${n}-weight-chk`).checked = true; p.$(`#jitbox${n}-weight-input`).value = kg; }
        });
        const a = gen(), memos = [p.g('internalTextCompact'), p.g('internalTextLegacy')];
        for (const m of memos) { paste(m); if (!a || copied !== a) bad.push(m.match(/サイズ：[^|\n]*/)[0]); }
        if ((bits & 14) === 12) { paste(memos[0].replace(' ② 約20kg', ' 約20kg')); if (copied !== a) bad.push('前の版の書式 ' + bits); }
      }
      check(`${tag} JITBOX 2台の寸法と重量が③でも同じになる`, !bad.length, bad.join(' / '));
    }

    // 切り替えで外れた項目
    const app = v => p.$$('.ach').find(c => c.value === v);
    const main = p.$$('#rank-main .btn').map(b => b.dataset.v).find(r => !['G', 'J'].includes(r));
    start('cymbal', 'G');
    app('割れ').closest('.loc-row').querySelector('.loc-btn[data-loc="エッジ"]').click();
    check(`${tag} 切り替える前は注意なし`, !!gen() && !warn().includes('割れ') && p.hidden('chk-lost-note'), warn());
    selRank(p, main);
    check(`${tag} シンバルをG→${main}にして「割れ」が外れたら知らせる`, !p.hidden('chk-lost-note') && !!gen() && warn().includes('「割れ」'), warn());
    selRank(p, 'J');
    check(`${tag} Jに戻すと「割れ」が場所ごと戻り、注意が消える`, gen().includes('エッジに割れがあります') && !warn().includes('割れ') && p.hidden('chk-lost-note'), warn());
    selRank(p, main); p.w.resetAll();
    check(`${tag} リセットで外れた項目の注意も消える`, p.hidden('chk-lost-note'));
    const gtype = v => { p.$(`input[name="guitar-type"][value="${v}"]`).checked = true; p.w.onGuitarTypeChange(); };
    start('guitar'); app('ジャックに緩みがあります。').checked = true;
    app('擦りキズ').closest('.loc-row').querySelector('.loc-btn[data-loc="コントロール部"]').click();
    p.$$('.och').find(c => c.value === '各種ノブにガリがあります。').checked = true;
    gtype('acoustic'); gen();
    check(`${tag} エレキ→アコギで外れた外観・場所・動作を知らせる`, ['ジャックに緩み', '擦りキズ（コントロール部）', '各種ノブにガリ'].every(t => warn().includes(t)), warn());
    gtype('electric'); const back = gen();
    check(`${tag} エレキに戻すと全部戻る`, back.includes('ジャックに緩み') && back.includes('コントロール部に擦りキズ') && back.includes('各種ノブにガリ') && !warn().includes('外れて'), warn());
    gtype('acoustic'); app('擦りキズ').checked = false; gtype('electric');
    check(`${tag} 人が外した項目は戻さない`, !app('擦りキズ').checked && !gen().includes('擦りキズ'));
    gtype('acoustic'); selCat(p, 'audio');
    check(`${tag} カテゴリを変えると注意が消える`, p.hidden('chk-lost-note') && !!gen() && !warn().includes('外れて'), warn());

    // メモを2件貼る
    for (const [name, m] of [['2件', one + '\n\n' + one.replace('オーディオ', 'スピーカー')], ['1件＋途中で切れた1件', one + '\n' + one.split('\n')[0]]]) {
      const msg = paste(m);
      check(`${tag} ③にメモを${name}貼ったら止める`, copied === null && msg.includes('2件以上') && p.$('#paste-input').value === m, msg);
    }
    check(`${tag} 1件なら今までどおりコピーする`, (paste(one), !!copied));

    // 矛盾する動作の残り
    const both = (cat, rank, sel, a, b) => {
      start(cat, rank); p.$$(sel).forEach(c => { c.checked = c.value.startsWith(a); }); const quiet = !!gen() && !warn().includes('両方');
      p.$$(sel).forEach(c => { if (c.value.startsWith(b)) c.checked = true; });
      check(`${tag} ${cat} 「${a}」と「${b}」の両方なら注意を出す`, quiet && !!gen() && warn().includes(a) && warn().includes(b), warn());
    };
    both('audio', 'G', '.op-base-chk', '通電確認済', '通電しませんでした');
    both('audio', 'J', '.op-base-chk', '出音確認済', '通電しませんでした');
    both('keyboard', null, '.op-base-chk', '通電確認済', '通電しません');
    both('camera', 'G', '.op-base-chk', 'シャッター動作確認済', 'シャッターが切れません');
    both('audio', null, '.och', 'SACD動作確認済', 'SACDは動作未確認');
    both('audio', null, '.och', 'SACD動作確認済', 'SACDは再生できません');
    start('audio', 'G'); p.$$('.op-base-chk').forEach(c => { c.checked = /^(通電確認済|出音しません)/.test(c.value); });
    check(`${tag} 通電確認済と出音しませんでしたは矛盾ではない`, !!gen() && !warn(), warn());

    // リセット後の橙の注意
    start('wind'); gen(); const had = !!warn(); p.w.resetAll();
    check(`${tag} リセットで前の商品の橙の注意が消える`, had && !warn() && p.hidden('gen-warning'), warn());
    p.w.close();
  }

  // ===== 14. 寸法の小数点と小さい直径（2026-12-24 追加） =====
  for (const q of ['?store=ishikawa', '?store=osaka', '?store=sachiura', '?store=sachiura&ranks=new']) {
    const p = await load(q), tag = `[${q.slice(7)}] 寸法と直径`;
    let copied = null;
    p.d.execCommand = () => { copied = p.d.activeElement.value; return true; };
    const start = (cat, carrier) => {
      p.w.resetAll(); selCat(p, cat); setCarrier(p, carrier || p.g('STORE').defaultCarrier); if (!carrier || carrier === p.g('STORE').defaultCarrier) setSize(p);
      if (cat === 'cymbal') p.$('#cymbal-diameter-input').value = '40';
    };
    const type = (el, v) => { el.value = v; el.dispatchEvent(new p.w.Event('input', { bubbles: true })); };
    const gen = () => { p.w.generate(); return p.g('yahooHTML'); };
    const stop = () => p.$('#out-yahoo').textContent;
    const paste = m => { copied = null; p.$('#paste-input').value = m; p.w.parseAndCopy(); return p.$('#parse-result').textContent; };

    const sets = [['normal-dim-', null, () => { p.$('#normal-dims-chk').checked = true; p.w.toggleNormalDims(); }], ['jitbox-', '直接引取のみ', () => {}]];
    if (p.g('STORE').carriers.includes('JITBOX')) sets.push(['jitbox2-', 'JITBOX', () => { p.$('#jitbox-double-chk').checked = true; p.w.toggleJitboxDouble(); }]);
    for (const [pre, carrier, prep] of sets) {
      const ids = ['h', 'w', 'd'].map(k => p.$('#' + pre + k));
      for (const v of ['50.5', '50,5', '５０．５', '50。5', '505.']) {
        for (const i of [0, 1, 2]) {
          start('audio', carrier); prep(); ids.forEach((el, j) => type(el, j === i ? v : '300'));
          check(`${tag} ${pre}${'hwd'[i]}「${v}」は止める`, !gen() && stop().includes('小数点なし') && ids[i].style.backgroundColor === 'rgb(255, 240, 240)', stop().slice(0, 100));
        }
      }
      type(ids[2], '505');
      check(`${tag} ${pre}直せば通り、赤が消える`, (gen() || '').includes('H約300mm×W約300mm×D約505mm') && !ids[2].style.backgroundColor, stop().slice(0, 100));
      const m = p.g('internalTextCompact');
      check(`${tag} ${pre}③整数の寸法は今までどおり`, (paste(m), !!copied) && p.g('yahooHTML').includes('D約505mm'), p.$('#parse-result').textContent);
      const msg = paste(m.replace('D約505mm', 'D約50.5mm'));
      check(`${tag} ${pre}③「50.5mm」のメモはコピーを止める`, copied === null && msg.includes('50.5'), msg);
      start('audio', carrier); prep(); type(ids[0], 'abc６０mm');
      check(`${tag} ${pre}数字と小数点・カンマ以外は今までどおり消える`, ids[0].value === '60', ids[0].value);
    }

    // 西濃運輸の自由入力のサイズ
    if (p.g('STORE').carriers.includes('西濃運輸')) {
      start('audio', '西濃運輸'); type(p.$('#size-input'), '140.5');
      check(`${tag} 西濃運輸のサイズ「140.5」は止める`, !gen() && stop().includes('140.5'), stop().slice(0, 100));
      type(p.$('#size-input'), '140'); check(`${tag} 西濃運輸のサイズ「140」は通る`, !!gen(), stop().slice(0, 100));
      p.$('#multi-chk').checked = true; p.w.toggleMulti(); type(p.$('.multi-size-input'), '14.5');
      check(`${tag} 西濃運輸の個口サイズ「14.5」は止める`, !gen() && stop().includes('個口1') && stop().includes('14.5'), stop().slice(0, 100));
      type(p.$('.multi-size-input'), '140'); check(`${tag} 西濃運輸の個口サイズ「140」は通る`, !!gen(), stop().slice(0, 100));
    }

    // 直径：実際に近いインチになる。15cm以上は今までと同じ
    for (const [cat, list] of [['cymbal', [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26]], ['drum', [6,8,10,12,13,14,15,16,18,20,22,24,26]]]) {
      const dia = v => { start(cat); if (cat === 'drum') { p.$('#drum-diameter-chk').checked = true; p.w.toggleDrumDiameter(); } type(p.$(`#${cat}-diameter-input`), v); return gen() || ''; };
      for (const [v, inch] of [['10', 4], ['11', 4], ['12', 5], ['12.7', 5], ['13.9', 5], ['14', 6], ['15', 6]]) {
        const y = dia(v), prev = p.$(`#${cat}-diameter-preview`).textContent;
        check(`${tag} ${cat} 直径${v}cm → ${inch}インチ`, y.includes(`【直径：${inch}インチ／${v}cm】`) && prev.includes(`${inch}インチ`), prev);
      }
      const near = cm => list.reduce((a, b) => Math.abs(b - cm / 2.54) < Math.abs(a - cm / 2.54) ? b : a);
      const f = p.w[cat === 'cymbal' ? 'nearestCymbalInch' : 'nearestDrumInch'], diff = [];
      for (let c = 140; c <= 700; c++) if (f(c / 10) !== near(c / 10)) diff.push(c / 10);
      check(`${tag} ${cat} 14cm以上のインチは変わらない`, !diff.length, diff.join('、'));
      dia('10'); const m = p.g('internalTextCompact');
      paste(m.replace('4インチ', '6インチ'));
      check(`${tag} ${cat} 前の版の「6インチ／10cm」のメモも③で4インチになる`, !!copied && copied.includes('4インチ／10cm') && !copied.includes('6インチ'), p.$('#parse-result').textContent);
    }
    p.w.close();
  }

  // ===== 15. 「おります」の言い換え（2026-12-24 追加） =====
  for (const q of ['?store=ishikawa', '?store=osaka', '?store=sachiura', '?store=sachiura&ranks=new']) {
    const p = await load(q), tag = `[${q.slice(7)}] 言い換え`;
    const keep = ['叩くとなおります', '音はとおります', '接点を磨けばなおりますが、再発します', '中央でおれまがりがあります', 'ネックがそりかえってなおります', '電源を入れるとランプがともります', '木がかおります', '画面がこおります', '折りたたみ部からおります'];
    const change = [
      ['動作しております', '動作しています'], ['白くなっております', '白くなっています'], ['跡が残っております', '跡が残っています'], ['傷んでおります', '傷んでいます'],
      ['音は出てはおりますが小さいです', '音は出てはいますが小さいです'], ['音も出てもおります', '音も出てもいます'], ['直さずにおります', '直さずにいます'],
      ['欠品しております。叩くとなおります。', '欠品しています。叩くとなおります。'], ['傷がございます', '傷があります'], ['中古品でございます', '中古品です'],
    ];
    const bad = [...keep.map(t => [t, t]), ...change].filter(([a, b]) => p.w.normalizeFreeText(a) !== b || p.w.normalizeFreeText(b) !== b);
    check(`${tag} 「〜ております」だけを直し、ほかの言葉は変えない`, !bad.length, bad.map(([a]) => `${a}→${p.w.normalizeFreeText(a)}`).join(' / '));
    // 外観・動作の自由記入を、出品文と③まで通す
    let copied = null;
    p.d.execCommand = () => { copied = p.d.activeElement.value; return true; };
    selCat(p, 'audio'); setCarrier(p, p.g('STORE').defaultCarrier); setSize(p);
    p.$('.app-free-input').value = '光はとおります'; p.$('.op-free-input').value = '叩くとなおります。跡が残っております';
    p.w.generate();
    const y = p.g('yahooHTML') || '';
    check(`${tag} 出品文に「光はとおります」「叩くとなおります」がそのまま出る`, y.includes('光はとおります') && y.includes('叩くとなおります') && y.includes('跡が残っています'), y.slice(0, 200));
    copied = null; p.$('#paste-input').value = p.g('internalTextCompact'); p.w.parseAndCopy();
    check(`${tag} ③でも同じ出品文になる`, !!copied && copied === y, p.$('#parse-result').textContent);
    p.w.close();
  }

  // ===== 16. 出品文を読む側から見つけた物（2026-12-24 追加） =====
  for (const q of ['?store=ishikawa', '?store=osaka', '?store=sachiura', '?store=sachiura&ranks=new']) {
    const p = await load(q), tag = `[${q.slice(7)}] 読む側`;
    let copied = null;
    p.d.execCommand = () => { copied = p.d.activeElement.value; return true; };
    const start = cat => { p.w.resetAll(); selCat(p, cat); setCarrier(p, p.g('STORE').defaultCarrier); setSize(p); };
    const gen = () => { p.w.generate(); return p.g('yahooHTML') || ''; };
    const warn = () => p.$('#gen-warning').textContent;
    const item = t => p.$$('.och,.grp-b,.ach').find(c => c.value === t);
    const base = t => p.$$('.op-base-chk').find(c => c.value.startsWith(t));
    const paste = m => { copied = null; p.$('#paste-input').value = m; p.w.parseAndCopy(); return copied; };
    const round = () => { const a = gen(), ms = ['internalTextCompact', 'internalTextLegacy'].map(f => p.g(f)); return !!a && ms.every(m => paste(m) === a); };

    // 音を出せないはずの不具合と「確認済」
    for (const [cat, ok, items] of [['shamisen', '音出し確認済', ['糸が欠品しています。', '駒が欠品しています。', '表面に破れがあります。', '裏面に破れがあります。']], ['violin', '出音確認済', ['魂柱が倒れています。']]]) {
      for (const t of items) {
        start(cat); if (!base(ok).checked) base(ok).click(); gen(); const quiet = !warn().includes(ok);
        item(t).checked = true;
        check(`${tag} ${cat}「${t}」と「${ok}」なら注意を出す（止めない）`, quiet && !!gen() && warn().includes(t) && warn().includes(ok), warn());
        paste(p.g('internalTextCompact'));
        check(`${tag} ${cat}「${t}」は③でも注意を出す`, !!copied && p.$('#parse-result').textContent.includes(t), p.$('#parse-result').textContent);
        base('動作未確認').click(); gen();
        check(`${tag} ${cat}「${t}」と「動作未確認」なら注意しない`, !warn().includes(t), warn());
      }
    }
    start('shamisen'); if (!base('音出し確認済').checked) base('音出し確認済').click(); item('糸が劣化しています。').checked = true;
    check(`${tag} 音を出せる不具合（糸の劣化）では注意しない`, !!gen() && !warn(), warn());

    // 動確不要品のまま動作を選ぶ
    for (const cat of ['percussion', 'other', 'audio']) for (const t of ['動作未確認', '出音確認済']) {
      start(cat); if (!p.$('#op-toggle').checked) p.$('#op-toggle').click();
      const y0 = gen();
      check(`${tag} ${cat} 何も選ばなければ動確不要品のまま`, !!y0 && p.$('#op-toggle').checked && !y0.includes('・★動作未確認') && !y0.includes('・★出音確認済'));
      const b = base(t); b.click();
      check(`${tag} ${cat} 動確不要品のまま「${t}」を選ぶと出品文に出る`, b.checked && !p.$('#op-toggle').checked && gen().includes('・★' + b.value) && round(), `${b.checked} ${p.$('#op-toggle').checked}`);
      p.$('#op-toggle').click();
      check(`${tag} ${cat} もう一度動確不要品にすれば出ない`, p.$('#op-toggle').checked && !gen().includes('・★' + b.value));
    }
    start('wind'); p.$('#op-toggle').click(); p.$('#no-kotchaku-chk').click();
    check(`${tag} 管楽器の固着の欄も、選べば動確不要品が外れる`, !p.$('#op-toggle').checked && gen().includes('固着はありません。'));

    // 付属の自由記入と「写真の通り」
    for (const cat of ['audio', 'shamisen']) for (const photo of [true, false]) for (const v of ['写真の通りです', '写真の通りリモコン付き', 'リモコン', 'リモコン、説明書', '電源コード（写真の通り）', '']) {
      start(cat); p.$('#acc-photo').checked = photo; p.$('#acc-free').value = v;
      const same = round();
      check(`${tag} ${cat} 付属「${v}」写真=${photo} が③でも同じ`, same && p.$('#acc-photo').checked === photo && p.$('#acc-free').value === v, `${p.$('#acc-free').value} ${p.$('#acc-photo').checked}`);
    }
    start('audio'); p.$('#acc-photo').checked = true; p.$('#acc-free').value = 'リモコン'; gen();
    paste(p.g('internalTextCompact').replace('リモコン、写真の通り', '写真の通り、リモコン'));
    check(`${tag} 「写真の通り」が先頭の手書きのメモも読める`, !!copied && copied.includes('・★リモコン<BR>') && p.$('#acc-photo').checked);

    // 「なし」だけの自由記入
    for (const v of ['なし', 'なし。', '無し']) {
      start('audio'); const plain = gen();
      p.$('.app-free-input').value = p.$('.op-free-input').value = p.$('#acc-free').value = v;
      check(`${tag} 自由記入が「${v}」だけなら、空欄と同じ出品文になる`, gen() === plain && round());
    }
    start('audio'); p.$('.app-free-input').value = '天板なし'; p.$('.op-free-input').value = '特になし'; p.$('#acc-free').value = 'リモコンなし';
    { const y = gen(); check(`${tag} 「天板なし」などは今までどおり出る`, ['天板なし', '特になし', 'リモコンなし'].every(t => y.includes(`・★${t}<BR>`)) && round()); }

    // 鍵盤の文
    start('keyboard'); item('戻りが悪い鍵盤があります。').checked = true; const y = gen();
    const memos = ['internalTextCompact', 'internalTextLegacy'].map(f => p.g(f));
    check(`${tag} 鍵盤の文が「戻りが悪い鍵盤があります。」になる`, y.includes('・★戻りが悪い鍵盤があります。<BR>') && round());
    memos.forEach((m, i) => check(`${tag} 前の文言のメモも③で読める（${i ? '旧形式' : '今の形式'}）`, paste(m.replace('戻りが悪い鍵盤', '鍵盤の戻りが悪い鍵盤')) === y, p.$('#parse-result').textContent));
    p.w.close();
  }

  // ===== 17. 重量の書き方・メモの読み取れない行（2026-12-24 追加） =====
  for (const q of ['?store=ishikawa', '?store=osaka', '?store=sachiura', '?store=sachiura&ranks=new']) {
    const p = await load(q), tag = `[${q.slice(7)}] 残り2件`;
    let copied = null;
    p.d.execCommand = () => { copied = p.d.activeElement.value; return true; };
    const start = c => { p.w.resetAll(); selCat(p, 'audio'); setCarrier(p, c || p.g('STORE').defaultCarrier); if (!c) setSize(p); };
    const gen = () => { p.w.generate(); return p.g('yahooHTML') || ''; };
    const paste = m => { copied = null; p.$('#paste-input').value = m; p.w.parseAndCopy(); return copied; };
    const msg = () => p.$('#parse-result').textContent;

    const tidy = [['05', '5'], ['2.', '2'], ['.5', '0.5'], ['00.5', '0.5'], ['約05', '5'], ['05kg', '5'], ['０５', '5'], ['2.4', '2.4'], ['2.0', '2.0'], ['10', '10'], ['100', '100'], ['0.5', '0.5'], ['約2.4kg', '2.4']];
    for (const [v, want] of tidy) {
      start(); p.$('#weight-chk').checked = true; p.w.toggleWeight(); p.$('#weight-input').value = v;
      const y = gen(), memos = ['internalTextCompact', 'internalTextLegacy'].map(f => p.g(f));
      check(`${tag} 重量「${v}」は「約${want}kg」と出て、③でも同じ`, y.includes(`・約${want}kg`) && memos.every(m => m.includes(`約${want}kg`) && paste(m) === y), p.$('#out-yahoo').textContent.slice(0, 80));
    }
    for (const c of ['JITBOX', '直接引取のみ']) for (const [v, want] of [['085', '85'], ['85.', '85'], ['85', '85']]) {
      start(c); ['jitbox-h', 'jitbox-w', 'jitbox-d'].forEach(id => { p.$('#' + id).value = '500'; });
      p.$('#jitbox-weight-chk').checked = true; p.w.toggleJitboxWeight(); p.$('#jitbox-weight-input').value = v;
      const y = gen();
      check(`${tag} ${c}の重量「${v}」は「約${want}kg」`, y.includes(`約${want}kg`) && !y.includes(`約${v}kg`.replace(`約${want}kg`, '\0')), p.$('#out-yahoo').textContent.slice(0, 80));
    }
    start(); p.$('#weight-chk').checked = true; p.w.toggleWeight(); p.$('#weight-input').value = '0';
    check(`${tag} 重量「0」は今までどおり止める`, !gen());

    // メモの読み取れない行
    start(); const y = gen();
    for (const [name, m] of [['今の形式', p.g('internalTextCompact')], ['旧形式', p.g('internalTextLegacy')]]) {
      check(`${tag} ${name} 普通のメモでは注意しない`, paste(m) === y && !msg().includes('読み取れない'), msg());
      check(`${tag} ${name} 空行や行末の空白では注意しない`, paste('\n' + m.replace(/\n/g, '  \n\n') + '\n\n') === y && !msg().includes('読み取れない'), msg());
      for (const add of ['備考：箱に傷あり', '備考:箱に傷あり', '箱に傷あり']) {
        check(`${tag} ${name}「${add}」を足すと、コピーはして注意を出す`, paste(m + '\n' + add) === y && msg().includes(`「${add}」`) && p.$('#parse-result').style.color === 'rgb(204, 102, 0)', msg());
      }
      check(`${tag} ${name} 自由記入の行が2回あれば、消える方を注意に出す`, !!paste(m.replace('外装自由記入：なし', '外装自由記入：一つ目') + '\n外装自由記入：二つ目') && msg().includes('「外装自由記入：一つ目」') && copied.includes('二つ目'), msg());
    }
    // 今までのメモ（基準出力と統合前の物）で、余計な注意が出ない
    if (q === '?store=sachiura') {
      const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(d, e.name)) : /memo/.test(path.join(d, e.name)) && e.name.endsWith('.txt') ? [path.join(d, e.name)] : []);
      const memos = ['snapshots', 'fixtures'].flatMap(d => files(path.join(__dirname, d))).flatMap(f => fs.readFileSync(f, 'utf-8').split(/\r?\n-----[^\n]*-----\r?\n/));
      const bad = memos.filter(m => { p.$('#paste-input').value = m; p.w.parsePastedMemo(); return msg().includes('読み取れない'); });
      check(`${tag} 今までのメモ${memos.length}件で余計な注意が出ない`, memos.length > 400 && !bad.length, `${bad.length}件 ${(bad[0] || '').slice(0, 200)}`);
    }
    p.w.close();
  }

  // ===== 18. ランク体系をまたぐメモ・タグの対応・店舗名・句点・シンバルの直径（2026-12-24 追加） =====
  {
    const pages = {};
    for (const s of STORES) for (const r of ['', '&ranks=new']) {
      const p = await load(`?store=${s}${r}`); p.isNew = !!r; p.tag = `[${s}${r}] 体系`; pages[s + r] = p;
      p.w.copyToClipboard = () => { p.copied = true; return true; };
      p.paste = m => { p.copied = false; p.$('#paste-input').value = m; p.w.parseAndCopy(); return p.$('#parse-result').textContent; };
    }
    // タグの対応を1つずつ見る（閉じ違い・閉じ忘れがあれば返す）
    const tagErrors = h => {
      const st = [], bad = [];
      for (const [, close, name] of h.matchAll(/<(\/?)([a-z]+)[^>]*>/gi)) {
        const t = name.toLowerCase();
        if (['br', 'hr', 'img'].includes(t)) continue;
        if (!close) st.push(t); else if (st[st.length - 1] === t) st.pop(); else bad.push(`</${t}>`);
      }
      return [...bad, ...st.map(t => `<${t}>`)];
    };
    const inputs = p => p.$$('.btn[class*="rank-"], .btn-rare').map(b => (b.className.match(/rank-([A-Z])\b/) || [])[1]).filter(Boolean);
    for (const a of Object.values(pages)) {
      const keys = [...new Set(inputs(a))];
      check(`${a.tag} ランクのボタンが拾える`, keys.length >= 5, keys.join());
      for (const rank of keys) {
        a.w.resetAll(); selCat(a, 'audio'); selRank(a, rank); setCarrier(a, 'ヤマト運輸'); setSize(a);
        a.w.generate();
        const y = a.g('yahooHTML'), memos = [a.g('internalTextCompact'), a.g('internalTextLegacy')];
        check(`${a.tag} ${rank} 出品文のタグがすべて対応する`, !!y && !tagErrors(y).length, tagErrors(y).join(' '));
        check(`${a.tag} ${rank} 印は新体系のメモだけに付き、出品文には出ない`, memos.every(m => m.includes(`商品ランク：${rank}（新体系）`) === a.isNew) && !y.includes('新体系'), memos[0].split('\n')[0]);
        for (const b of Object.values(pages)) for (const m of memos) {
          const msg = b.paste(m), out = b.g('yahooHTML');
          const known = inputs(b).includes(rank), stop = !known || (a.isNew !== b.isNew && ['A', 'B'].includes(rank));
          if (stop) {
            check(`${a.tag}→${b.tag} ${rank} は赤で止まる`, !b.copied && !out && b.$('#parse-result').style.color === 'rgb(204, 0, 0)' && msg.includes(`ランク「${rank}」`) && (!known || msg.includes('意味が違う')), msg);
          } else {
            check(`${a.tag}→${b.tag} ${rank} は同じランクで戻る`, b.copied && b.g('currentRank') === rank && out.includes(`◇${a.g(`RANK_INFO['${rank}'].label`)}◇`), msg);
          }
        }
      }
      // シンバルに直径を入れてから別のカテゴリに変えると、直径は出ない
      a.w.resetAll(); selCat(a, 'cymbal'); setCarrier(a, 'ヤマト運輸'); setSize(a); a.$('#cymbal-diameter-input').value = '40';
      a.w.generate(); const cy = a.g('yahooHTML'); selCat(a, 'audio'); a.w.generate();
      check(`${a.tag} シンバルの直径は、別のカテゴリに変えると出ない`, cy.includes('16インチ／40cm') && !!a.g('yahooHTML') && !/40cm|インチ/.test(a.g('yahooHTML')) && !a.g('internalTextCompact').includes('直径'));
    }
    // 使っていない配送方法の置き換えの注意で、句点が2つにならない
    const o = pages.osaka, s = pages.sachiura;
    o.w.resetAll(); selCat(o, 'audio'); setCarrier(o, 'ゆうパック'); setSize(o); o.w.generate();
    const msg = s.paste(o.g('internalTextCompact'));
    check('[sachiura] 配送方法を置き換えた注意の句点は1つ', s.copied && msg.includes('ヤマト運輸に置き換えました') && !msg.includes('。。'), msg);
    Object.values(pages).forEach(p => p.w.close());
    for (const name of ['constructor', 'toString', '__proto__']) {
      const p = await load(`?store=${name}`);
      check(`?store=${name} は店舗選択を出す`, !p.errors.length && p.$('#landing-overlay').style.display === 'flex' && p.$('#landing-warning').textContent.includes('登録されていない'), p.errors.join());
      p.w.close();
    }
  }

  // ---- 19. 店舗情報と直接引取の受付時間（2026-12-24 ヤフオクのストア情報に合わせた） ----
  {
    const want = {
      ishikawa: { yes: ['電話：0761-48-4545', '営業時間：10:00-18:00', '定休日：なし'], no: ['水曜', '076-148'] },
      osaka: { yes: ['営業時間：10:00-18:00', '定休日：日曜日', '対応可能時間【10:00~18:00】日曜は定休日のため対応不可となります。'], no: ['19:00', '土日祝のお引き取り'] },
    };
    for (const [store, { yes, no }] of Object.entries(want)) {
      const p = await load(`?store=${store}`);
      p.w.resetAll(); selCat(p, 'speaker'); setCarrier(p, '直接引取のみ');
      ['jitbox-h', 'jitbox-w', 'jitbox-d'].forEach(id => { p.$('#' + id).value = '500'; });
      p.w.generate();
      const y = p.g('yahooHTML');
      check(`[${store}] 直接引取の出品文が作れる`, !!y && y.includes('お引取'), p.$('#out-yahoo').textContent.slice(0, 80));
      yes.forEach(t => check(`[${store}] 「${t}」が出る`, y.includes(t)));
      no.forEach(t => check(`[${store}] 「${t}」は出ない`, !y.includes(t)));
      p.w.close();
    }
  }

  // ---- 20. 石川小松店は販売拠点ではないので、他店舗情報に出さない。?store=ishikawa は今も開く（2026-12-24） ----
  for (const store of ['osaka', 'ishikawa']) {
    const p = await load(`?store=${store}`);
    p.w.resetAll(); selCat(p, 'audio'); setCarrier(p, 'ヤマト運輸'); setSize(p); p.w.generate();
    const names = [...p.g('yahooHTML').matchAll(/TARGET=new>■PLAYMART ([^<]+)</g)].map(m => m[1]);
    check(`[${store}] 他店舗情報は石川小松を除く7店`, names.join() === '横浜店,大阪門真店,豊川店,守山店,福岡柳川店,高松店,宮城岩沼店', names.join());
    check(`[${store}] URLで指定すれば開く`, !p.errors.length && p.$('#landing-overlay').style.display !== 'flex' && p.$('#header-store-name').textContent === p.g('STORE').shortName);
    p.w.close();
  }

  console.log(`\n事故防止の仕組み：合格 ${ok} ／ 不合格 ${ng}`);
  process.exit(ng ? 1 : 0);
})();
