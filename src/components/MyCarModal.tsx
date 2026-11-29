import React, { useEffect, useState } from 'react';
import { Car, Check, X } from 'lucide-react';
import { CarProfile, EtcDiscountMode, FuelType, VehicleClass } from '../types';
import {
  CAR_PRESETS,
  FUEL_TYPE_META,
  VEHICLE_CLASS_META,
} from '../utils/carProfile';

interface MyCarModalProps {
  open: boolean;
  initialProfile: CarProfile;
  onClose: () => void;
  onSave: (profile: CarProfile) => void;
}

export const MyCarModal: React.FC<MyCarModalProps> = ({
  open,
  initialProfile,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<CarProfile>(initialProfile);

  useEffect(() => {
    if (open) setDraft(initialProfile);
  }, [open, initialProfile]);

  if (!open) return null;

  const fuelMeta = FUEL_TYPE_META[draft.fuelType] || FUEL_TYPE_META.regular;

  const handleSelectFuelType = (nextFuel: FuelType) => {
    const nextMeta = FUEL_TYPE_META[nextFuel];
    setDraft((prev) => ({
      ...prev,
      fuelType: nextFuel,
      fuelPrice: nextMeta.defaultPrice,
      fuelEfficiency:
        nextFuel === 'ev'
          ? 6.5
          : prev.fuelType === 'ev'
          ? nextMeta.defaultEfficiency
          : prev.fuelEfficiency,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-fadeIn max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between bg-gradient-to-r from-[#D97706] to-[#B45309] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
              <Car className="h-4 w-4 text-white" />
            </span>
            <div>
              <h2 className="text-base font-extrabold">マイカー情報を登録</h2>
              <p className="text-[11px] text-amber-100">
                普通車・軽自動車の高速料金区分や燃費・油種を保存し、次回から自動計算します
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* 1. かんたんプリセット */}
          <div>
            <span className="mb-2 block text-xs font-bold text-slate-700">
              かんたんプリセット（1タップで入力）
            </span>
            <div className="flex flex-wrap gap-2">
              {CAR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      ...preset.profile,
                    }))
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left transition-colors hover:border-amber-400 hover:bg-amber-50"
                >
                  <span className="block text-xs font-bold text-slate-900">{preset.label}</span>
                  <span className="block text-[10px] text-slate-500">{preset.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 2. 車種区分（高速料金区分） */}
          <div>
            <span className="mb-2 block text-xs font-bold text-slate-700">
              車種区分（高速道路料金の計算に反映）
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(VEHICLE_CLASS_META) as VehicleClass[]).map((vc) => {
                const info = VEHICLE_CLASS_META[vc];
                const active = draft.vehicleClass === vc;
                return (
                  <button
                    key={vc}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, vehicleClass: vc }))}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[#D97706] bg-amber-50/80 ring-2 ring-[#D97706]/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-slate-900">{info.label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          active ? 'bg-[#D97706] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {info.tollBadge}
                      </span>
                    </div>
                    <span className="mt-1 block text-[11px] text-slate-500">{info.shortDesc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 油種 */}
          <div>
            <span className="mb-2 block text-xs font-bold text-slate-700">燃料・油種</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(FUEL_TYPE_META) as FuelType[]).map((ft) => {
                const info = FUEL_TYPE_META[ft];
                const active = draft.fuelType === ft;
                return (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => handleSelectFuelType(ft)}
                    className={`rounded-xl border px-3 py-2 text-center transition-all ${
                      active
                        ? 'border-[#0B2545] bg-[#0B2545] text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="block text-xs font-bold">{info.label}</span>
                    <span
                      className={`block text-[10px] ${
                        active ? 'text-sky-200' : 'text-slate-500'
                      }`}
                    >
                      目安 {info.defaultPrice}
                      {info.priceUnit}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. 燃費・単価・ETC・愛車名 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="car-modal-eff"
                className="mb-1 block text-[11px] font-bold text-slate-700"
              >
                実燃費 ({fuelMeta.effUnit})
              </label>
              <input
                id="car-modal-eff"
                type="number"
                min={2}
                max={60}
                step={0.5}
                value={draft.fuelEfficiency}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    fuelEfficiency: Math.max(2, Number(e.target.value) || fuelMeta.defaultEfficiency),
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 focus:border-[#D97706] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="car-modal-price"
                className="mb-1 block text-[11px] font-bold text-slate-700"
              >
                単価 ({fuelMeta.priceUnit})
              </label>
              <input
                id="car-modal-price"
                type="number"
                min={10}
                max={300}
                step={1}
                value={draft.fuelPrice}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    fuelPrice: Math.max(10, Number(e.target.value) || fuelMeta.defaultPrice),
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 focus:border-[#D97706] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="car-modal-etc"
                className="mb-1 block text-[11px] font-bold text-slate-700"
              >
                ETC割引設定
              </label>
              <select
                id="car-modal-etc"
                value={draft.etcDiscount}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    etcDiscount: e.target.value as EtcDiscountMode,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-[#D97706] focus:bg-white focus:outline-none"
              >
                <option value="holiday">ETC休日 30%OFF</option>
                <option value="night">ETC深夜 30%OFF</option>
                <option value="normal">ETC通常料金</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="car-modal-nickname"
              className="mb-1 block text-[11px] font-bold text-slate-700"
            >
              愛車名・メモ（任意）
            </label>
            <input
              id="car-modal-nickname"
              type="text"
              maxLength={24}
              placeholder="例：N-BOX、プリウス、家族のミニバン"
              value={draft.nickname}
              onChange={(e) => setDraft((prev) => ({ ...prev, nickname: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#D97706] focus:bg-white focus:outline-none"
            />
          </div>

          {/* フッターボタン */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0062E3] px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0048A5]"
            >
              <Check className="h-4 w-4" />
              <span>マイカー情報を保存する</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
