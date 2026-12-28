import json
import math
from pathlib import Path
from collections import defaultdict, deque

ROOT = Path(__file__).resolve().parent.parent
BUS_PATH = ROOT / "src" / "data" / "busHubs.json"
OUT_PATH = ROOT / "src" / "data" / "roadGraph.json"

with open(BUS_PATH, encoding="utf-8") as f:
    bus_hubs = json.load(f)

# 道路ネットワーク専用ノード（主要JCT・北海道道北/道東・中国四国地方都市）
EXTRA_ROAD_NODES = [
    {"id": "road-wakkanai", "name": "稚内市街（国道40号終点）", "prefecture": "北海道", "lat": 45.4157, "lng": 141.6731, "islandGroup": "hokkaido"},
    {"id": "road-kushiro", "name": "釧路市街（道東道終点）", "prefecture": "北海道", "lat": 42.9849, "lng": 144.3814, "islandGroup": "hokkaido"},
    {"id": "road-obihiro", "name": "帯広市街（音更帯広IC）", "prefecture": "北海道", "lat": 42.9239, "lng": 143.1961, "islandGroup": "hokkaido"},
    {"id": "road-abashiri", "name": "網走・北見エリア", "prefecture": "北海道", "lat": 44.0206, "lng": 144.2735, "islandGroup": "hokkaido"},
    {"id": "road-muroran", "name": "室蘭・苫小牧エリア", "prefecture": "北海道", "lat": 42.6369, "lng": 141.6054, "islandGroup": "hokkaido"},
    {"id": "road-sakaide-jct", "name": "坂出JCT（瀬戸中央道）", "prefecture": "香川県", "lat": 34.3036, "lng": 133.8548, "islandGroup": "shikoku"},
    {"id": "road-kawanoe-jct", "name": "川之江JCT（四国高速交点）", "prefecture": "愛媛県", "lat": 33.9975, "lng": 133.5881, "islandGroup": "shikoku"},
    {"id": "road-uwajima", "name": "宇和島市街（松山道終点）", "prefecture": "愛媛県", "lat": 33.2233, "lng": 132.5605, "islandGroup": "shikoku"},
    {"id": "road-shimanto", "name": "四万十・中村エリア", "prefecture": "高知県", "lat": 32.9914, "lng": 132.9336, "islandGroup": "shikoku"},
    {"id": "road-maibara-jct", "name": "米原JCT（名神・北陸道交点）", "prefecture": "滋賀県", "lat": 35.3142, "lng": 136.2903, "islandGroup": "honshu"},
    {"id": "road-tosu-jct", "name": "鳥栖JCT（九州高速交点）", "prefecture": "佐賀県", "lat": 33.3708, "lng": 130.5206, "islandGroup": "kyushu"},
    {"id": "road-shingu", "name": "新宮・熊野エリア", "prefecture": "和歌山県", "lat": 33.7336, "lng": 135.9933, "islandGroup": "honshu"},
    {"id": "road-shirahama", "name": "白浜・田辺エリア", "prefecture": "和歌山県", "lat": 33.6819, "lng": 135.3497, "islandGroup": "honshu"},
]

all_nodes = [h for h in bus_hubs if h.get("islandGroup") != "okinawa"] + EXTRA_ROAD_NODES
node_map = {n["id"]: n for n in all_nodes}

def haversine_km(a_id: str, b_id: str) -> float:
    a, b = node_map[a_id], node_map[b_id]
    R = 6371.0
    lat1, lon1, lat2, lon2 = map(math.radians, [a["lat"], a["lng"], b["lat"], b["lng"]])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

# (u, v): (km, minutes, base_toll_yen, bridge_toll_yen, bridge_holiday_toll_yen, road_name)
# bridge_toll_yen: ETC平日通常料金 / bridge_holiday_toll_yen: ETC休日料金（フェリーは割引対象外）
EXACT_ROADS = {
    ("bus-aomori", "bus-hakodate"): (115.0, 230, 0, 18500, 18500, "青函フェリー(車航送)"),
    ("bus-hakodate", "road-muroran"): (240.0, 195, 4800, 0, 0, "道央自動車道"),
    ("road-muroran", "bus-sapporo"): (68.0, 62, 1650, 0, 0, "道央自動車道"),
    ("bus-sapporo", "bus-asahikawa"): (135.0, 108, 3450, 0, 0, "道央自動車道"),
    ("bus-asahikawa", "road-wakkanai"): (253.0, 265, 1350, 0, 0, "道央道・国道40号(道北ルート)"),
    ("road-muroran", "road-obihiro"): (175.0, 145, 3800, 0, 0, "道東自動車道"),
    ("road-obihiro", "road-kushiro"): (122.0, 115, 1400, 0, 0, "道東自動車道・国道38号"),
    ("bus-asahikawa", "road-abashiri"): (225.0, 215, 1100, 0, 0, "旭川紋別道・国道39号"),
    ("road-kushiro", "road-abashiri"): (138.0, 145, 0, 0, 0, "国道243号・391号"),

    # 本州-四国連絡（JB本四高速の実際のETC平日・休日料金を反映）
    ("bus-okayama", "road-sakaide-jct"): (52.0, 48, 850, 2310, 1990, "瀬戸中央道(瀬戸大橋)"),
    ("road-sakaide-jct", "bus-takamatsu"): (24.0, 25, 650, 0, 0, "高松自動車道"),
    ("road-sakaide-jct", "road-kawanoe-jct"): (58.0, 45, 1650, 0, 0, "高松自動車道"),
    ("road-kawanoe-jct", "bus-kochi"): (69.0, 56, 2050, 0, 0, "高知自動車道"),
    ("road-kawanoe-jct", "bus-matsuyama"): (92.0, 74, 2450, 0, 0, "松山自動車道"),
    ("road-kawanoe-jct", "bus-tokushima"): (96.0, 78, 2550, 0, 0, "徳島自動車道"),
    ("bus-fukuyama", "bus-matsuyama"): (136.0, 122, 1200, 2950, 2310, "しまなみ海道・今治小松道"),
    ("bus-kobe", "bus-tokushima"): (112.0, 95, 1100, 3110, 2570, "神戸淡路鳴門道(明石海峡・大鳴門橋)"),
    ("bus-matsuyama", "road-uwajima"): (84.0, 76, 1100, 0, 0, "松山自動車道"),
    ("bus-kochi", "road-shimanto"): (118.0, 115, 950, 0, 0, "高知道・国道56号"),

    # 山陽・中国・関門
    ("bus-saijo", "bus-fukuyama"): (68.0, 56, 1750, 0, 0, "山陽自動車道"),
    ("bus-fukuyama", "bus-okayama"): (62.0, 52, 1620, 0, 0, "山陽自動車道"),
    ("bus-yamaguchi", "bus-kokura"): (78.0, 62, 1650, 440, 350, "中国道・関門橋"),

    # 首都圏・東海・関西JCT
    ("bus-tokyo", "bus-shinjuku"): (9.0, 22, 300, 0, 0, "首都高速"),
    ("bus-tokyo", "bus-yokohama"): (34.0, 38, 1100, 0, 0, "首都高・第三京浜"),
    ("bus-shinjuku", "bus-yokohama"): (35.0, 40, 1100, 0, 0, "首都高・保土ヶ谷BP"),
    ("bus-tokyo", "bus-omiya"): (32.0, 42, 950, 0, 0, "首都高・東北道"),
    ("bus-tokyo", "bus-chiba"): (42.0, 46, 1300, 0, 0, "京葉道路・東関東道"),
    ("bus-tokyo", "bus-nagoya"): (350.0, 260, 8200, 0, 0, "東名・新東名高速"),
    ("bus-nagoya", "road-maibara-jct"): (82.0, 68, 2250, 0, 0, "名神高速"),
    ("road-maibara-jct", "bus-fukui"): (98.0, 78, 2650, 0, 0, "北陸自動車道"),
    ("road-maibara-jct", "bus-otsu"): (62.0, 52, 1750, 0, 0, "名神高速"),
    ("bus-osaka", "bus-kobe"): (35.0, 36, 1100, 0, 0, "阪神高速"),
    ("bus-osaka", "bus-kyoto"): (48.0, 46, 1450, 0, 0, "名神高速"),
}

HIGHWAYS = [
    ("道央道・道北ルート", ["bus-hakodate", "road-muroran", "bus-sapporo", "bus-asahikawa", "road-wakkanai"]),
    ("道東道", ["road-muroran", "road-obihiro", "road-kushiro", "road-abashiri", "bus-asahikawa"]),
    ("青函ルート", ["bus-aomori", "bus-hakodate"]),
    ("東北道", ["bus-aomori", "bus-morioka", "bus-sendai", "bus-fukushima", "bus-koriyama", "bus-utsunomiya", "bus-omiya", "bus-tokyo"]),
    ("秋田・東北横断", ["bus-akita", "bus-morioka"]),
    ("山形道", ["bus-yamagata", "bus-sendai"]),
    ("東北中央・磐越", ["bus-akita", "bus-yamagata", "bus-fukushima"]),
    ("磐越道", ["bus-koriyama", "bus-niigata"]),
    ("常磐道", ["bus-sendai", "bus-mito", "bus-tokyo"]),
    ("関越道", ["bus-niigata", "bus-takasaki", "bus-omiya", "bus-shinjuku"]),
    ("北陸道", ["bus-niigata", "bus-toyama", "bus-kanazawa", "bus-fukui", "road-maibara-jct"]),
    ("上信越道", ["bus-takasaki", "bus-nagano", "bus-toyama"]),
    ("長野・中央道", ["bus-nagano", "bus-matsumoto", "bus-kofu", "bus-shinjuku"]),
    ("中央道(西)", ["bus-matsumoto", "bus-nagoya"]),
    ("東海北陸道", ["bus-toyama", "bus-gifu", "bus-nagoya"]),
    ("東名・新東名", ["bus-shinjuku", "bus-yokohama", "bus-shizuoka", "bus-hamamatsu", "bus-nagoya"]),
    ("首都圏環状", ["bus-yokohama", "bus-tokyo", "bus-chiba", "bus-mito", "bus-utsunomiya", "bus-takasaki"]),
    ("名神・新名神", ["bus-nagoya", "bus-gifu", "road-maibara-jct", "bus-otsu", "bus-kyoto", "bus-osaka", "bus-kobe"]),
    ("伊勢道・名阪", ["bus-nagoya", "bus-tsu", "bus-nara", "bus-osaka"]),
    ("京奈和・阪和・紀勢", ["bus-kyoto", "bus-nara", "bus-wakayama", "road-shirahama", "road-shingu", "bus-tsu"]),
    ("阪和連絡", ["bus-osaka", "bus-wakayama"]),
    ("山陽道", ["bus-kobe", "bus-himeji", "bus-okayama", "bus-fukuyama", "bus-saijo", "bus-hiroshima", "bus-iwakuni", "bus-yamaguchi", "bus-kokura"]),
    ("中国・鳥取・松江道", ["bus-himeji", "bus-tottori", "bus-yonago", "bus-matsue", "bus-hiroshima"]),
    ("岡山・米子道", ["bus-okayama", "bus-yonago"]),
    ("本四連絡(瀬戸大橋)", ["bus-okayama", "road-sakaide-jct", "road-kawanoe-jct"]),
    ("高松連絡", ["road-sakaide-jct", "bus-takamatsu", "bus-tokushima"]),
    ("本四連絡(しまなみ)", ["bus-fukuyama", "bus-matsuyama"]),
    ("本四連絡(明石・鳴門)", ["bus-kobe", "bus-tokushima"]),
    ("四国高速網", ["bus-tokushima", "road-kawanoe-jct", "bus-kochi", "road-shimanto", "road-uwajima", "bus-matsuyama", "road-kawanoe-jct"]),
    ("九州道", ["bus-kokura", "bus-fukuoka", "road-tosu-jct", "bus-kumamoto", "bus-kagoshima"]),
    ("長崎道", ["road-tosu-jct", "bus-saga", "bus-nagasaki"]),
    ("大分・東九州道", ["bus-kokura", "bus-oita", "bus-miyazaki", "bus-kagoshima"]),
    ("九州横断(鳥栖-大分)", ["road-tosu-jct", "bus-oita"]),
    ("九州横断(熊本-宮崎)", ["bus-kumamoto", "bus-miyazaki"]),
]

edges_dict = {}
for road_name, seq in HIGHWAYS:
    for u, v in zip(seq, seq[1:]):
        if u not in node_map or v not in node_map:
            raise ValueError(f"Unknown hub in {road_name}: {u} -> {v}")
        exact = EXACT_ROADS.get((u, v)) or EXACT_ROADS.get((v, u))
        if exact:
            km, mins, base_toll, bridge_toll, bridge_holiday_toll, rname = exact
        else:
            d = haversine_km(u, v)
            km = round(max(5.0, d * 1.24), 1)
            mins = max(10, round((km / 74.0) * 60 + 5))
            base_toll = round((150 + km * 23.5) / 10) * 10
            bridge_toll = 0
            bridge_holiday_toll = 0
            rname = road_name
        key = tuple(sorted([u, v]))
        if key not in edges_dict or km < edges_dict[key]["km"]:
            edges_dict[key] = {
                "u": u,
                "v": v,
                "km": km,
                "minutes": mins,
                "tollYen": base_toll,
                "bridgeTollYen": bridge_toll,
                "bridgeHolidayTollYen": bridge_holiday_toll,
                "road": rname,
            }

edges = list(edges_dict.values())

adj = defaultdict(list)
for e in edges:
    adj[e["u"]].append(e["v"])
    adj[e["v"]].append(e["u"])

visited = set()
start = next(iter(node_map))
q = deque([start])
visited.add(start)
while q:
    cur = q.popleft()
    for nxt in adj[cur]:
        if nxt not in visited:
            visited.add(nxt)
            q.append(nxt)

missing = [nid for nid in node_map if nid not in visited]
print(f"道路ノード数: {len(node_map)}, 連結ノード数: {len(visited)}, エッジ数: {len(edges)}")
if missing:
    raise RuntimeError(f"孤立道路ノード: {missing}")

output_payload = {
    "nodes": [
        {
            "id": n["id"],
            "name": n["name"],
            "prefecture": n["prefecture"],
            "lat": n["lat"],
            "lng": n["lng"],
            "islandGroup": n.get("islandGroup", "honshu"),
        }
        for n in all_nodes
    ],
    "edges": edges,
}

with open(OUT_PATH, "w", encoding="utf-8") as f:
    json.dump(output_payload, f, ensure_ascii=False, indent=2)
print(f"出力完了: {OUT_PATH}")
