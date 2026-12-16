/**
 * スプレッドシートの「拠点マスタ」「文言マスタ」「他店舗リンク」と、ツール（Index.html）が使うデータの相互変換・入力チェック。
 *
 * なぜ分けているか：SpreadsheetApp などGAS固有の機能を使わない「純粋な変換」だけをこのファイルに置き、
 * GASの中でも、このPC（Node のテスト）でも同じコードを動かして確かめられるようにするため。
 * シートの読み書きそのものは Code.gs が行う。
 *
 * シートの形（3つとも同じ考え方）：
 *   1行目 … 列の名前（プログラムが読む。変更しない）
 *   2行目 … 日本語の説明（人が読む。プログラムは読まない）
 *   3行目以降 … データ
 */

var SHEET_NAMES = { stores: '拠点マスタ', wording: '文言マスタ', links: '他店舗リンク' };

// 画面にある配送方法（Index.html のラジオボタン）。拠点マスタの carriers はこの中から選ぶ
var KNOWN_CARRIERS = ['ゆうパック', '佐川急便', 'ヤマト運輸', 'JITBOX', '直接引取のみ', '西濃運輸'];
// 配送グループ番号の列を持つ運送会社（JITBOX・直接引取のみは pickupOrJitbox の1列にまとまっている）
var GROUP_CARRIERS = ['ゆうパック', '佐川急便', 'ヤマト運輸', '西濃運輸'];
var GROUP_PREFIX = 'shippingGroup.';
var VALID_MODES = ['check', 'draft-input', 'draft-paste'];
var VALID_QUESTION_POLICIES = ['decline', 'accept'];

// 拠点マスタ2行目の説明。ここに無い列（将来増えた列）は列名をそのまま出す
var STORE_FIELD_LABELS = {
  key: '拠点キー（URLの ?store= の値。英小文字。変更しない）',
  storeName: '店舗名（説明文に出す正式名）',
  address: '住所（空欄なら説明文に出さない）',
  phone: '電話（空欄なら出さない）',
  hours: '営業時間（空欄なら出さない）',
  closedDay: '定休日（空欄なら出さない）',
  shippingArea: '発送元の都道府県（CSV・説明文）',
  shippingCity: '発送元の市区町村（CSV）',
  freqCityText: '動作確認をした場所（注意事項）',
  freqHz: '電源周波数（50 または 60）',
  contactEmail: '連絡先メール（受信許可のお願いに出す）',
  showOnLandingPage: 'トップページのタイルに出す（TRUE/FALSE）',
  shortName: '画面に出す短い名前（タイル・右上）',
  showStringHeightField: 'ギターで弦高の欄を使う（TRUE/FALSE）',
  carriers: '使う配送方法（「、」区切り。ゆうパック、佐川急便、ヤマト運輸、JITBOX、直接引取のみ、西濃運輸 から）',
  defaultCarrier: '最初に選ぶ配送方法（上の中から1つ）',
  defaultMode: '開いたときのモード（check＝①動作確認／draft-input＝②入力から）',
  hasConveniPayment: 'コンビニ決済を受け付ける（TRUE/FALSE）',
  questionPolicy: '質問への対応（decline＝個別対応しない／accept＝質問欄で受け付ける）',
  warrantyOnPickupJitbox: 'JITBOX・直接引取でも初期動作保証を出す（TRUE/FALSE）',
  showOtherStores: '説明文の最後に他店舗情報を出す（TRUE/FALSE）',
  pickupLocationText: '直接引取の場所（「〇〇にございます当方の倉庫」の〇〇）',
  pickupHoursText: '直接引取の受付時間の文',
  pickupSiteRuleText: '敷地への立ち入りの注意（空欄なら出さない）',
  pickupCarrierCollect: '落札者手配の業者の集荷に応じる（TRUE/FALSE）',
  jitboxVehicle: 'JITBOXの車両（例：4トン車。空欄なら車両の文を出さない）',
  jitboxHokkaidoFeeText: 'JITBOXの北海道向け送料の目安の文（空欄なら出さない）',
  unconfirmed: '値を確認できていない列（「、」区切り。確認できたら消す）'
};
STORE_FIELD_LABELS[GROUP_PREFIX + 'multi'] = '配送グループ番号：複数個口';
STORE_FIELD_LABELS[GROUP_PREFIX + 'pickupOrJitbox'] = '配送グループ番号：JITBOX・直接引取のみ';
GROUP_CARRIERS.forEach(function (c) { STORE_FIELD_LABELS[GROUP_PREFIX + c] = '配送グループ番号：' + c; });

// 文言マスタ2行目以降の「説明」列。キーは入れ子を「.」でつないだもの（例：caution.audio）
var WORDING_LABELS = {
  banner: 'ページ冒頭の初期保証バナー（保証のあるランクのみ）',
  shippingNormalBody: '発送・配送について：通常配送（ゆうパック・佐川・ヤマト）',
  shippingSeinoBody: '発送・配送について：西濃運輸',
  tradeFlow: 'お取引の流れ',
  payment: 'お支払い',
  receipt: '領収書・適格請求書の発行について',
  notesBase: '注意事項（全カテゴリ共通。最後の質問対応の行は下の notesQuestion）',
  'notesQuestion.decline': '注意事項の最後：質問に個別対応しない拠点',
  'notesQuestion.accept': '注意事項の最後：質問欄で受け付ける拠点',
  otherStoresIntro: '他店舗情報の前置き（この下に他店舗リンクが並ぶ）',
  shippingMulti: '発送・配送について：複数個口（{{carrier}}＝運送会社、{{multiVal}}＝個口の内訳）',
  warranty: '発送・配送についての中の初期動作保証',
  'opDisclaimer.G': '動作欄の直後の免責：Gランク',
  'opDisclaimer.J': '動作欄の直後の免責：Jランク',
  appearanceLeadDefault: '外観の1行目（ランク専用の文がないとき）',
  accessoriesFixed: '付属品の固定文',
  jitboxWarning: 'JITBOXのときページ冒頭に出す赤字の警告',
  pickupBlock: '商品のお渡し方法：①直接引取（JITBOX・直接引取のみ）',
  jitboxCharterBlock: '商品のお渡し方法：②JITBOXチャーター便（JITBOXのみ）'
};

// ---------- 小さな部品 ----------
function cloneValue_(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function cell_(row, i) { return (i < 0 || i >= row.length || row[i] === null || row[i] === undefined) ? '' : String(row[i]); }

// 拠点マスタの列の並び（既定の拠点に出てくる順。shippingGroupMap は専用の列に分ける）
function storeFields_(defaultStores) {
  var fields = [];
  Object.keys(defaultStores).forEach(function (k) {
    Object.keys(defaultStores[k]).forEach(function (f) {
      if (f !== 'shippingGroupMap' && fields.indexOf(f) < 0) fields.push(f);
    });
  });
  return fields;
}
// 列の型は既定の拠点の値から決める（TRUE/FALSE の列、一覧の列、文字の列）
function fieldType_(defaultStores, field) {
  var keys = Object.keys(defaultStores);
  for (var i = 0; i < keys.length; i++) {
    var v = defaultStores[keys[i]][field];
    if (v === undefined) continue;
    if (typeof v === 'boolean') return 'boolean';
    if (Array.isArray(v)) return 'array';
    return 'string';
  }
  return 'string';
}
function emptyOf_(type) { return type === 'boolean' ? false : type === 'array' ? [] : ''; }

function formatStoreValue_(v, type) {
  if (v === undefined || v === null) return '';
  if (type === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (type === 'array') return v.join('、');
  return String(v);
}
// TRUE/FALSE の列に書いてよい言葉。チェックボックスにしたときの TRUE/FALSE と、人が書きそうな はい/いいえ 等
function parseBoolean_(text, where, problems) {
  var t = String(text).trim();
  if (/^(TRUE|true|はい|yes|1|○|◯)$/.test(t)) return true;
  if (/^(FALSE|false|いいえ|no|0|×|)$/.test(t)) return false;
  problems.push(where + '：「' + t + '」は TRUE か FALSE で書いてください');
  return false;
}
function parseArray_(text) {
  return String(text).split(/[、,，\n]/).map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
}

// ---------- 拠点マスタ ----------
function storesToTable(stores, defaultStores) {
  var fields = storeFields_(defaultStores);
  var groupCols = ['multi', 'pickupOrJitbox'].concat(GROUP_CARRIERS);
  var header = ['key'].concat(fields, groupCols.map(function (c) { return GROUP_PREFIX + c; }));
  var labels = header.map(function (h) { return STORE_FIELD_LABELS[h] || h; });
  var rows = Object.keys(stores).map(function (key) {
    var s = stores[key];
    var map = s.shippingGroupMap || null;
    var groupVals = groupCols.map(function (c) {
      if (!map) return '';
      if (c === 'multi' || c === 'pickupOrJitbox') return map[c] || '';
      return (map.byCarrier && map.byCarrier[c]) || '';
    });
    return [key].concat(fields.map(function (f) { return formatStoreValue_(s[f], fieldType_(defaultStores, f)); }), groupVals);
  });
  return [header, labels].concat(rows);
}

// シートの表（getDisplayValues の結果）→ stores。problems に書き方の誤りを足していく
function tableToStores(table, defaultStores, problems) {
  var header = (table[0] || []).map(function (h) { return String(h).trim(); });
  var keyCol = header.indexOf('key');
  if (keyCol < 0) { problems.push(SHEET_NAMES.stores + '：1行目に「key」の列がありません'); return null; }
  var fields = storeFields_(defaultStores);
  var stores = {};
  for (var r = 2; r < table.length; r++) {
    var row = table[r];
    var key = cell_(row, keyCol).trim().toLowerCase();
    if (!key) continue; // 空行は飛ばす
    var where = SHEET_NAMES.stores + ' ' + (r + 1) + '行目（' + key + '）';
    if (stores[key]) { problems.push(where + '：拠点キーが重複しています'); continue; }
    var base = defaultStores[key] || {};
    var s = {};
    fields.forEach(function (f) {
      var type = fieldType_(defaultStores, f);
      var col = header.indexOf(f);
      if (col < 0) {
        // 列が無い（シートを作った後にプログラム側で列が増えた等）→ 既定の値を使う
        s[f] = base[f] !== undefined ? cloneValue_(base[f]) : emptyOf_(type);
        return;
      }
      var text = cell_(row, col);
      if (type === 'boolean') s[f] = parseBoolean_(text, where + 'の ' + f, problems);
      else if (type === 'array') s[f] = parseArray_(text);
      else s[f] = text.trim();
    });
    // 配送グループ番号：すべて空欄なら「設定なし」（CSVの配送グループ列は空欄になる）
    var g = function (c) { return cell_(row, header.indexOf(GROUP_PREFIX + c)).trim(); };
    var hasGroupCols = header.indexOf(GROUP_PREFIX + 'multi') >= 0;
    if (!hasGroupCols) {
      s.shippingGroupMap = base.shippingGroupMap ? cloneValue_(base.shippingGroupMap) : null;
    } else {
      var byCarrier = {};
      GROUP_CARRIERS.forEach(function (c) { if (g(c)) byCarrier[c] = g(c); });
      var any = g('multi') || g('pickupOrJitbox') || Object.keys(byCarrier).length;
      s.shippingGroupMap = any ? { multi: g('multi'), pickupOrJitbox: g('pickupOrJitbox'), byCarrier: byCarrier } : null;
    }
    stores[key] = s;
  }
  if (!Object.keys(stores).length) problems.push(SHEET_NAMES.stores + '：拠点が1行もありません');
  return stores;
}

// ---------- 文言マスタ ----------
function wordingToTable(wording) {
  var rows = [];
  Object.keys(wording).forEach(function (k) {
    var v = wording[k];
    if (v && typeof v === 'object') {
      Object.keys(v).forEach(function (k2) { rows.push([k + '.' + k2, v[k2], WORDING_LABELS[k + '.' + k2] || '']); });
    } else {
      rows.push([k, v, WORDING_LABELS[k] || '']);
    }
  });
  return [['key', 'text', 'note'], ['キー（変更しない）', '文言（{{名前}}で拠点の値を差し込み、{{#名前}}…{{/名前}}で値があるときだけ出す）', '説明']].concat(rows);
}

// シートの表 → wording。既定にあるキーがシートに無ければ既定の文を使う（警告）。
// 文言は前後の空白・改行も出力に出るため、整形しない（そのまま使う）
function tableToWording(table, defaultWording, problems, warnings) {
  var header = (table[0] || []).map(function (h) { return String(h).trim(); });
  var keyCol = header.indexOf('key'), textCol = header.indexOf('text');
  if (keyCol < 0 || textCol < 0) { problems.push(SHEET_NAMES.wording + '：1行目に「key」「text」の列がありません'); return null; }
  var sheet = {};
  for (var r = 2; r < table.length; r++) {
    var key = cell_(table[r], keyCol).trim();
    if (!key) continue;
    if (Object.prototype.hasOwnProperty.call(sheet, key)) { problems.push(SHEET_NAMES.wording + ' ' + (r + 1) + '行目：キー「' + key + '」が重複しています'); continue; }
    sheet[key] = { text: cell_(table[r], textCol), row: r + 1 };
  }
  var used = {};
  var pick = function (key, def) {
    if (Object.prototype.hasOwnProperty.call(sheet, key)) { used[key] = true; return sheet[key].text; }
    warnings.push(SHEET_NAMES.wording + '：「' + key + '」の行が無いため、プログラムに入っている既定の文を使いました');
    return def;
  };
  var w = {};
  Object.keys(defaultWording).forEach(function (k) {
    var v = defaultWording[k];
    if (v && typeof v === 'object') {
      w[k] = {};
      Object.keys(v).forEach(function (k2) { w[k][k2] = pick(k + '.' + k2, v[k2]); });
    } else {
      w[k] = pick(k, v);
    }
  });
  Object.keys(sheet).forEach(function (key) {
    if (!used[key]) warnings.push(SHEET_NAMES.wording + ' ' + sheet[key].row + '行目：キー「' + key + '」はツールで使っていないため無視しました（打ち間違いでないか確認してください）');
  });
  return w;
}

// ---------- 他店舗リンク ----------
function linksToTable(links) {
  return [['name', 'url'], ['店舗名（「PLAYMART 」の後ろ。UNISOUND RECORDS だけはそのまま）', 'ヤフオクのストアのURL']]
    .concat(links.map(function (l) { return [l.name, l.url]; }));
}
function tableToLinks(table, problems) {
  var header = (table[0] || []).map(function (h) { return String(h).trim(); });
  var nameCol = header.indexOf('name'), urlCol = header.indexOf('url');
  if (nameCol < 0 || urlCol < 0) { problems.push(SHEET_NAMES.links + '：1行目に「name」「url」の列がありません'); return null; }
  var links = [];
  for (var r = 2; r < table.length; r++) {
    var name = cell_(table[r], nameCol).trim(), url = cell_(table[r], urlCol).trim();
    if (!name && !url) continue;
    links.push({ name: name, url: url });
  }
  return links;
}

// ---------- 入力チェック ----------
// 出品に使う前に止めるべき誤り（errors）を返す。誤りが1つでもあればツールを開かせない（Code.gs）。
// 間違った文言・連絡先のまま大量に出品してしまう事故を防ぐため
function validateMasters(masters) {
  var errors = [];
  var stores = masters.stores || {};
  var storeKeys = Object.keys(stores);
  var fieldNames = {};
  storeKeys.forEach(function (key) { Object.keys(stores[key]).forEach(function (f) { fieldNames[f] = true; }); });

  storeKeys.forEach(function (key) {
    var s = stores[key];
    var where = SHEET_NAMES.stores + '（' + key + '）';
    if (!/^[a-z0-9_-]+$/.test(key)) errors.push(where + '：拠点キーは英小文字・数字・-・_ だけにしてください');
    ['storeName', 'shippingArea', 'contactEmail'].forEach(function (f) {
      if (!s[f]) errors.push(where + '：' + f + '（' + (STORE_FIELD_LABELS[f] || f) + '）が空欄です');
    });
    var carriers = s.carriers || [];
    if (!carriers.length) errors.push(where + '：carriers（使う配送方法）が空欄です');
    carriers.forEach(function (c) {
      if (KNOWN_CARRIERS.indexOf(c) < 0) errors.push(where + '：配送方法「' + c + '」はツールにありません（' + KNOWN_CARRIERS.join('、') + ' から選ぶ）');
    });
    if (carriers.indexOf(s.defaultCarrier) < 0) errors.push(where + '：defaultCarrier「' + s.defaultCarrier + '」が carriers に入っていません');
    if (VALID_MODES.indexOf(s.defaultMode) < 0) errors.push(where + '：defaultMode は ' + VALID_MODES.join(' / ') + ' のどれかにしてください');
    if (VALID_QUESTION_POLICIES.indexOf(s.questionPolicy) < 0) errors.push(where + '：questionPolicy は decline か accept にしてください');
    if (s.freqHz && !/^(50|60)$/.test(String(s.freqHz))) errors.push(where + '：freqHz は 50 か 60 にしてください');
    var map = s.shippingGroupMap;
    if (map) {
      var nums = [map.multi, map.pickupOrJitbox].concat(Object.keys(map.byCarrier || {}).map(function (c) { return map.byCarrier[c]; }));
      nums.forEach(function (n) { if (n && !/^\d+$/.test(n)) errors.push(where + '：配送グループ番号「' + n + '」は数字だけにしてください'); });
    }
  });

  // 文言の差し込み記法：知らない名前・閉じ忘れ・書き方の崩れ
  var wording = masters.wording || {};
  var checkTemplate = function (key, text) {
    var where = SHEET_NAMES.wording + '（' + key + '）';
    var allowed = function (name) { return fieldNames[name] || (key === 'shippingMulti' && (name === 'carrier' || name === 'multiVal')); };
    var t = String(text);
    var stack = [];
    var re = /\{\{([#\/]?)(\w+)\}\}/g, m;
    while ((m = re.exec(t)) !== null) {
      var kind = m[1], name = m[2];
      if (!allowed(name)) errors.push(where + '：{{' + kind + name + '}} の「' + name + '」は拠点マスタにない名前です');
      if (kind === '#') stack.push(name);
      else if (kind === '/') {
        if (stack[stack.length - 1] === name) stack.pop();
        else errors.push(where + '：{{/' + name + '}} に対応する {{#' + name + '}} がありません');
      }
    }
    stack.forEach(function (name) { errors.push(where + '：{{#' + name + '}} を閉じる {{/' + name + '}} がありません'); });
    var stray = t.replace(/\{\{[#\/]?\w+\}\}/g, '');
    if (stray.indexOf('{{') >= 0 || stray.indexOf('}}') >= 0) errors.push(where + '：{{ }} の書き方が崩れています（空白や記号が入っていないか確認してください）');
  };
  Object.keys(wording).forEach(function (k) {
    var v = wording[k];
    if (v && typeof v === 'object') Object.keys(v).forEach(function (k2) { checkTemplate(k + '.' + k2, v[k2]); });
    else checkTemplate(k, v);
  });
  storeKeys.forEach(function (key) {
    var p = stores[key].questionPolicy;
    if (wording.notesQuestion && VALID_QUESTION_POLICIES.indexOf(p) >= 0 && !wording.notesQuestion[p]) {
      errors.push(SHEET_NAMES.wording + '：notesQuestion.' + p + '（' + key + ' が使う質問対応の文）が空です');
    }
  });

  (masters.otherStoreLinks || []).forEach(function (l, i) {
    var where = SHEET_NAMES.links + ' ' + (i + 3) + '行目';
    if (!l.name) errors.push(where + '：店舗名が空欄です');
    if (!/^https:\/\//.test(l.url || '')) errors.push(where + '：URL は https:// で始めてください');
  });
  return errors;
}

// Node（テスト）から読み込むとき用。GASでは module が無いので何もしない
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SHEET_NAMES: SHEET_NAMES, storesToTable: storesToTable, tableToStores: tableToStores,
    wordingToTable: wordingToTable, tableToWording: tableToWording,
    linksToTable: linksToTable, tableToLinks: tableToLinks, validateMasters: validateMasters
  };
}
