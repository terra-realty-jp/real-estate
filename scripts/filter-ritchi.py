#!/usr/bin/env python3
"""
国土数値情報 A50（立地適正化計画）GeoJSONから稲毛区エリアを抽出するスクリプト。
A50のzipにはGeoJSONが同梱されているのでGML変換不要。

使用: python3 scripts/filter-ritchi.py <input.geojson> <output.geojson> [bbox]
  bbox: "north,south,east,west"（省略時は稲毛区）
"""
import json
import sys

SRC  = sys.argv[1] if len(sys.argv) > 1 else '/tmp/a50_src.geojson'
DEST = sys.argv[2] if len(sys.argv) > 2 else 'data/ritchi-inage.geojson'
BBOX_ARG = sys.argv[3] if len(sys.argv) > 3 else None

if BBOX_ARG:
    NORTH, SOUTH, EAST, WEST = [float(v) for v in BBOX_ARG.split(',')]
else:
    NORTH, SOUTH = 35.710, 35.570
    EAST,  WEST  = 140.185, 140.030

ZONE_COLORS = {
    '居住誘導区域':     '#6fa8dc',
    '都市機能誘導区域': '#f6b26b',
}
# A50_006: 1=立地適正化計画区域（千葉市はほぼ市全域）、2=居住誘導区域、3=都市機能誘導区域
# 1 は市全域を覆うため地図に出さない。3 は 2 の中にあるので先に並べる（地点判定で優先させるため）

def any_point_in_box(coords):
    # 重心ではなく「頂点が1つでも枠内」で判定する（大きな区域が重心の位置で落ちるのを防ぐ）
    try:
        flat = []
        def flatten(c):
            if isinstance(c[0], list):
                for x in c:
                    flatten(x)
            else:
                flat.append(c)
        flatten(coords)
        if not flat:
            return False
        return any(SOUTH <= p[1] <= NORTH and WEST <= p[0] <= EAST for p in flat)
    except Exception:
        return False

with open(SRC, encoding='utf-8') as f:
    data = json.load(f)

features = [feat for feat in data.get('features', [])
            if str(feat.get('properties', {}).get('A50_006')) != '1'
            and any_point_in_box(feat.get('geometry', {}).get('coordinates', []))]
features.sort(key=lambda f: str(f.get('properties', {}).get('A50_006')) != '3')

result = {
    'type': 'FeatureCollection',
    'features': features,
    'zone_colors': ZONE_COLORS,
}

with open(DEST, 'w', encoding='utf-8') as f:
    json.dump(result, f, ensure_ascii=False, separators=(',', ':'))

print(f'稲毛区フィーチャー数: {len(features)}')
if features:
    props = features[0].get('properties', {})
    print('サンプルproperties:', list(props.keys())[:8])
    print('サンプル値:', {k: v for k, v in list(props.items())[:4]})
