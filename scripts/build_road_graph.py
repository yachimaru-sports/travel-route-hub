import json
import math
from pathlib import Path
from collections import defaultdict, deque

ROOT = Path(r"d:\AI-System\Travel")
BUS_PATH = ROOT / "src" / "data" / "busHubs.json"
OUT_PATH = ROOT / "src" / "data" / "roadGraph.json"

with open(BUS_PATH, encoding="utf-8") as f:
    hubs = json.load(f)

hub_map = {h["id"]: h for h in hubs if h.get("islandGroup") != "okinawa"}

def haversine_km(a_id: str, b_id: str) -> float:
    a, b = hub_map[a_id], hub_map[b_id]
    R = 6371.0
    lat1, lon1, lat2, lon2 = map(math.radians, [a["lat"], a["lng"], b["lat"], b["lng"]])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

# (u, v, km, minutes, toll_yen, road_name) ※km=0ならhaversine*1.25で自動算出、toll_yen加算可能
EXACT_ROADS = {
    ("bus-aomori", "bus-hakodate"): (115.0, 230, 18000, "青函フェリー(車航送)"),
    ("bus-okayama", "bus-takamatsu"): (73.0, 68, 3200, "瀬戸中央道(瀬戸大橋)"),
    ("bus-fukuyama", "bus-matsuyama"): (138.0, 125, 4500, "しまなみ海道・今治小松道"),
    ("bus-kobe", "bus-tokushima"): (112.0, 95, 4200, "神戸淡路鳴門道(明石海峡・大鳴門橋)"),
    ("bus-yamaguchi", "bus-kokura"): (78.0, 62, 2200, "中国道・関門橋"),
    ("bus-saijo", "bus-fukuyama"): (68.0, 56, 1750, "山陽自動車道"),
    ("bus-fukuyama", "bus-okayama"): (62.0, 52, 1620, "山陽自動車道"),
    ("bus-takamatsu", "bus-kochi"): (128.0, 102, 3450, "高松道・高知道"),
    ("bus-takamatsu", "bus-matsuyama"): (158.0, 125, 3900, "高松道・松山道"),
    ("bus-takamatsu", "bus-tokushima"): (72.0, 62, 1850, "高松道・徳島道"),
    ("bus-tokushima", "bus-kochi"): (148.0, 122, 3600, "徳島道・高知道"),
    ("bus-matsuyama", "bus-kochi"): (126.0, 110, 2800, "松山道・高知道"),
    ("bus-tokyo", "bus-shinjuku"): (9.0, 22, 300, "首都高速"),
    ("bus-tokyo", "bus-yokohama"): (34.0, 38, 1100, "首都高・第三京浜"),
    ("bus-shinjuku", "bus-yokohama"): (35.0, 40, 1100, "首都高・保土ヶ谷BP"),
    ("bus-tokyo", "bus-omiya"): (32.0, 42, 950, "首都高・東北道"),
    ("bus-tokyo", "bus-chiba"): (42.0, 46, 1300, "京葉道路・東関東道"),
    ("bus-tokyo", "bus-nagoya"): (350.0, 260, 8200, "東名・新東名高速"),
    ("bus-nagoya", "bus-osaka"): (182.0, 145, 4800, "新名神・名神高速"),
    ("bus-osaka", "bus-kobe"): (35.0, 36, 1100, "阪神高速"),
    ("bus-osaka", "bus-kyoto"): (48.0, 46, 1450, "名神高速"),
}

HIGHWAYS = [
    ("道央道", ["bus-hakodate", "bus-sapporo", "bus-asahikawa"]),
    ("青函ルート", ["bus-aomori", "bus-hakodate"]),
    ("東北道", ["bus-aomori", "bus-morioka", "bus-sendai", "bus-fukushima", "bus-koriyama", "bus-utsunomiya", "bus-omiya", "bus-tokyo"]),
    ("秋田・東北横断", ["bus-akita", "bus-morioka"]),
    ("山形道", ["bus-yamagata", "bus-sendai"]),
    ("東北中央・磐越", ["bus-akita", "bus-yamagata", "bus-fukushima"]),
    ("磐越道", ["bus-koriyama", "bus-niigata"]),
    ("常磐道", ["bus-sendai", "bus-mito", "bus-tokyo"]),
    ("関越道", ["bus-niigata", "bus-takasaki", "bus-omiya", "bus-shinjuku"]),
    ("北陸道", ["bus-niigata", "bus-toyama", "bus-kanazawa", "bus-fukui", "bus-otsu"]),
    ("上信越道", ["bus-takasaki", "bus-nagano", "bus-toyama"]),
    ("長野・中央道", ["bus-nagano", "bus-matsumoto", "bus-kofu", "bus-shinjuku"]),
    ("中央道(西)", ["bus-matsumoto", "bus-nagoya"]),
    ("東海北陸道", ["bus-toyama", "bus-gifu", "bus-nagoya"]),
    ("東名・新東名", ["bus-shinjuku", "bus-yokohama", "bus-shizuoka", "bus-hamamatsu", "bus-nagoya"]),
    ("首都圏環状", ["bus-yokohama", "bus-tokyo", "bus-chiba", "bus-mito", "bus-utsunomiya", "bus-takasaki"]),
    ("名神・新名神", ["bus-nagoya", "bus-gifu", "bus-otsu", "bus-kyoto", "bus-osaka", "bus-kobe"]),
    ("伊勢道・名阪", ["bus-nagoya", "bus-tsu", "bus-nara", "bus-osaka"]),
    ("京奈和・阪和", ["bus-kyoto", "bus-nara", "bus-wakayama", "bus-osaka"]),
    ("山陽道", ["bus-kobe", "bus-himeji", "bus-okayama", "bus-fukuyama", "bus-saijo", "bus-hiroshima", "bus-iwakuni", "bus-yamaguchi", "bus-kokura"]),
    ("中国・鳥取・松江道", ["bus-himeji", "bus-tottori", "bus-yonago", "bus-matsue", "bus-hiroshima"]),
    ("岡山・米子道", ["bus-okayama", "bus-yonago"]),
    ("本四連絡(瀬戸大橋)", ["bus-okayama", "bus-takamatsu"]),
    ("本四連絡(しまなみ)", ["bus-fukuyama", "bus-matsuyama"]),
    ("本四連絡(明石・鳴門)", ["bus-kobe", "bus-tokushima"]),
    ("四国4県高速網", ["bus-tokushima", "bus-takamatsu", "bus-matsuyama", "bus-kochi", "bus-tokushima"]),
    ("高松-高知連絡", ["bus-takamatsu", "bus-kochi"]),
    ("九州道", ["bus-kokura", "bus-fukuoka", "bus-saga", "bus-kumamoto", "bus-kagoshima"]),
    ("長崎道", ["bus-saga", "bus-nagasaki"]),
    ("大分・東九州道", ["bus-kokura", "bus-oita", "bus-miyazaki", "bus-kagoshima"]),
    ("九州横断(福岡-大分)", ["bus-fukuoka", "bus-oita"]),
    ("九州横断(熊本-宮崎)", ["bus-kumamoto", "bus-miyazaki"]),
]

edges_dict = {}
for road_name, seq in HIGHWAYS:
    for u, v in zip(seq, seq[1:]):
        if u not in hub_map or v not in hub_map:
            raise ValueError(f"Unknown hub in {road_name}: {u} -> {v}")
        exact = EXACT_ROADS.get((u, v)) or EXACT_ROADS.get((v, u))
        if exact:
            km, mins, toll, rname = exact
        else:
            d = haversine_km(u, v)
            km = round(max(5.0, d * 1.24), 1)
            mins = max(10, round((km / 74.0) * 60 + 5))
            toll = round((150 + km * 23.5) / 10) * 10
            rname = road_name
        key = tuple(sorted([u, v]))
        if key not in edges_dict or km < edges_dict[key]["km"]:
            edges_dict[key] = {
                "u": u,
                "v": v,
                "km": km,
                "minutes": mins,
                "tollYen": toll,
                "road": rname,
            }

edges = list(edges_dict.values())

adj = defaultdict(list)
for e in edges:
    adj[e["u"]].append(e["v"])
    adj[e["v"]].append(e["u"])

visited = set()
start = next(iter(hub_map))
q = deque([start])
visited.add(start)
while q:
    cur = q.popleft()
    for nxt in adj[cur]:
        if nxt not in visited:
            visited.add(nxt)
            q.append(nxt)

missing = [hid for hid in hub_map if hid not in visited]
print(f"道路ノード数: {len(hub_map)}, 連結ノード数: {len(visited)}, エッジ数: {len(edges)}")
if missing:
    raise RuntimeError(f"孤立道路ノード: {missing}")

with open(OUT_PATH, "w", encoding="utf-8") as f:
    json.dump({"nodes": len(hub_map), "edges": edges}, f, ensure_ascii=False, indent=2)
print(f"出力完了: {OUT_PATH}")
