# 進捗メモ（通常版と幸浦版の統合）

- 作業ブランチ：`feature/unify`（`main`＝公開中のツールには触れない）
- 最終更新：2026-12-16（手順6まで完了）
- 決定事項・文言の差分：`docs/wording-diff.md`

## 計画（手順）

| # | 手順 | 状態 |
|---|---|---|
| 0 | ブランチ作成、差分一覧のコミット、CLAUDE.md に「作業を始める前の確認」 | ✅ 済 |
| 1 | 統合前の基準出力を `tests/snapshots/` に保存（通常版：石川小松・大阪門真／幸浦版：legacy・新ランク） | ✅ 済（212ファイル。再実行で212件すべて一致を確認） |
| 2 | `STORES`（拠点マスタ相当）と `WORDING`（文言マスタ相当）に整理。出力は1文字も変えない（`--check` で確認） | ✅ 済（ishikawa 68／osaka 70 すべて一致、npm test 9/9） |
| 3 | 幸浦を `STORES.sachiura` として追加し、幸浦版だけの仕組みを移す。`?store=sachiura` の出力が幸浦版と一致すること（`--check --unified`） | ✅ 済（sachiura 64／新ランク 10 すべて一致。石川小松・大阪門真は意図した変更のみ → 基準出力を更新。npm test 9/9） |
| 4 | 決定事項を反映（骨格は幸浦版、B-11・B-14 は通常版から、設定値：コンビニ決済／B-12／B-13）。拠点で変わりうる案内文も `STORES` 側へ。未確認の値に印を付け、`docs/` に拠点別の「確認が必要な項目一覧」を出す | ✅ 済（2026-12-16 出力の変化をアキヒロ確認 → 基準出力を作り直し、212件すべて一致。npm test 9/9） |
| 5 | メモ貼付の互換を確認（両版の新4行・旧9行、旧「ややキズ」等は読み替え） | ✅ 済（`npm run test:memo` 423件すべて一致。三線・三味線の種別復元の不具合を修正） |
| 6 | 事故防止の仕組みを確認（syncUIOnLoad／resetAll／clearOutputsWithError／カテゴリ切替時のクリア／範囲チェック／未登録 ?store=） | ✅ 済（`npm run test:safety` 65件合格。全拠点。コードの修正は不要だった） |
| 7 | バージョン更新、CLAUDE.md・wording-diff.md 更新。プレビュー確認後に main へ | 未着手 |

## 決まったこと（2026-12-15）
- 状態の選択肢は幸浦版の方式（ランク別・ヤフオク標準の言葉）に統一。旧メモの「ややキズ／キズ／状態悪い」は読み替えて復元する
- 未確認の拠点の値は通常版の値で仮置き。値には「未確認」の印を付ける
- 幸浦の案内文のうち拠点で変わりうる内容（4トン車、敷地への立ち入り、集荷対応など）も `STORES` 側で持つ
- 基準出力は `tests/snapshots/` に保存してリポジトリに入れる
- 手順ごとにコミットし、区切りでこのファイルを更新してプッシュする

## 今の状態
- `generator.test.js` は、ファイル冒頭の説明（`node tests/generator.test.js`）に合わせて `tests/` に移した（読み込むパスが `tests/` から見た `../index.html` になっているため）
- `test_all.txt` はテストのコード（中身は `test_all.js`）だが、拡張子が .txt のため動かせない状態。扱いは未決（そのまま残している）
- 会社PCに Node.js v26.15.0（npm 11.21.3）を導入済み。jsdom 31.3.0 を `devDependencies` に追加（`package-lock.json` もコミット済み）
- `npm test`（generator.test.js）：9/9 合格
- 基準出力：`tests/snapshots/<対象>/<ケース>.html`（ヤフオクHTML）と `.memo.txt`（自社記録メモ 新4行＋旧9行）
  - 対象：ishikawa 34ケース／osaka 35ケース／sachiura 32ケース／sachiura-newrank 5ケース
  - ケース：ランク別、カテゴリ別（全17）、配送方法別、三辺＋重量、複数個口、G/Jの入力あり、動確不要、付属品
- 改行コードの違いで照合が全件不一致になるのを防ぐため、`.gitattributes` で `tests/snapshots/` をLF固定にした

## よく使うコマンド
- `npm test` … generator.test.js を実行
- `npm run snapshot:check` … 基準出力と照合（統合前のファイル同士）
- `node tests/snapshot.js --check --unified` … 統合版 index.html を統合前の基準出力と照合（手順2・3で使う）
- `npm run test:all` … 下の4種類のテストをまとめて実行（反映前に必ず全部合格させる）
- `npm run test:safety` … 事故防止の仕組みのテスト（全拠点）
- `npm run test:memo` … メモ貼付の互換テスト（今のメモ・統合前のメモを③に貼って生成し、基準出力と照合）
- `npm run snapshot` … 基準出力を作り直す（**意図して出力を変えたときだけ**使う。手順4以降）

## 手順2でやったこと（index.html）
- `STORE_CONFIGS` → `STORES` に改名。石川小松・大阪門真に `freqHz: '60'` を追加し、注意事項の「60Hz」の直書きを `${STORE.freqHz}` に置き換えた
- 文言をすべて `WORDING` 1か所に集めた
  - 定数だったもの：`CAUTION` → `WORDING.caution`、`BANNER` → `banner`、`SHIPPING_NORMAL／SEINO／JITBOX／PICKUP_ONLY` → `shippingNormal／shippingSeino／shippingJitbox／shippingPickupOnly`
  - `generate()` に直接書かれていたもの：外観の1行目 `appearanceLead`、G/J免責 `opDisclaimerGJ`、写真のもので全て `accessoriesAllInPhoto`、商品ランク概要の表 `rankOverviewTable`、お取引の流れ `tradeFlow`、お支払い `payment`、領収書 `receipt`、注意事項 `notes`、他店舗情報の前置き `otherStoresIntro`、複数個口の発送案内 `shippingMulti(carrier, multiVal)`
- 見出しの帯・表の枠などの体裁（HTMLの骨格）は `generate()` に残したまま。手順3で幸浦版の見出し部品（`sectionHeading` など）と合わせて整理する
- バージョン表記はまだ変えていない（手順7でまとめて更新）

## 手順3でやったこと（index.html）
- `STORES.sachiura` を追加（店舗名「PLAYMART 横浜倉庫」、画面表示「ESR幸浦用」、50Hz、引取場所・受付時間など）。`?store=sachiura` で開く。トップページのタイルにも出る
- 拠点ごとの設定を追加：`carriers`（画面に出す配送方法）・`defaultCarrier`・`defaultMode`（幸浦は②で開く）・`hasConveniPayment`（コンビニ決済）・`questionPolicy`（注意事項の最後の質問対応＝B-13）。`hasSeino` は `carriers` に置き換えた
- 幸浦版だけの仕組みを全拠点の共通部品として移した
  - ランク体系の切替（`RANK_SCHEMES`、`?ranks=new`）とボタンの自動生成
  - ランク別の状態の選択肢（ヤフオク標準の言葉）。旧メモの「ややキズ／キズ／状態悪い／新品」は貼付時に読み替え、ランクに無い状態は警告
  - プレビュー（PC／スマホ幅）
  - 直接引取のみの三辺・重量（幸浦の書式のみ）、「2台に分けて梱包」を直接引取では隠す
  - 貼付復元の強化：三線・三味線のカテゴリ復元（通常版ではギター扱いになっていた）、拠点で使わない配送方法は既定の配送方法に置き換えて警告、選択肢にないサイズ・ランクの警告
- 幸浦の文言を `WORDING` に追加（幸浦版のファイルから文字単位で写した）：`caution`（幸浦版）、`warranty`、`opDisclaimer`、`accessoriesFixed`、`jitboxWarning`、`pickupBlock`、`jitboxCharterBlock`、`appearanceLeadDefault`、`notesQuestion`（decline／accept）
  - 通常版の注意事項は `cautionStandard` に改名（手順4で削除予定）
  - 通常配送・西濃の文は「本文」と「初期動作保証」に分け、保証文は1か所（`warranty`）にした
- ヤフオクHTMLの骨格は `outputLayout`（standard／sachiura）で仮に分岐。幸浦の骨格は `buildYahooHtmlSachiura()`（見出し部品 `sectionHeading` など）
- 石川小松・大阪門真の出力で**意図して変わったところ**（決定事項どおり）
  - 自社記録メモの「状態」の言葉（ややキズ → やや傷や汚れあり など）
  - Aランクの文字色 `#D4908A` → `#F79285`
- `legacy/sachiura_oldtpl.html` は変更していない（予備として残す）

## 手順3で気づいたこと（手順4以降で判断）
- ~~状態の既定の選択が、開いた直後とリセット後で違う~~ → 2026-12-16「やや傷や汚れあり」に統一済み
- 幸浦の CSV「商品発送元の市区町村」は仮に「横浜市」、配送グループ番号は未設定（CSVの配送グループ列は空欄になる）。手順4の「確認が必要な項目一覧」に入れる
- 幸浦の書式は西濃・複数個口の発送案内を持たない（幸浦が使わないため）。手順4で一本化するときに通常版の文を組み込む

## 手順4でやったこと（index.html。2026-12-16）
- ヤフオクHTMLの骨格を1つ（`buildYahooHtml()`、統合前の幸浦版の骨格）にした。`outputLayout`・`IS_SACHIURA_LAYOUT`・`weightAsHeading` と、旧骨格専用の文言（`cautionStandard`・`shippingJitbox`・`shippingPickupOnly`・`opDisclaimerGJ`・`accessoriesAllInPhoto`・`appearanceLead`・`rankOverviewTable`）を削除
- 西濃（`shippingSeinoBody`）・複数個口（B-11 `shippingMulti`）・他店舗情報（B-14）を新しい骨格に組み込んだ
- 拠点の設定を追加：`warrantyOnPickupJitbox`（B-12）、お渡し方法の文の値 `pickupLocationText`・`pickupHoursText`・`pickupSiteRuleText`・`pickupCarrierCollect`・`jitboxVehicle`・`jitboxHokkaidoFeeText`、未確認の印 `unconfirmed`
- 店舗情報の住所・電話・営業時間・定休日は、値のある拠点だけ出す（幸浦は店舗名のみのまま）
- `tests/snapshot.js` に `--out=<フォルダ>` を追加（基準出力を上書きせずに今の出力を書き出し、違いを見比べるため）
- 拠点別の確認項目：`docs/store-check-items.md`

## 手順4の出力の変化（2026-12-16 アキヒロ確認済み。基準出力を作り直した）
- 基準出力の作成元：幸浦も統合版（`index.html?store=sachiura`）に切り替えた。以後 `npm run snapshot:check` は統合版どうしの照合になる（統合前の幸浦版との照合はもう使わない）
### 石川小松・大阪門真（全ケースで変化）
- 幅：見出し64%→95%、本文58%→90%
- 商品ランク：「【 C 】」→「★商品ランク【 C 】◇並品◇（短い説明）」（B-2）
- 外観の1行目：「・★多少の傷や汚れ等…外観となります。」→「キズ、汚れ等、使用感・経年感の見受けられる外観です。」（Bランクは専用文。B-3）
- G/J：動作欄の共通1行 → ランク別の免責文（Gは5行、Jは3行。B-4）
- サイズ（通常配送）：「・★【ゆうパック・100サイズ】」の行を出さない。三辺・重量は「◆重量◆」に「・H約…」「・約Xkg」（B-5。大阪門真の `weightAsHeading` は不要になった）
- 直接引取のみ：三辺・重量も出す（B-6）。自社記録メモの「サイズ」にも三辺・重量が入る
- 付属品：「・★写真のもので全てになります。」→ 固定3行（B-7）。チェックはメモにだけ効く
- 商品詳細の注意事項：撮影機材の文を削除。バイオリン・カートリッジ・真空管・シンバル・その他・打楽器は見出しごと出さない（B-8）。ギターアンプのキャスターの文は残す
- JITBOX：冒頭に赤字の警告。お渡し方法の囲み（①引取・②JITBOX）を商品詳細の直後に出し、「発送・配送について」の見出しは出さない（B-9。B-12＝出さない設定のため）
- 直接引取のみ：お渡し方法の囲み（①）だけ。メール受信設定の注意2行はなくなる（B-10）
- お取引の流れ：最終行の末尾に `<BR>`
- 店舗情報・ランク概要の表：体裁を幸浦版に（見出しの後の `<BR>` 等）
### 幸浦（変化は3つだけ）
- 他店舗情報のセクションが付く（B-14）
- 複数個口：発送・配送の欄が通常配送の文 → 複数個口専用の文（B-11）
- ギターアンプの注意事項にキャスターの文が付く（決定事項 B-7/B-8）

## 状態の既定を統一（2026-12-16 アキヒロ決定）
- 開いた直後・ランク切替・リセット後のどれでも「やや傷や汚れあり」（`CONDITION_DEFAULT`）。選択肢に無いランク（S・旧A）は先頭の「未使用」
- 選んでいた状態が切替先のランクにもあれば、そのまま残す
- 出力の変化は自社記録メモの「状態」だけ（ヤフオクHTMLは変化なし）。基準出力を作り直した

## 手順4で気づいたこと（確認待ち）
- 石川小松・大阪門真の直接引取の受付時間（通常版の「10:00~19:00、土日祝可」）が、店舗情報の営業時間・定休日と食い違っている

## 手順5でやったこと（2026-12-16）
- 貼付互換テスト `tests/memo-roundtrip.js`（`npm run test:memo`）を追加。③に貼り付けて生成し、次を確かめる
  - 今のメモ（基準出力の新4行・旧9行）→ ヤフオクHTMLもメモも基準出力と1文字も違わない
  - 統合前のメモ（通常版の石川小松・大阪門真、幸浦版の legacy・新ランク。`tests/fixtures/memos-before-unify/` に保存）→ 旧い言葉を読み替えたうえで、今の基準出力と同じヤフオクHTMLになる
  - 三線・三味線は、三線にしたメモでも種別が戻る
- 結果：423件すべて一致。除外は4件（統合前の通常版の「直接引取のみ」のメモ。三辺・重量をメモに残していなかったため、統合で増やした三辺・重量は戻せない）
- 見つけて直した不具合：三味線のメモ（「三線・三味線（三味線）」）を貼ると三線として戻っていた。カテゴリ名自体に「三線」が含まれるため。括弧の中だけで判定するように修正。手順3で幸浦版から取り込んだ処理で、`legacy/sachiura_oldtpl.html` にも同じ不具合がある（変更しない約束のためそのまま）。ヤフオクHTMLは変わらないが、メモの種別と外観の選択肢（三線／三味線の部位）が変わっていた
- `tests/fixtures/` も `.gitattributes` で改行LFに固定

## 手順6でやったこと（2026-12-16）
- 事故防止テスト `tests/safety.test.js`（`npm run test:safety`）を追加。石川小松・大阪門真・幸浦のそれぞれで確かめる
  - 未登録・打ち間違いの `?store=` はトップページ（警告付き）、表記ゆれ（大文字・空白）は吸収
  - `syncUIOnLoad`：JITBOX・直接引取のみ・複数個口などが「選択だけ復元」された状態でも、表示が選択に合う（直接引取のみでは2台梱包を隠してOFF）
  - 範囲チェック（重量・シンバル／ドラムの直径・サイズ未入力・西濃のサイズ）で生成を止め、`clearOutputsWithError` で前の出力と「リストに追加」用の控えを消す
  - カテゴリ切替で外観・動作の自由記入を消す（同じカテゴリの押し直しでは消さない）
  - `resetAll`：いろいろ入れた後にリセットして生成すると、「開いた直後」の生成と1文字も違わない
- テストが本当に事故を見つけるかも確かめた（一時コピーでリセット・カテゴリ切替の処理をわざと壊すと12件が不合格になる）
- 結果：65件合格。統合でコードを直す必要はなかった
- `npm run test:all` で4種類のテストをまとめて実行できるようにした
- 気づいたこと（統合前からある。今回は変えていない）：JITBOX・直接引取のみの三辺と重量には範囲チェックがない（通常配送の重量にはある）

## 次の手順
1. `docs/store-check-items.md` の項目を各拠点に確認（直接引取の受付時間と営業時間の食い違いなど）
2. 手順7（バージョン更新、CLAUDE.md・wording-diff.md 更新、ブラウザでのプレビュー確認 → アキヒロの了承後に main へ）
