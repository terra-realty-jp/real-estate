-- =====================================================================
-- tool_submissions: ツールの入力・結果の保存先（Google Apps Script の置き換え）
-- ---------------------------------------------------------------------
-- これまで tools/1,2,3,5 は入力内容を Google Apps Script 経由でスプレッドシートに送っていた。
-- GAS はスマホから保守できず、公開URLに誰でも書き込めたため、Supabase に一本化する。
--
-- ・誰でも INSERT できる（ツール利用者は未ログイン）が、読むことはできない
-- ・tool はホワイトリスト、payload は 20KB まで・オブジェクト形式のみ
-- ・閲覧は Supabase ダッシュボードの Table Editor → tool_submissions（スマホのブラウザで可）
--
-- 何度実行しても同じ結果になる（冪等）。Supabase SQL Editor で全体を1回実行する。
-- =====================================================================

begin;

create table if not exists public.tool_submissions (
  id          uuid primary key default gen_random_uuid(),
  tool        text not null,
  payload     jsonb not null default '{}'::jsonb,
  session_id  text,
  created_at  timestamptz not null default now()
);

create index if not exists tool_submissions_tool_created_idx
  on public.tool_submissions (tool, created_at desc);

alter table public.tool_submissions enable row level security;

drop policy if exists "submission insert limited" on public.tool_submissions;
create policy "submission insert limited" on public.tool_submissions
  for insert to anon, authenticated
  with check (
    tool in ('tool1_satei', 'tool2_akiya', 'tool3_matching', 'tool5_toushi')
    and jsonb_typeof(payload) = 'object'
    and pg_column_size(payload) <= 20000
    and char_length(coalesce(session_id, '')) <= 100
  );

-- 権限: anon/authenticated は書き込みのみ（読めない）。集計・確認は service_role とダッシュボードで行う
revoke all on public.tool_submissions from anon, authenticated;
grant insert on public.tool_submissions to anon, authenticated;
grant select, insert, update, delete on public.tool_submissions to service_role;

commit;

-- 確認
select policyname, cmd, roles from pg_policies where tablename = 'tool_submissions';
