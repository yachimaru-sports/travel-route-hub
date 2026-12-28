#!/usr/bin/env bash
set -euo pipefail

WORK="$HOME/travel_monthly_gh"
mkdir -p "$WORK/gh_data"
cd "$WORK"

echo "=== [WSL2] 1. Java 21 / Python 3.11 環境準備 ==="
if [ ! -x "$WORK/micromamba" ]; then
  curl -Ls https://micro.mamba.pm/api/micromamba/linux-64/latest | tar -xvj -C "$WORK" --strip-components=1 bin/micromamba
fi
export MAMBA_ROOT_PREFIX="$WORK/mamba"
if [ ! -d "$WORK/mamba/envs/gh" ]; then
  "$WORK/micromamba" create -y -n gh -c conda-forge openjdk=21 python=3.11
fi

JAVA_BIN="$WORK/mamba/envs/gh/bin/java"
PY_BIN="$WORK/mamba/envs/gh/bin/python"

echo "=== [WSL2] 2. GraphHopper 11.1 & 日本全国OSM取得 ==="
cd "$WORK/gh_data"
if [ ! -f graphhopper-web-11.1.jar ]; then
  curl -L -sS -o graphhopper-web-11.1.jar https://github.com/graphhopper/graphhopper/releases/download/11.1/graphhopper-web-11.1.jar
fi

# 既存の japan-latest.osm.pbf を保持し、未取得または6日以上古い場合のみ安全に更新
rm -rf graph-cache
if [ -f japan-latest.osm.pbf ] && [ "$(stat -c%s japan-latest.osm.pbf 2>/dev/null || echo 0)" -gt 1500000000 ] && [ -n "$(find japan-latest.osm.pbf -mtime -6 2>/dev/null)" ]; then
  echo "=== 既存の japan-latest.osm.pbf をそのまま利用します ==="
else
  echo "=== 最新 japan-latest.osm.pbf を取得中（完了まで既存ファイルを保持） ==="
  curl -L -sS -o japan-latest.osm.pbf.tmp https://download.geofabrik.de/asia/japan-latest.osm.pbf
  if [ -f japan-latest.osm.pbf.tmp ] && [ "$(stat -c%s japan-latest.osm.pbf.tmp 2>/dev/null || echo 0)" -gt 1500000000 ]; then
    mv -f japan-latest.osm.pbf.tmp japan-latest.osm.pbf
  else
    rm -f japan-latest.osm.pbf.tmp
    if [ ! -f japan-latest.osm.pbf ]; then
      echo "❌ japan-latest.osm.pbf の取得に失敗しました"
      exit 1
    fi
    echo "⚠️ 最新版の取得に失敗したため、既存の japan-latest.osm.pbf を継続利用します"
  fi
fi

cat > config.yml << 'YAML'
graphhopper:
  datareader.file: japan-latest.osm.pbf
  graph.location: graph-cache
  graph.encoded_values: car_access, car_average_speed, road_access, toll
  profiles:
    - name: car
      custom_model_files: [car.json]
  profiles_ch:
    - profile: car
  import.osm.ignored_highways: footway,cycleway,path,pedestrian,steps
server:
  application_connectors:
    - type: http
      port: 8989
  admin_connectors:
    - type: http
      port: 8990
YAML

echo "=== [WSL2] 3. GraphHopper 起動 (日本全土インデックス構築) ==="
pkill -f "graphhopper-web" || true
"$JAVA_BIN" -Xmx11g -jar graphhopper-web-11.1.jar server config.yml > "$WORK/gh.log" 2>&1 &
GH_PID=$!

cleanup() {
  kill "$GH_PID" 2>/dev/null || true
  pkill -f "graphhopper-web" 2>/dev/null || true
  rm -rf "$WORK/gh_data/graph-cache"
}
trap cleanup EXIT

for i in $(seq 1 360); do
  if "$PY_BIN" -c "import urllib.request,json; r=json.loads(urllib.request.urlopen('http://127.0.0.1:8989/route?point=35.6812,139.7671&point=34.7335,135.5003&profile=car&instructions=false&points_encoded=false&details=toll',timeout=2).read()); assert 'paths' in r" 2>/dev/null; then
    echo "✅ GraphHopper 稼働確認OK (待機 ${i}回)"
    break
  fi
  if ! kill -0 "$GH_PID" 2>/dev/null; then
    echo "❌ GraphHopperが異常終了しました。ログ末尾:"
    tail -n 35 "$WORK/gh.log"
    exit 1
  fi
  sleep 3
done

echo "=== [WSL2] 4. 全ルート実道路計算 ==="
"$PY_BIN" - << 'PYCODE'
import json, math, os, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

TARGETS = "/mnt/d/AI-System/ブログサイト/Travel/scripts/osrm_targets.json"
OUT = "/mnt/d/AI-System/ブログサイト/Travel/osrm_precomputed.json"

with open(TARGETS, encoding="utf-8") as f:
    data = json.load(f)

places = data["places"]
origins = data.get("origins", [p for p in places if p["kind"] == "city"])
hubs = data["hubs"]
road_node_map = {n["id"]: n for n in hubs["roadNodes"]}

def haversine_km(a, b):
    R = 6371.0
    lat1, lon1, lat2, lon2 = map(math.radians, [a["lat"], a["lng"], b["lat"], b["lng"]])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def seg_km(c1, c2):
    R = 6371.0
    lon1, lat1, lon2, lat2 = map(math.radians, [c1[0], c1[1], c2[0], c2[1]])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def gh_route(a, b, with_toll=False):
    if with_toll:
        url = f"http://127.0.0.1:8989/route?point={a['lat']},{a['lng']}&point={b['lat']},{b['lng']}&profile=car&instructions=false&points_encoded=false&details=toll"
    else:
        url = f"http://127.0.0.1:8989/route?point={a['lat']},{a['lng']}&point={b['lat']},{b['lng']}&profile=car&instructions=false&calc_points=false"
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            res = json.loads(r.read().decode())
        paths = res.get("paths")
        if paths:
            p0 = paths[0]
            km = round(p0["distance"] / 1000.0, 1)
            mins = max(1, round(p0["time"] / 60000.0))
            if not with_toll:
                return km, mins, 0.0
            coords = p0.get("points", {}).get("coordinates", [])
            toll_segs = p0.get("details", {}).get("toll", [])
            toll_km = 0.0
            for s_idx, e_idx, val in toll_segs:
                if val in (True, "ALL", "HGV", "all"):
                    for idx in range(s_idx, min(e_idx, len(coords) - 1)):
                        toll_km += seg_km(coords[idx], coords[idx + 1])
            return km, mins, round(toll_km, 1)
    except Exception:
        pass
    return None

t0 = time.time()

road_edges_out = []
for e in hubs["roadEdges"]:
    if "青函フェリー" in e["road"]:
        continue
    r = gh_route(road_node_map[e["u"]], road_node_map[e["v"]], with_toll=False)
    if r:
        road_edges_out.append({"u": e["u"], "v": e["v"], "km": r[0], "minutes": r[1]})
print(f"1. 道路エッジ実測校正: {len(road_edges_out)}件 ({time.time()-t0:.1f}s)")

lm_tasks = []
for p in places:
    for h_key, h_list in [("stations", hubs["stations"]), ("airports", hubs["airports"]), ("busHubs", hubs["busHubs"]), ("roadNodes", hubs["roadNodes"])]:
        cands = sorted(h_list, key=lambda h: haversine_km(p, h))[:4]
        for h in cands:
            lm_tasks.append((p, h_key, h))

last_mile = {p["id"]: {"stations": {}, "airports": {}, "busHubs": {}, "roadNodes": {}} for p in places}
with ThreadPoolExecutor(max_workers=16) as ex:
    fut_map = {ex.submit(gh_route, p, h, False): (p["id"], h_key, h["id"]) for p, h_key, h in lm_tasks}
    for fut in as_completed(fut_map):
        pid, h_key, hid = fut_map[fut]
        res = fut.result()
        if res:
            last_mile[pid][h_key][hid] = [res[0], res[1]]
print(f"2. ラストワンマイル計算完了: {len(last_mile)}地点 ({time.time()-t0:.1f}s)")

route_tasks = []
for o in origins:
    for p in places:
        if o["id"] == p["id"]:
            continue
        if o.get("prefecture") == "沖縄県" or p.get("prefecture") == "沖縄県":
            if o.get("prefecture") != p.get("prefecture"):
                continue
        route_tasks.append((o, p))

city_to_place = {}
station_origin_to_place = {}
with ThreadPoolExecutor(max_workers=16) as ex:
    fut_map = {ex.submit(gh_route, o, p, True): (o["id"], p["id"]) for o, p in route_tasks}
    done_cnt = 0
    for fut in as_completed(fut_map):
        oid, pid = fut_map[fut]
        res = fut.result()
        if res and res[0] < 3000:
            val = [res[0], res[1], res[2]]
            if oid.startswith("city:"):
                city_to_place.setdefault(oid, {})[pid] = val
            else:
                station_origin_to_place.setdefault(oid, {})[pid] = val
        done_cnt += 1
        if done_cnt % 10000 == 0:
            print(f"   全国ルート計算進捗: {done_cnt}/{len(route_tasks)} ({time.time()-t0:.1f}s)")

out_obj = {
    "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "source": "OpenStreetMap Japan + GraphHopper 11.1 (WSL2 Weekly Auto + Toll)",
    "roadEdges": road_edges_out,
    "lastMile": last_mile,
    "cityToPlace": city_to_place,
    "stationOriginToPlace": station_origin_to_place,
}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(out_obj, f, ensure_ascii=False, separators=(",", ":"))

print(f"✅ 計算完了: {OUT} ({os.path.getsize(OUT)/1024:.1f} KB / {time.time()-t0:.1f}s)")
PYCODE
