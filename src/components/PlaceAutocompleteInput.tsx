import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Plane, Search, Sparkles, Train, X } from 'lucide-react';
import { PlaceKind, PlacePoint } from '../types';
import {
  POPULAR_ORIGIN_PLACES,
  searchLocalPlaces,
  searchRemoteGsiPlaces,
} from '../utils/placeSearch';

interface PlaceAutocompleteInputProps {
  id: string;
  label: string;
  placeholder: string;
  value: PlacePoint;
  onSelect: (place: PlacePoint) => void;
  mode: 'origin' | 'destination';
  savedHomePlace?: PlacePoint | null;
  recentPlaces?: PlacePoint[];
  compact?: boolean;
}

const KIND_ICON: Record<PlaceKind, React.ReactNode> = {
  station: <Train className="h-3.5 w-3.5 text-[#0F766E]" />,
  airport: <Plane className="h-3.5 w-3.5 text-[#0284C7]" />,
  spot: <Sparkles className="h-3.5 w-3.5 text-amber-600" />,
  address: <MapPin className="h-3.5 w-3.5 text-[#0062E3]" />,
  city: <MapPin className="h-3.5 w-3.5 text-slate-500" />,
};

const KIND_LABEL: Record<PlaceKind, string> = {
  station: '主要駅',
  airport: '空港',
  spot: '観光・エリア',
  address: '全国住所',
  city: '都市',
};

export const PlaceAutocompleteInput: React.FC<PlaceAutocompleteInputProps> = ({
  id,
  label,
  placeholder,
  value,
  onSelect,
  mode,
  savedHomePlace,
  recentPlaces = [],
  compact = false,
}) => {
  const [inputText, setInputText] = useState(value.name);
  const [open, setOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [remotePlaces, setRemotePlaces] = useState<PlacePoint[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setInputText(value.name);
      setHasTyped(false);
    }
  }, [value.name, isEditing]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsEditing(false);
        setHasTyped(false);
        setInputText(value.name);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [value.name]);

  const queryForSearch = isEditing && hasTyped ? inputText.trim() : '';
  const localCandidates = queryForSearch
    ? searchLocalPlaces(queryForSearch, 8)
    : mode === 'origin'
    ? [
        ...(savedHomePlace ? [savedHomePlace] : []),
        ...POPULAR_ORIGIN_PLACES.filter((p) => p.id !== savedHomePlace?.id),
      ].slice(0, 7)
    : recentPlaces.slice(0, 8);

  useEffect(() => {
    if (!open || !isEditing || queryForSearch.length < 2) {
      setRemotePlaces([]);
      setLoadingRemote(false);
      return;
    }

    const controller = new AbortController();
    setLoadingRemote(true);
    const timer = window.setTimeout(async () => {
      const hits = await searchRemoteGsiPlaces(queryForSearch, controller.signal);
      if (!controller.signal.aborted) {
        setRemotePlaces(hits);
        setLoadingRemote(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, isEditing, queryForSearch]);

  const mergedCandidates = React.useMemo(() => {
    const seen = new Set(localCandidates.map((p) => `${p.prefecture}:${p.name}`));
    const filteredRemote = remotePlaces.filter(
      (r) => !seen.has(`${r.prefecture}:${r.name}`)
    );
    return [...localCandidates, ...filteredRemote].slice(0, 12);
  }, [localCandidates, remotePlaces]);

  const handleChoose = (place: PlacePoint) => {
    onSelect(place);
    setInputText(place.name);
    setIsEditing(false);
    setHasTyped(false);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className={`${compact ? 'mb-1' : 'mb-1.5'} flex items-center justify-between gap-2`}>
        <label
          htmlFor={id}
          className={`block whitespace-nowrap font-bold tracking-wide text-slate-700 ${
            compact ? 'text-xs' : 'text-xs sm:text-sm'
          }`}
        >
          {label}
        </label>
        <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
          {value.prefecture}
        </span>
      </div>

      <div className="relative flex items-center">
        <Search
          className={`pointer-events-none absolute h-4 w-4 text-slate-400 ${
            compact ? 'left-3' : 'left-3.5'
          }`}
        />
        <input
          id={id}
          type="text"
          value={inputText}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={(e) => {
            setOpen(true);
            setIsEditing(true);
            setHasTyped(false);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setInputText(e.target.value);
            setIsEditing(true);
            setHasTyped(true);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setIsEditing(false);
              setHasTyped(false);
              setInputText(value.name);
            } else if (e.key === 'Enter' && open && mergedCandidates.length > 0) {
              e.preventDefault();
              handleChoose(mergedCandidates[0]);
            }
          }}
          className={
            compact
              ? 'h-10 w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-8 text-sm font-bold text-slate-900 outline-none transition-colors focus:border-[#0062E3] focus:bg-white focus:ring-2 focus:ring-[#0062E3]/15'
              : 'h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm font-bold text-slate-900 outline-none transition-colors focus:border-[#0062E3] focus:bg-white focus:ring-2 focus:ring-[#0062E3]/15 sm:text-base'
          }
        />
        {isEditing && inputText.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setInputText('');
              setOpen(true);
              setIsEditing(true);
              setHasTyped(false);
            }}
            aria-label="入力をクリア"
            className="absolute right-2.5 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="animate-fadeIn absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-xs font-bold text-slate-600">
            <span>
              {queryForSearch
                ? `「${queryForSearch}」の候補`
                : mode === 'origin'
                ? '自宅・よく使う主要駅'
                : '最近の目的地（入力履歴）'}
            </span>
            {loadingRemote && (
              <span className="inline-flex items-center gap-1 text-xs text-[#0062E3]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                全国検索中
              </span>
            )}
          </div>

          {mergedCandidates.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-slate-500">
              {loadingRemote
                ? '全国の地名を検索しています...'
                : !queryForSearch && mode === 'destination'
                ? 'まだ入力履歴がありません。駅名・市町村名・観光地名を入力してください。'
                : '候補が見つかりません。市町村名・駅名・観光地名で入力してください。'}
            </div>
          ) : (
            <ul className="mt-1 space-y-0.5">
              {mergedCandidates.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleChoose(item);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-sky-50/80"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                        {KIND_ICON[item.kind]}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {item.name}
                          {savedHomePlace && item.id === savedHomePlace.id && (
                            <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              自宅
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {item.prefecture}
                          {item.subtitle ? ` · ${item.subtitle}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                      {KIND_LABEL[item.kind]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
