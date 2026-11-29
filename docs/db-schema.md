# DB設計（Supabase）

> 設計意図としてのテーブル定義と RLS 方針。**実際の現在の構成は `docs/generated/db-schema.md`（週1回自動生成）を正とする。**
> **いつ読むか**: テーブル・列・権限を追加／変更するとき（先に generated を見る）
> 最終更新: 2026-11-29（CLAUDE.md から分割。本文は分割前の内容をそのまま移したもの。各節の日付はその節を書いた時点）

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

## 設計後に追加・変更されたもの（2026-11-28〜29）

上の定義は初期設計。その後の主な変更は次のとおり（詳細と理由は `docs/decisions.md`、実態は `docs/generated/db-schema.md`）。

| 対象 | 変更 | SQL |
|---|---|---|
| `notify_subscribers` / `investor_profiles` | `token`・`confirmed_at`・`confirm_sent_at` 列を追加（ダブルオプトイン）。anon の SELECT を廃止 | `scripts/security-fix-2026-11.sql` |
| `qa_questions` | `source` 列。投稿は `status='pending'` のみ受付・文字数制限 | 同上 |
| `property_listings` / `area_buyer_count` / `card_usage_log` | 投稿内容の形式・長さを RLS で制限 | 同上 |
| 関数 | `count_active_subscribers` / `count_town_demand`（件数だけ返す）、`confirm_subscription` / `unsubscribe`（トークンで確認・停止） | 同上 |
| `tool_submissions`（新規） | ツール1・2・3・5の入力（`payload` jsonb）。anon は INSERT のみ | `scripts/create-tool-submissions.sql` |
| 関数 `admin_schema_snapshot`（新規） | DB 構成の書き出し用。service_role のみ実行可 | `scripts/create-schema-snapshot.sql` |
| `notify_subscribers` / `investor_profiles` / `property_listings` / `qa_questions` / `area_buyer_count` / `tool_submissions` | 2026-11-30 anon・authenticated の INSERT 権限と INSERT ポリシーを削除（個人情報を受け取らない方針） | `scripts/stop-pii-inputs.sql` |
