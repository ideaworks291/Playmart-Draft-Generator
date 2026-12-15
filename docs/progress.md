# 進捗メモ（通常版と幸浦版の統合）

- 作業ブランチ：`feature/unify`（`main`＝公開中のツールには触れない）
- 最終更新：2026-12-15（手順3まで完了）
- 決定事項・文言の差分：`docs/wording-diff.md`

## 計画（手順）

| # | 手順 | 状態 |
|---|---|---|
| 0 | ブランチ作成、差分一覧のコミット、CLAUDE.md に「作業を始める前の確認」 | ✅ 済 |
| 1 | 統合前の基準出力を `tests/snapshots/` に保存（通常版：石川小松・大阪門真／幸浦版：legacy・新ランク） | ✅ 済（212ファイル。再実行で212件すべて一致を確認） |
| 2 | `STORES`（拠点マスタ相当）と `WORDING`（文言マスタ相当）に整理。出力は1文字も変えない（`--check` で確認） | ✅ 済（ishikawa 68／osaka 70 すべて一致、npm test 9/9） |
| 3 | 幸浦を `STORES.sachiura` として追加し、幸浦版だけの仕組みを移す。`?store=sachiura` の出力が幸浦版と一致すること（`--check --unified`） | ✅ 済（sachiura 64／新ランク 10 すべて一致。石川小松・大阪門真は意図した変更のみ → 基準出力を更新。npm test 9/9） |
| 4 | 決定事項を反映（骨格は幸浦版、B-11・B-14 は通常版から、設定値：コンビニ決済／B-12／B-13）。拠点で変わりうる案内文も `STORES` 側へ。未確認の値に印を付け、`docs/` に拠点別の「確認が必要な項目一覧」を出す | 未着手 |
| 5 | メモ貼付の互換を確認（両版の新4行・旧9行、旧「ややキズ」等は読み替え） | 未着手 |
| 6 | 事故防止の仕組みを確認（syncUIOnLoad／resetAll／clearOutputsWithError／カテゴリ切替時のクリア／範囲チェック／未登録 ?store=） | 未着手 |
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
- 状態の既定の選択が、ページを開いた直後とリセット後で違う（幸浦版からの挙動）。例：Cランクは開いた直後「目立った傷や汚れなし」、リセット後「やや傷や汚れあり」。通常版はどちらも「ややキズ」だった。CSVの「商品の状態」列にも効くため、既定をどちらに揃えるかアキヒロに確認する
- 幸浦の CSV「商品発送元の市区町村」は仮に「横浜市」、配送グループ番号は未設定（CSVの配送グループ列は空欄になる）。手順4の「確認が必要な項目一覧」に入れる
- 幸浦の書式は西濃・複数個口の発送案内を持たない（幸浦が使わないため）。手順4で一本化するときに通常版の文を組み込む

## 次の手順
1. 手順4に着手：骨格を幸浦版に一本化（`outputLayout` の分岐をなくす）。B-11（複数個口）・B-14（他店舗情報）は通常版から取り込む
2. 設定値の反映：コンビニ決済（ishikawa/osaka あり、幸浦なし）、B-12・B-13 は両案を設定で切替
3. 拠点で変わりうる案内文（4トン車、敷地への立ち入り、集荷対応など）を `STORES` 側へ。未確認の値に印を付け、`docs/` に拠点別の「確認が必要な項目一覧」を出す
4. 手順4は出力が変わる作業のため、変わった箇所を一覧にしてアキヒロに確認してから基準出力を作り直す
