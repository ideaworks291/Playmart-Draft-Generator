// GAS版のファイルを index.html から作るスクリプト
//
// なぜ必要か：ツール本体は index.html の1つだけにしておきたい（GitHub Pages版とGAS版で中身がずれる事故を防ぐ）。
// GAS版で違うのは「スプレッドシートの内容を受け取る1行」だけなので、それを差し込んだ写しを自動で作る。
//
// 作るもの：
//   gas/Index.html   … index.html の目印（PLAYMART_GAS_ENV）を、GASから内容を受け取るスクリプトに置き換えたもの
//   gas/Defaults.gs  … index.html に入っている既定の拠点・文言・他店舗リンク（シートを最初に作るときの中身）
//
// 使い方：
//   npm run build:gas            … 作り直す（index.html を変えたら必ず実行してからコミットする）
//   node tools/build-gas.js --check … 作り直さずに、今のファイルが最新かだけ確かめる（古ければ終了コード1）

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const MARKER_RE = /^.*<!-- PLAYMART_GAS_ENV[^>]*-->.*$/m;
const INJECT = '<script>window.__PLAYMART_ENV__ = <?!= envJson ?>;</script><!-- GAS版：Code.gs の doGet がスプレッドシートの拠点・文言をここに入れる -->';

function buildIndexHtml(src) {
  const markers = src.match(new RegExp(MARKER_RE.source, 'gm')) || [];
  if (markers.length !== 1) throw new Error(`index.html の目印 PLAYMART_GAS_ENV が ${markers.length} 個あります（1個のはず）`);
  // GASのテンプレートは <? ?> を特別扱いするため、本体に含まれていると壊れる
  if (src.includes('<?') || src.includes('?>')) throw new Error('index.html に「<?」か「?>」が含まれているため、GASのテンプレートとして使えません');
  return src.replace(MARKER_RE, INJECT);
}

async function extractDefaults() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  const dom = new JSDOM(html, { url: 'https://example.test/?store=ishikawa', runScripts: 'dangerously', virtualConsole: new VirtualConsole() });
  dom.window.alert = () => {};
  if (dom.window.document.readyState !== 'complete') await new Promise(res => dom.window.addEventListener('load', res));
  const json = dom.window.eval('JSON.stringify({ stores: DEFAULT_STORES, wording: WORDING_TEMPLATES, otherStoreLinks: DEFAULT_OTHER_STORE_LINKS })');
  dom.window.close();
  return JSON.parse(json);
}

function buildDefaultsGs(defaults) {
  return '// 自動生成（npm run build:gas）。直接編集しないこと。元は index.html の DEFAULT_STORES・WORDING_TEMPLATES・DEFAULT_OTHER_STORE_LINKS。\n' +
    '// シートがまだ無いときの中身と、setupMasterSheets でシートを作るときの中身に使う。\n' +
    'var DEFAULT_MASTERS = ' + JSON.stringify(defaults, null, 2) + ';\n';
}

async function buildAll() {
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  return {
    'gas/Index.html': buildIndexHtml(src),
    'gas/Defaults.gs': buildDefaultsGs(await extractDefaults()),
  };
}

module.exports = { buildIndexHtml, extractDefaults, buildDefaultsGs, buildAll, INJECT };

if (require.main === module) {
  (async () => {
    const check = process.argv.includes('--check');
    const files = await buildAll();
    let stale = 0;
    for (const [rel, text] of Object.entries(files)) {
      const p = path.join(ROOT, rel);
      const now = fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : null;
      if (check) {
        // 改行コード（CRLF/LF）の違いはPCのgit設定で変わるため、比べるときは無視する
        const norm = s => (s === null ? null : s.replace(/\r\n/g, '\n'));
        if (norm(now) !== norm(text)) { stale++; console.error(`NG ${rel} が index.html と合っていません。npm run build:gas を実行してください`); }
      } else if (now !== text) {
        fs.writeFileSync(p, text, 'utf-8');
        console.log(`作り直しました：${rel}`);
      } else {
        console.log(`変更なし：${rel}`);
      }
    }
    if (check) console.log(stale ? `GAS版のファイル：古いもの ${stale}` : 'GAS版のファイル：最新');
    process.exit(stale ? 1 : 0);
  })().catch(e => { console.error(e.message); process.exit(1); });
}
