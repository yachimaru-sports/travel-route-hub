import json
import sys
from pathlib import Path

ROOT = Path(r"d:\AI-System\Travel")
ROAD_GRAPH_PATH = ROOT / "src" / "data" / "roadGraph.json"
OUT_PRECOMPUTED_PATH = ROOT / "src" / "data" / "osrmPrecomputed.json"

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

    # 1. roadGraph.json の km / minutes を OSRM 実測値で更新（料金と道路名は維持）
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

    # 2. ラストワンマイル＋都市→会場マトリクスを src/data/osrmPrecomputed.json へ保存
    precomputed = {
        "generatedAt": osrm.get("generatedAt"),
        "source": osrm.get("source"),
        "lastMile": osrm.get("lastMile", {}),
        "cityToPlace": osrm.get("cityToPlace", {}),
    }
    with open(OUT_PRECOMPUTED_PATH, "w", encoding="utf-8") as f:
        json.dump(precomputed, f, ensure_ascii=False, separators=(",", ":"))

    print(f"✅ roadGraph.json 実道路更新: {updated_edges}/{len(rg['edges'])} エッジ")
    print(f"✅ osrmPrecomputed.json 保存完了: ラストワンマイル {len(precomputed['lastMile'])}地点 / 都市マトリクス {len(precomputed['cityToPlace'])}都市")

if __name__ == "__main__":
    main()
