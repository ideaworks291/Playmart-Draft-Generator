# 進捗メモ（通常版と幸浦版の統合）

- 作業ブランチ：`feature/unify`（`main`＝公開中のツールには触れない）
- 最終更新：2026-12-15（手順2まで完了）
- 決定事項・文言の差分：`docs/wording-diff.md`

## 計画（手順）

| # | 手順 | 状態 |
|---|---|---|
| 0 | ブランチ作成、差分一覧のコミット、CLAUDE.md に「作業を始める前の確認」 | ✅ 済 |
| 1 | 統合前の基準出力を `tests/snapshots/` に保存（通常版：石川小松・大阪門真／幸浦版：legacy・新ランク） | ✅ 済（212ファイル。再実行で212件すべて一致を確認） |
| 2 | `STORES`（拠点マスタ相当）と `WORDING`（文言マスタ相当）に整理。出力は1文字も変えない（`--check` で確認） | ✅ 済（ishikawa 68／osaka 70 すべて一致、npm test 9/9） |
| 3 | 幸浦を `STORES.sachiura` として追加し、幸浦版だけの仕組みを移す。`?store=sachiura` の出力が幸浦版と一致すること（`--check --unified`） | 未着手 |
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

## 次の手順
1. 手順3に着手：幸浦を `STORES.sachiura` として追加し、幸浦版だけの仕組み（ランク体系の切替、ランク別の状態の選択肢、G/J免責、見出し部品、プレビュー、直接引取の三辺・重量、強化された貼付復元）を移す
2. この段階では、幸浦の出力は幸浦版と1文字も変えない（`node tests/snapshot.js --check --unified` で sachiura・sachiura-newrank を照合）。石川小松・大阪門真も引き続き一致させる
3. 拠点ごとに出力の骨格が違う部分（B-1〜B-14）は、手順3では「拠点の設定で今の出力を選ぶ」形にしておき、手順4で決定事項どおりに揃える
