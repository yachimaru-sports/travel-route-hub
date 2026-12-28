import json
import math
from pathlib import Path
from collections import defaultdict, deque

ROOT = Path(__file__).resolve().parent.parent
STATIONS_PATH = ROOT / "src" / "data" / "stations.json"
OUT_PATH = ROOT / "src" / "data" / "railGraph.json"

with open(STATIONS_PATH, encoding="utf-8") as f:
    stations = json.load(f)

station_map = {s["id"]: s for s in stations}

def haversine_km(a_id: str, b_id: str) -> float:
    a, b = station_map[a_id], station_map[b_id]
    R = 6371.0
    lat1, lon1, lat2, lon2 = map(math.radians, [a["lat"], a["lng"], b["lat"], b["lng"]])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

# 路線種別ごとのデフォルト設定: (直線→営業キロ係数, 表定速度km/h, 最小停車時間分)
MODE_PARAMS = {
    "shinkansen_express": (1.13, 225.0, 2.0),  # のぞみ・はやぶさ・かがやき等
    "shinkansen": (1.13, 155.0, 3.0),          # こだま・各駅停車・ミニ新幹線
    "limited_express": (1.22, 74.0, 3.0),      # 在来線特急
    "local": (1.24, 48.0, 3.0),                # 快速・普通・連絡線
}

# 隣接駅間の実営業キロ・実所要時間の上書き（精度重視の主要幹線・難所・海峡）
EXACT_SEGMENTS = {
    ("tokyo", "shinagawa", "shinkansen"): (6.8, 7),
    ("tokyo", "shinagawa", "shinkansen_express"): (6.8, 7),
    ("shinagawa", "shinyokohama", "shinkansen"): (22.0, 11),
    ("shinagawa", "shinyokohama", "shinkansen_express"): (22.0, 11),
    ("shinyokohama", "nagoya", "shinkansen_express"): (337.2, 82),
    ("nagoya", "kyoto", "shinkansen_express"): (147.6, 34),
    ("kyoto", "shinosaka", "shinkansen_express"): (39.0, 14),
    ("shinosaka", "shinkobe", "shinkansen_express"): (36.9, 13),
    ("shinkobe", "okayama", "shinkansen_express"): (143.4, 32),
    ("okayama", "fukuyama", "shinkansen_express"): (58.3, 16),
    ("fukuyama", "hiroshima", "shinkansen_express"): (103.4, 24),
    ("hiroshima", "kokura", "shinkansen_express"): (213.6, 48),
    ("kokura", "hakata", "shinkansen_express"): (67.2, 16),
    ("okayama", "shinkurashiki", "shinkansen"): (25.2, 11),
    ("shinkurashiki", "fukuyama", "shinkansen"): (33.1, 14),
    ("fukuyama", "shinonomichi", "shinkansen"): (17.8, 8),
    ("shinonomichi", "mihara", "shinkansen"): (11.5, 6),
    ("mihara", "higashihiroshima", "shinkansen"): (32.2, 13),
    ("higashihiroshima", "hiroshima", "shinkansen"): (30.6, 12),
    ("shinaomori", "shinhakodatehokuto", "shinkansen_express"): (148.8, 57),
    ("shinaomori", "shinhakodatehokuto", "shinkansen"): (148.8, 61),
    ("shinhakodatehokuto", "hakodate", "local"): (17.9, 19),
    ("shinhakodatehokuto", "muroran", "limited_express"): (173.4, 120),
    ("muroran", "tomakomai", "limited_express"): (55.6, 42),
    ("tomakomai", "shinchitosekuko", "limited_express"): (25.0, 22),
    ("shinchitosekuko", "sapporo", "limited_express"): (46.6, 37),
    ("sapporo", "asahikawa", "limited_express"): (136.8, 85),
    ("asahikawa", "wakkanai", "limited_express"): (259.4, 225),
    ("asahikawa", "kitami", "limited_express"): (181.0, 175),
    ("kitami", "abashiri", "limited_express"): (53.0, 48),
    ("tomakomai", "obihiro", "limited_express"): (159.0, 120),
    ("obihiro", "kushiro", "limited_express"): (128.3, 98),
    ("okayama", "sakaide", "limited_express"): (38.4, 34),
    ("sakaide", "takamatsu", "limited_express"): (21.3, 16),
    ("sakaide", "utazu", "limited_express"): (4.6, 5),
    ("utazu", "marugame", "limited_express"): (2.8, 4),
    ("marugame", "kotohira", "limited_express"): (14.1, 14),
    ("kotohira", "awaikeda", "limited_express"): (27.3, 27),
    ("awaikeda", "oboke", "limited_express"): (19.6, 18),
    ("oboke", "gomen", "limited_express"): (49.4, 43),
    ("gomen", "kochi", "limited_express"): (10.7, 10),
    ("utazu", "kanonji", "limited_express"): (30.2, 23),
    ("kanonji", "iyomishima", "limited_express"): (17.9, 14),
    ("iyomishima", "niihama", "limited_express"): (26.6, 21),
    ("niihama", "iyo-saijo", "limited_express"): (12.6, 10),
    ("iyo-saijo", "imabari", "limited_express"): (30.4, 24),
    ("imabari", "matsuyama", "limited_express"): (49.6, 40),
    ("matsuyama", "iyo-ozu", "limited_express"): (48.2, 36),
    ("iyo-ozu", "yawatahama", "limited_express"): (15.7, 14),
    ("yawatahama", "uwajima", "limited_express"): (37.2, 35),
    ("takamatsu", "tokushima", "limited_express"): (74.5, 65),
    ("tokushima", "awakamojima", "limited_express"): (18.9, 18),
    ("awakamojima", "awaikeda", "limited_express"): (55.1, 52),
    ("shinshimonoseki", "kokura", "shinkansen"): (19.0, 10),
    ("shimonoseki", "kokura", "local"): (11.8, 14),
    ("shinosaka", "osaka", "local"): (3.8, 5),
    ("shinkobe", "sannomiya", "local"): (2.0, 5),
    ("okayama", "kurashiki", "limited_express"): (15.9, 12),
    ("kurashiki", "niimi", "limited_express"): (64.4, 58),
    ("niimi", "yonago", "limited_express"): (74.2, 62),
    ("yonago", "matsue", "limited_express"): (28.9, 24),
    ("matsue", "izumoshi", "limited_express"): (32.7, 27),
    ("tsuruga", "kyoto", "limited_express"): (94.1, 54),
    ("tsuruga", "maibara", "limited_express"): (45.9, 32),
    ("shintosu", "saga", "limited_express"): (23.7, 15),
    ("saga", "takeoonsen", "limited_express"): (28.0, 21),
}

# 路線定義（路線名, mode, 駅IDリスト）
CORRIDORS = [
    # 1. 新幹線（各駅）
    ("東海道・山陽新幹線", "shinkansen", [
        "tokyo", "shinagawa", "shinyokohama", "odawara", "atami", "mishima",
        "shin-fuji", "shizuoka", "kakegawa", "hamamatsu", "toyohashi", "mikawaanjo",
        "nagoya", "gifuhashima", "maibara", "kyoto", "shinosaka", "shinkobe",
        "nishiakashi", "himeji", "aioi", "okayama", "shinkurashiki", "fukuyama",
        "shinonomichi", "mihara", "higashihiroshima", "hiroshima", "shiniwakuni",
        "tokuyama", "shinyamaguchi", "asa", "shinshimonoseki", "kokura", "hakata"
    ]),
    ("東海道・山陽新幹線(のぞみ)", "shinkansen_express", [
        "tokyo", "shinagawa", "shinyokohama", "nagoya", "kyoto", "shinosaka",
        "shinkobe", "himeji", "okayama", "fukuyama", "hiroshima", "tokuyama",
        "shinyamaguchi", "kokura", "hakata"
    ]),
    ("九州新幹線", "shinkansen", [
        "hakata", "shintosu", "kurume", "chikugofunagoya", "shinoomuta",
        "shintamana", "kumamoto", "shinyatsushiro", "shinminamata",
        "izumi-kagoshima", "sendai-kagoshima", "kagoshimachuo"
    ]),
    ("九州新幹線(さくら/みずほ)", "shinkansen_express", [
        "hakata", "kurume", "kumamoto", "kagoshimachuo"
    ]),
    ("西九州新幹線", "shinkansen", [
        "takeoonsen", "ureshinoonsen", "shinomura", "isahaya", "nagasaki"
    ]),
    ("東北・北海道新幹線", "shinkansen", [
        "tokyo", "ueno", "omiya", "oyama", "utsunomiya", "nasushiobara",
        "shinshirakawa", "koriyama", "fukushima", "shiroishizao", "sendai",
        "furukawa", "ichinoseki", "kitakami", "hanamaki", "morioka",
        "hachinohe", "shichinohetowada", "shinaomori", "shinhakodatehokuto"
    ]),
    ("東北・北海道新幹線(はやぶさ)", "shinkansen_express", [
        "tokyo", "ueno", "omiya", "sendai", "morioka", "hachinohe",
        "shinaomori", "shinhakodatehokuto"
    ]),
    ("山形新幹線", "shinkansen", [
        "fukushima", "yonezawa", "yamagata", "tendo", "shinjo"
    ]),
    ("秋田新幹線", "shinkansen", [
        "morioka", "tazawako", "kakunodate", "omagari", "akita"
    ]),
    ("上越新幹線", "shinkansen", [
        "omiya", "kumagaya", "honjowaseda", "takasaki", "jomokogen",
        "echigoyuzawa", "urasa", "nagaoka", "tsubamesanjo", "niigata"
    ]),
    ("上越新幹線(とき)", "shinkansen_express", [
        "omiya", "takasaki", "echigoyuzawa", "nagaoka", "niigata"
    ]),
    ("北陸新幹線", "shinkansen", [
        "takasaki", "karuizawa", "sakudaira", "ueda", "nagano", "iiyama",
        "joetsumyoko", "itoigawa", "kurobeunazukionsen", "toyama", "shintakaoka",
        "kanazawa", "komatsu", "kagaonsen", "fukui", "echizentakefu", "tsuruga"
    ]),
    ("北陸新幹線(かがやき)", "shinkansen_express", [
        "omiya", "nagano", "toyama", "kanazawa", "fukui", "tsuruga"
    ]),

    # 2. 北海道在来線特急網
    ("JR函館線・千歳線・室蘭線", "limited_express", [
        "hakodate", "shinhakodatehokuto", "muroran", "tomakomai", "shinchitosekuko", "sapporo"
    ]),
    ("JR函館本線(山線)", "local", [
        "shinhakodatehokuto", "kutchan", "otaru", "sapporo"
    ]),
    ("JR函館・宗谷本線", "limited_express", [
        "sapporo", "asahikawa", "wakkanai"
    ]),
    ("JR石北本線", "limited_express", [
        "asahikawa", "kitami", "abashiri"
    ]),
    ("JR富良野線", "local", [
        "asahikawa", "furano", "obihiro"
    ]),
    ("JR石勝線・根室本線", "limited_express", [
        "shinchitosekuko", "tomakomai", "obihiro", "kushiro", "nemuro"
    ]),

    # 3. 東北在来線・私鉄連絡
    ("奥羽本線・青い森鉄道", "limited_express", [
        "hachinohe", "misawa", "aomori", "shinaomori", "hirosaki", "odate", "noshiro", "akita"
    ]),
    ("奥羽・北上線", "local", [
        "akita", "omagari", "yokote", "kitakami"
    ]),
    ("羽越本線", "limited_express", [
        "akita", "sakata", "tsuruoka", "murakami", "niigata"
    ]),
    ("山田線・三陸鉄道", "local", [
        "morioka", "miyako"
    ]),
    ("仙石・石巻線", "local", [
        "sendai", "ishinomaki"
    ]),
    ("磐越西線", "local", [
        "koriyama", "aizuwakamatsu", "niigata"
    ]),
    ("常磐線", "limited_express", [
        "ueno", "tsuchiura", "mito", "hitachi", "iwaki", "sendai"
    ]),

    # 4. 関東・甲信越・伊豆・東海道在来線
    ("総武・成田線", "limited_express", [
        "tokyo", "chiba", "narita", "chosi"
    ]),
    ("内房線", "limited_express", [
        "chiba", "kisarazu", "tateyama"
    ]),
    ("日光線", "local", [
        "utsunomiya", "nikko"
    ]),
    ("上越・両毛線", "local", [
        "takasaki", "maebashi", "minakami", "echigoyuzawa"
    ]),
    ("首都圏JR・私鉄", "local", [
        "tokyo", "shinjuku", "ikebukuro", "omiya"
    ]),
    ("渋谷・横浜・湘南", "local", [
        "shinagawa", "yokohama", "kamakura", "odawara"
    ]),
    ("渋谷・新宿・西武秩父", "local", [
        "shibuya", "shinjuku", "ikebukuro", "chichibu"
    ]),
    ("小田急・御殿場線", "local", [
        "shinjuku", "hadano", "odawara", "gotemba", "mishima"
    ]),
    ("中央本線・篠ノ井線", "limited_express", [
        "tokyo", "shinjuku", "tachikawa", "hachioji", "otsuki", "kofu",
        "kobuchizawa", "chino", "shiojiri", "matsumoto", "nagano"
    ]),
    ("青梅線", "local", [
        "tachikawa", "ome"
    ]),
    ("富士急行線", "limited_express", [
        "otsuki", "kawaguchiko"
    ]),
    ("大糸線", "limited_express", [
        "matsumoto", "hakuba", "itoigawa"
    ]),
    ("信越線・えちごトキめき鉄道", "local", [
        "nagaoka", "naoezsu", "joetsumyoko"
    ]),
    ("飯田線・中央西線", "limited_express", [
        "nagoya", "kanayama", "tajimi", "nakatsugawa", "shiojiri"
    ]),
    ("飯田線", "local", [
        "toyohashi", "iida", "shiojiri"
    ]),
    ("伊東・伊豆急行線", "limited_express", [
        "atami", "ito", "shimoda"
    ]),

    # 5. 北陸・岐阜・三重・関西・紀伊半島
    ("高山本線", "limited_express", [
        "nagoya", "gifu", "takayama", "toyama"
    ]),
    ("七尾線", "limited_express", [
        "kanazawa", "nanao"
    ]),
    ("北陸本線・小浜線", "limited_express", [
        "maibara", "nagahama", "tsuruga"
    ]),
    ("小浜線", "local", [
        "tsuruga", "obama", "maizuru"
    ]),
    ("湖西・北陸特急(サンダーバード等)", "limited_express", [
        "osaka", "shinosaka", "kyoto", "tsuruga"
    ]),
    ("東海道線(名古屋〜大阪)", "local", [
        "nagoya", "gifu", "maibara", "kusatsu", "otsu", "kyoto", "shinosaka", "osaka", "sannomiya", "nishiakashi", "himeji"
    ]),
    ("関西・紀勢線(南紀)", "limited_express", [
        "nagoya", "yokkaichi", "tsu", "matsusaka", "iseshi", "owase", "kumanoshi", "shingu"
    ]),
    ("きのくに線(くろしお)", "limited_express", [
        "shinosaka", "osaka", "tennoji", "kansaiairport-st", "wakayama", "tanabe", "shirahama", "shingu"
    ]),
    ("大和路線・近鉄連絡", "local", [
        "osaka", "tennoji", "nara", "kashihara", "kyoto"
    ]),
    ("近鉄大阪・伊勢連絡", "limited_express", [
        "kashihara", "tsu", "iseshi"
    ]),
    ("山陰本線・福知山線・丹後", "limited_express", [
        "kyoto", "fukuchiyama", "maizuru", "amanohashidate", "toyooka", "kinosakionsen", "tottori", "kurayoshi", "yonago", "matsue", "izumoshi", "oda", "hamada", "masuda", "hagi", "shinshimonoseki"
    ]),
    ("福知山線(こうのとり)", "limited_express", [
        "osaka", "shinosaka", "fukuchiyama"
    ]),
    ("新幹線-在来線連絡(新大阪-大阪)", "local", ["shinosaka", "osaka"]),
    ("新幹線-在来線連絡(新神戸-三ノ宮)", "local", ["shinkobe", "sannomiya"]),
    ("新幹線-在来線連絡(新倉敷-倉敷)", "local", ["shinkurashiki", "kurashiki"]),
    ("新幹線-在来線連絡(新尾道-尾道)", "local", ["shinonomichi", "onomichi"]),
    ("新幹線-在来線連絡(新岩国-岩国)", "local", ["shiniwakuni", "iwakuni"]),
    ("新幹線-在来線連絡(新下関-下関)", "local", ["shinshimonoseki", "shimonoseki"]),
    ("山陰連絡(京都-山陰本線)", "local", ["osaka", "sannomiya"]),

    # 6. 中国・四国・本四連絡
    ("伯備線(やくも)", "limited_express", [
        "okayama", "kurashiki", "niimi", "yonago"
    ]),
    ("津山・因美線", "local", [
        "okayama", "tsuyama", "tottori"
    ]),
    ("芸備線", "local", [
        "niimi", "miyoshi", "hiroshima"
    ]),
    ("山陽本線(岡山〜下関)・呉線", "local", [
        "okayama", "kurashiki", "fukuyama", "onomichi", "mihara", "kure", "hiroshima", "iwakuni", "tokuyama", "shinyamaguchi", "asa", "shimonoseki"
    ]),
    ("山口線(スーパーおき)", "limited_express", [
        "shinyamaguchi", "yamaguchi", "tsuwano", "masuda"
    ]),
    ("瀬戸大橋線・土讃線(南風)", "limited_express", [
        "okayama", "sakaide", "utazu", "marugame", "kotohira", "awaikeda", "oboke", "gomen", "kochi"
    ]),
    ("予讃線(しおかぜ・宇和海)", "limited_express", [
        "takamatsu", "sakaide", "utazu", "kanonji", "iyomishima", "niihama", "iyo-saijo", "imabari", "matsuyama", "iyo-ozu", "yawatahama", "uwajima"
    ]),
    ("高徳・鳴門・徳島・牟岐線", "limited_express", [
        "takamatsu", "naruto", "tokushima", "awakamojima", "awaikeda"
    ]),
    ("牟岐線(むろと)", "limited_express", [
        "tokushima", "anan", "kaifu"
    ]),
    ("土讃・土佐くろしお鉄道(あしずり)", "limited_express", [
        "kochi", "susaki", "kubokawa", "nakamura", "sukumo"
    ]),

    # 7. 九州在来線特急網
    ("関門連絡(在来線)", "local", [
        "shimonoseki", "kokura"
    ]),
    ("鹿児島本線(ソニック・きらめき)", "limited_express", [
        "kokura", "ororio", "hakata", "shintosu", "kurume"
    ]),
    ("長崎・佐世保線(リレーかもめ・みどり)", "limited_express", [
        "shintosu", "saga", "takeoonsen", "sasebo"
    ]),
    ("唐津・筑肥線", "local", [
        "hakata", "karatsu", "saga"
    ]),
    ("久大本線(ゆふいんの森)", "limited_express", [
        "kurume", "hita", "yufuin", "oita"
    ]),
    ("豊肥本線", "limited_express", [
        "kumamoto", "aso", "oita"
    ]),
    ("日豊本線(ソニック・にちりん・きりしま)", "limited_express", [
        "kokura", "yukuhashi", "nakatsu", "beppu", "oita", "saiki", "nobeoka", "miyazaki", "miyakonojo", "kirishimajingu", "kagoshimachuo"
    ]),
    ("肥薩・指宿枕崎線", "local", [
        "shinyatsushiro", "hitoyoshi", "kagoshimachuo", "ibusuki"
    ]),
]

edges_dict = {}
for line_name, mode, seq in CORRIDORS:
    factor, speed, min_stop = MODE_PARAMS[mode]
    for u, v in zip(seq, seq[1:]):
        if u not in station_map or v not in station_map:
            raise ValueError(f"Unknown station ID in {line_name}: {u} -> {v}")
        exact = EXACT_SEGMENTS.get((u, v, mode)) or EXACT_SEGMENTS.get((v, u, mode))
        if exact:
            km, mins = exact
        else:
            d = haversine_km(u, v)
            km = round(max(1.5, d * factor), 1)
            mins = max(3, round((km / speed) * 60 + min_stop))
        key = tuple(sorted([u, v]) + [mode])
        if key not in edges_dict or mins < edges_dict[key]["minutes"]:
            edges_dict[key] = {
                "u": u,
                "v": v,
                "km": km,
                "minutes": mins,
                "mode": mode,
                "line": line_name,
            }

edges = list(edges_dict.values())

# 連結性チェック
adj = defaultdict(list)
for e in edges:
    adj[e["u"]].append(e["v"])
    adj[e["v"]].append(e["u"])

visited = set()
q = deque([stations[0]["id"]])
visited.add(stations[0]["id"])
while q:
    cur = q.popleft()
    for nxt in adj[cur]:
        if nxt not in visited:
            visited.add(nxt)
            q.append(nxt)

missing = [s["id"] for s in stations if s["id"] not in visited]
print(f"総駅数: {len(stations)}, 連結駅数: {len(visited)}, エッジ数: {len(edges)}")
if missing:
    raise RuntimeError(f"孤立駅があります: {missing}")

with open(OUT_PATH, "w", encoding="utf-8") as f:
    json.dump({"nodes": len(stations), "edges": edges}, f, ensure_ascii=False, indent=2)
print(f"出力完了: {OUT_PATH}")
