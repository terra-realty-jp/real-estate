#!/usr/bin/env python3
"""
本番の毎朝点検（C-3）。公開中の主なページを実際のブラウザで開き、
  - ページが 200 で返るか
  - 読み込み時に JavaScript のエラーが出ないか
  - 地図ページで地図（.leaflet-container）が描かれるか
を確かめる。問題があれば一覧を出して終了コード 1。

  python3 scripts/dev/check-live.py                       # 本番
  BASE_URL=http://127.0.0.1:8000/ python3 scripts/dev/check-live.py   # 手元

結果は check-live-result.md にも書く（GitHub Actions が Issue に貼る）。
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

BASE = os.environ.get('BASE_URL', 'https://terra-realty-jp.github.io/real-estate/')
WARDS = ['inage', 'chuo', 'hanami', 'wakaba', 'midori', 'mihama']
PAGES = ['index.html', 'tools/index.html', 'privacy.html']
PAGES += [f'tools/{n}' for n in ['1-ai-satei.html', '2-akiya-hunter.html', '3-owner-direct.html',
                                 '4-kanri-saas.html', '5-toushi-bunseki.html', '6-sozoku-zei.html']]
for w in WARDS:
    PAGES += [f'{w}/index.html', f'{w}/map.html', f'{w}/qa.html']
PAGES += ['inage/akiya-guide.html', 'midori/area-heta.html', 'hanami/area-kotehashi.html']
if os.environ.get('PAGES'):  # 点検するページを指定する（PR の描画点検・検出テスト用）
    PAGES = [p for p in os.environ['PAGES'].split(',') if p]

# 外部サービス側の一時的な失敗は、サイトの壊れではないので数えない
IGNORE = ['googletagmanager', 'gtag', 'Failed to fetch', 'NetworkError', 'Load failed', 'supabase']


async def check(browser, path):
    page = await browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e).split('\n')[0]))
    logs = []
    page.on('console', lambda m: logs.append(m.text[:160]) if ('Supabase' in m.text or 'supabase' in m.text or 'integrity' in m.text) else None)
    page.on('requestfailed', lambda r: logs.append('requestfailed ' + r.url[:100]) if 'supabase' in r.url else None)
    problems = []
    try:
        resp = await page.goto(BASE + path, wait_until='load', timeout=45000)
        if not resp or resp.status != 200:
            problems.append(f'HTTP {resp.status if resp else "応答なし"}')
        await page.wait_for_timeout(2500)
        if path.endswith('/map.html'):
            if await page.locator('.leaflet-container').count() == 0:
                problems.append('地図が描かれていない')
            # 価格表は国交省データを読み込んでから描く（手書きの予備の値は持たない。2026-12-20）ので、最大15秒待つ
            try:
                await page.wait_for_selector('#priceTableBody tr', timeout=15000)
            except Exception:  # noqa: BLE001
                problems.append('地図の価格表が空（データを読み込めていない）' + (' / ' + ' | '.join(logs[:3]) if logs else ''))
    except Exception as e:  # noqa: BLE001
        problems.append(f'開けない: {str(e).splitlines()[0][:150]}')
    # CDN の integrity（SRI）の不一致は、ライブラリが読み込まれず機能が黙って止まる（2026-12-20 に supabase-js で発生）
    for l in logs:
        if 'integrity' in l:
            problems.append('外部ライブラリの integrity 不一致: ' + l[:150])
            break
    for e in errors:
        if not any(k in e for k in IGNORE):
            problems.append(f'JSエラー: {e[:200]}')
    await page.close()
    return path, problems


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        results = []
        for path in PAGES:
            results.append(await check(browser, path))
        await browser.close()
    bad = [(p, pr) for p, pr in results if pr]
    lines = [f'点検 {len(results)} ページ / 問題あり {len(bad)} ページ（{BASE}）', '']
    for p, pr in bad:
        lines.append(f'- **{p}**')
        lines += [f'  - {x}' for x in pr]
    text = '\n'.join(lines)
    print(text)
    with open('check-live-result.md', 'w', encoding='utf-8') as f:
        f.write(text + '\n')
    sys.exit(1 if bad else 0)


asyncio.run(main())
