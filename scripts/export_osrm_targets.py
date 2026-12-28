import json
import math
from pathlib import Path

TRAVEL_ROOT = Path(__file__).resolve().parent.parent
OUTDOOR_EVENTS_PATH = TRAVEL_ROOT.parent / "src" / "data" / "events.json"
OUT_PATH = TRAVEL_ROOT / "scripts" / "osrm_targets.json"

def load_json(p: Path):
    with open(p, encoding="utf-8") as f:
        return json.load(f)

def haversine_km(a, b):
    R = 6371.0
    lat1, lon1, lat2, lon2 = map(math.radians, [a["lat"], a["lng"], b["lat"], b["lng"]])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

stations = load_json(TRAVEL_ROOT / "src" / "data" / "stations.json")
airports = load_json(TRAVEL_ROOT / "src" / "data" / "airports.json")
bus_hubs = load_json(TRAVEL_ROOT / "src" / "data" / "busHubs.json")
cities = load_json(TRAVEL_ROOT / "src" / "data" / "cities.json")
spots = load_json(TRAVEL_ROOT / "src" / "data" / "popularSpots.json")
road_graph = load_json(TRAVEL_ROOT / "src" / "data" / "roadGraph.json")

events = []
if OUTDOOR_EVENTS_PATH.exists():
    raw_events = load_json(OUTDOOR_EVENTS_PATH)
    for ev in raw_events:
        if ev.get("region") == "海外" or ev.get("prefecture") == "海外":
            continue
        venue = ev.get("venue") or {}
        lat = venue.get("lat", ev.get("lat"))
        lng = venue.get("lng", ev.get("lng"))
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
            events.append({
                "id": f"event:{ev['id']}",
                "name": ev.get("title") or ev.get("name") or ev["id"],
                "prefecture": ev.get("prefecture", ""),
                "lat": lat,
                "lng": lng,
                "kind": "event",
            })

places = []
for c in cities:
    places.append({
        "id": f"city:{c['id']}",
        "name": c["name"],
        "prefecture": c.get("prefecture", ""),
        "lat": c["lat"],
        "lng": c["lng"],
        "kind": "city",
    })
for sp in spots:
    places.append({
        "id": f"spot:{sp['id']}",
        "name": sp["name"],
        "prefecture": sp.get("prefecture", ""),
        "lat": sp["lat"],
        "lng": sp["lng"],
        "kind": "spot",
    })
places.extend(events)

# 全国約300自治体出発地リスト（49都市 + 260駅所在エリアのうち近接5km以内重複を統合）
origins = list([p for p in places if p["kind"] == "city"])
for s in stations:
    if s.get("islandGroup") == "okinawa":
        continue
    if any(haversine_km(s, o) < 5.0 for o in origins):
        continue
    origins.append({
        "id": f"storigin:{s['id']}",
        "name": s["name"],
        "prefecture": s.get("prefecture", ""),
        "lat": s["lat"],
        "lng": s["lng"],
        "kind": "station_origin",
    })

hubs = {
    "stations": [{"id": s["id"], "name": s["name"], "lat": s["lat"], "lng": s["lng"], "islandGroup": s.get("islandGroup")} for s in stations],
    "airports": [{"id": a["code"], "name": a["shortName"], "lat": a["lat"], "lng": a["lng"], "islandGroup": a.get("islandGroup")} for a in airports],
    "busHubs": [{"id": b["id"], "name": b["name"], "lat": b["lat"], "lng": b["lng"], "islandGroup": b.get("islandGroup")} for b in bus_hubs],
    "roadNodes": [{"id": r["id"], "name": r["name"], "lat": r["lat"], "lng": r["lng"], "islandGroup": r.get("islandGroup")} for r in road_graph["nodes"]],
    "roadEdges": [{"u": e["u"], "v": e["v"], "road": e["road"], "bridgeTollYen": e.get("bridgeTollYen", 0)} for e in road_graph["edges"]],
}

payload = {
    "places": places,
    "origins": origins,
    "hubs": hubs,
}

with open(OUT_PATH, "w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, indent=2)

print(f"出力完了: {OUT_PATH}")
print(f"  目的地(都市+観光地+国内大会): {len(places)}件 (内 大会={len(events)}件)")
print(f"  出発地(49都市+地方駅拠点): {len(origins)}件 (想定計算ルート数: 約{len(origins)*len(places):,}件)")
print(f"  ハブ: 駅={len(stations)}, 空港={len(airports)}, バス={len(bus_hubs)}, 道路ノード={len(road_graph['nodes'])}, 道路エッジ={len(road_graph['edges'])}")
