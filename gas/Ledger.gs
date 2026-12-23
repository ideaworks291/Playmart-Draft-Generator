/**
 * 商品台帳（スプレッドシートの「商品台帳」シート）の読み書き。設計：docs/ledger-design.md
 *
 * なぜ必要か：確定リストはこれまでブラウザ内だけに保存していたため、
 * 幸浦のように複数人で入力すると人ごとにリストが分かれ、二重登録にも気づけず、CSVを出した記録も残らなかった。
 * 台帳に1行ずつ書き、確定リスト＝台帳の「下書き済」の行（その拠点の全員分）にする。
 *
 * ツール（Index.html）から google.script.run で呼ぶ関数：
 *   ledgerList(拠点)               … 確定リスト（下書き済の行）を返す
 *   ledgerSave(商品, {overwrite})   … 1件保存。同じ管理番号があれば、上書きの了承があるまで書かずに知らせる
 *   ledgerCancel(管理番号, 更新日時) … リストから外す（行は消さず「取消」にする）
 *   ledgerExport(拠点, 見ていた行)  … CSVに出す行を「CSV出力済」にして返す（画面に出ていた内容のものだけ）
 *   ledgerExportBatch(出力の回)     … 同じ回のCSVをもう一度出すための行を返す
 *
 * 出品した後の状態（出品済・落札・未落札）の反映は Results.gs。
 *
 * 書き込みはすべて LockService で1件ずつ順番に行う（複数人が同時に押しても行が壊れない・消えないように）。
 */

var LEDGER_SHEET_NAME = '商品台帳';
var LEDGER_STATUS = { draft: '下書き済', exported: 'CSV出力済', listed: '出品済', sold: '落札', unsold: '未落札', canceled: '取消' };
// 1行目＝列の名前（プログラムが読む）、2行目＝説明。並びを変えると、使用中のシートが読めなくなる（公開後に列を足すときは移し替えが要る）
var LEDGER_COLUMNS = [
  ['mgmtNumber', '管理番号'], ['store', '拠点'], ['status', '状態'], ['title', 'タイトル'],
  ['category', 'カテゴリ'], ['rank', 'ランク'], ['pattern', '出品パターン'], ['startPrice', '開始価格'],
  ['estimatePrice', '見立価格（見込み金額の集計用。直してよい）'], ['carrier', '配送方法'],
  ['shippingSize', 'サイズ（CSVの重量設定列）'], ['shippingGroup', '配送グループ'], ['yahooState', '商品の状態（CSV）'],
  ['createdBy', '登録者'], ['createdAt', '登録日時'], ['updatedBy', '更新者'], ['updatedAt', '更新日時'],
  ['exportId', 'CSV出力の回（同じ値＝同じCSV）'], ['exportedBy', 'CSV出力者'], ['exportedAt', 'CSV出力日時（集計の出品日）'],
  // ここから6列は「出品結果を取り込む」（Results.gs）が書く。まとめて書くため、この6列は離さない
  ['listedAt', '最初の出品日時'], ['endAt', '終了日時（落札は注文日時）'], ['soldPrice', '落札価格'],
  ['auctionId', 'オークションID'], ['relistCount', '再出品の回数（取り込みで分かった分）'], ['resultAt', '結果を取り込んだ日時'],
  // 長い2列は最後に置く。一覧の読み込みではここを読まない（全行の説明文を読むと遅くなるため）
  ['memo', '自社記録メモ（新4行。③メモ貼付で復元できる）'], ['description', '説明HTML（CSVの説明列。直さない）']
];
var LEDGER_KEYS = LEDGER_COLUMNS.map(function (c) { return c[0]; });
var LEDGER_LONG_COUNT = 2;
var LEDGER_META_COUNT = LEDGER_KEYS.length - LEDGER_LONG_COUNT;
// ツールから受け取る列（登録者・日時・状態などはこちらで決める。ツールから来た値は使わない）
var LEDGER_ITEM_FIELDS = ['mgmtNumber', 'store', 'title', 'category', 'rank', 'pattern', 'startPrice', 'estimatePrice',
  'carrier', 'shippingSize', 'shippingGroup', 'yahooState', 'memo', 'description'];
var LEDGER_CELL_MAX = 50000; // スプレッドシートの1セルの上限（文字）

function ledgerCol_(key) { return LEDGER_KEYS.indexOf(key) + 1; }
function ledgerNow_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss.SSS'); }
// 登録者は Googleアカウントのメール。社内（同じドメイン）の人なら取れる。取れなければ（不明）
function ledgerUser_() {
  try { return Session.getActiveUser().getEmail() || '（不明）'; } catch (e) { return '（不明）'; }
}
// 「=」で始まる値はスプレッドシートが式として扱うため、先頭に ' を付けて文字として入れる（表示には出ない）
function ledgerCellValue_(v) {
  var s = (v === undefined || v === null) ? '' : String(v);
  return /^[=+]/.test(s) ? "'" + s : s;
}

// 台帳シートを返す。無ければ作る（列の名前・説明・書式なしテキスト）
function ledgerSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LEDGER_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(LEDGER_SHEET_NAME);
    var head = sh.getRange(1, 1, 2, LEDGER_KEYS.length);
    head.setNumberFormat('@');
    head.setValues([LEDGER_KEYS, LEDGER_COLUMNS.map(function (c) { return c[1]; })]);
    sh.setFrozenRows(2);
    sh.getRange(1, 1, 1, LEDGER_KEYS.length).setFontWeight('bold');
    sh.getRange(2, 1, 1, LEDGER_KEYS.length).setFontColor('#888888');
    return sh;
  }
  // 列の並びが変わっていると、別の列に書き込んでしまう（CSVの中身が入れ替わる事故）ため止める
  var header = sh.getRange(1, 1, 1, LEDGER_KEYS.length).getDisplayValues()[0];
  for (var i = 0; i < LEDGER_KEYS.length; i++) {
    if (String(header[i]).trim() !== LEDGER_KEYS[i]) {
      throw new Error('商品台帳の1行目（列の名前）が変わっています（' + (i + 1) + '列目は「' + LEDGER_KEYS[i] + '」のはず）。列の並び替え・削除を元に戻してください');
    }
  }
  return sh;
}

function withLedgerLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000); // 30秒待っても順番が来なければエラー（ツール側で「保存できなかった」と出して入力を残す）
  try { return fn(ledgerSheet_()); } finally { lock.releaseLock(); }
}

// 3行目以降の、長い2列を除いた列を読む。{row: シートの行番号, data: {列名: 値}}
function ledgerReadMeta_(sh) {
  var last = sh.getLastRow();
  if (last < 3) return [];
  var vals = sh.getRange(3, 1, last - 2, LEDGER_META_COUNT).getDisplayValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    if (!String(vals[i][0]).trim()) continue;
    var d = {};
    for (var j = 0; j < LEDGER_META_COUNT; j++) d[LEDGER_KEYS[j]] = vals[i][j];
    out.push({ row: i + 3, data: d });
  }
  return out;
}
// 長い2列（メモ・説明HTML）を付けた商品の一覧にする。対象の行の範囲だけをまとめて読む
function ledgerWithLong_(sh, metas) {
  if (!metas.length) return [];
  var minRow = metas[0].row, maxRow = metas[0].row;
  metas.forEach(function (m) { minRow = Math.min(minRow, m.row); maxRow = Math.max(maxRow, m.row); });
  var block = sh.getRange(minRow, LEDGER_META_COUNT + 1, maxRow - minRow + 1, LEDGER_LONG_COUNT).getDisplayValues();
  return metas.map(function (m) {
    var item = {};
    Object.keys(m.data).forEach(function (k) { item[k] = m.data[k]; });
    for (var j = 0; j < LEDGER_LONG_COUNT; j++) item[LEDGER_KEYS[LEDGER_META_COUNT + j]] = block[m.row - minRow][j];
    return item;
  });
}
function ledgerFind_(metas, mgmtNumber) {
  for (var i = 0; i < metas.length; i++) if (metas[i].data.mgmtNumber === mgmtNumber) return metas[i];
  return null;
}
function ledgerWriteRow_(sh, row, obj) {
  var range = sh.getRange(row, 1, 1, LEDGER_KEYS.length);
  range.setNumberFormat('@');
  range.setValues([LEDGER_KEYS.map(function (k) { return ledgerCellValue_(obj[k]); })]);
}
function ledgerSetCells_(sh, row, obj) {
  Object.keys(obj).forEach(function (k) {
    var r = sh.getRange(row, ledgerCol_(k), 1, 1);
    r.setNumberFormat('@');
    r.setValues([[ledgerCellValue_(obj[k])]]);
  });
}

// ツールから来た商品を、決まった列だけの文字にそろえて確かめる。おかしければ止める（台帳に壊れた行を作らない）
function ledgerCleanItem_(item) {
  if (!item || typeof item !== 'object') throw new Error('商品の内容が空です');
  var c = {};
  LEDGER_ITEM_FIELDS.forEach(function (k) { c[k] = (item[k] === undefined || item[k] === null) ? '' : String(item[k]); });
  c.mgmtNumber = c.mgmtNumber.trim();
  c.estimatePrice = c.estimatePrice.trim();
  if (!c.mgmtNumber) throw new Error('管理番号が空です');
  if (!/^[^\s]{1,20}$/.test(c.mgmtNumber)) throw new Error('管理番号「' + c.mgmtNumber + '」に空白が入っているか、長すぎます');
  if (!/^[a-z0-9_-]+$/.test(c.store)) throw new Error('拠点が正しくありません');
  if (!c.title.trim()) throw new Error('タイトルが空です');
  if (!c.description) throw new Error('説明HTMLが空です（生成してから追加してください）');
  if (!/^[A-D]$/.test(c.pattern)) throw new Error('出品パターンが正しくありません');
  if (c.estimatePrice && !/^\d{1,9}$/.test(c.estimatePrice)) throw new Error('見立価格は数字だけにしてください');
  LEDGER_ITEM_FIELDS.forEach(function (k) {
    if (c[k].length > LEDGER_CELL_MAX) throw new Error(k + ' が長すぎてスプレッドシートの1セルに入りません');
  });
  return c;
}

function ledgerList(storeKey) {
  var sh = ledgerSheet_();
  var metas = ledgerReadMeta_(sh).filter(function (m) { return m.data.store === storeKey && m.data.status === LEDGER_STATUS.draft; });
  return { items: ledgerWithLong_(sh, metas), now: ledgerNow_() };
}

function ledgerSave(item, opts) {
  var c = ledgerCleanItem_(item);
  var overwrite = !!(opts && opts.overwrite);
  return withLedgerLock_(function (sh) {
    var metas = ledgerReadMeta_(sh);
    var found = ledgerFind_(metas, c.mgmtNumber);
    var now = ledgerNow_(), user = ledgerUser_();
    if (found) {
      var d = found.data;
      if (!overwrite) {
        return { conflict: { status: d.status, store: d.store, createdBy: d.createdBy, createdAt: d.createdAt, updatedBy: d.updatedBy, updatedAt: d.updatedAt } };
      }
      // 出品した後の行を上書きすると、出品・落札の記録が消えるため止める
      if ([LEDGER_STATUS.listed, LEDGER_STATUS.sold, LEDGER_STATUS.unsold].indexOf(d.status) >= 0) {
        return { refused: '管理番号「' + c.mgmtNumber + '」は「' + d.status + '」のため上書きできません。別の管理番号か、台帳の担当者に確認してください' };
      }
      var obj = {};
      LEDGER_ITEM_FIELDS.forEach(function (k) { obj[k] = c[k]; });
      obj.status = LEDGER_STATUS.draft; // CSV出力済・取消を上書きしたら、次のCSVにもう一度入る
      obj.createdBy = d.createdBy; obj.createdAt = d.createdAt;
      obj.updatedBy = user; obj.updatedAt = now;
      ledgerWriteRow_(sh, found.row, obj);
      return { ok: true, overwritten: true, updatedAt: now };
    }
    var row = {};
    LEDGER_ITEM_FIELDS.forEach(function (k) { row[k] = c[k]; });
    row.status = LEDGER_STATUS.draft;
    row.createdBy = user; row.createdAt = now; row.updatedBy = user; row.updatedAt = now;
    ledgerWriteRow_(sh, Math.max(sh.getLastRow(), 2) + 1, row);
    return { ok: true, updatedAt: now };
  });
}

function ledgerCancel(mgmtNumber, expectedUpdatedAt) {
  return withLedgerLock_(function (sh) {
    var found = ledgerFind_(ledgerReadMeta_(sh), String(mgmtNumber));
    if (!found) return { refused: '管理番号「' + mgmtNumber + '」は台帳にありません（読み直してください）' };
    var d = found.data;
    if (d.status !== LEDGER_STATUS.draft) return { refused: '管理番号「' + mgmtNumber + '」は「' + d.status + '」のため、リストから外せません（読み直してください）' };
    // 画面を出した後に他の人が内容を直していたら、その内容を確かめずに消さないよう止める
    if (d.updatedAt !== expectedUpdatedAt) return { conflict: { updatedBy: d.updatedBy, updatedAt: d.updatedAt } };
    ledgerSetCells_(sh, found.row, { status: LEDGER_STATUS.canceled, updatedBy: ledgerUser_(), updatedAt: ledgerNow_() });
    return { ok: true };
  });
}

/**
 * expected：画面に出ていた行 [{mgmtNumber, updatedAt}]。そのうち今も「下書き済」で内容が変わっていないものだけを出す。
 * 画面に出ていない行（他の人が後から追加した分）は出さずに次回に残す。「見ていたものと違うCSV」を出さないため。
 */
function ledgerExport(storeKey, expected) {
  var want = {};
  (expected || []).forEach(function (e) { want[String(e.mgmtNumber)] = String(e.updatedAt); });
  return withLedgerLock_(function (sh) {
    var metas = ledgerReadMeta_(sh);
    var picked = [], skipped = [];
    Object.keys(want).forEach(function (no) {
      var m = ledgerFind_(metas, no);
      if (!m || m.data.store !== storeKey) skipped.push({ mgmtNumber: no, reason: '台帳に見つかりません' });
      else if (m.data.status !== LEDGER_STATUS.draft) skipped.push({ mgmtNumber: no, reason: '他の人が先に「' + m.data.status + '」にしました' });
      else if (m.data.updatedAt !== want[no]) skipped.push({ mgmtNumber: no, reason: m.data.updatedBy + ' さんが内容を直しました（読み直して確かめてください）' });
      else picked.push(m);
    });
    if (!picked.length) return { exportId: '', items: [], skipped: skipped };
    picked.sort(function (a, b) { return a.row - b.row; }); // 台帳の並び（登録順）でCSVに出す
    var now = ledgerNow_(), user = ledgerUser_();
    var exportId = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 9000 + 1000);
    picked.forEach(function (m) {
      var upd = { status: LEDGER_STATUS.exported, exportId: exportId, exportedBy: user, exportedAt: now };
      ledgerSetCells_(sh, m.row, upd);
      Object.keys(upd).forEach(function (k) { m.data[k] = upd[k]; });
    });
    return { exportId: exportId, items: ledgerWithLong_(sh, picked), skipped: skipped };
  });
}

// ダウンロードに失敗した・ファイルを消してしまったときに、同じ回のCSVをもう一度作るための行
function ledgerExportBatch(exportId) {
  if (!exportId) return { items: [] };
  var sh = ledgerSheet_();
  var metas = ledgerReadMeta_(sh).filter(function (m) { return m.data.exportId === String(exportId); });
  return { items: ledgerWithLong_(sh, metas) };
}

/* ===== 集計シート（デイリーシートの手入力の置き換え。設計 docs/ledger-design.md の 4.） =====
 * なぜ式だけで作るか：表の形（拠点の並び・表示名・数える状態）をプログラムを直さずにシート上で変えられるようにするため。
 * プログラムは最初の1回、シートと式を置くだけ。数字は台帳が変わるたびにスプレッドシートが自動で計算し直す。
 * 「FY27販売進捗」には一切書き込まない（このスプレッドシートの中で完結する）。
 */
var SUMMARY_SHEET_NAME = '集計';
var RESULT_SHEET_NAME = '結果集計';
var ACTION_SHEET_NAME = '要対応';
var ACTION_NOT_LISTED_DAYS = 3; // CSVを出してから何日たっても出品を確認できなければ「要対応」に出すか
// 出品数に数える状態：CSVを出した後の状態すべて。下書き済・取消は数えない
var SUMMARY_COUNTED_STATUSES = [LEDGER_STATUS.exported, LEDGER_STATUS.listed, LEDGER_STATUS.sold, LEDGER_STATUS.unsold];
var SUMMARY_MAP_FIRST_ROW = 5; // 拠点の表示名の表（拠点キー｜表示名）の1行目

// 列番号 → A, B, …, Z, AA …（台帳の列を足しても式の参照先がずれないよう、列名から計算する）
function columnLetter_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

// 台帳の列を式で参照する書き方（例 '商品台帳'!C3:C）
function ledgerRef_(key) { var L = columnLetter_(ledgerCol_(key)); return "'" + LEDGER_SHEET_NAME + "'!" + L + '3:' + L; }
// 拠点キー → 表示名。表に無い拠点はキーのまま出す
function storeNameFormula_(mapRange) { return 'IFERROR(VLOOKUP(' + ledgerRef_('store') + ',' + mapRange + ',2,FALSE),' + ledgerRef_('store') + ')'; }
function moneyFormula_(key) { return 'IFERROR(VALUE(' + ledgerRef_(key) + '),0)'; }

/**
 * 集計の式を作る。mapRange：拠点キー→表示名の表（例 $A$5:$B$7）。
 * 台帳から {日付, 拠点名, 金額, 数えるなら1} の表を作り、QUERY で日付ごとにまとめる。
 * 日付は、最初の出品日が分かっていればそれ、まだならCSVを出した日。
 * 台帳は書式なしテキストで保存しているため、見立価格は VALUE で数字に直す（空欄・数字以外は0円）。
 * 式が壊れたときに「商品なし」と見間違えないよう、エラーは隠さずそのまま出す（空のときだけ文を出す）。
 */
function summaryFormulas_(mapRange) {
  var statuses = '{' + SUMMARY_COUNTED_STATUSES.map(function (s) { return '"' + s + '"'; }).join(',') + '}';
  var data = 'ARRAYFORMULA({IF(' + ledgerRef_('listedAt') + '<>"",LEFT(' + ledgerRef_('listedAt') + ',10),LEFT(' + ledgerRef_('exportedAt') + ',10)),' +
    storeNameFormula_(mapRange) + ',' + moneyFormula_('estimatePrice') + ',' +
    'IF(ISNUMBER(MATCH(' + ledgerRef_('status') + ',' + statuses + ',0)),1,0)})';
  var where = " where Col4=1 and Col1<>'' group by Col1";
  var wrap = function (query, empty) { return '=IF(COUNTA(' + ledgerRef_('exportedAt') + ')=0,"' + empty + '",QUERY(' + data + ',"' + query + '",0))'; };
  return {
    // 左：日付と全拠点の合計（新しい日が上）
    total: wrap('select Col1, count(Col1), sum(Col3)' + where +
      " order by Col1 desc label Col1 '出品日', count(Col1) '出品数（全拠点）', sum(Col3) '見込み金額（全拠点）'", 'まだCSVを出した商品はありません'),
    // 右：拠点別（拠点ごとに「出品数」「見込み金額」の2列）。行の並びは左と同じ（同じまとめ方・同じ並び順）
    // 日付（Col1）も取り出す：並べ替えに使う列を select に入れないと QUERY がエラーになる（2026-12-23 本物のシートで確認）
    byStore: wrap('select Col1, count(Col1), sum(Col3)' + where +
      " pivot Col2 order by Col1 desc label Col1 '出品日', count(Col1) '出品数', sum(Col3) '見込み金額'", '')
  };
}

/** 結果集計の式：終了した日ごとの落札件数・落札金額・未落札件数 */
function resultFormulas_(mapRange) {
  var st = ledgerRef_('status');
  var sold = '"' + LEDGER_STATUS.sold + '"', unsold = '"' + LEDGER_STATUS.unsold + '"';
  var data = 'ARRAYFORMULA({LEFT(' + ledgerRef_('endAt') + ',10),' + storeNameFormula_(mapRange) + ',' +
    'IF(' + st + '=' + sold + ',1,0),IF(' + st + '=' + sold + ',' + moneyFormula_('soldPrice') + ',0),IF(' + st + '=' + unsold + ',1,0)})';
  var where = " where (Col3=1 or Col5=1) and Col1<>'' group by Col1";
  var wrap = function (query, empty) {
    return '=IF(COUNTIF(' + st + ',' + sold + ')+COUNTIF(' + st + ',' + unsold + ')=0,"' + empty + '",QUERY(' + data + ',"' + query + '",0))';
  };
  return {
    total: wrap('select Col1, sum(Col3), sum(Col4), sum(Col5)' + where +
      " order by Col1 desc label Col1 '終了日', sum(Col3) '落札件数（全拠点）', sum(Col4) '落札金額（全拠点）', sum(Col5) '未落札件数（全拠点）'", 'まだ落札・未落札の商品はありません'),
    // 日付も取り出す理由は summaryFormulas_ と同じ（並べ替えに使う列は select に要る）
    byStore: wrap('select Col1, sum(Col3), sum(Col4), sum(Col5)' + where +
      " pivot Col2 order by Col1 desc label Col1 '終了日', sum(Col3) '落札件数', sum(Col4) '落札金額', sum(Col5) '未落札件数'", '')
  };
}

/** 要対応の式：出品されていない商品と、売れ残っている商品。該当なし（#N/A）のときだけ文を出す */
function actionFormulas_() {
  var pick = function (cols, cond, sortCol) {
    return '=IFNA(SORT(FILTER({' + cols.join(',') + '},' + cond.join(',') + '),' + sortCol + ',TRUE),"該当なし")';
  };
  var st = ledgerRef_('status');
  return {
    notListed: pick([ledgerRef_('mgmtNumber'), ledgerRef_('store'), ledgerRef_('title'), ledgerRef_('exportedAt'), ledgerRef_('exportedBy')],
      [st + '="' + LEDGER_STATUS.exported + '"', 'LEFT(' + ledgerRef_('exportedAt') + ',10)<=TEXT(TODAY()-' + ACTION_NOT_LISTED_DAYS + ',"yyyy-mm-dd")'], 4),
    unsold: pick([ledgerRef_('mgmtNumber'), ledgerRef_('store'), ledgerRef_('title'), ledgerRef_('endAt'), ledgerRef_('relistCount'), ledgerRef_('estimatePrice'), ledgerRef_('auctionId')],
      [st + '="' + LEDGER_STATUS.unsold + '"'], 4)
  };
}

// 見出し（太字）と説明（灰色）を1つずつ書く
function putHead_(sh, row, col, text) { sh.getRange(row, col, 1, 1).setValues([[text]]).setFontWeight('bold'); }
function putNote_(sh, row, col, text) { sh.getRange(row, col, 1, 1).setValues([[text]]).setFontColor('#888888'); }

/** 集計・結果集計・要対応のシートを作る（メニューから。最初の1回）。すでにあるシートは触らない（人が直した表示名・式を消さないため） */
function setupSummarySheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ledgerSheet_(); // 式の参照先（商品台帳）が無いと式がエラーのまま残るため、先に作っておく
  var made = [], skipped = [];
  var make = function (name, fill) {
    if (ss.getSheetByName(name)) { skipped.push(name); return; }
    fill(ss.insertSheet(name));
    made.push(name);
  };
  make(SUMMARY_SHEET_NAME, fillSummarySheet_);
  // 拠点の表示名は「集計」シートの表を使う（直す場所を1か所にするため）
  var sum = ss.getSheetByName(SUMMARY_SHEET_NAME);
  var last = SUMMARY_MAP_FIRST_ROW;
  // 表の終わりは、拠点キーと表示名の両方が入っている最後の行（すぐ下の見出しを表に含めない）
  while (sum.getRange(last + 1, 1, 1, 2).getDisplayValues()[0].every(function (v) { return v !== ''; })) last++;
  make(RESULT_SHEET_NAME, function (sh) { fillResultSheet_(sh, "'" + SUMMARY_SHEET_NAME + "'!$A$" + SUMMARY_MAP_FIRST_ROW + ':$B$' + last); });
  make(ACTION_SHEET_NAME, fillActionSheet_);
  var msg = (made.length ? '作ったシート：' + made.join('、') : '新しく作ったシートはありません') +
    (skipped.length ? '\nすでにあるため触っていないシート：' + skipped.join('、') + '（作り直したいときはシートを削除してから実行）' : '');
  notify_(msg);
  return msg;
}

function fillSummarySheet_(sh) {
  var stores = readMasters_().masters.stores;
  var keys = Object.keys(stores);
  putHead_(sh, 1, 1, '集計（商品台帳から自動で計算。このスプレッドシートの外には書き込みません）');
  putNote_(sh, 2, 1, '出品数＝' + SUMMARY_COUNTED_STATUSES.join('・') + 'の件数／出品日＝最初に出品した日（まだ分からなければCSVを出した日）／見込み金額＝見立価格の合計（空欄は0円）');

  // 拠点の表示名の表。表の見出しに使う。直してよい（拠点キーは台帳の「拠点」列の値なので変えない）
  putHead_(sh, SUMMARY_MAP_FIRST_ROW - 1, 1, '拠点キー');
  putHead_(sh, SUMMARY_MAP_FIRST_ROW - 1, 2, '表示名（直してよい）');
  if (keys.length) {
    var map = sh.getRange(SUMMARY_MAP_FIRST_ROW, 1, keys.length, 2);
    map.setNumberFormat('@'); // 拠点キー・表示名が数字や日付に化けないよう、文字として入れる
    map.setValues(keys.map(function (k) { return [k, stores[k].shortName || stores[k].storeName || k]; }));
  }
  var mapLast = SUMMARY_MAP_FIRST_ROW + Math.max(keys.length, 1) - 1;

  // 表示名の表の2行下から集計表。式のセルは書式なしテキストにしない（式が文字のまま表示されてしまうため）
  var tableRow = mapLast + 3;
  putHead_(sh, tableRow - 1, 1, '日別・拠点別（台帳が変わると自動で更新）');
  var f = summaryFormulas_('$A$' + SUMMARY_MAP_FIRST_ROW + ':$B$' + mapLast);
  sh.getRange(tableRow, 1, 1, 1).setValues([[f.total]]);
  sh.getRange(tableRow, 5, 1, 1).setValues([[f.byStore]]); // 左の表（3列）と1列あけて右に置く
  sh.setFrozenRows(tableRow);
}

function fillResultSheet_(sh, mapRange) {
  putHead_(sh, 1, 1, '結果集計（終了した日ごとの落札・未落札。商品台帳から自動で計算）');
  putNote_(sh, 2, 1, '「出品結果を取り込む」で反映した分だけ数えます。未落札は、出し直すとここから外れます');
  var f = resultFormulas_(mapRange);
  sh.getRange(4, 1, 1, 1).setValues([[f.total]]);
  sh.getRange(4, 6, 1, 1).setValues([[f.byStore]]); // 左の表（4列）と1列あけて右に置く
  sh.setFrozenRows(4);
}

function fillActionSheet_(sh) {
  putHead_(sh, 1, 1, 'CSVを出して' + ACTION_NOT_LISTED_DAYS + '日以上たっても、出品を確認できていない商品');
  putNote_(sh, 2, 1, '「出品中」「終了分」を取り込んでいないと、出品していてもここに残ります');
  putHead_(sh, 1, 7, '売れ残っている商品（終了日の古い順）');
  putNote_(sh, 2, 7, '落札されないまま120日たつと、ストア側のデータが消えることがあります');
  sh.getRange(3, 1, 1, 5).setValues([['管理番号', '拠点', 'タイトル', 'CSV出力日時', 'CSV出力者']]).setFontWeight('bold');
  sh.getRange(3, 7, 1, 7).setValues([['管理番号', '拠点', 'タイトル', '終了日時', '再出品の回数', '見立価格', 'オークションID']]).setFontWeight('bold');
  var f = actionFormulas_();
  sh.getRange(4, 1, 1, 1).setValues([[f.notListed]]);
  sh.getRange(4, 7, 1, 1).setValues([[f.unsold]]);
  sh.setFrozenRows(3);
}
