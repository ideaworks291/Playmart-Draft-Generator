/**
 * 出品結果の取り込み（出品済・落札・未落札を商品台帳に反映する）。設計：docs/after-listing-design.md
 *
 * 流れ：メニュー「出品結果を取り込む」→ 画面（Import.html）で一覧を貼る／CSVを選ぶ
 *       → resultsPreview で「何件がどう変わるか」を見せる（まだ書かない）→ 了承後に resultsApply で書く。
 *
 * 個人情報を持たないために：貼った文字・CSVを読むのは画面（ブラウザ）側だけ。
 * ここに届くのは、管理番号・オークションID・価格・個数・日時だけ（それ以外が来ても捨てる）。
 */

var RESULT_KINDS = { closed: '終了分', selling: '出品中', sold: '注文データ（落札）' };
var RESULT_MAX_RECORDS = 5000;
// 台帳で隣どうしに並んでいる列。1回でまとめて書く（1セルずつ書くと、200件で何千回もの書き込みになり遅い）
var RESULT_BLOCK_KEYS = ['listedAt', 'endAt', 'soldPrice', 'auctionId', 'relistCount', 'resultAt'];

/** 取り込みの画面を開く（メニューから） */
function showImportDialog() {
  var html = HtmlService.createHtmlOutputFromFile('Import').setWidth(760).setHeight(640);
  SpreadsheetApp.getUi().showModalDialog(html, '出品結果を取り込む');
}

// 画面から来た記録を、決まった形の値だけにそろえる。1件でもおかしければ止める（読み違えたまま台帳を書き換えない）
function resultsClean_(kind, records) {
  if (!RESULT_KINDS[kind]) throw new Error('取り込みの種類が正しくありません');
  if (!records || !records.length) throw new Error('取り込む商品がありません');
  if (records.length > RESULT_MAX_RECORDS) throw new Error('一度に取り込めるのは ' + RESULT_MAX_RECORDS + ' 件までです。分けて取り込んでください');
  return records.map(function (r, i) {
    var get = function (k, re, required) {
      var v = (r[k] === undefined || r[k] === null) ? '' : String(r[k]).trim();
      if (!v && !required) return '';
      if (!re.test(v)) throw new Error((i + 1) + '件目の ' + k + ' を読み取れません');
      return v;
    };
    var date = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/;
    if (kind === 'sold') {
      return { auctionId: get('auctionId', /^[a-z]?\d{6,12}$/, true), titleNo: get('titleNo', /^\S{1,40}$/, false),
        price: get('price', /^\d{1,9}$/, false), quantity: get('quantity', /^\d{1,4}$/, false), soldAt: get('soldAt', date, false) };
    }
    return { auctionId: get('auctionId', /^[a-z]?\d{6,12}$/, true), mgmtNumber: get('mgmtNumber', /^\S{1,40}$/, true),
      listedAt: get('listedAt', date, kind === 'closed'), endAt: get('endAt', date, kind === 'closed') };
  });
}

/**
 * 台帳の行（metas）と取り込んだ記録から、何をどう変えるかを決める。ここでは書かない（プレビューと反映で同じものを使う）。
 * changes … 変える行 ／ same … 変わらない件数（取り込み済み・前回の出品の古い記録）
 * unknown … 台帳に無い番号 ／ confirm … 自動では決めず、人が確かめるもの
 */
function resultsPlan_(metas, kind, records, today) {
  var S = LEDGER_STATUS;
  var byNo = {}, byAuction = {};
  metas.forEach(function (m) {
    byNo['k' + m.data.mgmtNumber] = m;
    if (m.data.auctionId) byAuction['k' + m.data.auctionId] = m;
  });
  var plan = { changes: [], same: 0, unknown: [], confirm: [] };
  var ask = function (no, reason) { plan.confirm.push({ mgmtNumber: no, reason: reason }); };
  var change = function (m, to, set) { plan.changes.push({ row: m.row, mgmtNumber: m.data.mgmtNumber, from: m.data.status, to: to, set: set }); };
  var plusRelist = function (d) { return String((Number(d.relistCount) || 0) + 1); };
  // 前に知っていたオークションIDと違う＝出し直された。IDをまだ知らなかったときは数えない
  var relistIfNewId = function (d, id, set) { if (d.auctionId && d.auctionId !== id) set.relistCount = plusRelist(d); };

  // 同じ商品の記録をまとめる
  var groups = {}, order = [];
  var addTo = function (key, m, r) {
    if (!groups[key]) { groups[key] = { m: m, list: [] }; order.push(key); }
    groups[key].list.push(r);
  };
  records.forEach(function (r) {
    var m;
    if (kind === 'sold') {
      var a = byAuction['k' + r.auctionId], b = r.titleNo ? byNo['k' + r.titleNo] : null;
      if (a && b && a !== b) { ask(a.data.mgmtNumber, 'オークションIDは「' + a.data.mgmtNumber + '」、商品名の番号は「' + r.titleNo + '」で食い違っています'); return; }
      m = a || b;
      if (!m) { plan.unknown.push(r.titleNo && /\d{4,}/.test(r.titleNo) ? r.titleNo : r.auctionId); return; }
    } else {
      m = byNo['k' + r.mgmtNumber];
      if (!m) { plan.unknown.push(r.mgmtNumber); return; }
    }
    addTo('k' + m.data.mgmtNumber, m, r);
  });

  order.forEach(function (key) {
    var m = groups[key].m, list = groups[key].list, d = m.data, no = d.mgmtNumber, r = list[0], set;
    if (d.status === S.draft || d.status === S.canceled) { ask(no, '台帳では「' + d.status + '」です（CSVを出した記録がありません）'); return; }

    if (kind === 'closed') {
      // 自動再出品で同じ番号が何行もあるときは、一番新しく終わったもので決める
      list.forEach(function (x) { if (x.endAt > r.endAt) r = x; });
      // 今回CSVを出すより前に終わったもの＝前に出品したときの古い記録
      if (d.exportedAt && r.endAt < d.exportedAt.slice(0, 16)) { plan.same++; return; }
      if (d.status === S.sold) {
        if (r.auctionId === d.auctionId || (d.endAt && r.endAt > d.endAt)) ask(no, '台帳では「落札」ですが、終了分（売れ残り）にあります');
        else plan.same++;
        return;
      }
      if (d.endAt && r.endAt <= d.endAt) { plan.same++; return; }
      set = { endAt: r.endAt, auctionId: r.auctionId };
      if (!d.listedAt) set.listedAt = r.listedAt; // 最初の出品日を残す（出し直すたびに出品数が動かないように）
      if (d.status === S.unsold) set.relistCount = plusRelist(d); else relistIfNewId(d, r.auctionId, set);
      change(m, S.unsold, set);
      return;
    }

    if (list.length > 1) { ask(no, '同じ商品が ' + list.length + ' 行あります'); return; }

    if (kind === 'selling') {
      if (d.status === S.sold) { ask(no, '台帳では「落札」ですが、出品中にあります'); return; }
      set = { auctionId: r.auctionId };
      if (d.status === S.unsold) set.relistCount = plusRelist(d);
      else if (d.status === S.listed && d.auctionId === r.auctionId) { plan.same++; return; }
      else relistIfNewId(d, r.auctionId, set);
      change(m, S.listed, set);
      return;
    }

    // 落札
    if (r.quantity === '0' || !Number(r.price)) { ask(no, '数量か価格が0です（キャンセルの可能性）'); return; }
    if (r.soldAt && d.exportedAt && r.soldAt < d.exportedAt.slice(0, r.soldAt.length)) { plan.same++; return; }
    var price = String(Number(r.price) * Number(r.quantity || 1));
    if (d.status === S.sold) {
      if (d.auctionId === r.auctionId && d.soldPrice === price) plan.same++;
      else ask(no, '台帳ではすでに「落札」ですが、価格かオークションIDが違います');
      return;
    }
    set = { auctionId: r.auctionId, soldPrice: price, endAt: r.soldAt || today };
    relistIfNewId(d, r.auctionId, set);
    change(m, S.sold, set);
  });
  return plan;
}

// 画面に返す形。fingerprint：見せた内容と、反映する直前の内容が同じかを確かめるための控え
function resultsView_(plan) {
  return {
    changes: plan.changes.map(function (c) { return { mgmtNumber: c.mgmtNumber, from: c.from, to: c.to, soldPrice: c.set.soldPrice || '' }; }),
    same: plan.same, unknown: plan.unknown, confirm: plan.confirm,
    fingerprint: JSON.stringify(plan.changes)
  };
}

/** 何がどう変わるかを返す（台帳には書かない） */
function resultsPreview(kind, records) {
  var recs = resultsClean_(kind, records);
  return resultsView_(resultsPlan_(ledgerReadMeta_(ledgerSheet_()), kind, recs, ledgerNow_().slice(0, 10)));
}

/** 台帳に反映する。プレビューの後に台帳が変わっていたら、書かずに新しい内容を返す（見ていない変更をしない） */
function resultsApply(kind, records, fingerprint) {
  var recs = resultsClean_(kind, records);
  return withLedgerLock_(function (sh) {
    var metas = ledgerReadMeta_(sh);
    var now = ledgerNow_(), user = ledgerUser_();
    var plan = resultsPlan_(metas, kind, recs, now.slice(0, 10));
    var view = resultsView_(plan);
    if (view.fingerprint !== fingerprint) return { changed: true, preview: view };
    var byRow = {};
    metas.forEach(function (m) { byRow[m.row] = m.data; });
    plan.changes.forEach(function (c) {
      var d = byRow[c.row];
      var block = RESULT_BLOCK_KEYS.map(function (k) {
        if (k === 'resultAt') return now;
        return ledgerCellValue_(c.set[k] !== undefined ? c.set[k] : d[k]);
      });
      var put = function (key, values) {
        var range = sh.getRange(c.row, ledgerCol_(key), 1, values.length);
        range.setNumberFormat('@');
        range.setValues([values]);
      };
      put(RESULT_BLOCK_KEYS[0], block);
      put('updatedBy', [user, now]); // 更新者・更新日時は隣どうし
      put('status', [c.to]);
    });
    return { ok: true, count: plan.changes.length };
  });
}
