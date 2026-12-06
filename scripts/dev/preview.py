#!/usr/bin/env python3
"""
スマホ幅のスクリーンショットで、main に出す前の見た目を確認する（開発用）

GitHub Pages は main しか公開しないため、dev や作業ブランチの見た目は本番前に見られない。
このスクリプトは手元（Claude のクラウド作業環境を含む）でリポジトリを配信し、
スマホ幅（390px）で各ページを撮影して PNG に保存する。撮った画像はチャットでスマホに送る。

  python3 scripts/dev/preview.py inage/map.html inage/qa.html
  python3 scripts/dev/preview.py --width 1280 index.html      # PC 幅
  python3 scripts/dev/preview.py --full inage/sell.html       # ページ全体

※ GitHub Actions からは実行しない開発専用ツール。scripts/ の「標準ライブラリのみ」の
  ルールの例外で、Playwright（Python）と Chrome/Chromium が必要。

ネットワーク制限のある環境では CDN に届かないため、Leaflet・Chart.js・supabase-js は
npm から取得したローカルコピーで代替する（npm レジストリは通常許可されている）。
Supabase のデータ・地図タイル・Web フォント・解析タグは読み込めないことがあり、
その場合は「データなし」の見た目になる（レイアウトや文言の確認が目的）。
"""
import argparse
import asyncio
import functools
import http.server
import os
import re
import shutil
import subprocess
import tarfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(os.environ.get('PREVIEW_CACHE', Path.home() / '.cache' / 'terra-preview'))
OUT = Path(os.environ.get('PREVIEW_OUT', ROOT / '.preview'))

# CDN の URL 先頭 → (npm パッケージ, パッケージ内のディレクトリ)
CDN = [
    ('https://unpkg.com/leaflet@1.9.4/', 'leaflet@1.9.4', ''),
    ('https://cdn.jsdelivr.net/npm/chart.js@4.4.0/', 'chart.js@4.4.0', ''),
    ('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.106.2', '@supabase/supabase-js@2.106.2', 'dist/umd/supabase.js'),
]
# 届かない／不要な通信は即座に打ち切る（待ち時間の短縮）
BLOCK = re.compile(r'googletagmanager|google-analytics|fonts\.(googleapis|gstatic)|tile|cyberjapandata|supabase\.co')


def npm_pkg(spec):
    """npm パッケージを取得して展開し、package ディレクトリを返す（キャッシュあり）"""
    dest = CACHE / spec.replace('/', '_')
    if (dest / 'package').exists():
        return dest / 'package'
    dest.mkdir(parents=True, exist_ok=True)
    tgz = subprocess.run(['npm', 'pack', spec, '--silent'], cwd=dest,
                         capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
    with tarfile.open(dest / tgz) as t:
        t.extractall(dest, filter='data')
    return dest / 'package'


def find_chrome():
    for c in ('google-chrome', 'chromium', 'chromium-browser'):
        if shutil.which(c):
            return shutil.which(c)
    return None  # Playwright 同梱のブラウザを使う


class _Handler(http.server.SimpleHTTPRequestHandler):
    """本番と同じく /real-estate/ 配下で配信する（/real-estate/sw.js などの絶対パス対策）"""
    def translate_path(self, path):
        if path.startswith('/real-estate/'):
            path = path[len('/real-estate'):]
        return super().translate_path(path)

    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(_Handler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


async def shoot(pages, width, full, at=None):
    from playwright.async_api import async_playwright
    srv = serve()
    base = f'http://127.0.0.1:{srv.server_address[1]}/real-estate/'
    OUT.mkdir(exist_ok=True)

    async def route(r):
        url = r.request.url
        if url.startswith(base) and url.split('?')[0].endswith(('.html', '/')):
            # プレビュー用: CDN をローカルコピーに差し替えるため SRI 属性を外す（本番の HTML は変更しない）
            resp = await r.fetch()
            body = re.sub(r'\s+integrity="[^"]*"', '', await resp.text())
            return await r.fulfill(response=resp, body=body)
        for prefix, spec, fixed in CDN:
            if url.startswith(prefix):
                pkg = npm_pkg(spec)
                rel = fixed or url[len(prefix):].split('?')[0]
                f = pkg / rel
                if f.is_file():
                    ctype = 'text/css' if f.suffix == '.css' else 'image/png' if f.suffix == '.png' else 'application/javascript'
                    return await r.fulfill(path=str(f), content_type=ctype)
                return await r.abort()
        if BLOCK.search(url):
            return await r.abort()
        return await r.continue_()

    results = []
    async with async_playwright() as p:
        kw = {'args': ['--no-sandbox']}
        if find_chrome():
            kw['executable_path'] = find_chrome()
        browser = await p.chromium.launch(**kw)
        mobile = width < 600
        ctx = await browser.new_context(viewport={'width': width, 'height': 844 if mobile else 900},
                                        device_scale_factor=2 if mobile else 1,
                                        is_mobile=mobile, has_touch=mobile, locale='ja-JP')
        await ctx.route('**/*', route)
        for path in pages:
            page = await ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto(base + path, wait_until='load', timeout=45000)
            await page.wait_for_timeout(2500)
            if at and not full:
                el = page.locator(at).first
                if await el.count():
                    await el.evaluate("e => e.scrollIntoView({block: 'center'})")
                    await page.wait_for_timeout(300)
            name = re.sub(r'[^A-Za-z0-9_-]+', '_', path.replace('.html', '')).strip('_') or 'index'
            out = OUT / f'{name}_{width}.png'
            await page.screenshot(path=str(out), full_page=full)
            results.append((out, errors))
            await page.close()
        await browser.close()
    srv.shutdown()
    return results


def main():
    ap = argparse.ArgumentParser(description='スマホ幅スクリーンショット（開発用）')
    ap.add_argument('pages', nargs='+', help='リポジトリのルートからのパス（例: inage/map.html）')
    ap.add_argument('--width', type=int, default=390)
    ap.add_argument('--full', action='store_true', help='ページ全体を撮る')
    ap.add_argument('--at', help='この CSS セレクタの要素が画面中央に来るようスクロールして撮る（例: .cta-block）')
    a = ap.parse_args()
    for out, errors in asyncio.run(shoot(a.pages, a.width, a.full, a.at)):
        print(out)
        for e in errors[:3]:
            print('  JSエラー:', e[:200])


if __name__ == '__main__':
    main()
