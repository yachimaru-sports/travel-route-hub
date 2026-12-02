import React, { useEffect, useState } from 'react';
import { Check, Home, MapPin, X } from 'lucide-react';
import { PlacePoint } from '../types';
import { POPULAR_ORIGIN_PLACES } from '../utils/placeSearch';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';

interface HomePlaceModalProps {
  isOpen: boolean;
  homePlace: PlacePoint;
  onSave: (place: PlacePoint) => void;
  onClose: () => void;
}

export const HomePlaceModal: React.FC<HomePlaceModalProps> = ({
  isOpen,
  homePlace,
  onSave,
  onClose,
}) => {
  const [draftPlace, setDraftPlace] = useState<PlacePoint>(homePlace);

  useEffect(() => {
    if (isOpen) {
      setDraftPlace(homePlace);
    }
  }, [isOpen, homePlace]);

  if (!isOpen) return null;

  const handleSave = () => {
    onSave(draftPlace);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="自宅の登録・変更"
    >
      <div
        className="animate-fadeIn w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Home className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                自宅（基本の出発地）を設定・変更
              </h3>
              <p className="text-xs text-slate-500">
                保存すると次回からこの場所を出発地として自動比較します
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
            <span className="font-bold text-emerald-800">選択中の自宅：</span>
            <span className="font-extrabold text-emerald-950">
              {draftPlace.prefecture} {draftPlace.name}
            </span>
          </div>

          <PlaceAutocompleteInput
            id="modal-home-place"
            label="市町村名・最寄り駅名・住所を入力して候補から選択"
            placeholder="例：高松市、岡山市、新宿駅、札幌市"
            value={draftPlace}
            mode="origin"
            savedHomePlace={homePlace}
            onSelect={(place) => setDraftPlace(place)}
          />

          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-600">
              よく使われる主要エリアから選ぶ：
            </p>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_ORIGIN_PLACES.map((p) => {
                const active = draftPlace.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDraftPlace(p)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
          >
            <Check className="h-4 w-4" />
            <span>この場所を自宅に保存</span>
          </button>
        </div>
      </div>
    </div>
  );
};
