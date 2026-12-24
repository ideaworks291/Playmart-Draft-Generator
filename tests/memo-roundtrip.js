// 自社記録メモの貼付復元（③ヤフオク下書き（メモ貼付））の互換テスト
//
// なぜ必要か：①動作確認モードで作ったメモを、後日③に貼り付けてヤフオクHTMLを作る運用のため、
// 「メモ → 貼付 → 生成」で元と同じ出力に戻らないと、出品内容が黙って変わってしまう。
// 統合（feature/unify）で書式・言葉を変えたので、次の2種類のメモで確かめる。
//   1. 今のメモ（tests/snapshots/ の .memo.txt）：新4行・旧9行の両方
//      → 貼付して生成したヤフオクHTML・メモが、基準出力と1文字も違わないこと
//   2. 統合前のメモ（tests/fixtures/memos-before-unify/。統合前の通常版・幸浦版が出したもの）
//      → 旧い言葉（ややキズ 等）を読み替えたうえで、今の基準出力と同じヤフオクHTMLになること
//      （統合で意図して変えた「直接引取のみの三辺・重量」は統合前の通常版のメモに無いため、そのケースは除く）
//
// 使い方：node tests/memo-roundtrip.js   （npm run test:memo）

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const SNAP_DIR = path.join(__dirname, 'snapshots');
const OLD_DIR = path.join(__dirname, 'fixtures', 'memos-before-unify');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
const SEP = '\n----- 旧9行形式 -----\n';

// 対象名 → 統合版で開くURL
const TARGETS = {
  'ishikawa': '?store=ishikawa',
  'osaka': '?store=osaka',
  'sachiura': '?store=sachiura',
  'sachiura-newrank': '?store=sachiura&ranks=new',
};
// 統合前の通常版のメモでは復元しきれないと分かっているケース（統合で出力を意図して増やしたもの）
const OLD_SKIP = {
  'ishikawa': ['carrier-直接引取のみ'], // 統合前の通常版は直接引取のみの三辺・重量をメモに残していなかった
  'osaka': ['carrier-直接引取のみ'],
};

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
  return { dom, errors };
}

// メモを③に貼り付けて生成し、ヤフオクHTMLと（新4行の）メモを返す
async function pasteAndGenerate(query, memo) {
  const { dom, errors } = await load(query);
  const w = dom.window, d = w.document;
  w.selMode(d.querySelector('.mode-tab[data-mode="draft-paste"]'));
  d.getElementById('paste-input').value = memo;
  const ok = w.parsePastedMemo();
  const parseMsg = d.getElementById('parse-result').textContent;
  if (ok) w.generate();
  const yahoo = d.getElementById('out-yahoo').textContent;
  w.setInternalFormat('compact');
  const memoOut = d.getElementById('out-internal').textContent;
  w.close();
  return { ok, parseMsg, yahoo, memoOut, errors };
}

function firstDiff(a, b) {
  const la = a.split('\n'), lb = b.split('\n');
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) return `${i + 1}行目\n      期待：${la[i] ?? '(なし)'}\n      結果：${lb[i] ?? '(なし)'}`;
  }
  return '';
}

(async () => {
  let ok = 0, ng = 0, skipped = 0;
  const fail = (label, detail) => { ng++; console.error(`NG ${label}\n    ${detail}`); };

  for (const [name, query] of Object.entries(TARGETS)) {
    const dir = path.join(SNAP_DIR, name);
    const cases = fs.readdirSync(dir).filter(f => f.endsWith('.memo.txt')).map(f => f.slice(0, -'.memo.txt'.length));
    for (const c of cases) {
      const expectedHtml = fs.readFileSync(path.join(dir, `${c}.html`), 'utf-8');
      const [compact, legacy] = fs.readFileSync(path.join(dir, `${c}.memo.txt`), 'utf-8').split(SEP);
      const sources = [
        ['今のメモ・新4行', compact, true],
        ['今のメモ・旧9行', legacy.replace(/\n$/, ''), true],
      ];
      const oldPath = path.join(OLD_DIR, name, `${c}.memo.txt`);
      if (fs.existsSync(oldPath)) {
        if ((OLD_SKIP[name] || []).includes(c)) { skipped += 2; }
        else {
          const [oc, ol] = fs.readFileSync(oldPath, 'utf-8').split(SEP);
          sources.push(['統合前のメモ・新4行', oc, false], ['統合前のメモ・旧9行', ol.replace(/\n$/, ''), false]);
        }
      }
      for (const [kind, memo, checkMemo] of sources) {
        const label = `${name}/${c}（${kind}）`;
        const r = await pasteAndGenerate(query, memo);
        // 印の無いA/Bのメモは現行の体系として読むので、新体系の画面では止まるのが正しい（2026-12-24〜）
        if (!checkMemo && name === 'sachiura-newrank' && ['rank-A', 'rank-B'].includes(c)) {
          if (r.ok || r.yahoo.includes('<') || !r.parseMsg.includes('意味が違う')) fail(label, `止まらない：${r.parseMsg}`); else ok++;
          continue;
        }
        if (r.errors.length) { fail(label, `ページのエラー：${r.errors.join(' / ')}`); continue; }
        if (!r.ok) { fail(label, `解析できなかった：${r.parseMsg}`); continue; }
        if (r.yahoo !== expectedHtml) { fail(label, `ヤフオクHTMLが違う：${firstDiff(expectedHtml, r.yahoo)}`); continue; }
        // 今のメモは、貼付→生成でメモ自体も同じに戻ること（往復で情報が落ちない）
        if (checkMemo && r.memoOut !== compact) { fail(label, `メモが違う：${firstDiff(compact, r.memoOut)}`); continue; }
        ok++;
      }
      // 三線・三味線は種別（三線／三味線）もメモから戻ること。基準出力のケースは三味線なので、三線にしたメモも確かめる
      // （カテゴリ名「三線・三味線」に「三線」が含まれるため、判定を誤ると三味線が三線に化ける。2026-12-16 発見）
      if (c === 'cat-shamisen') {
        const sanshinMemo = compact.replace('三線・三味線（三味線）', '三線・三味線（三線）');
        const r = await pasteAndGenerate(query, sanshinMemo);
        const label = `${name}/${c}（三線に変えたメモ）`;
        if (!r.ok) fail(label, `解析できなかった：${r.parseMsg}`);
        else if (!r.memoOut.includes('三線・三味線（三線）')) fail(label, `種別が戻らない：${r.memoOut.split('\n')[0]}`);
        else ok++;
      }
    }
  }
  console.log(`\nメモ貼付の互換：一致 ${ok} ／ 不一致 ${ng}（統合で意図して変えたため除外 ${skipped}）`);
  process.exit(ng ? 1 : 0);
})();
