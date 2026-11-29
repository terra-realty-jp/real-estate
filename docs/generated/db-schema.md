# DB の実際の構成（自動生成）

> **このファイルは手で編集しない。** GitHub Actions（`db-schema-snapshot.yml`）が週1回、Supabase から取得して上書きする。
> 取得日時: 2026-11-29T02:16:51.142521+00:00
> 設計意図は `docs/db-schema.md`、変更の経緯は `docs/decisions.md` を参照。食い違う場合は**このファイルが事実**。

テーブル 17 / ポリシー 19 / 関数 8

## 概要（誰が何をできるか）

| テーブル | RLS | anon の権限 | authenticated の権限 | ポリシー |
|---|---|---|---|---|
| `area_buyer_count` | ✅ | INSERT,SELECT | INSERT,SELECT | INSERT / SELECT |
| `card_usage_log` | ✅ | INSERT | INSERT | INSERT |
| `inage_properties` | ✅ | SELECT | SELECT | SELECT |
| `inv_history` | ✅ | — | — | ALL |
| `investor_profiles` | ✅ | INSERT | INSERT | INSERT |
| `notify_subscribers` | ✅ | INSERT | INSERT | INSERT |
| `planned_repairs` | ✅ | — | — | ALL |
| `properties` | ✅ | — | — | ALL |
| `property_listings` | ✅ | INSERT | INSERT | INSERT |
| `qa_answers` | ✅ | SELECT | SELECT | SELECT |
| `qa_questions` | ✅ | INSERT,SELECT | INSERT,SELECT | SELECT / INSERT |
| `rents` | ✅ | — | — | ALL |
| `repairs` | ✅ | — | — | ALL |
| `satei_leads` | ✅ | — | — | ALL |
| `tenants` | ✅ | — | — | ALL |
| `tool_submissions` | ✅ | INSERT | INSERT | INSERT |
| `ward_properties` | ✅ | SELECT | SELECT | SELECT |

## 関数

| 関数 | 引数 | 戻り値 | SECURITY DEFINER | 実行できるロール | 設定 |
|---|---|---|---|---|---|
| `admin_schema_snapshot` |  | jsonb | はい | service_role | search_path="" |
| `confirm_subscription` | p_token uuid | boolean | はい | anon, authenticated | search_path="" |
| `count_active_subscribers` | p_town text | integer | はい | anon, authenticated | search_path="" |
| `count_town_demand` | p_town text | integer | はい | anon, authenticated | search_path="" |
| `increment_qa_view` | qid uuid | void | はい | anon, authenticated, service_role | search_path=public |
| `reset_optin_fields` |  | trigger | — | — | search_path="" |
| `rls_auto_enable` |  | event_trigger | はい | service_role | search_path=pg_catalog |
| `unsubscribe` | p_token uuid | boolean | はい | anon, authenticated | search_path="" |

## テーブル詳細

### `area_buyer_count`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| town_name | text | ✓ |  |
| property_type | text |  |  |
| budget_max | integer |  |  |
| session_id | text |  |  |
| created_at | timestamp with time zone |  | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| buyer count insert limited | INSERT | anon, authenticated | `—` | `(((char_length(town_name) >= 1) AND (char_length(town_name) <= 50)) AND (char_length(COALESCE(property_type, ''::text)) <= 20) AND (char_length(COALESCE(session_id, ''::text)) <= 100))` |
| count select | SELECT | public | `true` | `—` |

### `card_usage_log`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| tool_id | integer |  |  |
| card_id | text |  |  |
| action | text |  | 'calc'::text |
| session_id | text |  |  |
| result_label | text |  |  |
| created_at | timestamp with time zone |  | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| usage log insert limited | INSERT | anon, authenticated | `—` | `((char_length(COALESCE(card_id, ''::text)) <= 100) AND (char_length(COALESCE(action, ''::text)) <= 20) AND (char_length(COALESCE(session_id, ''::text)) <= 100))` |

### `inage_properties`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| town_name | text | ✓ |  |
| property_type | text | ✓ |  |
| price | integer |  |  |
| area_sqm | numeric |  |  |
| price_per_sqm | numeric |  |  |
| trade_year | integer |  |  |
| trade_quarter | integer |  |  |
| source | text |  | 'mlit'::text |
| created_at | timestamp with time zone |  | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| public read | SELECT | public | `true` | `—` |

### `inv_history`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid |  |  |
| created_at | timestamp with time zone |  | now() |
| name | text |  |  |
| data | jsonb |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| inv_history_own | ALL | public | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |

### `investor_profiles`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| email | text |  |  |
| town_interests | text[] |  |  |
| property_types | text[] |  |  |
| budget_max | integer |  |  |
| min_yield | numeric |  |  |
| financing | text |  | 'both'::text |
| is_active | boolean |  | true |
| created_at | timestamp with time zone |  | now() |
| token | uuid | ✓ | gen_random_uuid() |
| confirmed_at | timestamp with time zone |  |  |
| confirm_sent_at | timestamp with time zone |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| investor insert limited | INSERT | anon, authenticated | `—` | `(((email IS NULL) OR ((char_length(email) <= 254) AND (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::text))) AND (COALESCE(array_length(town_interests, 1), 0) <= 30))` |

**トリガー**: `investor_profiles_reset_optin`

### `notify_subscribers`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| email | text | ✓ |  |
| town_interests | text[] |  |  |
| property_type | text |  |  |
| notify_freq | text |  | 'monthly'::text |
| is_active | boolean |  | true |
| created_at | timestamp with time zone |  | now() |
| token | uuid | ✓ | gen_random_uuid() |
| confirmed_at | timestamp with time zone |  |  |
| confirm_sent_at | timestamp with time zone |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| subscriber insert limited | INSERT | anon, authenticated | `—` | `((char_length(email) <= 254) AND (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::text) AND (COALESCE(array_length(town_interests, 1), 0) <= 30))` |

**トリガー**: `notify_subscribers_reset_optin`

### `planned_repairs`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid | ✓ |  |
| created_at | timestamp with time zone |  | now() |
| property_id | text |  |  |
| name | text | ✓ |  |
| year | integer | ✓ |  |
| cost | numeric | ✓ |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| planned_repairs_own | ALL | public | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |

### `properties`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid | ✓ |  |
| created_at | timestamp with time zone |  | now() |
| name | text | ✓ |  |
| addr | text |  |  |
| type | text |  |  |
| units | integer |  | 1 |
| rate | numeric |  | 5 |
| start | text |  |  |
| memo | text |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| properties_own | ALL | public | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |

### `property_listings`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| town_name | text | ✓ |  |
| property_type | text | ✓ |  |
| age_years | integer |  |  |
| area_sqm | numeric |  |  |
| land_sqm | numeric |  |  |
| hope_price | integer |  |  |
| current_status | text |  |  |
| monthly_rent | numeric |  |  |
| gross_yield | numeric |  |  |
| notes | text |  |  |
| contact_email | text |  |  |
| status | text |  | 'pending'::text |
| created_at | timestamp with time zone |  | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| listing insert pending only | INSERT | anon, authenticated | `—` | `((status = 'pending'::text) AND ((char_length(COALESCE(town_name, ''::text)) >= 1) AND (char_length(COALESCE(town_name, ''::text)) <= 50)) AND (char_length(COALESCE(notes, ''::text)) <= 1000) AND (char_length(COALESCE(contact_email, ''::text)) <= 254) AND ((hope_price >= 1) AND (hope_price <= 1000000)))` |

### `qa_answers`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| question_id | uuid |  |  |
| body | text | ✓ |  |
| is_official | boolean |  | true |
| created_at | timestamp with time zone |  | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| public read | SELECT | public | `true` | `—` |

### `qa_questions`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| session_id | text |  |  |
| category | text |  |  |
| town_name | text |  |  |
| title | text | ✓ |  |
| body | text | ✓ |  |
| status | text |  | 'pending'::text |
| view_count | integer |  | 0 |
| created_at | timestamp with time zone |  | now() |
| source | text |  | 'user'::text |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| published select | SELECT | public | `(status = 'published'::text)` | `—` |
| qa insert pending only | INSERT | anon, authenticated | `—` | `((status = 'pending'::text) AND (COALESCE(source, 'user'::text) = 'user'::text) AND (COALESCE(view_count, 0) = 0) AND ((char_length(title) >= 1) AND (char_length(title) <= 120)) AND ((char_length(body) >= 1) AND (char_length(body) <= 3000)) AND (char_length(COALESCE(category, ''::text)) <= 20) AND (char_length(COALESCE(town_name, ''::text)) <= 50) AND (char_length(COALESCE(session_id, ''::text)) <= 100))` |

### `rents`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid | ✓ |  |
| created_at | timestamp with time zone |  | now() |
| tenant_id | text |  |  |
| month | text |  |  |
| charge | numeric |  | 0 |
| paid | numeric |  | 0 |
| date | text |  |  |
| status | text |  | 'unpaid'::text |
| memo | text |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| rents_own | ALL | public | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |

### `repairs`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid | ✓ |  |
| created_at | timestamp with time zone |  | now() |
| property_id | text |  |  |
| content | text | ✓ |  |
| room | text |  |  |
| priority | text |  | 'normal'::text |
| date | text |  |  |
| cost | numeric |  | 0 |
| vendor | text |  |  |
| status | text |  | 'open'::text |
| done | text |  |  |
| memo | text |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| repairs_own | ALL | public | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |

### `satei_leads`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid |  |  |
| created_at | timestamp with time zone |  | now() |
| pref | text |  |  |
| prop_type | text |  |  |
| area_sqm | numeric |  |  |
| age_years | integer |  |  |
| price | numeric |  |  |
| lead_name | text |  |  |
| phone | text |  |  |
| email | text |  |  |
| remarks | text |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| satei_leads_own | ALL | public | `((auth.uid() = user_id) OR (user_id IS NULL))` | `((auth.uid() = user_id) OR (user_id IS NULL))` |

### `tenants`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | text | ✓ |  |
| user_id | uuid | ✓ |  |
| created_at | timestamp with time zone |  | now() |
| property_id | text |  |  |
| name | text | ✓ |  |
| phone | text |  |  |
| email | text |  |  |
| room | text |  |  |
| rent | numeric |  | 0 |
| deposit | numeric |  | 0 |
| start | text |  |  |
| end | text |  |  |
| status | text |  | 'active'::text |
| memo | text |  |  |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| tenants_own | ALL | public | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |

### `tool_submissions`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| tool | text | ✓ |  |
| payload | jsonb | ✓ | '{}'::jsonb |
| session_id | text |  |  |
| created_at | timestamp with time zone | ✓ | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| submission insert limited | INSERT | anon, authenticated | `—` | `((tool = ANY (ARRAY['tool1_satei'::text, 'tool2_akiya'::text, 'tool3_matching'::text, 'tool5_toushi'::text])) AND (jsonb_typeof(payload) = 'object'::text) AND (pg_column_size(payload) <= 20000) AND (char_length(COALESCE(session_id, ''::text)) <= 100))` |

### `ward_properties`

| 列 | 型 | NOT NULL | 既定値 |
|---|---|---|---|
| id | uuid | ✓ | gen_random_uuid() |
| ward | text | ✓ |  |
| town_name | text | ✓ |  |
| property_type | text | ✓ |  |
| price | integer |  |  |
| area_sqm | numeric |  |  |
| price_per_sqm | numeric |  |  |
| trade_year | integer |  |  |
| trade_quarter | integer |  |  |
| source | text |  | 'mlit'::text |
| created_at | timestamp with time zone |  | now() |

**ポリシー**

| 名前 | 操作 | 対象 | USING | WITH CHECK |
|---|---|---|---|---|
| ward_properties_select | SELECT | public | `true` | `—` |
