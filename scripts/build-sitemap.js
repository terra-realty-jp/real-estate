#!/usr/bin/env node
/**
 * sitemap.xml を作る（A1改・2027-01-02）— 標準ライブラリのみ。
 *
 *   node scripts/build-sitemap.js          # sitemap.xml を書き出す
 *   node scripts/build-sitemap.js --check  # 今の sitemap.xml が正しいか確かめるだけ（違えば終了コード 1）
 *
 * 決まり
 *   - noindex でない公開 HTML（git の管理下）はすべて載せる。noindex・転送用（meta refresh・canonical が別の URL）・Google の所有確認ファイルは載せない
 *   - lastmod は data/sitemap-lastmod.json（台帳）に記録があるページだけに付ける。
 *     記録のないページには付けない。git の日付・今日の日付は使わない（実態と合わない日付で Google を誤らせないため）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://terra-realty-jp.github.io/real-estate/';
const SKIP_DIR = /^(node_modules|\.preview|\.git|docs|marketing)\//;
const SKIP_FILE = /^google[0-9a-f]+\.html$/;

// git の管理下にあるファイルだけを見る（.gitignore の社内用ファイルを載せないため。check-site.js と同じ）
function walk() {
  const { execSync } = require('child_process');
  return execSync("git ls-files -- '*.html'", { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(Boolean)
    .filter(rel => !SKIP_DIR.test(rel) && !SKIP_FILE.test(path.basename(rel)));
}

function isNoindex(html) { return /<meta[^>]+noindex/i.test(html); }
function isRedirect(html) { return /<meta[^>]+http-equiv=["']?refresh/i.test(html); }
// canonical が自分以外を指すページ（転送用など）は正規 URL ではないので載せない
function canonicalElsewhere(rel, html) {
  const m = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
  if (!m) return false;
  const h = m[0].match(/href=["']([^"']+)["']/i);
  return !!h && h[1] !== urlOf(rel);
}

function indexablePages() {
  return walk().filter(rel => {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    return !isNoindex(html) && !isRedirect(html) && !canonicalElsewhere(rel, html);
  }).sort();
}

function urlOf(rel) {
  if (rel === 'index.html') return BASE;
  if (rel.endsWith('/index.html')) return BASE + rel.slice(0, -'index.html'.length);
  return BASE + rel;
}

function xmlEscape(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function loadLedger() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sitemap-lastmod.json'), 'utf8')).pages || {};
}

function build() {
  const ledger = loadLedger();
  const pages = indexablePages();
  // トップと区のトップを先に、あとは名前順
  const rank = rel => (rel === 'index.html' ? 0 : /^[a-z]+\/index\.html$/.test(rel) ? 1 : 2);
  pages.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const rows = pages.map(rel => {
    const e = ledger[rel];
    const lm = e ? `\n    <lastmod>${e.date}</lastmod>` : '';
    return `  <url>\n    <loc>${xmlEscape(urlOf(rel))}</loc>${lm}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}

// 台帳そのものの点検（check-site.js からも使う）
function checkLedger() {
  const errs = [];
  const ledger = loadLedger();
  const pages = new Set(indexablePages());
  for (const [rel, e] of Object.entries(ledger)) {
    if (!pages.has(rel)) errs.push(`台帳に、sitemap に載せないページがある: ${rel}`);
    if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) errs.push(`台帳の日付がない・形が違う: ${rel}`);
    else if (e.date === '2026-12-06') errs.push(`台帳にリポジトリ作り直しの日（2026-12-06）が使われている: ${rel}`);
    if (!e || !String(e.what || '').trim()) errs.push(`台帳の「何を変えたか」が空: ${rel}`);
    if (!e || !String(e.record || '').trim()) errs.push(`台帳の「記録の場所」が空: ${rel}`);
  }
  return errs;
}

module.exports = { build, checkLedger, indexablePages, urlOf };

if (require.main === module) {
  const xml = build();
  const p = path.join(ROOT, 'sitemap.xml');
  if (process.argv.includes('--check')) {
    const errs = checkLedger();
    if (fs.readFileSync(p, 'utf8') !== xml) errs.push('sitemap.xml が台帳・ページと合っていない（node scripts/build-sitemap.js を実行する）');
    errs.forEach(e => console.log('✗ ' + e));
    process.exit(errs.length ? 1 : 0);
  }
  fs.writeFileSync(p, xml);
  console.log(`sitemap.xml: ${(xml.match(/<url>/g) || []).length} ページ / lastmod あり ${(xml.match(/<lastmod>/g) || []).length}`);
}
