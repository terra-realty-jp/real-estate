#!/usr/bin/env node
/**
 * D0 データ監査（読み取りのみ。DB に書き込まない）
 *
 * 6区 × 直近12四半期について、次を数えて比べる。
 *   A. 国交省 API が返した件数（全種類）
 *   B. そのうち住宅系（土地・土地と建物・マンション）で、当サイトの計算に使える件数
 *   C. 今の取得スクリプトが「町名の表にない」などで捨てる件数
 *   D. DB（inage_properties / ward_properties）に入っている件数
 * あわせて、捨てられた町名の一覧と、API がちょうど100件などの「上限で切れていそうな」応答を検出する。
 *
 * 実行: MLIT_API_KEY=... SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/d0-audit.js
 * 出力: 標準出力と d0-audit.md
 */
const https = require('https');
const fs = require('fs');
const ward = require('./fetch-ward-properties.js');
const inage = require('./fetch-inage-properties.js');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || '';

const WARD_NAMES = { '12101': '中央区', '12102': '花見川区', '12103': '稲毛区', '12104': '若葉区', '12105': '緑区', '12106': '美浜区' };

function count(path) {
  return new Promise((resolve) => {
    const url = new URL(SUPABASE_URL + path);
    const req = https.request({
      hostname: url.hostname, path: url.pathname + url.search, method: 'HEAD',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Prefer: 'count=exact' },
    }, (res) => {
      const cr = res.headers['content-range'] || '';
      resolve(cr.includes('/') ? Number(cr.split('/')[1]) : null);
      res.resume();
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const quarters = ward.getRecentQuarters(12);
  const out = [];
  const dropped = {};      // 区 → 町名 → 件数
  const suspicious = [];
  out.push(`# D0 データ監査（${new Date().toISOString().slice(0, 10)}）`, '');
  out.push('| 区 | 四半期 | A. APIの件数 | B. 住宅系で使える件数 | C. 今の仕組みで捨てる件数 | D. DBの件数 |');
  out.push('|---|---|---|---|---|---|');
  const totals = {};
  for (const code of Object.keys(WARD_NAMES)) {
    const name = WARD_NAMES[code];
    totals[name] = { A: 0, B: 0, C: 0, D: 0 };
    dropped[name] = {};
    for (const { year, q } of quarters) {
      let items = [];
      try {
        const data = await ward.fetchQuarter(code, year, q);
        items = (data && data.data) || [];
      } catch (e) {
        out.push(`| ${name} | ${year}Q${q} | 取得失敗: ${e.message} | | | |`);
        continue;
      }
      const A = items.length;
      if (A > 0 && A % 100 === 0) suspicious.push(`${name} ${year}Q${q}: ${A}件（100の倍数。上限で切れている可能性）`);
      let B = 0, kept = 0;
      for (const it of items) {
        const t = ward.classifyType(it.Type || '');
        const price = Math.round(Number(it.TradePrice || 0) / 10000);
        const area = parseFloat(it.Area || '0');
        const usable = t && price >= 100 && price <= 100000 && area >= 10 && area <= 5000;
        if (!usable) continue;
        B++;
        let ok;
        if (code === '12103') ok = !!inage.normalizeTown(it.DistrictName || '');
        else ok = !!ward.parseRecord(it, ward.WARDS[code].normalize, name);
        if (ok) kept++;
        else { const d = it.DistrictName || '(町名なし)'; dropped[name][d] = (dropped[name][d] || 0) + 1; }
      }
      const C = B - kept;
      let D = null;
      if (SUPABASE_URL && SUPABASE_KEY) {
        D = code === '12103'
          ? await count(`/rest/v1/inage_properties?select=id&trade_year=eq.${year}&trade_quarter=eq.${q}`)
          : await count(`/rest/v1/ward_properties?select=id&ward=eq.${encodeURIComponent(name)}&trade_year=eq.${year}&trade_quarter=eq.${q}`);
      }
      totals[name].A += A; totals[name].B += B; totals[name].C += C; totals[name].D += (D || 0);
      out.push(`| ${name} | ${year}Q${q} | ${A} | ${B} | ${C} | ${D === null ? '?' : D} |`);
      await sleep(400);
    }
  }
  out.push('', '## 区ごとの合計（12四半期）', '', '| 区 | A | B | C（捨てる） | D（DB） |', '|---|---|---|---|---|');
  for (const [n, t] of Object.entries(totals)) out.push(`| ${n} | ${t.A} | ${t.B} | ${t.C} | ${t.D} |`);
  out.push('', '## 今の仕組みで捨てている町名（住宅系・件数の多い順）', '');
  for (const [n, m] of Object.entries(dropped)) {
    const list = Object.entries(m).sort((a, b) => b[1] - a[1]);
    if (list.length) out.push(`- **${n}**: ` + list.map(([k, v]) => `${k} ${v}`).join('、'));
  }
  out.push('', '## 上限で切れていそうな応答', '', ...(suspicious.length ? suspicious.map(s => `- ${s}`) : ['- なし']));
  const text = out.join('\n');
  console.log(text);
  fs.writeFileSync('d0-audit.md', text + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
