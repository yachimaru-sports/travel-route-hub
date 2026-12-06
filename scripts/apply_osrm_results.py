import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(r"d:\AI-System\Travel")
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

    # 1. roadGraph.json の km / minutes を更新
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

    # 2. コアキャッシュ (lastMile + 49都市 cityToPlace) 保存
    precomputed = {
        "generatedAt": osrm.get("generatedAt"),
        "source": osrm.get("source"),
        "lastMile": osrm.get("lastMile", {}),
        "cityToPlace": osrm.get("cityToPlace", {}),
    }
    with open(OUT_PRECOMPUTED_PATH, "w", encoding="utf-8") as f:
        json.dump(precomputed, f, ensure_ascii=False, separators=(",", ":"))

    # 3. 地方駅拠点チャンク (stationOriginToPlace) を都道府県別に分割保存
    station_origins = osrm.get("stationOriginToPlace", {})
    chunk_count = 0
    if station_origins and TARGETS_PATH.exists():
        with open(TARGETS_PATH, encoding="utf-8") as f:
            targets = json.load(f)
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

    # 4. 会場周辺施設 (最寄りIC・道の駅・日帰り温泉) 保存
    facilities = osrm.get("venueFacilities", {})
    if facilities:
        with open(OUT_FACILITIES_PATH, "w", encoding="utf-8") as f:
            json.dump(facilities, f, ensure_ascii=False, separators=(",", ":"))

    print(f"✅ roadGraph.json 実道路更新: {updated_edges}/{len(rg['edges'])} エッジ")
    print(f"✅ osrmPrecomputed.json 保存: ラストワンマイル {len(precomputed['lastMile'])}地点 / 都市 {len(precomputed['cityToPlace'])}件")
    print(f"✅ 都道府県チャンク生成: {chunk_count}ファイル ({CHUNKS_DIR})")
    print(f"✅ 会場周辺施設DB保存: {len(facilities)}地点 ({OUT_FACILITIES_PATH})")

if __name__ == "__main__":
    main()
