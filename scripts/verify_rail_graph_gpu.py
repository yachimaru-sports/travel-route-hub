import json
import math
import time
import heapq
from pathlib import Path
import torch

ROOT = Path(__file__).resolve().parent.parent
STATIONS_PATH = ROOT / "src" / "data" / "stations.json"
GRAPH_PATH = ROOT / "src" / "data" / "railGraph.json"

with open(STATIONS_PATH, encoding="utf-8") as f:
    stations = json.load(f)
with open(GRAPH_PATH, encoding="utf-8") as f:
    graph = json.load(f)

idx_map = {s["id"]: i for i, s in enumerate(stations)}
n = len(stations)

t0 = time.perf_counter()
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# 1. GPUで全ペア直線距離行列とエッジ妥当性を一括検査
coords = torch.tensor([[s["lat"], s["lng"]] for s in stations], dtype=torch.float64, device=device)
lat = torch.deg2rad(coords[:, 0])
lng = torch.deg2rad(coords[:, 1])
dlat = lat.unsqueeze(1) - lat.unsqueeze(0)
dlng = lng.unsqueeze(1) - lng.unsqueeze(0)
a = torch.sin(dlat / 2) ** 2 + torch.cos(lat).unsqueeze(1) * torch.cos(lat).unsqueeze(0) * torch.sin(dlng / 2) ** 2
straight_mat = 2 * 6371.0 * torch.asin(torch.sqrt(torch.clamp(a, 0, 1)))

# 2. GPU上でFloyd-Warshall（全260x260=67,600ペアの最短時間＆キロ）を計算
INF = 1e9
dist_time = torch.full((n, n), INF, dtype=torch.float32, device=device)
dist_km = torch.full((n, n), INF, dtype=torch.float32, device=device)
dist_time.fill_diagonal_(0.0)
dist_km.fill_diagonal_(0.0)

for e in graph["edges"]:
    u, v = idx_map[e["u"]], idx_map[e["v"]]
    t_val = float(e["minutes"])
    k_val = float(e["km"])
    if t_val < dist_time[u, v]:
        dist_time[u, v] = t_val
        dist_time[v, u] = t_val
        dist_km[u, v] = k_val
        dist_km[v, u] = k_val

for k in range(n):
    cand_t = dist_time[:, k:k+1] + dist_time[k:k+1, :]
    better = cand_t < dist_time
    dist_time = torch.where(better, cand_t, dist_time)
    cand_k = dist_km[:, k:k+1] + dist_km[k:k+1, :]
    dist_km = torch.where(better, cand_k, dist_km)

elapsed_ms = (time.perf_counter() - t0) * 1000
print(f"🚀 デバイス: {device} ({torch.cuda.get_device_name(0) if device.type=='cuda' else 'CPU'})")
print(f"⚡ 全260×260＝67,600ペア最短鉄道路線検証完了: {elapsed_ms:.2f} ms")

# 不到達チェック
unreachable = int((dist_time >= INF / 2).sum().item())
print(f"🔍 不到達ペア数: {unreachable} 件")

# 直線距離より短い異常ペア（ワープエッジ）チェック
straight_f = straight_mat.float()
mask_non_diag = ~torch.eye(n, dtype=torch.bool, device=device)
warp_mask = mask_non_diag & (dist_km < straight_f * 0.95) & (straight_f > 5.0)
warp_count = int(warp_mask.sum().item())
print(f"🔍 ワープ異常ペア数(路線km < 直線km×0.95): {warp_count} 件")
if warp_count > 0:
    idxs = torch.nonzero(warp_mask, as_tuple=False)
    for r in idxs[:10]:
        i, j = int(r[0]), int(r[1])
        print(f"   ⚠️ {stations[i]['id']} <-> {stations[j]['id']}: graph={float(dist_km[i,j]):.1f}km < straight={float(straight_f[i,j]):.1f}km")

# 代表ルート経路トレース（CPUダイクストラで経路・乗換を表示）
adj = {s["id"]: [] for s in stations}
for e in graph["edges"]:
    adj[e["u"]].append((e["v"], e))
    adj[e["v"]].append((e["u"], e))

def trace(start, goal):
    # 状態: (cost_min, tie_cnt, u, prev_mode, path_edges)
    cnt = 0
    pq = [(0, cnt, start, None, [])]
    best = {}
    while pq:
        cost, _, u, pmode, path = heapq.heappop(pq)
        if u == goal:
            return cost, path
        state = (u, pmode)
        if state in best and best[state] <= cost:
            continue
        best[state] = cost
        for v, e in adj[u]:
            transfer = 0
            if pmode is not None and pmode != e["mode"]:
                if pmode.startswith("shinkansen") and e["mode"].startswith("shinkansen"):
                    transfer = 5
                else:
                    transfer = 15
            cnt += 1
            heapq.heappush(pq, (cost + e["minutes"] + transfer, cnt, v, e["mode"], path + [(u, v, e)]))
    return None, []

samples = [
    ("higashihiroshima", "kochi", "東広島 → 高知"),
    ("tokyo", "shinosaka", "東京 → 新大阪"),
    ("takamatsu", "matsuyama", "高松 → 松山"),
    ("tokushima", "kochi", "徳島 → 高知"),
    ("shinosaka", "kochi", "新大阪 → 高知"),
    ("hiroshima", "matsue", "広島 → 松江"),
    ("tokyo", "sapporo", "東京 → 札幌"),
    ("hakata", "miyazaki", "博多 → 宮崎"),
    ("nagoya", "takayama", "名古屋 → 高山"),
    ("osaka", "kanazawa", "大阪 → 金沢"),
]

print("\n--- 代表10ルートの実路線トレース結果 ---")
for s_id, g_id, label in samples:
    total_m, path = trace(s_id, g_id)
    total_km = sum(e["km"] for _, _, e in path)
    shink_km = sum(e["km"] for _, _, e in path if e["mode"].startswith("shinkansen"))
    lim_km = sum(e["km"] for _, _, e in path if e["mode"] == "limited_express")
    loc_km = sum(e["km"] for _, _, e in path if e["mode"] == "local")
    lines = []
    for _, _, e in path:
        if not lines or lines[-1] != e["line"]:
            lines.append(e["line"])
    print(f"[{label}] 計{total_km:.1f}km (新幹線:{shink_km:.1f} / 特急:{lim_km:.1f} / 普通:{loc_km:.1f}) | 乗車+乗換約{total_m}分 ({total_m//60}時間{total_m%60}分) | 路線: {' → '.join(lines)}")
