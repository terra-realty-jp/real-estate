#!/usr/bin/env node
/**
 * サイト全体の点検（C-1）— 標準ライブラリのみ。PR のたびに GitHub Actions でも実行する。
 *
 *   node scripts/dev/check-site.js          # 公開している全 HTML を点検
 *   node scripts/dev/check-site.js a.html   # 指定ファイルだけ
 *
 * 点検内容（1つでも見つかれば終了コード 1）
 *   1. 壊れたリンク: href / src が指すサイト内のファイルが存在するか
 *   2. 未定義の関数: onclick などから呼んでいる関数が、そのページ（または読み込んだ .js）で定義されているか
 *   3. 載せてはいけない語: 運営者の個人情報・終了した相談受付への誘導・確認できない数字など
 *   4. 必須の部品: 地図ページの地図処理など、消えてはいけないもの
 *
 * 例外を足すときは、理由をコメントで書くこと。
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SKIP = [/^node_modules\//, /^\.preview\//, /^docs\//, /^marketing\//, /^tools\/manual-/, /^assets\/flyer\//];

// 載せてはいけない語（正規表現, 理由）
const BANNED = [
  [/@gmail\.com/i, '個人のメールアドレス（運営者の連絡先は載せない）'],
  [/TERRA\s*(REALTY)?\s*に(ご)?相談|無料相談はこちら|お気軽にご相談/, '終了した相談受付への誘導'],
  [/の成約実績は|成約実績が(?:あ|多)|成約実績あり/, '実在しない実績（運営者に取引実績はない）'],
  [/上限45万円程度|老朽危険空き?家除却支援事業/, '確認できない千葉市の補助制度'],
  [/千葉市空き家バンク/, '確認できない千葉市の制度'],
  [/3年10[ヶか]月以内[^。]{0,20}(3,000万|空き家特例)/, '空き家特例の期限の誤り（3年10か月は取得費加算の期限）'],
  [/スタッフ回答/, '実在しない回答者の表示'],
  [/無料相談(する|はこちら|を申し込|フォーム|受付)|TERRA[^。<]{0,20}無料相談|当サイトの無料相談/, '終了した相談受付への誘導（無料相談）'],
  [/(国土交通省|国交省)に届け?出られ|届け?出(られ)?た[^。]{0,15}取引価格/, '取引価格の説明の誤り（国交省の取引価格は購入者へのアンケートをもとに公表されたもの）'],
  [/前後2年間?[^。]{0,20}住宅ローン控除|住宅ローン控除[^。]{0,20}前後2年/, '住宅ローン控除との併用制限の誤り（入居した年とその前2年・後3年）'],
  [/(?:固定資産税|税額|税負担)が?(?:最大)?6倍/, '言い過ぎ（住宅用地の特例は課税標準を最大1/6にするもので、税額が6倍になるとは限らない）'],
  [/相続後3年以内に売/, '空き家特例の期限の誤り（相続開始から3年を経過する年の12月31日まで）'],
  [/2027年4月1日まで/, '相続登記の経過措置の期限の誤り（2027年3月31日まで）'],
  [/登録免許税（土地0\.15%/, '登録免許税の誤り（土地の売買による移転は1.5%）'],
  [/1981年6月以前/, '旧耐震の境目の誤り（1981年5月31日以前の建築確認）'],
  [/2024年4?月?から(?:新築に)?省エネ基準が義務化/, '省エネ基準の義務化は2025年4月から'],
  [/20万円で手放す/, '相続土地国庫帰属制度の費用の言い過ぎ（審査手数料＋負担金。宅地は面積で算定する場合あり）'],
  [/割賦[^。]{0,30}(?:税金|節税)/, '譲渡所得は引渡しの年分にまとめて申告する（分割で税を分散できない）'],
  [/稲毛本町/, '実在しない町名（稲毛区の町名は「稲毛」1〜3丁目。2026-12-20 に訂正）'],
  [/実際に売れた価格|実際に売れた額|本当に売れる価格/, '取引価格の言い過ぎ（国交省の取引価格はアンケートをもとにした価格で、成約価格そのものではない）'],
  [/リアルタイム(表示|更新|で反映)/, '言い過ぎ（データは四半期ごとの公表を取り込んでいる）'],
  [/利回り目安[^。<"]{0,40}\d+(?:\.\d+)?\s*[〜~～-]\s*\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?\s*[〜~～-]\s*\d+(?:\.\d+)?\s*%[^。<"]{0,10}(?:の|が)?利回り目安/, '根拠のない利回りの目安（当サイトに家賃の統計はない）'],
];

// 必ずあるべき部品（ページの種類ごと）。2026-11-29 に地図の処理が丸ごと消えた事故の再発防止
const REQUIRED = [
  [/^[a-z]+\/map\.html$/, [/L\.map\(/, /TOWN_DATA/, /leaflet/i], '地図の処理'],
  // 法改正の解説（law-radar スキル）は、確認日と国の一次資料へのリンクを必ず載せる
  [/^[a-z]+\/kaisei[-.]/, [/確認日/, /href="https:\/\/[^"]*\.go\.jp\//], '確認日と一次資料（go.jp）へのリンク'],
];
function checkRequired(rel, html) {
  const errs = [];
  // 国交省 API（不動産取引価格情報）のデータを使うページには、利用規約第7条のクレジット文が必要（W2, 2026-12-19）
  // 「データを使っているか」で判定する（script の中の表示も含める）。noindex のページは対象外
  const isNoindex = /<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(html);
  const usesData = /TOWN_DATA|実取引|取引データ|取引価格の中央値|不動産取引価格情報|取引件数|国交省[^。<]{0,10}取引/.test(html);
  if (!isNoindex && usesData && !html.includes('このサービスは、国土交通省の不動産情報ライブラリのAPI機能を使用していますが')) {
    errs.push('国交省 API の利用規約第7条のクレジット文がない');
  }
  for (const [fre, parts, label] of REQUIRED) {
    if (!fre.test(rel)) continue;
    for (const p of parts) if (!p.test(html)) errs.push(`必須の部品がない（${label}）: ${p}`);
  }
  return errs;
}

// 区ごとに地図へ載せてよい町（国土数値情報の町丁ポリゴン名 ＋ 取得スクリプトの正規化先）
// 別の区の町が地図に混ざる誤り（例: 幕張本郷を美浜区に置く）を止める
let WARD_TOWNS = null;
function wardTowns() {
  if (WARD_TOWNS) return WARD_TOWNS;
  WARD_TOWNS = {};
  const codes = { chuo: '12101', hanami: '12102', wakaba: '12104', midori: '12105', mihama: '12106' };
  let wardMod = null, inageMod = null;
  try { wardMod = require(path.join(ROOT, 'scripts/fetch-ward-properties.js')); } catch (e) {}
  try { inageMod = require(path.join(ROOT, 'scripts/fetch-inage-properties.js')); } catch (e) {}
  for (const w of ['inage', 'chuo', 'hanami', 'wakaba', 'midori', 'mihama']) {
    const set = new Set();
    try { JSON.parse(fs.readFileSync(path.join(ROOT, `data/${w}-geojson.json`), 'utf8')).features.forEach(f => set.add(f.properties.name)); } catch (e) {}
    if (w === 'inage' && inageMod) Object.values(inageMod.TOWN_NORMALIZE).forEach(v => set.add(v));
    if (w !== 'inage' && wardMod && wardMod.WARDS[codes[w]]) Object.values(wardMod.WARDS[codes[w]].normalize).forEach(v => set.add(v));
    WARD_TOWNS[w] = set;
  }
  return WARD_TOWNS;
}

// DB にある表（docs/generated/db-schema.md）。.from('表名') の誤りを止める
let DB_TABLES = null;
function dbTables() {
  if (DB_TABLES) return DB_TABLES;
  DB_TABLES = new Set();
  try { (fs.readFileSync(path.join(ROOT, 'docs/generated/db-schema.md'), 'utf8').match(/^### `([a-z_]+)`/gm) || []).forEach(l => DB_TABLES.add(l.replace(/^### `|`$/g, ''))); } catch (e) {}
  return DB_TABLES;
}

function checkData(rel, html) {
  const errs = [];
  // 1. 地図の町が、その区の町か
  const m = rel.match(/^([a-z]+)\/map\.html$/);
  if (m && wardTowns()[m[1]] && wardTowns()[m[1]].size) {
    const i = html.indexOf('TOWN_DATA = ['), j = html.indexOf('\n];', i);
    if (i >= 0 && j > i) {
      for (const t of (html.slice(i, j).match(/\bname: '([^']+)'/g) || []).map(x => x.slice(7, -1))) {
        if (!wardTowns()[m[1]].has(t)) errs.push(`別の区の町、または町名の表にない町が地図にある: ${t}`);
      }
    }
  }
  // 2. 表名（ページが読み込む自前の .js も含める）
  if (dbTables().size) {
    let code = html;
    for (const src of (html.match(/<script[^>]+src="([^"]+)"/g) || []).map(x => x.match(/src="([^"]+)"/)[1])) {
      if (/^https?:|^\/\//.test(src)) continue;
      const p = path.join(ROOT, path.dirname(rel), src.split('?')[0]);
      if (fs.existsSync(p)) code += fs.readFileSync(p, 'utf8');
    }
    for (const x of new Set(code.match(/\.from\('([a-z_]+)'\)/g) || [])) {
      const t = x.slice(7, -2);
      if (!dbTables().has(t)) errs.push(`DB にない表を読んでいる: ${t}`);
    }
  }
  // 4. fetch('…') で読むサイト内のデータファイルがあるか（JS の中の読み込み先はリンク検査に出ない）
  for (const x of (html.match(/fetch\(\s*'([^']+)'\s*[,)]/g) || [])) {
    const u = x.match(/'([^']+)'/)[1].split('?')[0];
    if (/^https?:|^\/\//.test(u)) continue;
    const p = u.startsWith('/real-estate/') ? path.join(ROOT, u.slice(13)) : path.join(ROOT, path.dirname(rel), u);
    if (!fs.existsSync(p)) errs.push(`fetch の読み込み先がない: ${u}`);
  }
  // 5. 地図の町の座標が千葉市の範囲にあるか（緯度と経度の取り違え・桁の誤り）
  if (m) {
    const i = html.indexOf('TOWN_DATA = ['), j = html.indexOf('\n];', i);
    if (i >= 0 && j > i) {
      for (const c of (html.slice(i, j).match(/lat:\s*[-\d.]+,\s*lng:\s*[-\d.]+/g) || [])) {
        const [lat, lng] = c.match(/[-\d.]+/g).map(Number);
        if (!(lat > 35.45 && lat < 35.8 && lng > 139.95 && lng < 140.35)) errs.push(`地図の町の座標が千葉市の外: ${c}`);
      }
    }
  }
  // 3. 国交省のデータを「成約価格」と呼ばない（取引価格は購入者へのアンケートをもとにした価格で、成約価格ではない）
  //    honne.html は、レインズの成約価格と売出価格の違いを説明するページなので対象外
  if (rel !== 'honne.html' && /(国土交通省|国交省|不動産情報ライブラリ|取引データ|当マップ|当サイト)[^。<]{0,30}成約価格|成約価格[^。<]{0,30}(国土交通省|国交省|不動産情報ライブラリ)/.test(html)) {
    errs.push('国交省の取引価格のページに「成約価格」がある');
  }
  return errs;
}

function sh(cmd) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function targets(args) {
  const named = args.filter(a => !a.startsWith('--'));
  const list = named.length ? named : sh('git ls-files "*.html"').split('\n');
  return list.filter(f => f && f.endsWith('.html') && !SKIP.some(r => r.test(f)) && fs.existsSync(path.join(ROOT, f)));
}

// 1. リンク先ファイルの有無
function checkLinks(rel, html) {
  const errs = [];
  const re = /\s(?:href|src)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) {
    let u = m[1].trim();
    if (!u || /^(https?:|mailto:|tel:|javascript:|data:|#|\/\/|sms:|line:)/i.test(u)) continue;
    if (/['+]/.test(u) || u.includes('${') || u.includes("'+") || u.includes('" +') || u.includes('{{')) continue; // JS で組み立てる URL
    u = u.split('#')[0].split('?')[0];
    if (!u) continue;
    let p;
    if (u.startsWith('/real-estate/')) p = path.join(ROOT, u.slice('/real-estate/'.length));
    else if (u.startsWith('/')) continue; // サイト外（ドメイン直下）は対象外
    else p = path.join(ROOT, path.dirname(rel), u);
    try { p = decodeURIComponent(p); } catch (e) {}
    if (u.endsWith('/')) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) errs.push(`リンク切れ: ${m[1]}`);
  }
  return errs;
}

// 2. onclick などから呼ぶ関数が定義されているか
const BUILTIN = new Set(['if', 'return', 'alert', 'confirm', 'event', 'this', 'window', 'document', 'history', 'location', 'setTimeout', 'parseInt', 'parseFloat', 'Number', 'String', 'encodeURIComponent', 'navigator', 'console', 'localStorage', 'Math', 'Object', 'Array', 'JSON', 'gtag', 'fetch', 'scrollTo', 'print', 'open', 'void', 'typeof', 'function', 'catch', 'then', 'new']);
function checkHandlers(rel, html) {
  let code = '';
  const sre = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = sre.exec(html))) {
    const src = (m[1].match(/src\s*=\s*"([^"]+)"/) || [])[1];
    if (src && !/^https?:|^\/\//.test(src)) {
      const p = path.join(ROOT, path.dirname(rel), src.split('?')[0]);
      if (fs.existsSync(p)) code += fs.readFileSync(p, 'utf8') + '\n';
    } else if (!src) code += m[2] + '\n';
  }
  const defined = new Set();
  const dre = /function\s+([A-Za-z_$][\w$]*)|(?:window\.|var\s+|let\s+|const\s+|^|[;{\s])([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\()/gm;
  while ((m = dre.exec(code))) defined.add(m[1] || m[2]);
  const errs = new Set();
  const hre = /\son[a-z]+\s*=\s*"([^"]*)"/g;
  while ((m = hre.exec(html))) {
    // 文字列の中（'rgba(…)' や 'var(--x)' など）は関数呼び出しではないので除く
    const body = m[1].replace(/\\'.*?\\'/g, "''").replace(/'(?:[^'\\]|\\.)*'|&quot;.*?&quot;|`[^`]*`/g, "''");
    const cre = /(^|[^\w$.])([A-Za-z_$][\w$]*)\s*\(/g;
    let c;
    while ((c = cre.exec(body))) {
      const name = c[2];
      if (BUILTIN.has(name) || defined.has(name)) continue;
      errs.add(`未定義の関数: ${name}()`);
    }
  }
  return [...errs];
}

// 運営者の実名は、語そのものをこの公開リポジトリに書かないよう SHA-256 で照合する
// （漢字2文字の並び、または英字8文字の単語を小文字にしてハッシュを比べる）
const NAME_HASH = new Set([
  '6a2a79ce3c6c59291e46d181cd3c649a0160d7b039191eddfce9029ac4eaa800',
  'ee45666116d8c7604fe049735ba9a3ac2eae9aec7a3065ff127a2774d7cd56ca',
]);
const crypto = require('crypto');
function hasOwnerName(html) {
  const sha = t => crypto.createHash('sha256').update(t).digest('hex');
  const cjk = html.match(/[\u4e00-\u9fff]{2,}/g) || [];
  for (const run of cjk) for (let i = 0; i + 2 <= run.length; i++) if (NAME_HASH.has(sha(run.slice(i, i + 2)))) return true;
  const words = html.match(/[A-Za-z]{8,}/g) || [];
  for (const w of words) { const l = w.toLowerCase(); for (let i = 0; i + 8 <= l.length; i++) if (NAME_HASH.has(sha(l.slice(i, i + 8)))) return true; }
  return false;
}

function checkBanned(html, rel = '') {
  const errs = [];
  if (hasOwnerName(html)) errs.push('載せてはいけない語（運営者の実名）');
  for (const [re, why] of BANNED) {
    if (rel === 'inage/area-inagecho.html' && re.source === '稲毛本町') continue; // 終了の案内で誤りを説明している
    const m = html.match(re);
    if (m) errs.push(`載せてはいけない語（${why}）: 「${m[0]}」`);
  }
  return errs;
}

// 根拠のない数字の再発防止（2026-12-20）: 当サイトには家賃の統計がないので、利回り・賃料の「目安」の数字は載せない。
// タグを外した本文で、「利回り」「賃料」の近くに幅のある数字があれば止める。計算ツール（tools/）は対象外。
function checkUnsourcedNumbers(rel, html) {
  if (rel.startsWith('tools/')) return [];
  const z2h = t => t.replace(/％/g, '%').replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  // 表は1つのかたまり（見出しと数字が別の行でも同じ文として見る）
  let t = html.replace(/<table[\s\S]*?<\/table>/g, m => m.replace(/<[^>]+>/g, ' ') + '。');
  t = t.replace(/<\/(p|li|div|h\d|dd|dt)>/g, '。').replace(/<[^>]+>/g, ' ');
  t = z2h(t).replace(/\\n/g, '。').replace(/\s+/g, ' ');
  const RANGE = /\d+(?:\.\d+)?\s*[〜~～]\s*\d+(?:\.\d+)?\s*(?:万|%)/;
  const KEY = /家賃|賃料|利回り|表面/;
  const NEAR = new RegExp(`(?:${KEY.source})[^。]{0,25}?${RANGE.source}|${RANGE.source}[^。]{0,8}?(?:の家賃|の賃料|の利回り|の家賃収入|の賃料収入|の収入|が見込め)|(?:LDK|DK|K|R)\\b[^。]{0,6}?(?:月\\s*)?\\d{1,2}(?:\\.\\d+)?\\s*[〜~～]\\s*\\d{1,2}(?:\\.\\d+)?\\s*万`);
  const ALLOW = /(?:賃料|家賃)の\s*\d+(?:\.\d+)?\s*[〜~～]\s*\d+(?:\.\d+)?\s*%|管理委託|仲介手数料|管理料|管理費|修繕積立金|金利|表面利回りより/;
  const errs = [];
  // 町の価格を手で書かない（地図と各ページの表は国交省データから自動で出す。2026-12-20）
  if (!rel.startsWith('reports/') && !/\/map\.html$/.test(rel)) {
    const HAND = /(?:㎡単価|坪単価|地価目安)[^。]{0,12}?\d|\d[\d,]*\s*円\/㎡|\d[\d,.]*\s*万円?\/(?:㎡|坪)|坪\s*\d[\d.]*\s*万円/;
    const m = t.match(HAND);
    if (m) errs.push(`手書きの町の価格（国交省データの自動表示にする）: 「${m[0]}」`);
  }
  // Q&A の例では、根拠のない幅のある数字（価格・期間・件数）を載せない
  if (/(^|\/)qa\.html$/.test(rel)) {
    const m = t.match(/\d[\d,.]*\s*[〜~～]\s*\d[\d,.]*\s*(?:万円|万|円|週間|ヶ月|か月|カ月|坪|%|件|倍)/);
    if (m) errs.push(`Q&Aの例に根拠のない数字: 「${m[0]}」`);
  }
  // 一括削除で中身が空になった見出し・要素（2026-12-20 のレビューで多数見つかった）
  const EMPTY = /<div class="(?:faq-q|faq-a|fail-title|stat-label|stat-val|qa-row-sub|rel-sub|area-name)"[^>]*>\s*<\/div>|<span class="hero-chip">\s*<\/span>|】(?:\\n){3,}/;
  const em = html.match(EMPTY);
  if (em) errs.push(`中身が空の要素: 「${em[0].slice(0, 60)}」`);
  for (const sent of t.split('。')) {
    if (NEAR.test(sent) && !ALLOW.test(sent)) {
      errs.push(`根拠のない家賃・利回りの目安（当サイトに家賃の統計はない）: 「${sent.trim().slice(0, 70)}」`);
      if (errs.length >= 3) break;
    }
  }
  return errs;
}

const files = targets(process.argv.slice(2));
let bad = 0;
for (const rel of files) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const errs = [...checkLinks(rel, html), ...checkHandlers(rel, html), ...checkBanned(html, rel), ...checkUnsourcedNumbers(rel, html), ...checkRequired(rel, html), ...checkData(rel, html)];
  if (errs.length) {
    bad++;
    console.log(`✗ ${rel}`);
    errs.forEach(e => console.log(`    ${e}`));
  }
}
// Q&A の例は data/qa-seed.json から差し替えて表示するので、同じ規則で点検する（2026-12-20）
try {
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/qa-seed.json'), 'utf8'));
  const txt = seed.map(q => [q.answer || ''].concat((q.qa_answers || []).map(a => a.body || '')).join('。')).join('。');
  const html = '<div>' + txt.replace(/</g, '＜') + '</div>';
  const errs = [...checkBanned(html, 'data/qa-seed.json'), ...checkUnsourcedNumbers('qa.html', html)];
  if (errs.length) { bad++; console.log('✗ data/qa-seed.json'); errs.forEach(e => console.log(`    ${e}`)); }
} catch (e) { bad++; console.log('✗ data/qa-seed.json を読めません: ' + e.message); }
// sitemap を事実どおりに保つ（A1改・2027-01-02）: 全ページ点検のときだけ
if (!process.argv.slice(2).length) {
  const sm = require(path.join(ROOT, 'scripts', 'build-sitemap.js'));
  const errs = sm.checkLedger();
  if (fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8') !== sm.build()) {
    errs.push('sitemap.xml が台帳（data/sitemap-lastmod.json）・ページと合っていない。noindex でないページが抜けている／noindex のページが入っている／台帳にない lastmod がある。node scripts/build-sitemap.js を実行する');
  }
  if (errs.length) { bad++; console.log('✗ sitemap.xml'); errs.forEach(e => console.log(`    ${e}`)); }
  // 本文を変えたのに台帳を変えていないページは警告だけ（重要な変更かどうかは reviewer が判断する）
  try {
    const base = sh('git merge-base HEAD origin/dev').trim();
    const changed = sh(`git diff --name-only ${base} -- '*.html'`).split('\n').filter(Boolean);
    const ledgerChanged = sh(`git diff --name-only ${base} -- data/sitemap-lastmod.json`).trim() !== '';
    const listed = new Set(sm.indexablePages());
    const hit = changed.filter(r => listed.has(r));
    if (hit.length && !ledgerChanged) console.log(`⚠ 本文を変えたページがあるが台帳は変わっていない（重要な変更なら data/sitemap-lastmod.json を更新）: ${hit.slice(0, 5).join(', ')}${hit.length > 5 ? ' ほか' : ''}`);
  } catch (e) { /* origin/dev がない環境では警告を省く */ }
}
console.log(`点検 ${files.length} ページ / 問題あり ${bad} ページ`);
process.exit(bad ? 1 : 0);
