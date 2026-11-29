#!/usr/bin/env node
/**
 * Supabase の実際の DB 構成を docs/generated/db-schema.md に書き出す（標準ライブラリのみ）
 *
 * AI が DB の作業をするとき、記憶や古い設計書ではなく「今の事実」を参照できるようにするため。
 * 値（行データ）は取得しない。表・列・RLS ポリシー・権限・関数の定義だけ。
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/generate-db-schema-doc.js
 *   node scripts/generate-db-schema-doc.js --input snapshot.json     # 取得済み JSON から生成（検証用）
 *
 * 前提: scripts/create-schema-snapshot.sql を実行済み（admin_schema_snapshot 関数）
 */
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '..', 'docs', 'generated', 'db-schema.md');

async function fetchSnapshot() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_KEY || '';
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_KEY が未設定');
  const res = await fetch(`${url}/rest/v1/rpc/admin_schema_snapshot`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) {
    const t = (await res.text()).slice(0, 300);
    if (res.status === 404) throw new Error('admin_schema_snapshot が見つかりません。scripts/create-schema-snapshot.sql を実行してください: ' + t);
    throw new Error(`Supabase ${res.status}: ${t}`);
  }
  return res.json();
}

const cell = v => String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const roles = r => Array.isArray(r) ? r.join(', ') : cell(String(r || '').replace(/[{}]/g, '').replace(/,/g, ', '));

function render(s) {
  const tables = s.tables || [];
  const policies = s.policies || [];
  const grants = s.grants || [];
  const functions = s.functions || [];
  const L = [];
  L.push('# DB の実際の構成（自動生成）');
  L.push('');
  L.push('> **このファイルは手で編集しない。** GitHub Actions（`db-schema-snapshot.yml`）が週1回、Supabase から取得して上書きする。');
  L.push(`> 取得日時: ${s.generated_at || '不明'}`);
  L.push('> 設計意図は `docs/db-schema.md`、変更の経緯は `docs/decisions.md` を参照。食い違う場合は**このファイルが事実**。');
  L.push('');
  L.push(`テーブル ${tables.length} / ポリシー ${policies.length} / 関数 ${functions.length}`);
  L.push('');

  L.push('## 概要（誰が何をできるか）');
  L.push('');
  L.push('| テーブル | RLS | anon の権限 | authenticated の権限 | ポリシー |');
  L.push('|---|---|---|---|---|');
  for (const t of tables) {
    const g = role => (grants.find(x => x.table === t.name && x.role === role) || {}).privileges || '—';
    const ps = policies.filter(p => p.table === t.name).map(p => `${p.cmd}`).join(' / ') || '—';
    L.push(`| \`${t.name}\` | ${t.rls ? '✅' : '⚠️ 無効'} | ${cell(g('anon'))} | ${cell(g('authenticated'))} | ${cell(ps)} |`);
  }
  L.push('');

  L.push('## 関数');
  L.push('');
  L.push('| 関数 | 引数 | 戻り値 | SECURITY DEFINER | 実行できるロール | 設定 |');
  L.push('|---|---|---|---|---|---|');
  for (const f of functions) {
    L.push(`| \`${f.name}\` | ${cell(f.args)} | ${cell(f.returns)} | ${f.security_definer ? 'はい' : '—'} | ${cell((f.executable_by || []).join(', ') || '—')} | ${cell((f.config || []).join(', '))} |`);
  }
  L.push('');

  L.push('## テーブル詳細');
  for (const t of tables) {
    L.push('');
    L.push(`### \`${t.name}\``);
    L.push('');
    L.push('| 列 | 型 | NOT NULL | 既定値 |');
    L.push('|---|---|---|---|');
    for (const c of t.columns || []) {
      L.push(`| ${cell(c.name)} | ${cell(c.type)} | ${c.not_null ? '✓' : ''} | ${cell(c.default)} |`);
    }
    const ps = policies.filter(p => p.table === t.name);
    if (ps.length) {
      L.push('');
      L.push('**ポリシー**');
      L.push('');
      L.push('| 名前 | 操作 | 対象 | USING | WITH CHECK |');
      L.push('|---|---|---|---|---|');
      for (const p of ps) {
        L.push(`| ${cell(p.name)} | ${cell(p.cmd)} | ${roles(p.roles)} | \`${cell(p.using) || '—'}\` | \`${cell(p.with_check) || '—'}\` |`);
      }
    }
    if ((t.triggers || []).length) {
      L.push('');
      L.push(`**トリガー**: ${t.triggers.map(x => '`' + x + '`').join(', ')}`);
    }
  }
  L.push('');
  return L.join('\n');
}

async function main() {
  const i = process.argv.indexOf('--input');
  const snap = i > -1 ? JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8')) : await fetchSnapshot();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, render(snap));
  console.log(`書き出し: ${path.relative(process.cwd(), OUT)}（テーブル ${(snap.tables || []).length}）`);
}

main().catch(e => { console.error('エラー:', e.message); process.exit(1); });
