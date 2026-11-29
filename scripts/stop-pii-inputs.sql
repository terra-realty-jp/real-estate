-- 利用者からの入力をデータベース側でも止める（2026-11-30）
-- 画面のフォームを外した変更（PR: p0/stop-collecting-pii）が本番に出てから実行する。
-- 匿名の利用記録（card_usage_log）は止めない。
-- 何度実行しても同じ結果になる。

begin;

-- 1. 書き込み権限を取り消す
revoke insert on public.notify_subscribers  from anon, authenticated;
revoke insert on public.investor_profiles   from anon, authenticated;
revoke insert on public.property_listings   from anon, authenticated;
revoke insert on public.qa_questions        from anon, authenticated;
revoke insert on public.area_buyer_count    from anon, authenticated;
revoke insert on public.tool_submissions    from anon, authenticated;

-- 2. 書き込み用のポリシーも消す（権限を誤って戻しても書けないように）
drop policy if exists "subscriber insert limited"   on public.notify_subscribers;
drop policy if exists "investor insert limited"     on public.investor_profiles;
drop policy if exists "listing insert pending only" on public.property_listings;
drop policy if exists "qa insert pending only"      on public.qa_questions;
drop policy if exists "buyer count insert limited"  on public.area_buyer_count;
drop policy if exists "submission insert limited"   on public.tool_submissions;

commit;

-- 3. 確認: 6つの表すべてで「anon_insert = false」、件数が表示される
select t.tbl as "表",
       has_table_privilege('anon', 'public.' || t.tbl, 'insert') as anon_insert,
       (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.' || t.tbl, false, true, '')))[1]::text::int as "件数"
from (values ('notify_subscribers'), ('investor_profiles'), ('property_listings'),
             ('qa_questions'), ('area_buyer_count'), ('tool_submissions')) as t(tbl)
union all
select 'auth.users（登録アカウント）', null, (select count(*) from auth.users)::int;
