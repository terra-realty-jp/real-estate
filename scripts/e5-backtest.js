#!/usr/bin/env node
/**
 * E5 参考価格帯の答え合わせ（読み取りのみ。DB に書き込まない）
 *
 * 判定の線は strategy リポジトリの experiments.md#E5 に結果を見る前に固定したもの:
 *   - 元データ: 答えの前の8四半期。区×種類（土地・中古マンション）の㎡単価の 10% 点〜90% 点を「参考価格帯」とする
 *   - 答え: データがある最新の4四半期の取引
 *   - 判定するマス: 答えが50件以上
 *   - マスの合格: 的中率 70〜90% かつ 上下どちらかの外れが 15% 以下 かつ 幅（90%点÷10%点）が 2.5倍以下
 *   - 全体: 判定したマスが3つ以上で、その半分以上が合格 → 合格マスだけ表示を戻す
 *   - 撤退: 判定できるマスが3未満、または判定したマスの半分以上が的中率60%未満
 *
 * 実行: MLIT_API_KEY=... node scripts/e5-backtest.js   出力: 標準出力と e5-backtest.md
 */
const fs = require('fs');
const ward = require('./fetch-ward-properties.js');

const WARDS = { '12101': '中央区', '12102': '花見川区', '12103': '稲毛区', '12104': '若葉区', '12105': '緑区', '12106': '美浜区' };
const TYPES = { land: '土地', mansion: '中古マンション' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function quantile(sorted, p) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

function prevQ({ year, q }) { return q === 1 ? { year: year - 1, q: 4 } : { year, q: q - 1 }; }

function toRows(items) {
  const rows = [];
  for (const it of items) {
    const t = ward.classifyType(it.Type || '');
    if (t !== 'land' && t !== 'mansion') continue;
    const price = Number(it.TradePrice || 0) / 10000; // 万円
    const area = parseFloat(it.Area || '0');
    if (!(price >= 100 && price <= 100000 && area >= 10 && area <= 5000)) continue;
    rows.push({ type: t, sqm: price / area, area, totalFloor: it.TotalFloorArea || '' });
  }
  return rows;
}

async function main() {
  // データがある最新の四半期を探す（未公開の四半期は 0 件）
  let cur = ward.getRecentQuarters(1)[0];
  for (let i = 0; i < 6; i++) {
    const d = await ward.fetchQuarter('12103', cur.year, cur.q);
    if ((d.data || []).length) break;
    cur = prevQ(cur);
  }
  const qs = [];
  for (let i = 0, c = cur; i < 12; i++, c = prevQ(c)) qs.unshift(c);
  const base = qs.slice(0, 8), answer = qs.slice(8);
  const label = a => `${a[0].year}Q${a[0].q}〜${a[a.length - 1].year}Q${a[a.length - 1].q}`;

  const out = [`# E5 参考価格帯の答え合わせ（${new Date().toISOString().slice(0, 10)}）`, '',
    `- 元データ: ${label(base)}（8四半期）／答え: ${label(answer)}（4四半期）`,
    '- 出典: 国土交通省 不動産情報ライブラリ 不動産取引価格情報（取引価格・アンケート調査）',
    '- 参考価格帯 = 元データの㎡単価の10%点〜90%点（区×種類）', '',
    '| 区 | 種類 | 元データ件数 | 参考価格帯（万円/㎡） | 幅 | 答え件数 | 的中率 | 上に外れ | 下に外れ | 判定 |',
    '|---|---|---|---|---|---|---|---|---|---|'];
  const judged = [];
  const areaNote = [];
  for (const [code, name] of Object.entries(WARDS)) {
    const b = [], a = [];
    for (const x of base) { b.push(...toRows(((await ward.fetchQuarter(code, x.year, x.q)).data) || [])); await sleep(300); }
    for (const x of answer) { a.push(...toRows(((await ward.fetchQuarter(code, x.year, x.q)).data) || [])); await sleep(300); }
    for (const t of Object.keys(TYPES)) {
      const bs = b.filter(r => r.type === t).map(r => r.sqm).sort((x, y) => x - y);
      const as = a.filter(r => r.type === t).map(r => r.sqm);
      const p10 = quantile(bs, 0.1), p90 = quantile(bs, 0.9);
      const n = as.length;
      if (!bs.length || !n) { out.push(`| ${name} | ${TYPES[t]} | ${bs.length} | — | — | ${n} | — | — | — | データ不足 |`); continue; }
      const inR = as.filter(v => v >= p10 && v <= p90).length;
      const up = as.filter(v => v > p90).length, down = as.filter(v => v < p10).length;
      const hit = inR / n, upR = up / n, downR = down / n, width = p90 / p10;
      let verdict;
      if (n < 50) verdict = '判定しない（答え50件未満）';
      else {
        const pass = hit >= 0.7 && hit <= 0.9 && upR <= 0.15 && downR <= 0.15 && width <= 2.5;
        verdict = pass ? '**合格**' : '不合格';
        judged.push({ name, t, pass, hit });
      }
      const f = v => (Math.round(v * 10) / 10).toFixed(1);
      const pct = v => `${Math.round(v * 100)}%`;
      out.push(`| ${name} | ${TYPES[t]} | ${bs.length} | ${f(p10)}〜${f(p90)} | ${width.toFixed(2)}倍 | ${n} | ${pct(hit)} | ${pct(upR)} | ${pct(downR)} | ${verdict} |`);
      if (t === 'mansion') {
        const areas = b.filter(r => r.type === 'mansion').map(r => r.area).sort((x, y) => x - y);
        const withTF = b.filter(r => r.type === 'mansion' && r.totalFloor).length;
        areaNote.push(`${name}: 面積の中央値 ${quantile(areas, 0.5)}㎡（10%点 ${quantile(areas, 0.1)}・90%点 ${quantile(areas, 0.9)}）、延床面積が入っている件数 ${withTF}/${areas.length}`);
      }
    }
  }
  const passN = judged.filter(j => j.pass).length;
  const lowN = judged.filter(j => j.hit < 0.6).length;
  let overall;
  if (judged.length < 3 || lowN >= judged.length / 2) overall = '**撤退ライン**: 価格帯は出さない（ツールは非公開のまま）';
  else if (passN >= judged.length / 2) overall = `**合格ライン**: 合格した ${passN} マスで参考価格帯を戻してよい`;
  else overall = `**中間**: 合格した ${passN} マスだけ戻す（延長しない）`;
  out.push('', `## 全体の判定`, '', `判定したマス ${judged.length}、合格 ${passN}、的中率60%未満 ${lowN} → ${overall}`,
    '', '## 中古マンションの面積の確認（専有面積かどうかの手がかり）', '', ...areaNote.map(s => `- ${s}`));
  const text = out.join('\n');
  console.log(text);
  fs.writeFileSync('e5-backtest.md', text + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
