/**
 * エリアページの「取引価格（国土交通省データ）」の表を、データベースから毎回計算して表示する。
 * 手で書いた数字は使わない（2026-12-20 の決定: docs/decisions.md「根拠のない数字を載せない」）。
 *
 * 使い方: <div id="area-live" data-ward="中央区" data-towns="富士見,富士見町"></div>
 *   data-towns は国交省の町名の候補。データにある町だけを、町名ごとに表示する（別の町をまとめない）。
 * 依存: supabase-js（CDN）と ../supabase-client.js（getSupabaseClient）
 */
(function () {
  var el = document.getElementById('area-live');
  if (!el) return;
  var ward = el.getAttribute('data-ward') || '';
  var towns = (el.getAttribute('data-towns') || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
  var TYPES = [['house', '一戸建て', '総額÷土地面積'], ['mansion', 'マンション', '総額÷専有面積'], ['land', '土地', '総額÷土地面積']];
  var MIN_COUNT = 3; // 3件未満の中央値は出さない（数件で大きく動くため）

  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }
  function msg(html) { el.innerHTML = '<p class="area-live-msg">' + html + '</p>'; }

  var client = typeof getSupabaseClient === 'function' ? getSupabaseClient() : null;
  if (!client || !towns.length) { msg('データを読み込めませんでした。時間をおいて開き直すか、<a href="map.html">相場マップ</a>をご覧ください。'); return; }

  var table = ward === '稲毛区' ? 'inage_properties' : 'ward_properties';
  var q = client.from(table).select('town_name,property_type,price_per_sqm,trade_year,trade_quarter').in('town_name', towns).order('trade_year', { ascending: false }).order('trade_quarter', { ascending: false }).limit(1000);
  if (table === 'ward_properties') q = q.eq('ward', ward);
  q.then(function (res) {
    if (res.error) { msg('データを読み込めませんでした。時間をおいて開き直してください。'); return; }
    var rows = res.data || [];
    var capped = rows.length >= 1000; // 上限に達したら、古い期間が欠けていることを注記する
    if (!rows.length) {
      msg('国土交通省の取引データに、「' + esc(towns[0]) + '」の名前の町の取引は見つかりませんでした（駅名や地域の呼び名で、町名と違う場合があります）。近くの町の取引は<a href="map.html">相場マップ</a>で確認できます。');
      return;
    }
    var by = {}, minQ = 1e9, maxQ = 0;
    rows.forEach(function (r) {
      var qn = r.trade_year * 10 + r.trade_quarter;
      if (qn < minQ) minQ = qn; if (qn > maxQ) maxQ = qn;
      if (!r.price_per_sqm) return;
      var k = r.town_name + '::' + r.property_type;
      (by[k] = by[k] || []).push(Number(r.price_per_sqm));
    });
    var found = towns.filter(function (t) { return rows.some(function (r) { return r.town_name === t; }); });
    var html = '<div class="area-live-period">期間: ' + Math.floor(minQ / 10) + '年第' + (minQ % 10) + '四半期〜' + Math.floor(maxQ / 10) + '年第' + (maxQ % 10) + '四半期（国土交通省 不動産取引価格情報）</div>';
    found.forEach(function (t) {
      html += '<table class="info-table area-live-table"><tr><th colspan="3">' + esc(t) + '</th></tr><tr><th>種別</th><th>取引件数</th><th>㎡単価の中央値</th></tr>';
      TYPES.forEach(function (ty) {
        var v = by[t + '::' + ty[0]] || [];
        var cell = v.length >= MIN_COUNT
          ? (median(v)).toFixed(1) + '万円/㎡<br><span style="font-size:10px;color:#6b6058">' + ty[2] + '</span>'
          : (v.length ? '件数が少ないため表示しません' : '—');
        html += '<tr><td>' + ty[1] + '</td><td>' + v.length + '件</td><td>' + cell + '</td></tr>';
      });
      html += '</table>';
    });
    html += '<p class="area-live-note">国土交通省が購入者へのアンケートをもとに公表している取引価格を、当サイトが町ごとに集計した値です。町名は国土交通省のデータの町名（丁目は除く）で、別の町の取引は含めていません。中央値は、その種別の取引が3件以上あるときだけ表示します（相場マップは、直近2四半期に2件以上あるときの値です）。' + (capped ? '件数が多いため、新しい取引から1,000件までで集計しています。' : '') + '実際の価格は、広さ・築年数・道路との接し方・建物の状態などで大きく変わります。</p>';
    el.innerHTML = html;
  }, function () { msg('データを読み込めませんでした。時間をおいて開き直してください。'); });
})();
