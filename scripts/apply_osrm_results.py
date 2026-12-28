import json
import math
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIONS_PATH = ROOT / "src" / "data" / "stations.json"
RAIL_GRAPH_PATH = ROOT / "src" / "data" / "railGraph.json"
ROAD_GRAPH_PATH = ROOT / "src" / "data" / "roadGraph.json"
TARGETS_PATH = ROOT / "scripts" / "osrm_targets.json"
OUT_PRECOMPUTED_PATH = ROOT / "src" / "data" / "osrmPrecomputed.json"
OUT_FACILITIES_PATH = ROOT / "src" / "data" / "venueFacilities.json"
CHUNKS_DIR = ROOT / "public" / "data" / "road-chunks"

PREF_TO_SLUG = {
    "北海道": "hokkaido", "青森県": "aomori", "岩手県": "iwate", "宮城県": "miyagi",
    "秋田県": "akita", "山形県": "yamagata", "福島県": "fukushima", "茨城県": "ibaraki",
    "栃木県": "tochigi", "群馬県": "gunma", "埼玉県": "saitama", "千葉県": "chiba",
    "東京都": "tokyo", "神奈川県": "kanagawa", "新潟県": "niigata", "富山県": "toyama",
    "石川県": "ishikawa", "福井県": "fukui", "山梨県": "yamanashi", "長野県": "nagano",
    "岐阜県": "gifu", "静岡県": "shizuoka", "愛知県": "aichi", "三重県": "mie",
    "滋賀県": "shiga", "京都府": "kyoto", "大阪府": "osaka", "兵庫県": "hyogo",
    "奈良県": "nara", "和歌山県": "wakayama", "鳥取県": "tottori", "島根県": "shimane",
    "岡山県": "okayama", "広島県": "hiroshima", "山口県": "yamaguchi", "徳島県": "tokushima",
    "香川県": "kagawa", "愛媛県": "ehime", "高知県": "kochi", "福岡県": "fukuoka",
    "佐賀県": "saga", "長崎県": "nagasaki", "熊本県": "kumamoto", "大分県": "oita",
    "宮崎県": "miyazaki", "鹿児島県": "kagoshima", "沖縄県": "okinawa",
}

def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    R = 6371.0
    p1, l1, p2, l2 = map(math.radians, [lat1, lng1, lat2, lng2])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def infer_island_group(pref: str) -> str:
    if pref == "北海道":
        return "hokkaido"
    if pref in ("徳島県", "香川県", "愛媛県", "高知県"):
        return "shikoku"
    if pref in ("福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"):
        return "kyushu"
    if pref == "沖縄県":
        return "okinawa"
    return "honshu"

def main():
    candidates = [
        Path(sys.argv[1]) if len(sys.argv) > 1 else None,
        ROOT / "osrm_precomputed.json",
        Path.home() / "Downloads" / "osrm_precomputed.json",
    ]
    src = next((p for p in candidates if p and p.exists()), None)
    if not src:
        print("❌ osrm_precomputed.json が見つかりません。引数にパスを指定するか、Downloads またはプロジェクト直下に配置してください。")
        sys.exit(1)

    with open(src, encoding="utf-8") as f:
        osrm = json.load(f)

    # 1. roadGraph.json 更新
    with open(ROAD_GRAPH_PATH, encoding="utf-8") as f:
        rg = json.load(f)

    edge_lookup = {}
    for re in osrm.get("roadEdges", []):
        k = tuple(sorted([re["u"], re["v"]]))
        edge_lookup[k] = (re["km"], re["minutes"])

    updated_edges = 0
    for e in rg["edges"]:
        k = tuple(sorted([e["u"], e["v"]]))
        if k in edge_lookup:
            km, mins = edge_lookup[k]
            e["km"] = km
            e["minutes"] = mins
            updated_edges += 1

    with open(ROAD_GRAPH_PATH, "w", encoding="utf-8") as f:
        json.dump(rg, f, ensure_ascii=False, indent=2)

    # 2. コアキャッシュ保存
    precomputed = {
        "generatedAt": osrm.get("generatedAt"),
        "source": osrm.get("source"),
        "lastMile": osrm.get("lastMile", {}),
        "cityToPlace": osrm.get("cityToPlace", {}),
    }
    with open(OUT_PRECOMPUTED_PATH, "w", encoding="utf-8") as f:
        json.dump(precomputed, f, ensure_ascii=False, separators=(",", ":"))

    # 3. 都道府県チャンク保存 ([km, min] または [km, min, tollKm])
    targets = None
    if TARGETS_PATH.exists():
        with open(TARGETS_PATH, encoding="utf-8") as f:
            targets = json.load(f)

    station_origins = osrm.get("stationOriginToPlace", {})
    chunk_count = 0
    if station_origins and targets:
        origin_pref = {o["id"]: o.get("prefecture", "") for o in targets.get("origins", [])}
        by_slug = defaultdict(dict)
        for oid, routes in station_origins.items():
            slug = PREF_TO_SLUG.get(origin_pref.get(oid, ""), "other")
            by_slug[slug][oid] = routes

        CHUNKS_DIR.mkdir(parents=True, exist_ok=True)
        for slug, chunk_data in by_slug.items():
            out_chunk = CHUNKS_DIR / f"{slug}.json"
            with open(out_chunk, "w", encoding="utf-8") as f:
                json.dump(chunk_data, f, ensure_ascii=False, separators=(",", ":"))
            chunk_count += 1

    # 4. 会場周辺施設保存 (IC・道の駅・温泉・コンビニ + URL地点フォールバック用座標)
    facilities = osrm.get("venueFacilities", {})
    if facilities:
        if targets:
            place_coords = {
                p["id"]: (round(float(p["lat"]), 5), round(float(p["lng"]), 5))
                for p in targets.get("places", [])
                if p.get("lat") is not None and p.get("lng") is not None
            }
            for pid, entry in facilities.items():
                if isinstance(entry, dict) and pid in place_coords:
                    entry["lat"], entry["lng"] = place_coords[pid]
        with open(OUT_FACILITIES_PATH, "w", encoding="utf-8") as f:
            json.dump(facilities, f, ensure_ascii=False, separators=(",", ":"))

    # 5. 追加ローカル駅の stations.json & railGraph.json 統合
    extra_stations = osrm.get("extraStations", [])
    added_station_count = 0
    if extra_stations:
        with open(STATIONS_PATH, encoding="utf-8") as f:
            stations = json.load(f)
        # まず既存の基幹駅（extra- で始まらないもの）をベースに保つ
        core_stations = [s for s in stations if not str(s["id"]).startswith("extra-")]
        merged = list(core_stations)
        seen_ids = {s["id"] for s in merged}

        # 先に基幹駅のみで stations.json を書き戻してから build_rail_graph.py を実行（冪等性保証）
        with open(STATIONS_PATH, "w", encoding="utf-8") as f:
            json.dump(core_stations, f, ensure_ascii=False, indent=2)
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build_rail_graph.py")], check=True)
        with open(RAIL_GRAPH_PATH, encoding="utf-8") as f:
            rail_graph = json.load(f)

        for idx, es in enumerate(extra_stations):
            pref = es.get("prefecture", "")
            island = infer_island_group(pref)
            if island == "okinawa":
                continue
            # 同一島内の最も近い基幹駅を探す
            same_island_core = [c for c in core_stations if c.get("islandGroup") == island]
            if not same_island_core:
                continue
            nearest_core = min(
                same_island_core,
                key=lambda c: haversine_km(es["lat"], es["lng"], c["lat"], c["lng"]),
            )
            dist = haversine_km(es["lat"], es["lng"], nearest_core["lat"], nearest_core["lng"])
            if dist < 2.0 or dist > 65.0:
                continue
            new_id = f"extra-st-{idx + 1}"
            while new_id in seen_ids:
                new_id += "x"
            seen_ids.add(new_id)
            merged.append({
                "id": new_id,
                "name": es["name"],
                "prefecture": pref or nearest_core["prefecture"],
                "lat": es["lat"],
                "lng": es["lng"],
                "line": es.get("line", "在来線・ローカル線"),
                "isShinkansen": False,
                "hubRank": 3,
                "islandGroup": island,
            })
            km = round(max(2.0, dist * 1.22), 1)
            mins = max(4, round((km / 46.0) * 60 + 3))
            rail_graph["edges"].append({
                "u": new_id,
                "v": nearest_core["id"],
                "km": km,
                "minutes": mins,
                "mode": "local",
                "line": es.get("line", "在来線・ローカル線"),
            })
            added_station_count += 1

        rail_graph["nodes"] = len(merged)
        with open(STATIONS_PATH, "w", encoding="utf-8") as f:
            json.dump(merged, f, ensure_ascii=False, indent=2)
        with open(RAIL_GRAPH_PATH, "w", encoding="utf-8") as f:
            json.dump(rail_graph, f, ensure_ascii=False, indent=2)

    print(f"✅ roadGraph.json 実道路更新: {updated_edges}/{len(rg['edges'])} エッジ")
    print(f"✅ osrmPrecomputed.json 保存: ラストワンマイル {len(precomputed['lastMile'])}地点 / 都市 {len(precomputed['cityToPlace'])}件")
    print(f"✅ 都道府県チャンク生成: {chunk_count}ファイル ({CHUNKS_DIR})")
    print(f"✅ 会場周辺施設DB保存: {len(facilities)}地点 ({OUT_FACILITIES_PATH})")
    if extra_stations:
        print(f"✅ 鉄道駅拡張完了: +{added_station_count}駅 (計 {len(merged)}駅 / 路線エッジ {len(rail_graph['edges'])}本)")

if __name__ == "__main__":
    main()
