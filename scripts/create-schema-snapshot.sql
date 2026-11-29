-- =====================================================================
-- admin_schema_snapshot(): DB の実際の構成を JSON で返す（書き出し専用）
-- ---------------------------------------------------------------------
-- GitHub Actions（db-schema-snapshot.yml）が週1回これを呼び、
-- docs/generated/db-schema.md を作る。AI は推測ではなくこの「事実」を見て DB 作業をする。
--
-- ・返すのは構成情報（表・列・ポリシー・権限・関数の定義）だけ。行データは返さない
-- ・service_role だけが実行できる（anon / authenticated からは呼べない）
--
-- 何度実行しても同じ結果になる（冪等）。Supabase SQL Editor で全体を1回実行する。
-- =====================================================================

create or replace function public.admin_schema_snapshot()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'generated_at', now(),
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', c.relname,
        'rls', c.relrowsecurity,
        'columns', (
          select jsonb_agg(jsonb_build_object(
            'name', a.attname,
            'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
            'not_null', a.attnotnull,
            'default', pg_catalog.pg_get_expr(d.adbin, d.adrelid)
          ) order by a.attnum)
          from pg_catalog.pg_attribute a
          left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
          where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
        ),
        'triggers', (
          select jsonb_agg(t.tgname order by t.tgname)
          from pg_catalog.pg_trigger t
          where t.tgrelid = c.oid and not t.tgisinternal
        )
      ) order by c.relname)
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
    ), '[]'::jsonb),
    'policies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'table', p.tablename, 'name', p.policyname, 'cmd', p.cmd,
        'roles', p.roles, 'using', p.qual, 'with_check', p.with_check
      ) order by p.tablename, p.policyname)
      from pg_catalog.pg_policies p
      where p.schemaname = 'public'
    ), '[]'::jsonb),
    'grants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'table', g.table_name, 'role', g.grantee, 'privileges', g.privs
      ) order by g.table_name, g.grantee)
      from (
        select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privs
        from information_schema.role_table_grants
        where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
        group by table_name, grantee
      ) g
    ), '[]'::jsonb),
    'functions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.proname,
        'args', pg_catalog.pg_get_function_identity_arguments(p.oid),
        'returns', pg_catalog.pg_get_function_result(p.oid),
        'security_definer', p.prosecdef,
        'config', p.proconfig,
        'executable_by', (
          select jsonb_agg(r.rolname order by r.rolname)
          from pg_catalog.pg_roles r
          where r.rolname in ('anon', 'authenticated', 'service_role')
            and pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE')
        )
      ) order by p.proname)
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f'
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_schema_snapshot() from public, anon, authenticated;
grant execute on function public.admin_schema_snapshot() to service_role;

-- 確認: service_role だけが実行できること
select r.rolname, has_function_privilege(r.oid, 'public.admin_schema_snapshot()', 'EXECUTE') as can_execute
from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role') order by 1;
