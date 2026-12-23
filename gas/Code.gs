/**
 * PLAYMART 出品下書きジェネレーター（GAS版）の入口。
 *
 * このスクリプトは「拠点マスタ」「文言マスタ」「他店舗リンク」のシートを持つスプレッドシートに付けて使う
 * （拡張機能 → Apps Script から作るスクリプト）。スプレッドシートのIDをどこにも書かずに済み、
 * 公開リポジトリにIDが載らないため。
 *
 * - doGet：Webアプリとして開かれたとき、シートを読んでツール（Index.html）に渡す
 * - setupMasterSheets：シートが無ければ作り、プログラムに入っている今の内容を書き込む（最初の1回）
 * - checkMasters：シートの書き方に誤りが無いか確かめる（メニューから）
 *
 * 商品台帳の読み書きと集計は Ledger.gs、出品結果の取り込みは Results.gs（画面は Import.html）。
 * Index.html と Defaults.gs は npm run build:gas で index.html から自動で作る。直接編集しないこと。
 */

var APP_TITLE = 'PLAYMART 出品下書きジェネレーター';
var PASSED_PARAMS = ['store', 'ranks']; // ツールに渡すURLのパラメータ（?store= と ?ranks=）

function doGet(e) {
  var result = readMasters_();
  if (result.errors.length) return errorPage_(result.errors);
  var params = {};
  PASSED_PARAMS.forEach(function (k) {
    if (e && e.parameter && e.parameter[k] !== undefined) params[k] = String(e.parameter[k]);
  });
  // ledger：確定リストを商品台帳（Ledger.gs）に保存する。ツール側は google.script.run があるときだけ使う
  var env = { masters: result.masters, params: params, baseUrl: ScriptApp.getService().getUrl(), warnings: result.warnings, ledger: true };
  var t = HtmlService.createTemplateFromFile('Index');
  // </script> などで埋め込みが途中で切れないよう、< を < にしてから渡す
  t.envJson = JSON.stringify(env).replace(/</g, '\\u003c');
  return t.evaluate()
    .setTitle(APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

/**
 * シートを読んで、ツールに渡すデータ（masters）と、誤り（errors：開かせない）・注意（warnings）を返す。
 * シートがまだ無い部分は、プログラムに入っている既定の内容（DEFAULT_MASTERS）を使う
 * （setupMasterSheets を実行する前でもツールは動く）。
 */
function readMasters_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var errors = [], warnings = [];
  var read = function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) { warnings.push('シート「' + name + '」が無いため、プログラムに入っている既定の内容を使いました'); return null; }
    return sh.getDataRange().getDisplayValues();
  };
  var storesTable = read(SHEET_NAMES.stores);
  var wordingTable = read(SHEET_NAMES.wording);
  var linksTable = read(SHEET_NAMES.links);
  var masters = {
    stores: storesTable ? tableToStores(storesTable, DEFAULT_MASTERS.stores, errors) : DEFAULT_MASTERS.stores,
    wording: wordingTable ? tableToWording(wordingTable, DEFAULT_MASTERS.wording, errors, warnings) : DEFAULT_MASTERS.wording,
    otherStoreLinks: linksTable ? tableToLinks(linksTable, errors) : DEFAULT_MASTERS.otherStoreLinks
  };
  if (!errors.length) errors = errors.concat(validateMasters(masters));
  return { masters: masters, errors: errors, warnings: warnings };
}

function errorPage_(errors) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var html = '<div style="font-family:sans-serif;max-width:760px;margin:40px auto;line-height:1.7">' +
    '<h2 style="color:#951327">シートの書き方に誤りがあるため、ツールを開けません</h2>' +
    '<p>間違った文言・連絡先のまま出品してしまわないよう止めています。スプレッドシートの次の箇所を直してから、このページを開き直してください。</p>' +
    '<ul>' + errors.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul></div>';
  return HtmlService.createHtmlOutput(html).setTitle(APP_TITLE + '（シートの誤り）');
}

/** スプレッドシートを開いたときにメニューを出す */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('PLAYMART')
    .addItem('マスタのシートを作る（最初の1回）', 'setupMasterSheets')
    .addItem('シートの書き方をチェック', 'checkMasters')
    .addItem('集計シートを作る（最初の1回）', 'setupSummarySheet')
    .addItem('出品結果を取り込む', 'showImportDialog')
    .addToUi();
}

/**
 * 拠点マスタ・文言マスタ・他店舗リンクのシートを作り、今の内容を書き込む。
 * すでにあるシートは上書きしない（人が直した内容を消さないため）。作り直したいときはシートを削除してから実行する。
 */
function setupMasterSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var made = [], skipped = [];
  var make = function (name, table, wrapCol) {
    if (ss.getSheetByName(name)) { skipped.push(name); return; }
    var sh = ss.insertSheet(name);
    var width = table[0].length;
    var range = sh.getRange(1, 1, table.length, width);
    // 先に「書式なしテキスト」にしておく（電話番号が日付に、番号の先頭の0が消える等の自動変換を防ぐ）
    range.setNumberFormat('@');
    range.setValues(table.map(function (row) {
      var r = row.slice(0, width);
      while (r.length < width) r.push('');
      return r;
    }));
    sh.setFrozenRows(2);
    sh.getRange(1, 1, 1, width).setFontWeight('bold');
    sh.getRange(2, 1, 1, width).setFontColor('#888888');
    if (wrapCol) sh.getRange(1, wrapCol, table.length, 1).setWrap(true);
    made.push(name);
  };
  make(SHEET_NAMES.stores, storesToTable(DEFAULT_MASTERS.stores, DEFAULT_MASTERS.stores));
  make(SHEET_NAMES.wording, wordingToTable(DEFAULT_MASTERS.wording), 2);
  make(SHEET_NAMES.links, linksToTable(DEFAULT_MASTERS.otherStoreLinks));
  var msg = (made.length ? '作ったシート：' + made.join('、') : '新しく作ったシートはありません') +
    (skipped.length ? '\nすでにあるため触っていないシート：' + skipped.join('、') : '');
  notify_(msg);
  return msg;
}

/** シートの書き方を確かめて結果を出す（メニューから） */
function checkMasters() {
  var r = readMasters_();
  var msg = r.errors.length
    ? '直す必要がある箇所が ' + r.errors.length + ' 件あります（直すまでツールは開けません）：\n・' + r.errors.join('\n・')
    : '誤りはありません。ツールはこの内容で動きます。';
  if (r.warnings.length) msg += '\n\n注意：\n・' + r.warnings.join('\n・');
  notify_(msg);
  return msg;
}

// メニューから実行したときは画面に、スクリプトの画面から実行したときは実行ログに出す
function notify_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}
