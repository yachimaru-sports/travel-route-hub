import { AirlineId, SaleStatus, TravelSale } from '../types';

export const CARRIER_META: Record<
  AirlineId,
  { short: string; colorClass: string; badgeBg: string }
> = {
  jal: {
    short: 'JAL',
    colorClass: 'text-rose-700',
    badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  ana: {
    short: 'ANA',
    colorClass: 'text-sky-700',
    badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  peach: {
    short: 'Peach',
    colorClass: 'text-fuchsia-700',
    badgeBg: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  },
  jetstar: {
    short: 'Jetstar',
    colorClass: 'text-orange-700',
    badgeBg: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  spring: {
    short: 'Spring',
    colorClass: 'text-emerald-700',
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  skymark: {
    short: 'SKY',
    colorClass: 'text-indigo-700',
    badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  airdo: {
    short: 'AIRDO',
    colorClass: 'text-cyan-700',
    badgeBg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  starflyer: {
    short: 'SFJ',
    colorClass: 'text-slate-800',
    badgeBg: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  solaseed: {
    short: 'SNA',
    colorClass: 'text-lime-700',
    badgeBg: 'bg-lime-50 text-lime-700 border-lime-200',
  },
  fda: {
    short: 'FDA',
    colorClass: 'text-teal-700',
    badgeBg: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  jr_shinkansen: {
    short: '新幹線早特',
    colorClass: 'text-emerald-700',
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  bus: {
    short: '高速バス',
    colorClass: 'text-amber-700',
    badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export function getSaleStatus(sale: TravelSale, nowMs: number = Date.now()): SaleStatus {
  const startMs = sale.saleStart ? new Date(sale.saleStart).getTime() : null;
  const endMs = sale.saleEnd ? new Date(sale.saleEnd).getTime() : null;

  if (endMs !== null && endMs < nowMs) return 'ended';
  if (startMs !== null && startMs > nowMs) return 'upcoming';
  if (startMs !== null && endMs !== null && startMs <= nowMs && nowMs <= endMs) return 'live';
  if (sale.sourceType === 'regular_rule') return 'regular';
  return 'live';
}

export function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '公式で確認';
  const diff = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diff) || diff <= 0) return '00:00:00';

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (days > 0) return `${days}日 ${hh}:${mm}:${ss}`;
  return `${hh}:${mm}:${ss}`;
}

export function formatSaleDateRange(startIso: string | null, endIso: string | null): string {
  const fmt = (iso: string | null) => {
    if (!iso) return '随時';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const jst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
    const m = jst.getUTCMonth() + 1;
    const day = jst.getUTCDate();
    const hh = String(jst.getUTCHours()).padStart(2, '0');
    const mm = String(jst.getUTCMinutes()).padStart(2, '0');
    return `${m}/${day} ${hh}:${mm}`;
  };
  return `${fmt(startIso)} 〜 ${fmt(endIso)}`;
}
