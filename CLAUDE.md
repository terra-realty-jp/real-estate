# CLAUDE.md — 稲毛区No.1不動産情報プラットフォーム 実装仕様書

---

## AI評価視点：PropTech Data Moat（データ優位性）フレームワーク

### Role
あなたはシリコンバレーのPropTech領域に精通したシニアプロダクトマネージャー兼データアーキテクトです。提示されたコードを単なる機能実装としてではなく、「不動産データ優位性（Data Moat）」を構築するための戦略的資産として評価してください。

### Mission
ユーザー体験の向上と、競合ポータルが持ち得ない「独自の解像度の高いデータ蓄積」を両立させる仕組みを構築すること。

### Review Criteria（優先順）

1. **【データ優位性】**: この実装によって、どの「独自の定性・定量データ」が蓄積されるか？そのデータは競合他社にとって模倣困難な「堀」となるか？
2. **【心理的摩擦と入力意欲】**: ユーザーが個人情報を開示してでも入力したくなる「圧倒的な価値（診断・シミュレーション結果など）」が提供できているか？
3. **【フィードバックループ】**: 蓄積されたデータが、即座にユーザー個人の体験向上（精度向上やパーソナライズ）に還元されているか？
4. **【技術的堅牢性と拡張性】**: Supabaseを活用した現在の実装において、将来的なデータ分析や機械学習への拡張を阻害する負債はないか？

### Output Guidelines（実装・評価時に必ず使うフレームワーク）

新機能の実装・評価・改善提案を行う際は、以下4軸を明示すること。

- **[ユーザー価値の言語化]**: なぜユーザーは入力を続けるのか？
- **[データ価値の特定]**: この機能で得られる「隠れたインサイト」は何か？
- **[差別化のロジック]**: 大手ポータルが真似をした際、何が決定打となって我々が勝つか？
- **[具体的改善案]**: 入力摩擦を下げ、データ質を高めるためのUX/コード修正案。

### Repository Context
このプロジェクトは現在、Webフロントエンド（HTML/JS）とSupabaseを用いた不動産評価ツールです（Google Apps Script は 2026-11-29 に廃止し、`tool_submissions` テーブルへ移行済み）。このベースを活かし、ポータルサイトの枠を超えた「インテリジェントな資産管理プラットフォーム」への進化を目指します。

### 現在蓄積しているデータとその戦略的意義

| テーブル | 蓄積データ | Data Moatとしての価値 |
|---|---|---|
| `inage_properties` | 国交省取引事例×稲毛区町丁目 | 「長沼町の直近5年㎡単価推移」を即答できる唯一のDB |
| `qa_questions` | 住民の生の悩み（カテゴリ×エリア×築年数） | SUUMOに絶対ない「稲毛団地を相続した人が何を聞くか」データ |
| `area_buyer_count` | エリア×予算×物件種別の潜在需要 | 「穴川で3,000万以下の一戸建てを探している人が現在○人」というリアルタイム需要データ |
| `notify_subscribers` | メール×エリア×物件種別の関心マッピング | 稲毛区住民のウォッチリスト。問合せ前段階の意向データ |
| `card_usage_log` | ツール利用パターン（どのカード×どのエリアで使われるか） | 「相続Q→稲毛団地チェッカー→査定」のファネルを可視化できる行動データ |
| `investor_profiles` | 投資家の条件（エリア×利回り×融資種別） | 稲毛区特化の投資家データベース。全国ポータルにはないローカル需要DB |
| `tool_submissions` | ツール1・2・3・5の入力と結果（査定・空き家診断・売買マッチング・投資分析）を `payload`(jsonb) で保存 | 「どのエリアの・どんな物件の・いくらの査定が求められたか」の一次データ。旧GAS→スプレッドシートの置き換え（2026-11-29） |

### 実装ループに追加する評価ステップ

各機能を実装したら、通常のJS構文チェック・コミットに加えて以下を自問すること：

1. **このユーザーアクションで何のデータが取れるか？** → Supabaseに記録しているか？
2. **取得データはエリア・物件種別・築年数・価格帯の4軸で切れるか？** → クロス集計できるスキーマか？
3. **ユーザーに「あなたのデータが活きた」と感じさせる瞬間があるか？** → フィードバックループが閉じているか？

---

## 使命

### 北極星（運営者の根本思想・2026-06-07明文化）
**「不動産業者と一般の人との“情報格差”をなくす」**こと。
業者だけが知る相場・売りやすさ・資産性・取引の裏側（実成約価格／売出価格との差、囲い込み、両手仲介、査定額の盛り等）を、千葉市民が自分で確認できる状態にする。
判断軸：新機能を作るたび「これは業者しか知らなかった情報を、住民が自力で知れるようにするか？」を自問する。誤情報・誇張・営業トークの混入は北極星に反するため厳禁。

千葉市稲毛区に住む人が、不動産について何か気になったときに**最初に開く**サービスにする。
大手ポータル（SUUMO・ホームズ）にも地元業者にも作れない「稲毛区の固有情報」を蓄積し続けることで、競合が絶対に真似できない情報優位を確立する。

**TERRA REALTYが持つべき優位:**
- 大手ポータル：全国一律設計。「長沼町の相場」「稲毛団地の修繕積立金問題」といったハイパーローカル情報がない
- 地元業者：店舗型でデジタル情報発信が弱い。データを蓄積・公開している会社はほぼない
- **TERRAが埋める空白**：稲毛区住民が不動産について自分で情報収集できる唯一の場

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
├── docs/
│   └── nightly-automation.md    ← 夜間自動改善の処理内容とクラウド移行メモ
├── schema-ward.sql              ← ward_propertiesテーブル定義
├── supabase-client.js           ← Supabase接続（全ページ共通）
├── llms.txt                     ← AI検索エンジン向けデータ（全6区対応）
├── sitemap.xml                  ← 全107ページ登録済み
└── CLAUDE.md                    ← 本ファイル
```

---

## Supabase DBスキーマ設計（確定版）

### テーブル一覧

#### `inage_properties`（稲毛区相場データ）
施策①相場マップ用。国土交通省APIから月次自動取得。

```sql
CREATE TABLE inage_properties (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  town_name       TEXT NOT NULL,
  property_type   TEXT NOT NULL,        -- house / mansion / land
  price           INTEGER,              -- 万円
  area_sqm        NUMERIC,
  price_per_sqm   NUMERIC,              -- 万円/㎡（ヒートマップの色分けに使用）
  trade_year      INTEGER,
  trade_quarter   INTEGER,
  source          TEXT DEFAULT 'mlit',
  created_at      TIMESTAMPTZ DEFAULT now()
);
```

#### `qa_questions`（Q&A質問）
ユーザー投稿。モデレーション後に公開。

```sql
CREATE TABLE qa_questions (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id   TEXT,
  category     TEXT,                    -- 売却 / 相続 / 賃貸 / 購入 / 投資
  town_name    TEXT,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  status       TEXT DEFAULT 'pending',  -- pending / published / rejected
  view_count   INTEGER DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT now()
);
```

#### `qa_answers`（Q&A回答）
TERRA管理者が記入。

```sql
CREATE TABLE qa_answers (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  question_id  UUID REFERENCES qa_questions(id) ON DELETE CASCADE,
  body         TEXT NOT NULL,
  is_official  BOOLEAN DEFAULT true,
  created_at   TIMESTAMPTZ DEFAULT now()
);
```

#### `notify_subscribers`（メール通知登録）
LINEなし。メールのみ。

```sql
CREATE TABLE notify_subscribers (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email           TEXT NOT NULL,
  town_interests  TEXT[],               -- ['長沼町','天台'] など複数可
  property_type   TEXT,                 -- house / mansion / land / any
  notify_freq     TEXT DEFAULT 'monthly', -- weekly / monthly
  is_active       BOOLEAN DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT now()
);
```

#### `area_buyer_count`（買い手候補数）
施策⑤ローカルマッチング用。

```sql
CREATE TABLE area_buyer_count (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  town_name     TEXT NOT NULL,
  property_type TEXT,
  budget_max    INTEGER,                -- 上限予算（万円）
  session_id    TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);
```

#### `card_usage_log`（既存・継続）
既存の実装をそのまま流用。変更不要。

#### `ward_properties`（千葉市5区 取引データ）2026-06-01追加
`fetch-ward-properties.js` で毎月5日自動取得。`schema-ward.sql` で作成済み。

```sql
CREATE TABLE ward_properties (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ward            TEXT NOT NULL,           -- 中央区 / 花見川区 / 若葉区 / 緑区 / 美浜区
  town_name       TEXT NOT NULL,
  property_type   TEXT NOT NULL,           -- house / mansion / land
  price           INTEGER,
  area_sqm        NUMERIC,
  price_per_sqm   NUMERIC,
  trade_year      INTEGER,
  trade_quarter   INTEGER,
  source          TEXT DEFAULT 'mlit',
  created_at      TIMESTAMPTZ DEFAULT now()
);
```

### RLSポリシー方針

| テーブル | 一般ユーザー | 管理者 |
|----------|-------------|--------|
| inage_properties | SELECT のみ | 全権限 |
| qa_questions | INSERT + published のみ SELECT | 全権限 |
| qa_answers | published のみ SELECT | 全権限 |
| notify_subscribers | INSERT のみ | 全権限 |
| area_buyer_count | INSERT + 集計SELECT | 全権限 |
| card_usage_log | INSERT のみ | 全権限 |
| tool_submissions | INSERT のみ（tool はホワイトリスト・20KB上限） | 全権限（閲覧は Table Editor） |

**⚠️ 重要（GRANT）**: RLSポリシーとは別に、テーブルレベルの `GRANT` が無いと anon/service_role からアクセスできず `42501 permission denied for table ...` になる（ward_properties・qa_questions 等で実際に発生し、データが公開ページに出ない／週次集計が0になる事故が起きた）。**新規テーブル作成時は必ず** `GRANT SELECT ON public.<table> TO anon, authenticated;` と `GRANT SELECT, INSERT, UPDATE, DELETE ON public.<table> TO service_role;` を実行すること。修正用SQL: `scripts/fix-ward-grants.sql`（相場データ）/ `scripts/fix-qa-grants.sql`（Q&A・通知・ログ系）。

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

## 実装フェーズ（優先順位）

### 現在の実装状況（2026-06-07時点）

| 施策 | 状態 | 詳細 |
|------|------|------|
| **A 実成約価格フレーミング** | ✅ 完成（2026-06-07） | 全6区マップ＋35エリアページで「実際に売れた価格（国交省・成約ベース）」と明示。SUUMO等の“売出価格”との差を可視化＝業者との情報格差を埋める中核 |
| **B 売りやすさ診断（点判定）** | ✅ 完成（2026-06-07） | 全6区マップに「🔍売りやすさ診断」。任意地点タップ→用途地域(A29)＋立地適正化(A50)をpoint-in-polygonで判定→売りやすさ・資産性スコアと根拠を表示 |
| **C 本音インサイト** | ✅ 完成（2026-06-07） | 35エリアページに資産性(立地適正化)/住環境(用途地域)/流動性(取引件数)/価格トレンドを全て出典付きで表示。客観事実のみ（営業トーク・推測なし） |
| **住民の声の仕組み** | ✅ 完成（2026-06-07） | qa_questions.source='user'でユーザー投稿を区別予定（列追加SQL未実行・コードは*選択で前方互換）。各エリア/マップから投稿CTA。全6区qaに「TERRA作成の代表的事例（実在の個人投稿ではない）」明示で誠実性担保 |
| **GA4イベント計測** | ✅ 完成（2026-06-07） | G-PRTFHJSJY3へ diag_open/diag_result/town_view/trend_view/satei_click/qa_post_submit を送信。どの機能が使われたかをデータで判断可能に。Playwrightで発火確認済み |
| ① 稲毛区 相場マップ | ✅ 完成 | Supabase実データ216件・TOWN_NORMALIZE完備・動的トレンド表示・取引件数表示済み |
| ② 稲毛団地チェッカー | ✅ 完成 | スコア計算・Supabaseログ・累計診断件数フィードバック済み |
| ③ Q&A掲示板 | ✅ 完成 | 全6区対応・各ページに埋め込みQ&A・Supabase INSERT・フィルター・view_count RPC |
| ④ メール通知 | ✅ 完成（Phase 1+2） | 稲毛区: GitHub Actions + Resend API自動配信済み。他5区: notify.html 先行登録受付中 |
| ⑤ ローカルマッチング | ✅ 完成 | 稲毛区: area_buyer_count・sell.html・investor_profiles完成 |
| 相続税ツール | ✅ 完成 | tools/6-sozoku-zei.html 稲毛団地FAQ・空き家特例・各区ガイドへのリンク |
| **他5区 相場マップ（稲毛区同等）** | ✅ 完成（2026-06-03） | 全5区にヒートマップ（町丁目ポリゴン色分け）＋重ね合わせ8レイヤー（洪水/土砂/高潮/津波/用途地域/標高/航空/立地適正化）。data/{ward}-geojson.json・yoto-*/ritchi-* 生成済み |
| **他5区MLIT実データ** | ✅ 完成（2026-06-03） | ward_propertiesに**計2,078件**投入（中央309/花見川410/若葉414/緑465/美浜480）。anon読取OK・トレンドグラフ稼働 |
| **他5区ガイド（25本）** | ✅ 完成（2026-06-03） | 全5区に akiya/chintai/koubai/toushi/sumai-kae を各区固有内容で作成・hub/sitemap反映 |
| **エリア個別ページ（35本）** | ✅ 完成（2026-06-07） | 他5区主要町丁目に area-*.html を量産（計35本・C本音インサイト/FAQ JSON-LD/SNSシェア付き）。検索長尾を獲得 |
| **SNSシェア/OGP** | ✅ 完成（2026-06-07） | エリアページにLINE/X/FB共有ボタン。OGP画像 ogp.svg を新URLで配信 |
| **マップUI刷新** | ✅ 完成（2026-06-03） | ポップアップ→「情報シート」方式（スマホ=下部シート/PC=右下カード）。タップで地図が動かずヒートマップ常時表示。コンパクト化＋地図高さ拡大 |
| **トップ導線統一** | ✅ 完成（2026-06-03） | 6区を対等カードに統一・各区map.html直行。次のステップバーも全区統一 |
| **プライバシー/ブランディング** | ✅ 完成（2026-06-03） | GitHub Organization `terra-realty-jp` へ移行しURLから個人名除去。OGP/ロゴ/ツールページの個人名を全削除しTERRA REALTYに統一。クリーンなロゴ作成 |
| **Google Search Console** | ✅ 再設定（2026-06-03） | 新URL `terra-realty-jp.github.io/real-estate/` でプロパティ追加・HTMLファイル確認・sitemap送信 |
| **Googleビジネスプロフィール** | ✅ 素材準備（2026-06-03） | 説明文・初回投稿文・ロゴ/ヒートマップ画像を用意。登録は運営者対応 |
| **AIインデックス(llms.txt)** | ✅ 完成 | 全6区の相場データ・FAQ。新URLに更新済み |

### 次の実装優先順位（2026-06-07 更新）

**現状認識**: 技術プラットフォームはCLAUDE.mdの施策①〜⑤＋A/B/C＋計測まで概ね実装完了。
ボトルネックは「実装」ではなく ①運営者しか実行できない2件のSQL ②実ユーザー＝データ蓄積の不在 にある。
データが溜まらなければ Data Moat もフィードバックループも回らないため、ここが最重要。

| 優先度 | タスク | 担当 | 理由 |
|--------|--------|------|------|
| 1 | **運営者しか実行できないSQL 2件** | 運営者 | (a) `scripts/add-qa-source.sql`＝qa_questionsにsource列追加（住民投稿バッジが点く／コードは*選択で前方互換済み）。(b) GRANT残り（notify_subscribers/area_buyer_count/card_usage_logのanon集計）。Supabase SQL Editorで実行するだけ |
| 2 | **集客の初動（最重要）** | 運営者 | 実ユーザーほぼ0＝蓄積データ0。GBP公開・SNS/LINEシェア・団地ポスティング(QR)で最初の訪問を作る。GA4イベント(計測済)で効果測定→使われた機能を伸ばす |
| 3 | **業者との情報格差を“言語化”するコンテンツ** | Claude | 本サービスの北極星＝情報格差解消。「業者が言わない本当のこと」を各ガイド/マップに明文化（実成約vs売出の差・両手仲介・囲い込み・査定額の盛り・専任媒介の罠等を中立解説）。Data Moat兼SEO資産 |
| 4 | **フィードバックループの可視化** | Claude | 「あなたの入力が活きた」瞬間を作る。例: 売りやすさ診断の累計回数・町別の注目度（town_view集計）・買い手人数のリアル表示をユーザーに還元 |
| 5 | **notify_subscribers 他区配信** | Claude | 登録者が増えたら send-inage-notify を ward 対応に汎用化し各区配信 |

**※ ai-satei Phase2（実取引でAREA_UNIT動的更新）は `sbGetTownPrices` 実装済みで概ね完了。**

**実装ルール:**
- 1機能 = 1featureブランチ（新規機能の場合）
- devブランチで安定確認 → `main` にマージ = 本番リリース
- `main` へのマージ = 本番リリース。**人間が動作確認したうえで人間が行う**（チャットで「マージして」と指示された場合のみ Claude が代行。「ブランチ運用」の例外を参照）

---

## ユーザーペルソナ（稲毛区版）

実装後のレビューで「この人が2分以内に使えるか」を確認する。

### ペルソナ1: 田中みちこさん（52歳・専業主婦・スマホのみ）
- 先月、義母が亡くなり稲毛区内の実家（稲毛団地・築42年）を相続した
- 「管理費が毎月かかる」と初めて知った。売るべきか迷っている
- LINEとYahoo!ニュースのみ。「稲毛団地 どうする」で検索してこのサービスを発見
- **判定基準**: 「稲毛団地チェッカー」を見て「これは私のことだ」とわかるか

### ペルソナ2: 佐藤健一さん（47歳・会社員・副業投資に興味）
- 稲毛区の中古マンションを買って賃貸に出したいと考えている
- 「長沼町と穴川、どっちが利回りいいの？」が最初の疑問
- **判定基準**: 相場マップで「長沼町の価格帯」がすぐわかるか

### ペルソナ3: 鈴木幸子さん（58歳・パート・天台に30年住んでいる）
- 子どもが独立して夫婦2人に。天台の家を売って小さい家に住み替えを検討中
- 「天台で最近いくらで売れているの？」が知りたい
- **判定基準**: 相場マップで「天台エリア」をクリックして直近の価格がわかるか

---

## 品質チェックリスト（実装のたびに確認）

- [ ] 稲毛区の固有名詞（長沼町・天台・穴川・小仲台・作草部）がページに含まれているか
- [ ] 専門用語には必ず平易な説明が付いているか
- [ ] 入力欄に「例: 長沼町」などの参考値があるか
- [ ] 結果の数字に「良いのか悪いのか」の判断基準が書いてあるか
- [ ] スマホ幅（320〜390px）で読んだとき、テキストが詰まりすぎないか
- [ ] CTAボタン（「無料相談する」）が結果の近くにあるか

---

## セッション開始時の確認手順（ローカル / クラウド共通）

どの環境でも同じコマンドで通るように、**絶対パスを使わずリポジトリのルートからの相対パス**で書く。

```bash
# 0. リポジトリのルートに移動（ローカルでもクラウドのワークスペースでも同じ）
cd "$(git rev-parse --show-toplevel)"

# 1. 現在地と未コミットの変更を確認
git status && git branch --show-current

# 2. リモートの最新を取得
git fetch origin

# 3. dev の最新と、main に未反映のコミットを確認
git log origin/dev --oneline -10
git log origin/main..origin/dev --oneline   # 出力が空なら本番反映済み

# 4. 直近の作業内容を確認
tail -50 improvement-log.md

# 5. bot が main に積んだ生成物を dev に取り込む（これを忘れると dev が遅れ続ける）
git checkout dev && git pull origin dev
git merge origin/main

# 6. 作業ブランチを dev から切る
git checkout -b feature/<機能名>            # 整理作業なら chore/<内容>
```

### GitHub Actions は `main` に直接 push する

`schedule` 起動のワークフローは `actions/checkout` が既定ブランチ（`main`）を取得するため、
生成物は `github-actions[bot]` 名義で **`main` に直接コミットされる**。これは意図した挙動で、
データ更新や月次レポートが人間のマージ待ちにならないようにするため。

その代わり **`dev` は放っておくと `main` から遅れ続ける**（実際に 2026-06-11〜11-28 で
203コミット遅れた）。上の手順 5 で毎回取り込むこと。

`main` への直接コミットが禁止なのは人間と Claude であり、bot はこの例外にあたる。

現在 `main` に push するワークフロー:
`update-area-prices` / `update-interest-rates` / `update-koji-prices` /
`monthly-market-report` / `fetch-yoto-geojson` / `fetch-ritchi-geojson`

実行環境の違いで変わるのは**環境変数だけ**（次節参照）。
確認手順・ディレクトリ構成・スクリプトの実行方法はローカルとクラウドで同一である。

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

---

## コミットメッセージ形式

```
feat: 稲毛区相場マップ ヒートマップ表示実装
feat: Q&A掲示板 投稿フォーム追加
feat: 稲毛団地チェッカー スコア計算ロジック実装
fix: Q&A一覧 カテゴリフィルターが動かないバグ修正
chore: Supabase inage_properties テーブルRLS設定
docs: CLAUDE.md ページ構造設計を追記
```

---

## 構文チェック（コミット前に必ず実行）

```bash
node -e "
const fs = require('fs');
const html = fs.readFileSync('[ファイルパス]','utf8');
const match = html.match(/<script(?![^>]*type=\"application\/ld)[^>]*>([\s\S]*?)<\/script>/g);
let combined = '';
if(match) match.forEach(s => { combined += s.replace(/<\/?script[^>]*>/g,'') + '\n'; });
try { new Function(combined); console.log('JS OK'); } catch(e) { console.error('JS Error:', e.message); }
"
```

---

## 見た目の確認（スマホ幅スクリーンショット）

GitHub Pages は `main` しか公開しないため、`dev` や作業ブランチの見た目は本番前に見られない。
UI を変えたら、マージ前に次のコマンドでスマホ幅（390px）の画像を撮り、チャットで運営者に送る。

```bash
python3 scripts/dev/preview.py inage/map.html inage/qa.html   # 出力先: .preview/（git 管理外）
python3 scripts/dev/preview.py --full inage/sell.html          # ページ全体
python3 scripts/dev/preview.py --width 1280 index.html         # PC 幅
```

- 開発専用（Actions では使わない）。Playwright と Chrome が必要で、`scripts/` の標準ライブラリのみルールの例外
- CDN（Leaflet・Chart.js・supabase-js）は npm から取ったローカルコピーで代替する。
  Supabase のデータ・地図タイル・Web フォントは届かないことがあり、その場合は「データなし」の見た目になる
  （レイアウト・文言・崩れの確認が目的）

---

## 実装ループ（トークンが尽きるまで繰り返す）

**このセクションを毎ループ開始時に読み、次のアクションを自律判断すること。**

### ループ開始時の確認手順

```bash
cd "$(git rev-parse --show-toplevel)"
git status && git branch --show-current
git fetch origin
git log origin/dev --oneline -5
tail -50 improvement-log.md
```

### 優先順位（この順番を守る）

1. **重大バグ・動作不良** → 最優先で修正
2. **dev への反映確認** → 作業ブランチの成果を `dev` にマージする。`main` へのマージは**行わない**（人間が確認して判断する。未反映分があれば dev→main の PR を作って URL を報告する）
3. **Supabase権限(GRANT)の確認** → 新テーブルは `fix-*-grants.sql` で anon/service_role に付与（未付与だと公開ページに出ない）
4. **集客の初動支援** → SNSシェアボタン・OGP最適化・GBP素材・エリアページ量産（SEO長尾）
5. **notify 他区配信** → 登録者が増えたら `send-inage-notify` を ward 汎用化

（※「他5区の完全実装」「qa投入」「ai-satei Phase2」は2026-06-03までに完了済み。最新は「現在の実装状況」表を参照）

### 1サイクルの手順

1. 現在のfeatureブランチで作業中の機能を確認
2. 未実装の部分を1つ選んで実装
3. JS構文チェック（必須）
4. `git add [ファイル名]` → `git commit` → `git push`
5. improvement-log.md に記録
6. 次の実装へ。**止まらない**

### レポートルール（必須）

- **「次のアクション」の箇条書きをレスポンス末尾に書かない**
- 何をやったかを1〜2文で簡潔に報告し、そのまま次の実装に移る
- 外部APIキーや認証が必要で詰まった場合のみユーザーに確認する
- それ以外は自律判断で実装を続ける

### 各サイクル後に必ず記録（improvement-log.md）

```
## YYYY-MM-DD HH:MM

- **対象**: ファイル名
- **施策**: 施策①〜⑤
- **実装内容**: 何をどう作ったか
```

---

## 価格算定の現状と改善ロードマップ

### 現在の問題点

**現在の実装:** `AREA_UNIT['chiba'] = 350,000円/㎡` の固定値1つで千葉県全域を計算。

これは正確ではない。理由：
- 千葉県全域（市川・船橋・銚子・館山）を一律に扱っている
- 稲毛区の住宅地実勢は約16〜20万円/㎡（国土交通省2024年データ）で、現在の35万円は約2倍の過大評価
- 長沼町・天台・穴川など町丁目間の価格差（最大30%）が反映されない

### Phase 1: 稲毛区専用の基準単価を追加（即実装可能）

`AREA_UNIT` に `chiba_inage_*` キーを追加し、町丁目別の実勢に基づく値を設定する。

| キー | 基準単価（㎡） | 対象エリア |
|------|-------------|----------|
| `chiba_inage_anakai` | 210,000円 | 穴川・モノレール沿線 |
| `chiba_inage_kodai` | 195,000円 | 小仲台・天台 |
| `chiba_inage_naganuma` | 185,000円 | 長沼町・稲毛本町 |
| `chiba_inage_other` | 175,000円 | 稲毛区その他 |

これは国土交通省公示地価（2024年）と取引事例から導出した近似値。

### Phase 2: 施策①完成後（実取引データで動的更新）

`inage_properties` テーブルに実取引データが蓄積されたら：
- 町丁目 × 物件種別 × 築年帯 の組み合わせで実測 `price_per_sqm` を計算
- AREA_UNITの静的値をSupabaseの集計結果で上書き
- 「この計算に使用した実取引件数：○件」を結果に表示（信頼性の可視化）

### Phase 3: ユーザー報告データの活用（6ヶ月後）

通知登録ユーザーへのアンケート「実際にいくらで売れましたか？」で成約データを収集。
公的データ（国土交通省）+ TERRA独自データ（成約報告）の2層構造で精度を上げる。

### 重要な設計方針

**ツールの役割は「正確な査定」ではなく「相場感の取得と相談動機づけ」。**
精度を上げながらも「より正確な価格はTERRAに相談」という導線は維持する。
誤差±20%の概算でも、「自分のエリアの相場感が初めてわかった」という価値は十分ある。

---

## UI/UX方針：稲毛区ファーストへの完全切り替え（2026-05-26 追加）

### 基本方針

**このサービスは「稲毛区に住む人・稲毛区の不動産を持つ人」のためのサービス**として再設計する。
従来の「汎用不動産ツール群」から「稲毛区特化プラットフォーム（ツールは手段）」へ。

### ページ階層の逆転

```
旧: index.html（5ツール一覧） → ツールを選んで使う
新: index.html（稲毛区ハブ）  → 稲毛区の体験 → 必要時にツールへ飛ぶ
```

### index.html の役割変更

- **Before**: 5つのツールを並べた汎用ランディングページ
- **After**: 稲毛区住民向けサービスのハブ（`inage/index.html` と統合感のある入口）
  - ファーストビューに稲毛区の情報（最新相場・注目エリア・FAQ）を配置
  - 「稲毛区以外の方」向けには、5ツールへのリンクをフッター等に控えめに配置

### 既存ツールの扱い

- **削除しない**：既存5ツールはURLを変えずに残す（SEO・既存ユーザー保護）
- **入口を変える**：稲毛区コンテキスト（エリア・物件タイプ）を引き継いでツールを開く
  - 例: 相場マップで「穴川」クリック → 「穴川エリアで査定する」ボタン → AI査定ツールが穴川を初期選択した状態で開く
- **ツール単体でも使える**：直接URLアクセス時は従来通り機能する

### 実装上の注意

- `index.html` の既存CSSクラスは保持し、追加・上書きで対応する
- 既存5ツールの `<meta>` タグ・OGP・URLは変更しない（SEO維持）
- スマホ（320〜390px）での読みやすさを最優先。テキスト詰め込み禁止

---

## 実装ルール

- **Supabaseアクセスは `supabase-client.js` 経由のみ**。直接fetchでSupabaseを呼ばない
- **localStorageキー名・データ構造を変更しない**（既存ユーザーのデータが消えるため）
- **`git add` は個別ファイル指定**。`git add -A` や `git add .` は使わない
- **RLSを必ず設定**してからテーブルを公開する
- **1機能ずつコミット**。featureブランチ完成後にdevへマージ
- **mainへの直接コミット禁止**。必ずdev経由。`dev`→`main` のマージは人間が動作確認してから行う（Claude は、運営者がチャットで「マージして」と明示的に指示したときだけ代行する。無人実行ではしない）
- **どこかのサーバーにファイルをアップロードしない**

---

## 他区実装方針（2026-06-01 策定 → 2026-06-03 完了）

### 完了状況（✅ 他5区を稲毛区同等に実装済み）

| 機能 | 稲毛区 | 他5区（2026-06-03時点） |
|------|--------|------------|
| 相場マップ | ✅ Leaflet + GeoJSON + Supabase | ✅ 同等（ヒートマップ＋重ね合わせ8レイヤー） |
| Q&A掲示板 | ✅ Supabase連携・フィルター | ✅ 同等（埋め込みQ&A＋DB連携・GRANT付与済み） |
| 通知メール | ✅ GitHub Actions自動配信 | △ 登録受付（自動配信は登録者増加後に汎用化予定） |
| エリア個別ページ | ✅ 12ページ | △ 各区2〜3ページ（量産は今後のSEO施策） |
| 実取引データ | ✅ 216件 | ✅ 計2,078件（ward_properties） |

以下は実装時の手順記録（再現・保守用に残す）。

### 完全実装のロードマップ

#### Step 1：実データ取得（前提条件）
`MLIT_API_KEY` を GitHub Secrets に登録 → `fetch-ward-properties.js` を手動実行（workflow_dispatch）または毎月5日の自動実行を待つ。

千葉市区コード:
- 中央区: 12101
- 花見川区: 12102
- 若葉区: 12104
- 緑区: 12105
- 美浜区: 12106

#### Step 2：各区の map.html を稲毛区版と同等に
- `inage/map.html` の構造をベースに、各区の GeoJSON + `ward_properties` クエリで再実装
- 各区の GeoJSON 境界データを `data/` に追加（scripts/fetch-ward-geojson.js を新規作成）
- ヒートマップ・ポップアップ・トレンドグラフを同等に実装

#### Step 3：通知メール自動配信を他区に拡張
- `send-inage-notify.js` を汎用化して `ward` パラメータ対応
- GitHub Actions で各区の配信をスケジュール

#### Step 4：エリア個別ページ作成
- 各区の主要エリア（3〜5エリア）に `area-*.html` を作成
- SEO長尾キーワード（「蘇我 不動産 相場」「千城台 団地 売却」等）で検索上位を狙う

### GeoJSON データの取得方法

```bash
# 国土土地情報ダウンロードサービスから各区の境界データを取得
# scripts/fetch-ward-geojson.js を実行（要: e-Stat API認証）
node scripts/fetch-ward-geojson.js --ward=chuo   # 中央区
node scripts/fetch-ward-geojson.js --ward=mihama  # 美浜区
# etc.
```

### 実装優先区の判断基準

Data Moat観点で最も価値が高い区から着手する:
1. **若葉区（千城台）** → 「千城台団地 売却」の検索需要が高い・競合ゼロ
2. **花見川区（八千代台）** → 「八千代台 築古 相続」需要・稲毛区に地理的に隣接
3. **緑区（おゆみ野）** → 「あすみが丘 空き家」「おゆみ野 売却」の検索需要
4. **美浜区（検見川浜）** → マンション売却需要・幕張エリアの投資家需要
5. **中央区** → 競合が多いため最後
