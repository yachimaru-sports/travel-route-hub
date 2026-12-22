import React, { useMemo, useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { PlacePoint } from '../types';
import { VenueFacilities } from '../utils/osrmLookup';
import {
  buildGoogleMapsDrivingUrl,
  buildGoogleMapsPlaceSearchUrl,
  CarRouteStops,
  DRIVEPLAZA_URL,
} from '../utils/deepSearchLinks';

interface CarRouteSupportPanelProps {
  fromPlace: PlacePoint;
  toPlace: PlacePoint;
  venueFacilities: VenueFacilities | null;
  compact?: boolean;
}

export const CarRouteSupportPanel: React.FC<CarRouteSupportPanelProps> = ({
  fromPlace,
  toPlace,
  venueFacilities,
  compact = false,
}) => {
  const [includeRestArea, setIncludeRestArea] = useState(true);
  const [includeConvenience, setIncludeConvenience] = useState(true);
  const [includeOnsen, setIncludeOnsen] = useState(true);

  const restArea = venueFacilities?.restAreas?.[0] ?? null;
  const convenience = venueFacilities?.conveniences?.[0] ?? null;
  const onsen = venueFacilities?.onsens?.[0] ?? null;

  const activeStops: CarRouteStops = useMemo(
    () => ({
      restAreaName: includeRestArea && restArea ? restArea.name : undefined,
      convenienceName: includeConvenience && convenience ? convenience.name : undefined,
      onsenName: includeOnsen && onsen ? onsen.name : undefined,
    }),
    [includeRestArea, restArea, includeConvenience, convenience, includeOnsen, onsen]
  );

  const selectedStopCount = useMemo(() => {
    let count = 0;
    if (activeStops.restAreaName) count += 1;
    if (activeStops.convenienceName) count += 1;
    if (activeStops.onsenName) count += 1;
    return count;
  }, [activeStops]);

  const mapsUrl = useMemo(
    () => buildGoogleMapsDrivingUrl(fromPlace, toPlace, activeStops),
    [fromPlace, toPlace, activeStops]
  );

  const routePreviewText = useMemo(() => {
    if (selectedStopCount === 0) return '出発地 → 現地（直行）';
    const parts = ['出発地'];
    if (activeStops.restAreaName) parts.push('道の駅・SA');
    if (activeStops.convenienceName) parts.push('コンビニ');
    parts.push('現地');
    if (activeStops.onsenName) parts.push('温泉');
    return parts.join(' → ');
  }, [selectedStopCount, activeStops]);

  const hasAnyRouteStop = Boolean(restArea || convenience || onsen);

  return (
    <div className="flex w-full flex-col gap-2">
      {venueFacilities && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-amber-950">
          {venueFacilities.ics.length > 0 && (
            <div className="mb-2 border-b border-amber-200/70 pb-1.5">
              <span className="font-extrabold">現地サポート：</span>
              {compact ? (
                <span>
                  IC={venueFacilities.ics[0].name}({venueFacilities.ics[0].km}km)
                </span>
              ) : (
                <span>
                  最寄りIC=
                  {venueFacilities.ics.map((x) => `${x.name}(${x.km}km)`).join('・')}
                </span>
              )}
            </div>
          )}

          {hasAnyRouteStop && (
            <>
              <div className="mb-1.5 text-[11px] font-extrabold text-amber-900">
                Googleマップのナビ経由地（チェック順にルート作成）
              </div>
              <ul className="space-y-1.5">
                {restArea && (
                  <li className="flex items-start justify-between gap-2">
                    <label className="flex min-w-0 cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={includeRestArea}
                        onChange={(e) => setIncludeRestArea(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-amber-400 accent-amber-600"
                      />
                      <span className="min-w-0 break-words">
                        <span className="font-bold text-amber-900">① 道の駅・SA（往路）</span>：
                        {restArea.name}({restArea.km}km)
                      </span>
                    </label>
                    <a
                      href={buildGoogleMapsPlaceSearchUrl(restArea.name, toPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-amber-200 bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-100"
                      title={`${restArea.name}をGoogleマップで表示`}
                    >
                      <span>地図</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </li>
                )}

                {convenience ? (
                  <li className="flex items-start justify-between gap-2">
                    <label className="flex min-w-0 cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={includeConvenience}
                        onChange={(e) => setIncludeConvenience(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-amber-400 accent-amber-600"
                      />
                      <span className="min-w-0 break-words">
                        <span className="font-bold text-amber-900">② コンビニ（往路買出）</span>：
                        {convenience.name}({convenience.km}km)
                        {convenience.km >= 3 && (
                          <span className="ml-1 font-bold text-amber-700">
                            {compact ? '※事前調達推奨' : '※会場周辺に少ないため事前調達推奨'}
                          </span>
                        )}
                      </span>
                    </label>
                    <a
                      href={buildGoogleMapsPlaceSearchUrl(convenience.name, toPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-amber-200 bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-100"
                      title={`${convenience.name}をGoogleマップで表示`}
                    >
                      <span>地図</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </li>
                ) : (
                  <li className="pl-5 text-[11px] font-medium text-amber-800">
                    ※会場周辺{compact ? '' : '15km圏内'}にコンビニなし（事前調達推奨）
                  </li>
                )}

                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span className="min-w-0 break-words">
                    <span className="font-bold text-amber-900">③ 現地（目的地・必須）</span>：
                    {toPlace.name}
                  </span>
                </li>

                {onsen && (
                  <li className="flex items-start justify-between gap-2">
                    <label className="flex min-w-0 cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={includeOnsen}
                        onChange={(e) => setIncludeOnsen(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-amber-400 accent-amber-600"
                      />
                      <span className="min-w-0 break-words">
                        <span className="font-bold text-amber-900">④ 温泉（大会後）</span>：
                        {onsen.name}({onsen.km}km)
                      </span>
                    </label>
                    <a
                      href={buildGoogleMapsPlaceSearchUrl(onsen.name, toPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-amber-200 bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-100"
                      title={`${onsen.name}をGoogleマップで表示`}
                    >
                      <span>地図</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </li>
                )}
              </ul>

              <div className="mt-2 rounded-lg bg-white/80 px-2.5 py-1 text-[10px] font-bold text-amber-900">
                ナビ順：{routePreviewText}
              </div>
            </>
          )}
        </div>
      )}

      <div className={compact ? 'flex flex-col gap-2' : 'flex flex-wrap gap-2'}>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={
            compact
              ? 'flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2.5 text-sm font-bold text-white shadow-sm'
              : 'inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#B45309]'
          }
        >
          <span>
            {selectedStopCount > 0
              ? `Googleマップでルート表示（経由地${selectedStopCount}件込）`
              : 'Googleマップでルート表示（直行・条件入力済）'}
          </span>
          <ExternalLink className="h-4 w-4 shrink-0" />
        </a>
        <a
          href={DRIVEPLAZA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={
            compact
              ? 'flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700'
              : 'inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#D97706] hover:text-[#B45309]'
          }
        >
          <span>ドラぷら高速料金検索</span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
        </a>
      </div>
    </div>
  );
};
