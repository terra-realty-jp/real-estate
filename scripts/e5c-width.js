#!/usr/bin/env node
/**
 * E5c 建築年で分けた幅の足切り（読み取りのみ・稲毛区のみ・strategy experiments.md#E5c）
 *
 *   MODE=remarks node scripts/e5c-width.js   # 価格を見ずに、Remarks（取引の事情）の値の種類と件数だけを出す
 *   MODE=full    node scripts/e5c-width.js   # 固定した除外規則と帯で、帯ごとの件数・10〜90%点・幅を出す
 *
 * 判定の線（結果を見る前に固定）:
 *   元データ 2023Q3〜2025Q2（8四半期）。E5 の答え4四半期は使わない
 *   中古マンション: 建築年 〜1979／1980〜89／1990〜99／2000〜09／2010〜。土地: 市街化調整区域／それ以外
 *   判定するマス: 30件以上。合格: 判定マス2以上かつ半数以上で幅（90%点÷10%点）2.5倍以下
 *   限界: 帯の境目は E5 の結果を見た後に選んだ。駅からの距離はそろえられない（API に項目がない）
 */
const fs = require('fs');
const ward = require('./fetch-ward-properties.js');

const MODE = process.env.MODE || 'remarks';
const BASE = [[2023, 3], [2023, 4], [2024, 1], [2024, 2], [2024, 3], [2024, 4], [2025, 1], [2025, 2]];

// 除外規則（MODE=remarks の一覧を見て、価格を見る前に固定する。2026-12-19）
// Remarks に何か書かれている取引は、事情がある取引として全部外す（値ごとに選ばない＝結果に合わせて動かせないようにする）
function excluded(it) { return String(it.Remarks || '').trim() !== ''; }

function quantile(sorted, p) {
  const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

function buildYear(s) {
  // 例: "1985年", "昭和60年", "平成5年", "戦前"
  s = String(s || '');
  let m;
  if ((m = s.match(/(\d{4})年/))) return Number(m[1]);
  if ((m = s.match(/昭和(\d+|元)年/))) return 1925 + (m[1] === '元' ? 1 : Number(m[1]));
  if ((m = s.match(/平成(\d+|元)年/))) return 1988 + (m[1] === '元' ? 1 : Number(m[1]));
  if ((m = s.match(/令和(\d+|元)年/))) return 2018 + (m[1] === '元' ? 1 : Number(m[1]));
  if (s.includes('戦前')) return 1940;
  return null;
}

function band(y) {
  if (y === null) return null;
  if (y <= 1979) return '〜1979年';
  if (y <= 1989) return '1980〜89年';
  if (y <= 1999) return '1990〜99年';
  if (y <= 2009) return '2000〜09年';
  return '2010年〜';
}

async function main() {
  const items = [];
  for (const [y, q] of BASE) {
    const d = await ward.fetchQuarter('12103', y, q);
    items.push(...((d && d.data) || []));
    await new Promise(r => setTimeout(r, 400));
  }
  const out = [`# E5c（稲毛区・元データ 2023Q3〜2025Q2）MODE=${MODE}（${new Date().toISOString().slice(0, 10)}）`, ''];
  const usable = items.filter(it => {
    const t = ward.classifyType(it.Type || '');
    return t === 'land' || t === 'mansion';
  });

  if (MODE === 'remarks') {
    const c = {};
    for (const it of usable) { const r = String(it.Remarks || '').trim() || '(空)'; c[r] = (c[r] || 0) + 1; }
    out.push(`土地・中古マンションの取引 ${usable.length}件の Remarks の値（価格は見ていない）`, '');
    for (const [k, v] of Object.entries(c).sort((a, b) => b[1] - a[1])) out.push(`- ${k}: ${v}件`);
  } else {
    const cells = {};
    let ex = 0, noYear = 0;
    const plain = { land: [], mansion: [] };
    for (const it of usable) {
      const t = ward.classifyType(it.Type || '');
      const price = Number(it.TradePrice || 0) / 10000, area = parseFloat(it.Area || '0');
      if (!(price >= 100 && price <= 100000 && area >= 10 && area <= 5000)) continue;
      if (excluded(it)) { ex++; continue; }
      const sqm = price / area;
      plain[t].push(sqm);
      let key;
      if (t === 'land') key = '土地／' + (String(it.CityPlanning || '').includes('調整') ? '市街化調整区域' : 'それ以外');
      else { const b = band(buildYear(it.BuildingYear)); if (!b) { noYear++; continue; } key = '中古マンション／' + b; }
      (cells[key] = cells[key] || []).push(sqm);
    }
    out.push(`除外（Remarks あり）: ${ex}件／建築年が読めない中古マンション: ${noYear}件`, '',
      '| 帯 | 件数 | 10%点〜90%点（万円/㎡） | 幅 | 判定 |', '|---|---|---|---|---|');
    let judged = 0, pass = 0;
    for (const k of Object.keys(cells).sort()) {
      const v = cells[k].sort((a, b) => a - b);
      const p10 = quantile(v, 0.1), p90 = quantile(v, 0.9), w = p90 / p10;
      let j = '判定しない（30件未満）';
      if (v.length >= 30) { judged++; if (w <= 2.5) { pass++; j = '**2.5倍以下**'; } else j = '2.5倍超'; }
      out.push(`| ${k} | ${v.length} | ${p10.toFixed(1)}〜${p90.toFixed(1)} | ${w.toFixed(2)}倍 | ${j} |`);
    }
    const ok = judged >= 2 && pass >= judged / 2;
    out.push('', `判定マス ${judged}・2.5倍以下 ${pass} → ${ok ? '**合格ライン**（2/28 に未見の四半期での答え合わせを諮る。作らない）' : '**撤退ライン**（価格の範囲の検査を打ち切る）'}`, '',
      '参考（判定に使わない）: Remarks ありを外しただけの幅');
    for (const t of ['land', 'mansion']) {
      const v = plain[t].sort((a, b) => a - b);
      if (v.length) out.push(`- ${t === 'land' ? '土地' : '中古マンション'}: ${v.length}件・幅 ${(quantile(v, 0.9) / quantile(v, 0.1)).toFixed(2)}倍`);
    }
  }
  const text = out.join('\n');
  console.log(text);
  fs.writeFileSync('e5c-width.md', text + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
