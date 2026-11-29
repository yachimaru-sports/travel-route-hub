# TRAVEL ROUTE HUB 連携・ASP追加・運用ガイド

## 1. 大会サイト（OUTDOOR RACE HUB）からのディープリンク連携

既存の大会情報サイト（`OUTDOOR RACE HUB`）で「大会を選ぶ → 移動手段・宿を決める」導線をつなぐ場合は、以下のURLクエリパラメータ付きリンクを大会詳細モーダル等に配置するだけで、自宅から大会会場までの最適移動ルート・最寄り駅/空港・現地宿が一発で表示されます。

### 対応URLパラメータ一覧

| パラメータ | 説明 | 例 |
| :--- | :--- | :--- |
| `from` | 出発地（省略すると利用者がブラウザに登録した「自宅」を自動使用） | `東広島市` または `広島駅` |
| `fromLat` / `fromLng` | 出発地の緯度・経度（任意） | `34.4264` / `132.7433` |
| `to` | 本来の目的地名（大会開催地・観光地・市町村・駅名） | `白馬村` または `長野県` |
| `toLat` / `toLng` | 目的地の緯度・経度（指定すると最寄り駅・空港の特定精度が最大化されます） | `36.6983` / `137.8622` |
| `toPref` | 目的地の都道府県名 | `長野県` |
| `date` | 出発日（`YYYY-MM-DD`形式。大会前日などを渡すと便利です） | `2026-08-15` |
| `nights` | 泊数（`0`〜`14`） | `1` |
| `people` | 人数（`1`〜`10`） | `2` |
| `roundTrip` | 往復フラグ（`1`: 往復, `0`: 片道） | `1` |
| `event` | 大会・イベント名（上部に大会遠征バナーを表示） | `白馬国際クラシック` |
| `tab` | 初期表示タブ（`planner` / `sales` / `holidays`） | `planner` |

### 呼び出しリンク例（React / TypeScript側）

```ts
const travelUrl = new URL('https://<ユーザー名>.github.io/travel-route-hub/');
// from を省略すれば、ユーザー自身が保存した「自宅」が出発地になります
travelUrl.searchParams.set('to', event.location || event.prefecture);
if (event.lat && event.lng) {
  travelUrl.searchParams.set('toLat', String(event.lat));
  travelUrl.searchParams.set('toLng', String(event.lng));
}
if (event.prefecture) travelUrl.searchParams.set('toPref', event.prefecture);
travelUrl.searchParams.set('date', event.date); // 例: "2026-08-15"
travelUrl.searchParams.set('nights', '1');
travelUrl.searchParams.set('people', '2');
travelUrl.searchParams.set('event', event.title);
```

---

## 2. ASP審査通過後のアフィリエイトリンク追加方法

公開後、A8.net / バリューコマース / アクセストレード等で **WILLER TRAVEL / じゃらん / Trip.com / エアトリ / Agoda** の提携承認が下りたら、`src/data/affiliates.json` を編集してプッシュするだけで UI に自動反映されます。

### 手順
1. `src/data/affiliates.json` を開く
2. 該当サービスの `"enabled": false` を `"enabled": true` に変更
3. `"affiliateUrlTemplate"` にASP管理画面で発行したリンクURLを設定する
4. 必要に応じて `{{FROM}}`, `{{TO}}`, `{{DATE}}`, `{{PEOPLE}}` プレースホルダーを利用可能

```json
{
  "id": "willer",
  "name": "WILLER TRAVEL",
  "category": "bus",
  "enabled": true,
  "affiliateUrlTemplate": "https://px.a8.net/svt/ejp?a8mat=XXXXXX",
  "badge": "人気3列シート",
  "description": "2ヶ月前からの早期予約・リラックスシート比較"
}
```

---

## 3. SEO・公開URLの設定変更

独自ドメインや別ユーザー名の GitHub Pages で公開する場合は、以下の環境変数またはコード内のサイトURLを変更してください。

- `scripts/generate_seo.mjs` 内の `SITE_URL`（または GitHub Actions の環境変数 `SITE_URL`）
- `scripts/post_to_x.mjs` 内の `SITE_URL`（または GitHub Actions の環境変数 `SITE_URL`）
