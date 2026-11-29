# システム構成

> 構成要素、ブランチ運用、ディレクトリ、ページ導線、データフロー、環境変数と通信先。
> **いつ読むか**: どこに何があるか・どう動いているかを知りたいとき／ワークフローや外部APIを触るとき
> 最終更新: 2026-11-29（CLAUDE.md から分割。本文は分割前の内容をそのまま移したもの。各節の日付はその節を書いた時点）

---

## プロジェクト概要

- **サービス名**: 不動産かんたんツール（powered by TERRA REALTY）
- **対象エリア**: 千葉市6区（稲毛区・中央区・美浜区・緑区・花見川区・若葉区）※全6区で相場マップ・実取引データ・ガイドを公開中（稲毛区が最も情報量が多い）
- **ターゲット**: 千葉市在住の40〜60代。昭和40〜50年代の団地・戸建てを持つ世帯が主軸。稲毛区が主軸
- **技術スタック**: HTML / CSS / Vanilla JavaScript（フレームワーク・ビルド工程なし）+ Supabase（DB）

### 構成（4つの要素だけで完結する）

```
ブラウザ ──> GitHub Pages（main ブランチの静的ファイルをそのまま配信）
                  │
                  ├─ supabase-client.js ──> Supabase（PostgreSQL + REST / RLS）
                  │
                  └─ data/*.json（事前生成した相場・地価・境界データ）
                              ▲
                              │ 定期的に生成・コミット
                        GitHub Actions（scripts/ の node / python を実行）
                              │
                              └──> 外部API（国交省・e-Stat）/ Resend（メール送信）
```

- **ホスティング**: GitHub Pages。`main` ブランチの内容を**ビルドせずそのまま**配信する
- **サーバー**: 持たない。Docker・ローカルDB・ローカルサーバーは**一切使わない**
- **依存パッケージ**: なし。`package.json` / `requirements.txt` を持たず、`scripts/` は
  node と python3 の**標準ライブラリのみ**で動く（`npm install` も `pip install` も不要）
- **バッチ処理**: すべて GitHub Actions（`.github/workflows/`）。ローカル cron には依存しない
  （ローカルの crontab は 2026-11-28 に削除済み）
  - 生成物をコミットするワークフローは `main` に直接 push する（後述）
  - 夜間自動改善のローカル運用と、そのクラウド移行については `docs/nightly-automation.md` を参照

### ブランチ運用

| ブランチ | 役割 | 誰が触るか |
|---|---|---|
| `main` | 本番。GitHub Pages がここを公開している | **人間が確認してからマージする**（運営者がチャットで「マージして」と指示したときは Claude が代行してよい）。**直接コミットしない** |
| `dev` | 開発の主軸。自動改善もここまでで止める | Claude / 自動改善が作業する |
| `feature/*` `chore/*` | 機能・整理を1本ずつ切る | 作業ブランチ。完成したら `dev` 向けにPRを出す |

`dev` → `main` のマージは**動作確認を済ませた人間の判断で行う**。自動では反映しない。

**例外（2026-11-29 運営者決定）**: 運営者が対話中のチャットで明示的に「マージして」と指示した場合に限り、
Claude が `dev` → `main` の PR を作成・マージしてよい。指示がない限り Claude は PR の作成までで止め、
URL を伝えて運営者のマージを待つ。夜間などの無人実行では、指示の有無にかかわらず `main` には触れない。

---

## ディレクトリ構成

```
/
├── index.html                   ← エリア選択ファースト（千葉市6区カード）
├── tools/
│   ├── 1-ai-satei.html          ← AI物件査定
│   ├── 2-akiya-hunter.html      ← 空き家診断（稲毛団地チェッカータブ付き）
│   ├── 3-owner-direct.html      ← マッチング（稲毛区需要タブ付き）
│   ├── 4-kanri-saas.html        ← 賃貸管理（フッターのみ）
│   ├── 5-toushi-bunseki.html    ← 投資分析
│   └── 6-sozoku-zei.html        ← 相続税試算
├── inage/                       ← 稲毛区（先行・フル実装）
│   ├── index.html               ← 稲毛区ハブ
│   ├── map.html                 ← 相場ヒートマップ（Supabase実データ216件）
│   ├── qa.html                  ← Q&A掲示板（20件投入済み）
│   ├── notify.html              ← メール通知（GitHub Actions自動配信）
│   ├── sell.html                ← 売主物件登録
│   ├── souzoku.html             ← 相続ガイド
│   ├── baikyaku-guide.html      ← 売却ガイド
│   ├── koubai-guide.html        ← 購入ガイド
│   ├── chintai-guide.html       ← 賃貸ガイド
│   ├── toushi-guide.html        ← 投資ガイド
│   ├── akiya-guide.html         ← 空き家ガイド
│   ├── sumai-kae.html           ← 住み替えガイド
│   └── area-*.html              ← 12エリア個別ページ
├── chuo/                        ← 中央区（稲毛区同等にフル実装）
│   ├── index.html / map.html(ヒートマップ) / qa.html / notify.html / sell.html
│   ├── souzoku.html / baikyaku-guide.html / akiya-guide.html / chintai-guide.html
│   ├── koubai-guide.html / toushi-guide.html / sumai-kae.html
│   └── area-*.html（主要エリア個別ページ 2〜3件）
├── mihama/ midori/ hanami/ wakaba/  ← 美浜・緑・花見川・若葉（各区とも上記chuoと同構成）
├── data/
│   ├── {inage,chuo,hanami,midori,mihama,wakaba}-geojson.json ← 全6区の町丁目境界
│   ├── yoto-*.geojson / ritchi-*.geojson  ← 用途地域・立地適正化レイヤー（全6区）
│   └── area-prices.json / koji-prices.json / rosen-prices.json / interest-rates.json
├── scripts/
│   ├── fetch-inage-properties.js / fetch-ward-properties.js  ← MLIT取得（自動）
│   ├── download-estat-ward-geojson.py / filter-yoto.py / filter-ritchi.py  ← 境界geojson生成
│   ├── seed-qa-all-wards.sql / seed-qa-answers.sql / dedup-qa.sql  ← Q&Aシード・回答・重複整理
│   ├── fix-ward-grants.sql / fix-qa-grants.sql  ← Supabaseテーブル権限付与（重要・後述）
│   ├── send-inage-notify.js / weekly-analytics.js  ← メール配信・週次集計
│   ├── notify_mailer.py         ← 通知メール共通処理（Resend API・標準ライブラリのみ）
│   └── send-impl-email.py / send-notification-email.py / send-rate-limit-email.py
│                                 ← 実装完了・自動改善結果・レート制限の通知（DRY_RUN=1 で検証可）
├── docs/                        ← CLAUDE.md から分割した分野別の資料（CLAUDE.md の地図を参照）
│   ├── strategy.md / architecture.md / db-schema.md / roadmap.md / dev-workflow.md / decisions.md
│   ├── generated/db-schema.md   ← Supabase の実構成（週1回 Actions が自動生成）
│   └── nightly-automation.md    ← 夜間自動改善の処理内容とクラウド移行メモ
├── .claude/
│   ├── skills/                  ← 定型作業の手順書（db-change / preview-ui / release / security-review）
│   └── agents/reviewer.md       ← レビュー担当エージェント
├── scripts/dev/                 ← 開発用ツール（check.js: 構文チェック / preview.py: スマホ幅撮影 / pg-sandbox.sh: 使い捨て Postgres で SQL 検証）
├── schema-ward.sql              ← ward_propertiesテーブル定義
├── supabase-client.js           ← Supabase接続（全ページ共通）
├── llms.txt                     ← AI検索エンジン向けデータ（全6区対応）
├── sitemap.xml                  ← 全107ページ登録済み
└── CLAUDE.md                    ← 本ファイル
```

---

## ページ構造とナビゲーション導線

```
/index.html
  └── 「稲毛区にお住まいの方はこちら」バナー（目立つ位置に追加）
        └── /inage/index.html（稲毛区ハブ）
              ├── 相場マップで調べる  → /inage/map.html
              ├── 質問・体験談を見る  → /inage/qa.html
              ├── 地価更新を受け取る  → /inage/notify.html
              ├── 稲毛団地チェック    → /tools/2-akiya-hunter.html（稲毛団地タブ）
              └── 買い手人数を見る    → /tools/3-owner-direct.html（稲毛区絞り込み）
```

---

## データフロー設計

### 施策①相場マップ
```
国土交通省WebLandAPI（月次）
  → GitHub Actions（自動）→ Supabase: inage_properties
  → /inage/map.html: Leaflet.js + inage-geojson.json
  → 町名クリック → 過去5年価格推移グラフ表示
```

### 施策②稲毛団地診断
```
/tools/2-akiya-hunter.html に「稲毛団地チェッカー」タブ追加
  → 築年数・管理費・積立金・建替え計画 を入力
  → JS計算 → 「今売るべき/賃貸/待つ」スコア表示
  → logCardUsage() で card_usage_log に記録
  → CTA: 計算結果付き相談ボタン
```

### 施策③Q&A掲示板
```
[投稿] ユーザー → qa_questions (status='pending') に INSERT
[管理] TERRA が Supabase Table Editor で確認 → published に更新 → qa_answers に INSERT
[閲覧] published の質問一覧 → カテゴリ・町名フィルター → 詳細+回答表示
```

### 施策④メール通知
```
[登録] /inage/notify.html → notify_subscribers に INSERT
[送信] Phase 1: 手動でリスト抽出してメール送信
       Phase 2: GitHub Actions + Resend API で自動化（3ヶ月後）
```

### 施策⑤ローカルマッチング
```
/tools/3-owner-direct.html に稲毛区絞り込み追加
  → エリア・予算・物件種別 → area_buyer_count に INSERT
  → 同エリアの count を SELECT → 「現在○人が探しています」表示
```

---

## 環境変数（値はリポジトリに書かない）

値は GitHub Secrets（またはクラウド実行環境のシークレット）に置き、コードには変数名だけを書く。

### シークレット（Secrets に登録する）

| 変数名 | 用途 | 使う場所 |
|---|---|---|
| `SUPABASE_URL` | Supabase のエンドポイント | `scripts/` のデータ取得・集計・メール配信 |
| `SUPABASE_SERVICE_KEY` | Supabase への書き込み用キー | 同上。**ブラウザに出してはいけない** |
| `MLIT_API_KEY` | 国土交通省 不動産情報ライブラリ API | `scripts/fetch-*-properties.js` ほか |
| `RESEND_API_KEY` | Resend（メール送信） | `scripts/send-*.py` / `send-inage-notify.js` / `weekly-analytics.js` |

### 設定値（シークレットではない。Repository variable またはワークフローの env に書く）

| 変数名 | 用途 |
|---|---|
| `REPORT_EMAIL` | レポート・通知メールの送信先。**Repository variable に登録済み**（`${{ vars.REPORT_EMAIL }}` で参照する。シークレットにしないのは、ログでマスクされると障害調査がしにくいため） |
| `WARD_CODE` | 取得対象の区コード（中央 12101 / 花見川 12102 / 若葉 12104 / 緑 12105 / 美浜 12106） |
| `NOTIFY_FREQ` | 通知の対象頻度（`weekly` / `monthly`） |
| `FROM_EMAIL` `FROM_NAME` | 送信元アドレスと表示名（未指定なら既定値を使う） |

### 実行モード

| 変数名 | 用途 |
|---|---|
| `DRY_RUN=1` | 送信・書き込みを行わず内容だけ表示する。**動作確認は必ずこれで行う** |
| `DEBUG` | 詳細ログを出す |

**ブラウザ側（公開される値）**: `supabase-client.js` の Supabase URL と `sb_publishable_...`
（anon）キーは、RLS 前提で**公開してよい値**なのでコードに直接書いてある。これは秘密情報ではない。
一方 `SUPABASE_SERVICE_KEY` は絶対にフロントエンドへ書かない。

### 通信先ドメイン（ネットワーク制限のある環境で許可が必要）

| ドメイン | 用途 | 使う場所 |
|---|---|---|
| `<project>.supabase.co` | Supabase REST API（DB 読み書き） | `supabase-client.js`（ブラウザ）/ `fetch-*-properties.js` / `generate-market-report.js` / `match-notify.js` / `send-inage-notify.js` / `weekly-analytics.js` / `supabase-keepalive.yml` |
| `www.reinfolib.mlit.go.jp` | 国交省 不動産情報ライブラリ（取引価格・公示地価） | `fetch-inage-properties.js` / `fetch-ward-properties.js` / `fetch-area-prices.js` / `fetch-koji-prices.js` |
| `nlftp.mlit.go.jp` | 国土数値情報（用途地域・立地適正化） | `fetch-yoto-geojson.yml` / `fetch-ritchi-geojson.yml` |
| `www.e-stat.go.jp` | e-Stat 境界データ（町丁目 GeoJSON の取得） | `download-estat-geojson.py` / `download-estat-ward-geojson.py` / `fetch-inage-geojson.js` |
| `api.e-stat.go.jp` | e-Stat API（統計値の取得） | `fetch-interest-rates.js` |
| `www.flat35.com` | 住宅金融支援機構 フラット35（金利） | `fetch-interest-rates.js` |
| `overpass-api.de` | OpenStreetMap Overpass API（町丁目ポリゴンの補完） | `fetch-inage-geojson.js` / `fetch-ward-geojson.js` |
| `api.resend.com` | Resend（メール送信） | `send-*.py` / `send-inage-notify.js` / `weekly-analytics.js` / `match-notify.js` |
| `api.indexnow.org` | IndexNow（検索エンジンへの更新通知） | `submit-indexnow.js` |
| `terra-realty-jp.github.io` | 公開サイト（疎通確認・sitemap 送信・メール本文のリンク） | `submit-indexnow.js` ほか |

いずれも **HTTPS の 443 のみ**。インバウンドの受け口は持たない。
