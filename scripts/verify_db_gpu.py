"""
scripts/verify_db_gpu.py
NVIDIA GPU (PyTorch CUDA) をフル活用して、TRAVEL ROUTE HUB の全国交通DB
（stations.json / cities.json / popularSpots.json / OUTDOOR RACE HUB 国内大会）
の全距離行列・重複座標・空白地帯・新幹線整合性をミリ秒単位で一括検証する。
"""
import json
import math
import os
import time
import torch

EARTH_RADIUS_KM = 6371.0
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIONS_PATH = os.path.join(BASE_DIR, "src", "data", "stations.json")
CITIES_PATH = os.path.join(BASE_DIR, "src", "data", "cities.json")
SPOTS_PATH = os.path.join(BASE_DIR, "src", "data", "popularSpots.json")
OUTDOOR_EVENTS_PATH = os.path.normpath(
    os.path.join(BASE_DIR, "..", "ブログサイト", "src", "data", "events.json")
)


def haversine_matrix_gpu(coords_a: torch.Tensor, coords_b: torch.Tensor) -> torch.Tensor:
    """(N, 2) と (M, 2) の [lat, lng] テンソルから (N, M) の直線距離(km)行列をGPU並列計算"""
    rad_a = torch.deg2rad(coords_a)
    rad_b = torch.deg2rad(coords_b)

    lat1 = rad_a[:, 0:1]
    lng1 = rad_a[:, 1:2]
    lat2 = rad_b[:, 0].unsqueeze(0)
    lng2 = rad_b[:, 1].unsqueeze(0)

    dlat = lat2 - lat1
    dlng = lng2 - lng1

    h = torch.sin(dlat / 2.0) ** 2 + torch.cos(lat1) * torch.cos(lat2) * (
        torch.sin(dlng / 2.0) ** 2
    )
    h = torch.clamp(h, 0.0, 1.0)
    return 2.0 * EARTH_RADIUS_KM * torch.asin(torch.sqrt(h))


def main() -> None:
    use_cuda = torch.cuda.is_available()
    device = torch.device("cuda" if use_cuda else "cpu")
    gpu_name = torch.cuda.get_device_name(0) if use_cuda else "CPU"
    print(f"🚀 演算デバイス: {device} ({gpu_name})")

    with open(STATIONS_PATH, "r", encoding="utf-8") as f:
        stations = json.load(f)
    with open(CITIES_PATH, "r", encoding="utf-8") as f:
        cities = json.load(f)
    with open(SPOTS_PATH, "r", encoding="utf-8") as f:
        spots = json.load(f)

    domestic_events = []
    if os.path.exists(OUTDOOR_EVENTS_PATH):
        with open(OUTDOOR_EVENTS_PATH, "r", encoding="utf-8") as f:
            raw_events = json.load(f)
        for ev in raw_events:
            if ev.get("region") == "海外" or ev.get("prefecture") == "海外":
                continue
            venue = ev.get("venue") or {}
            lat, lng = venue.get("lat"), venue.get("lng")
            if isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and 20 <= lat <= 46:
                domestic_events.append(
                    {"id": ev["id"], "title": ev["title"], "prefecture": ev.get("prefecture", ""), "lat": lat, "lng": lng}
                )

    t0 = time.perf_counter()

    st_coords = torch.tensor([[s["lat"], s["lng"]] for s in stations], dtype=torch.float32, device=device)
    ct_coords = torch.tensor([[c["lat"], c["lng"]] for c in cities], dtype=torch.float32, device=device)
    sp_coords = torch.tensor([[p["lat"], p["lng"]] for p in spots], dtype=torch.float32, device=device)

    # 1. 全駅間距離行列 (N x N)
    st_dist = haversine_matrix_gpu(st_coords, st_coords)
    eye_mask = torch.eye(len(stations), dtype=torch.bool, device=device)
    st_dist_masked = st_dist.masked_fill(eye_mask, 99999.0)
    near_pairs = torch.nonzero(torch.triu(st_dist_masked < 1.0, diagonal=1), as_tuple=False)

    # 2. 都市・スポット → 最寄り駅距離
    ct_to_st = haversine_matrix_gpu(ct_coords, st_coords)
    ct_min_d, ct_min_idx = torch.min(ct_to_st, dim=1)

    sp_to_st = haversine_matrix_gpu(sp_coords, st_coords)
    sp_min_d, _ = torch.min(sp_to_st, dim=1)

    # 3. 姉妹サイト国内大会 → 最寄り駅距離
    ev_max_d = 0.0
    ev_avg_d = 0.0
    far_events = []
    if domestic_events:
        ev_coords = torch.tensor(
            [[e["lat"], e["lng"]] for e in domestic_events], dtype=torch.float32, device=device
        )
        ev_to_st = haversine_matrix_gpu(ev_coords, st_coords)
        ev_min_d, ev_min_idx = torch.min(ev_to_st, dim=1)
        ev_avg_d = float(ev_min_d.mean().item())
        ev_max_d = float(ev_min_d.max().item())
        for i in range(len(domestic_events)):
            d = float(ev_min_d[i].item())
            if d > 60.0 and "沖縄" not in domestic_events[i]["prefecture"]:
                st_name = stations[int(ev_min_idx[i].item())]["name"]
                far_events.append((domestic_events[i]["title"], domestic_events[i]["prefecture"], round(d, 1), st_name))

    if use_cuda:
        torch.cuda.synchronize()
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    # 4. 四国内新幹線誤設定・都道府県網羅チェック
    shikoku_shinkansen = [
        s["name"] for s in stations if s.get("islandGroup") == "shikoku" and s.get("isShinkansen")
    ]
    prefs = {s["prefecture"] for s in stations}

    print(f"⚡ GPU一括行列計算完了: {elapsed_ms:.2f} ms")
    print(f"🚉 登録駅数: {len(stations)}駅（カバー都道府県: {len(prefs)}/47）")
    print(f"🏙️ 49都市→最寄り駅: 平均 {ct_min_d.mean().item():.1f}km / 最大 {ct_min_d.max().item():.1f}km")
    print(f"🗻 30観光地→最寄り駅: 平均 {sp_min_d.mean().item():.1f}km / 最大 {sp_min_d.max().item():.1f}km")
    if domestic_events:
        print(
            f"🏃 OUTDOOR RACE HUB 国内{len(domestic_events)}大会→最寄り駅: 平均 {ev_avg_d:.1f}km / 最大 {ev_max_d:.1f}km"
        )
    print(f"🔍 1km以内近接ペア数: {int(near_pairs.shape[0])}件")
    for p in near_pairs.tolist():
        a, b = stations[p[0]], stations[p[1]]
        print(f"   - {a['name']}({a['id']}) <-> {b['name']}({b['id']}): {st_dist[p[0], p[1]].item():.2f}km")

    if shikoku_shinkansen:
        raise SystemExit(f"❌ 四国駅に新幹線フラグ誤設定あり: {shikoku_shinkansen}")
    print("✅ 四国駅の新幹線フラグ整合性チェック合格（0件）")

    if far_events:
        print(f"ℹ️ 本土60km超の離島/山間大会（{len(far_events)}件）:")
        for title, pref, dist, st_name in far_events[:5]:
            print(f"   - {title} ({pref}) -> 最寄り {st_name} ({dist}km)")


if __name__ == "__main__":
    main()
