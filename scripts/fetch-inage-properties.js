#!/usr/bin/env node
/**
 * 国土交通省 不動産情報ライブラリ API（reinfolib）から
 * 千葉市稲毛区（コード: 12103）の取引データを取得し
 * Supabase の inage_properties テーブルに保存するスクリプト
 *
 * 実行: node scripts/fetch-inage-properties.js
 * 依存: Node.js 標準モジュールのみ（npm install 不要）
 * 環境変数: SUPABASE_URL, SUPABASE_SERVICE_KEY, MLIT_API_KEY
 *
 * API: https://www.reinfolib.mlit.go.jp/ex-api/external/XIT001
 * 認証: Ocp-Apim-Subscription-Key ヘッダー
 */

const https = require('https');
const zlib  = require('zlib');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const MLIT_API_KEY = process.env.MLIT_API_KEY || '';
const CITY_CODE = '12103'; // 千葉市稲毛区

// 地図に載せている12の町 → 国交省の地名（完全一致）
// まとめるのは、同じ地域で住居表示の前後で名前が分かれた町（作草部と作草部町など）だけ。
// 別の地域の町は別の町として保存する（例: 長沼原町・高品町は「長沼町」に入れない）。
// 地図の「稲毛1〜3丁目」の形は国交省の「稲毛」（稲毛1丁目）にあたる。表示名の見直しは別途。
// 2026-12-20: 以前は隣の町を主要な町にまとめていたため、「長沼町」の数字にほかの町の取引が入っていた。
const TOWN_NORMALIZE = {
  '稲毛':     '稲毛',      // 稲毛1〜3丁目（以前は誤って「稲毛本町」と表示していた）
  '小仲台':   '小仲台',
  '小中台町': '小仲台',    // 住居表示前の町名
  '小中台':   '小仲台',
  '宮野木町': '宮野木町',
  '長沼町':   '長沼町',
  '作草部':   '作草部',
  '作草部町': '作草部',
  '千草台':   '千草台',
  '萩台町':   '萩台町',
  '萩台':     '萩台町',
  '穴川':     '穴川',
  '穴川町':   '穴川',
  '天台':     '天台',
  '天台町':   '天台',
  '轟町':     '轟町',
  '緑町':     '緑町',
  '柏台':     '柏台',
};

// 直近 N 四半期のリストを返す（古い順）
function getRecentQuarters(n) {
  const d = new Date();
  let year = d.getFullYear();
  let q = Math.ceil((d.getMonth() + 1) / 3);
  const list = [];
  for (let i = 0; i < n; i++) {
    list.unshift({ year, q });
    if (q === 1) { year--; q = 4; } else { q--; }
  }
  return list;
}

// reinfolib API から1四半期分のデータを取得
function fetchInageQuarter(year, quarter) {
  return new Promise((resolve, reject) => {
    if (!MLIT_API_KEY) {
      return reject(new Error('MLIT_API_KEY が設定されていません'));
    }
    const path = `/ex-api/external/XIT001?priceClassification=01&year=${year}&quarter=${quarter}&city=${CITY_CODE}`;
    const options = {
      hostname: 'www.reinfolib.mlit.go.jp',
      path,
      method: 'GET',
      headers: {
        'Ocp-Apim-Subscription-Key': MLIT_API_KEY,
        'Accept-Encoding': 'gzip',
      },
      timeout: 30000,
    };
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        // 404 はまだ公開されていない四半期（データなし）。それ以外の 200 以外は失敗として止める
        if (res.statusCode === 404) return resolve({ data: [] });
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        const buf = Buffer.concat(chunks);
        const decompress = (res.headers['content-encoding'] === 'gzip')
          ? cb => zlib.gunzip(buf, cb)
          : cb => cb(null, buf);
        decompress((err, data) => {
          if (err) return reject(err);
          try { resolve(JSON.parse(data.toString('utf8'))); }
          catch (e) { reject(new Error(`JSON parse error: ${e.message}`)); }
        });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

function supabaseRequest(path, method, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(SUPABASE_URL + path);
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method,
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates',
      },
      timeout: 15000,
    };
    if (payload) options.headers['Content-Length'] = Buffer.byteLength(payload);

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(data);
        else reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    if (payload) req.write(payload);
    req.end();
  });
}

// reinfolib API の Type 文字列 → property_type
function classifyType(typeStr) {
  if (!typeStr) return null;
  if (typeStr.includes('マンション') || typeStr.includes('区分')) return 'mansion';
  if (typeStr.includes('宅地(土地と建物)') || typeStr.includes('住宅')) return 'house';
  if (typeStr.includes('宅地(土地)') || typeStr.includes('土地')) return 'land';
  return null;
}

// 取引年 / 四半期を数値に変換（新 API は Period フィールド: "2024年第3四半期"）
function parseTradeTime(r) {
  const timeStr = r.Period || r.TimeOfTransaction || '';
  if (!timeStr) return { year: null, quarter: null };
  const m = timeStr.match(/(\d{4})年第(\d)四半期/);
  if (m) return { year: parseInt(m[1]), quarter: parseInt(m[2]) };
  return { year: null, quarter: null };
}

// 地名を整える。12の町の表記ゆれはまとめ、それ以外は国交省の地名のまま返す
function cleanDistrict(districtName) {
  return String(districtName || '').trim().replace(/[0-9０-９一二三四五六七八九十]+丁目$/, '');
}
function normalizeTown(districtName) {
  const d = cleanDistrict(districtName);
  if (!d) return null;
  return TOWN_NORMALIZE[d] || null;
}

async function fetchInageData(quarters) {
  const allRecords = [];

  for (const [qi, { year, q }] of quarters.entries()) {
    console.log(`  取得中: ${year}年第${q}四半期 ...`);
    try {
      const json = await fetchInageQuarter(year, q);
      if (json.data && json.data.length) {
        allRecords.push(...json.data);
        console.log(`    → ${json.data.length}件取得`);
      } else {
        // 直近3四半期より古いのに0件なら、未公開ではなく取得の異常とみなして止める
        if (qi < quarters.length - 3) throw new Error('過去の四半期なのに0件');
        console.log(`    → データなし (status: ${json.status})`);
      }
    } catch (e) {
      // 1四半期でも取れなければ、既存データを消す前に止める（欠けたデータで上書きしない）
      throw new Error(`${year}年Q${q} の取得に失敗: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 500));
  }

  return allRecords;
}

function transformRecords(rawData, fallbackYear, fallbackQuarter) {
  const rows = [];
  const unmapped = {}; // 正規化できなかった地名をカウント
  for (const r of rawData) {
    const propertyType = classifyType(r.Type);
    if (!propertyType) continue;

    const price = r.TradePrice ? Math.round(Number(r.TradePrice) / 10000) : null; // 万円
    const areaSqm = r.Area ? Number(r.Area) : null;
    const pricePerSqm = (price && areaSqm) ? Math.round(price * 10000 / areaSqm) / 10000 : null; // 万円/㎡

    if (!price || price < 100 || price > 100000) continue; // 明らかな異常値除外
    if (areaSqm && (areaSqm < 10 || areaSqm > 5000)) continue;

    const normalized = normalizeTown(r.DistrictName);
    const raw = cleanDistrict(r.DistrictName);
    if (!normalized && raw) {
      unmapped[raw] = (unmapped[raw] || 0) + 1; // 地図にない町（そのままの町名で保存）
    }
    const townName = normalized || raw || '稲毛区その他';
    const { year, quarter } = parseTradeTime(r);

    rows.push({
      town_name:     townName,
      property_type: propertyType,
      price:         price,
      area_sqm:      areaSqm,
      price_per_sqm: pricePerSqm,
      trade_year:    year || fallbackYear,
      trade_quarter: quarter || fallbackQuarter,
      source:        'mlit',
    });
  }
  // 未マッピング地名を表示（次回のTOWN_NORMALIZE改善に使う）
  if (Object.keys(unmapped).length > 0) {
    console.log('\nℹ 地図にない町（国交省の町名のまま保存）:');
    Object.entries(unmapped).sort((a,b) => b[1]-a[1]).forEach(([name, cnt]) => {
      console.log(`  ${cnt}件  "${name}"`);
    });
  }
  return rows;
}

async function deleteExistingQuarters(quarters) {
  // 稲毛区の既存データをすべて消してから入れ直す（他区と同じ方式）。
  // 四半期ごとに消すと、取得範囲より古い四半期が残り続けて期間がそろわないため（2026-12-12）。
  // supabaseRequest は 2xx 以外で reject するので、失敗したら INSERT の前に止まる。
  await supabaseRequest('/rest/v1/inage_properties?id=not.is.null', 'DELETE', null);
  console.log(`  削除: 稲毛区の既存データをクリア（${quarters.length}四半期分を入れ直す）`);
}

async function upsertToSupabase(rows, quarters) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.log('[SKIP] SUPABASE_URL/SUPABASE_SERVICE_KEY が未設定のためSupabase保存をスキップ');
    return;
  }
  // 取得0件のまま全件削除すると稲毛区のデータが消えるので、消す前に止める
  if (!rows.length) throw new Error('取得0件のため、既存データを残して終了します');
  // 既存の同期間データを削除してから INSERT（重複防止）
  console.log('\n既存データをクリア中...');
  await deleteExistingQuarters(quarters);

  // バッチ100件ずつ INSERT
  const batchSize = 100;
  let saved = 0;
  let failedBatches = 0;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    try {
      await supabaseRequest('/rest/v1/inage_properties', 'POST', batch);
      saved += batch.length;
      console.log(`  Supabase: ${saved}/${rows.length}件保存完了`);
    } catch (e) {
      failedBatches++;
      console.error(`  [ERROR] Supabase INSERT失敗: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 300));
  }
  // 保存に失敗したら必ず例外にする（main 側の catch が exit 1 にする）。
  // 以前はエラーを表示するだけで正常終了していた。
  if (failedBatches > 0) {
    throw new Error(`${failedBatches}バッチの INSERT に失敗（保存できたのは ${saved}/${rows.length}件）`);
  }
}

async function main() {
  const quarters = getRecentQuarters(12); // 直近12四半期。6区で期間をそろえる（D0-3, 2026-12-12。以前は5四半期）
  const fromLabel = `${quarters[0].year}Q${quarters[0].q}`;
  const toLabel   = `${quarters[quarters.length-1].year}Q${quarters[quarters.length-1].q}`;

  console.log('=== 稲毛区 不動産取引データ取得（不動産情報ライブラリ API）===');
  console.log(`取得期間: ${fromLabel} 〜 ${toLabel}（${quarters.length}四半期）`);
  console.log(`市区町村コード: ${CITY_CODE}（千葉市稲毛区）`);
  console.log(`API KEY: ${MLIT_API_KEY ? '設定済み' : '未設定（スキップ）'}\n`);

  const rawData = await fetchInageData(quarters);
  console.log(`\n合計取得: ${rawData.length}件`);

  const lastQ = quarters[quarters.length - 1];
  const rows = transformRecords(rawData, lastQ.year, lastQ.q);
  console.log(`変換後: ${rows.length}件（異常値除外後）`);

  // 町丁目別集計を表示
  const summary = {};
  rows.forEach(r => {
    if (!summary[r.town_name]) summary[r.town_name] = { mansion: 0, house: 0, land: 0 };
    summary[r.town_name][r.property_type]++;
  });
  console.log('\n町丁目別件数:');
  Object.entries(summary).sort((a, b) => {
    const aTotal = a[1].mansion + a[1].house + a[1].land;
    const bTotal = b[1].mansion + b[1].house + b[1].land;
    return bTotal - aTotal;
  }).forEach(([town, counts]) => {
    console.log(`  ${town}: マンション${counts.mansion} 戸建${counts.house} 土地${counts.land}`);
  });

  await upsertToSupabase(rows, quarters);
  console.log('\n完了');
}

if (require.main === module) {
main().catch(e => {
  console.error('エラー:', e.message);
  process.exit(1);
});
}
module.exports = { TOWN_NORMALIZE, normalizeTown, classifyType, transformRecords, fetchInageQuarter, getRecentQuarters };
