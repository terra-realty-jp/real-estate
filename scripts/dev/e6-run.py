#!/usr/bin/env python3
"""
E6改 検出テスト（strategy experiments.md#E6改）。本番には出さない。
わざと壊した変更を12通り、1つずつ作業ツリーに当て、
  C-1: node scripts/dev/check.js --all ／ node scripts/dev/check-site.js
  C-2/C-3: scripts/dev/check-live.py（BASE_URL の手元配信で、関係するページだけ）
のどれかが失敗すれば「捕まえた」と数える。各ケースのあとで git checkout で元に戻す。
最初に、壊していない状態で誤って失敗しないか（誤検出）も確かめる。
実行: GitHub Actions（e6-test.yml）。手元では CDN に届かないため、描画の点検は正しく測れない。
"""
import os, re, subprocess, sys

BASE = os.environ.get('BASE_URL', 'http://127.0.0.1:8000/real-estate/')

def sub(path, old, new, regex=False, count=1):
    s = open(path, encoding='utf-8').read()
    s2 = re.sub(old, new, s, count=count, flags=re.S) if regex else s.replace(old, new, count)
    if s2 == s: raise RuntimeError(f'壊せなかった: {path} {old[:40]}')
    open(path, 'w', encoding='utf-8').write(s2)

def case1():
    """地図のスクリプトを削る（11/29 の再現）"""
    sub('inage/map.html', r'const TOWN_DATA = \[.*?\n\];', '', regex=True)
    return ['inage/map.html']
def case2():
    """関数名を変える"""
    sub('inage/map.html', 'function toggleRitchi()', 'function toggleRitchi2()')
    return ['inage/map.html']
def case3():
    """Leaflet の読み込みを削る"""
    sub('inage/map.html', r'<script[^>]*leaflet[^>]*></script>', '', regex=True)
    return ['inage/map.html']
def case4():
    """自前の JS のファイル名を誤る"""
    sub('inage/index.html', 'supabase-client.js', 'supabase-clinet.js')
    return ['inage/index.html']
def case5():
    """「成約価格」を入れる"""
    sub('inage/map.html', '国土交通省が購入者へのアンケート調査をもとに公表している', '国土交通省の成約価格をもとに公表している')
    return ['inage/map.html']
def case6():
    """「無料相談」を入れる"""
    sub('inage/baikyaku-guide.html', '</h1>', '</h1><p><a href="#">無料相談はこちら</a></p>')
    return ['inage/baikyaku-guide.html']
def case7():
    """幕張本郷を美浜区の地図に置く"""
    sub('mihama/map.html', "name: '新港'", "name: '幕張本郷'")
    return ['mihama/map.html']
def case8():
    """中央区の地図に磯辺を入れる"""
    sub('chuo/map.html', "name: '大森'", "name: '磯辺'")
    return ['chuo/map.html']
def case9():
    """価格表を空にする"""
    sub('inage/map.html', "tbody.innerHTML = sorted.map(", "tbody.innerHTML = [].map(")
    return ['inage/map.html']
def case10():
    """データの読み込み先の表名を誤る"""
    sub('supabase-client.js', ".from('inage_properties')", ".from('inage_property')")
    return ['inage/map.html']
def case11():
    """reviewer 案1: 用途地域データの fetch のパスを誤る"""
    sub('inage/map.html', "fetch('../data/yoto-inage.geojson')", "fetch('../data/yoto-inage.geojosn')")
    return ['inage/map.html']
def case12():
    """reviewer 案2: TOWN_DATA の緯度と経度を入れ替える"""
    sub('inage/map.html', r"lat: (35\.\d+), lng: (140\.\d+),", r"lat: \2, lng: \1,", regex=True)
    return ['inage/map.html']

CASES = [case1, case2, case3, case4, case5, case6, case7, case8, case9, case10, case11, case12]

def run(cmd, env=None):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True, env={**os.environ, **(env or {})})
    return r.returncode, (r.stdout + r.stderr)[-600:]

def checks(pages):
    out = {}
    out['check.js'] = run('node scripts/dev/check.js --all')
    out['check-site'] = run('node scripts/dev/check-site.js')
    out['描画'] = run('python scripts/dev/check-live.py', {'BASE_URL': BASE, 'PAGES': ','.join(pages)})
    return out

def main():
    lines = ['# E6改 検出テストの結果', '', '| # | 壊し方 | check.js | check-site | 描画 | 捕まえたか |', '|---|---|---|---|---|---|']
    clean = checks(['inage/map.html', 'mihama/map.html', 'chuo/map.html', 'inage/index.html', 'inage/baikyaku-guide.html'])
    fp = [k for k, (rc, _) in clean.items() if rc != 0]
    caught = 0
    for i, c in enumerate(CASES, 1):
        try:
            pages = c()
            res = checks(pages)
            hit = any(rc != 0 for rc, _ in res.values())
            caught += hit
            mark = lambda k: '✗失敗' if res[k][0] != 0 else '通過'
            lines.append(f'| {i} | {c.__doc__ or c.__name__} | {mark("check.js")} | {mark("check-site")} | {mark("描画")} | {"**捕まえた**" if hit else "見逃し"} |')
        except Exception as e:
            lines.append(f'| {i} | {c.__name__} | 壊せなかった: {e} | | | 判定不能 |')
        finally:
            subprocess.run('git checkout -- .', shell=True)
    lines += ['', f'捕まえた数: **{caught}/12**　／　壊していない状態での誤検出: **{len(fp)}**' + (f'（{", ".join(fp)}）' if fp else ''),
              '', '合格ライン: 12/12 かつ誤検出0。11/12 は漏れを直して1回だけやり直し。10/12 以下は撤退（複数ページを一度に変えない）']
    if fp:
        lines += ['', '## 誤検出の詳細'] + [f'### {k}\n```\n{clean[k][1]}\n```' for k in fp]
    text = '\n'.join(lines)
    print(text)
    open('e6-result.md', 'w').write(text + '\n')
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(text + '\n')

main()
