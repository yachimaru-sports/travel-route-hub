#!/usr/bin/env python3
"""
最新の日本全国OSM（japan-latest.osm.pbf）から、全会場・スポットの周辺施設
（IC、道の駅・SA/PA、温泉、コンビニ）を node + way 両対応で抽出・クレンジングし、
src/data/venueFacilities.json をアップデートするスクリプト。

主な改善点:
1. node だけでなく way（建物ポリゴン）で登録された施設も抽出
2. disused / abandoned / 閉館・廃業・閉店・休業・休館・廃止施設を自動除外
3. コンビニの branch タグを結合して「セブン-イレブン ○○店」形式に補完
4. セミコロン（; / ；）や「（Ｐ無）」などの不要な注記を整形
"""

from __future__ import annotations

import itertools
import json
import math
import re
import sys
import time
from pathlib import Path

import osmium

ROOT = Path(__file__).resolve().parent.parent
FACILITIES_PATH = ROOT / "src" / "data" / "venueFacilities.json"

CLOSED_PATTERN = re.compile(r"(閉館|廃業|閉店|休業|休館|廃止|解体|跡地|移転前|休止中)")
NOTE_BRACKET_PATTERN = re.compile(r"[（(]\s*(?:Ｐ無|P無|駐車場無|閉館しました|閉館|廃業|閉店)\s*[）)]")
DISUSED_PREFIXES = ("disused:", "abandoned:", "was:", "ruins:")

GENERIC_CONVENIENCE_NAMES = {
    "セブン-イレブン",
    "セブンイレブン",
    "ローソン",
    "ファミリーマート",
    "ミニストップ",
    "デイリーヤマザキ",
    "セイコーマート",
    "NewDays",
    "ニューデイズ",
    "ポプラ",
    "ヤマザキショップ",
    "ヤマザキYショップ",
}

MAJOR_CHAINS = (
    "セブン",
    "7-Eleven",
    "ローソン",
    "LAWSON",
    "ファミリーマート",
    "FamilyMart",
    "ミニストップ",
    "MINISTOP",
    "デイリーヤマザキ",
    "セイコーマート",
    "Seicomart",
    "NewDays",
    "ニューデイズ",
    "ポプラ",
    "ヤマザキ",
    "コミュニティ・ストア",
    "生活彩家",
    "スリーエフ",
)


def is_closed_entity(tags) -> bool:
    for k, _v in tags:
        if k.startswith(DISUSED_PREFIXES):
            return True
    if tags.get("opening_hours", "").strip().lower() == "closed":
        return True
    name = tags.get("name", "")
    if CLOSED_PATTERN.search(name):
        return True
    return False


def clean_name(raw: str) -> str:
    s = NOTE_BRACKET_PATTERN.sub("", raw)
    s = s.replace("；", " ").replace(";", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def build_convenience_name(tags) -> str:
    base = clean_name(tags.get("name", ""))
    if not base:
        return ""
    branch = clean_name(tags.get("branch", ""))
    if branch and branch not in base:
        return f"{base} {branch}".strip()
    # official_name や alt_name に店舗名が入っている場合
    official = clean_name(tags.get("official_name", ""))
    if base in GENERIC_CONVENIENCE_NAMES and official and len(official) > len(base) and base in official:
        return official
    return base


def classify_tags(tags) -> str | None:
    name = tags.get("name", "").strip()
    if not name or is_closed_entity(tags):
        return None

    hw = tags.get("highway", "")
    am = tags.get("amenity", "")
    nat = tags.get("natural", "")
    shop = tags.get("shop", "")
    tourism = tags.get("tourism", "")
    leisure = tags.get("leisure", "")

    if hw == "motorway_junction":
        return "ic"
    if "道の駅" in name or hw in ("services", "rest_area"):
        return "restArea"
    if am == "public_bath" or nat == "hot_spring" or tourism == "spa" or leisure == "spa" or ("温泉" in name and am != "fuel" and shop != "convenience"):
        return "onsen"
    if shop == "convenience":
        return "convenience"
    return None


def extract_name(cat: str, tags) -> str:
    if cat == "convenience":
        return build_convenience_name(tags)
    return clean_name(tags.get("name", ""))


def dist_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, l1, p2, l2 = math.radians(lat1), math.radians(lon1), math.radians(lat2), math.radians(lon2)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, h)))


def pick_nearest(
    items: list[tuple[str, float, float]],
    lat: float,
    lng: float,
    max_km: float,
    limit: int = 2,
    prefer_specific_convenience: bool = False,
) -> list[dict]:
    cands: list[tuple[float, int, str]] = []
    for name, ilat, ilng in items:
        if abs(ilat - lat) > 0.7 or abs(ilng - lng) > 0.8:
            continue
        d = dist_km(lat, lng, ilat, ilng)
        if d <= max_km:
            # 同じ場所・極近接なら、店舗名付き主要チェーンを汎用名より少し優先
            penalty = 0
            if prefer_specific_convenience:
                is_major = any(ch in name for ch in MAJOR_CHAINS)
                is_generic = name in GENERIC_CONVENIENCE_NAMES
                if is_generic:
                    penalty = 2
                elif not is_major:
                    penalty = 1
            cands.append((d, penalty, name))

    cands.sort(key=lambda x: (round(x[0], 1), x[1], x[0]))
    seen: set[str] = set()
    out: list[dict] = []
    for d, _pen, name in cands:
        if name in seen:
            continue
        seen.add(name)
        out.append({"name": name, "km": round(d, 1)})
        if len(out) >= limit:
            break
    return out


def main() -> None:
    pbf_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "travel_monthly_gh" / "gh_data" / "japan-latest.osm.pbf"
    if not pbf_path.exists():
        print(f"ERROR: PBF file not found: {pbf_path}", file=sys.stderr)
        sys.exit(1)

    with open(FACILITIES_PATH, encoding="utf-8") as f:
        existing = json.load(f)

    t0 = time.time()
    print(f"Pass 1: scanning {pbf_path} ...", flush=True)
    nodes_found: list[tuple[str, str, float, float]] = []
    ways_found: list[tuple[str, str, list[int]]] = []
    needed_node_ids: set[int] = set()

    fp1 = (
        osmium.FileProcessor(str(pbf_path))
        .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE | osmium.osm.WAY))
        .with_filter(osmium.filter.KeyFilter("shop", "amenity", "natural", "highway", "tourism", "leisure", "name"))
    )
    for obj in fp1:
        if not obj.tags:
            continue
        cat = classify_tags(obj.tags)
        if not cat:
            continue
        name = extract_name(cat, obj.tags)
        if not name:
            continue
        if obj.is_node():
            if obj.location.valid():
                nodes_found.append((cat, name, obj.location.lat, obj.location.lon))
        elif obj.is_way() and len(obj.nodes) > 0:
            refs = [nd.ref for nd in itertools.islice(obj.nodes, 8)]
            ways_found.append((cat, name, refs))
            needed_node_ids.update(refs)

    print(
        f"Pass 1 done ({time.time() - t0:.1f}s): nodes={len(nodes_found)}, ways={len(ways_found)}, needed_node_ids={len(needed_node_ids)}",
        flush=True,
    )

    t1 = time.time()
    print("Pass 2: resolving way node coordinates ...", flush=True)
    coords: dict[int, tuple[float, float]] = {}
    if needed_node_ids:
        fp2 = (
            osmium.FileProcessor(str(pbf_path))
            .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE))
            .with_filter(osmium.filter.IdFilter(needed_node_ids))
        )
        for n in fp2:
            if n.location.valid():
                coords[n.id] = (n.location.lat, n.location.lon)
    print(f"Pass 2 done ({time.time() - t1:.1f}s): resolved={len(coords)}", flush=True)

    buckets: dict[str, list[tuple[str, float, float]]] = {
        "ic": [],
        "restArea": [],
        "onsen": [],
        "convenience": [],
    }
    for cat, name, lat, lon in nodes_found:
        buckets[cat].append((name, lat, lon))

    for cat, name, refs in ways_found:
        pts = [coords[r] for r in refs if r in coords]
        if not pts:
            continue
        lat = sum(p[0] for p in pts) / len(pts)
        lon = sum(p[1] for p in pts) / len(pts)
        buckets[cat].append((name, lat, lon))

    print(
        "Buckets total -> "
        f"IC={len(buckets['ic'])}, restArea={len(buckets['restArea'])}, "
        f"onsen={len(buckets['onsen'])}, convenience={len(buckets['convenience'])}",
        flush=True,
    )

    updated = {}
    for pid, entry in existing.items():
        lat = entry.get("lat")
        lng = entry.get("lng")
        if lat is None or lng is None:
            updated[pid] = entry
            continue
        updated[pid] = {
            "ics": pick_nearest(buckets["ic"], lat, lng, max_km=50.0, limit=2),
            "restAreas": pick_nearest(buckets["restArea"], lat, lng, max_km=45.0, limit=2),
            "onsens": pick_nearest(buckets["onsen"], lat, lng, max_km=35.0, limit=2),
            "conveniences": pick_nearest(
                buckets["convenience"],
                lat,
                lng,
                max_km=25.0,
                limit=2,
                prefer_specific_convenience=True,
            ),
            "lat": lat,
            "lng": lng,
        }

    with open(FACILITIES_PATH, "w", encoding="utf-8") as f:
        json.dump(updated, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Updated {FACILITIES_PATH} ({len(updated)} entries) in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
