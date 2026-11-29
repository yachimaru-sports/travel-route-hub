import React from 'react';

interface HeroBackdropProps {
  watermarkText: string;
}

/**
 * ヒーロー背景用の控えめな航路弧線SVGと透かしタイポグラフィ。
 * 写真背景の上でも白文字の可読性を妨げないよう pointer-events-none / 低不透明度で配置。
 */
export const HeroBackdrop: React.FC<HeroBackdropProps> = ({ watermarkText }) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* 航路弧線・コンパス装飾SVG */}
      <svg
        viewBox="0 0 1200 280"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full opacity-55"
      >
        <path
          d="M 520 220 Q 790 35 1060 115"
          stroke="rgba(186, 230, 253, 0.35)"
          strokeWidth="1.6"
          strokeDasharray="6 6"
        />
        <path
          d="M 640 245 Q 890 120 1140 185"
          stroke="rgba(94, 234, 212, 0.25)"
          strokeWidth="1.2"
          strokeDasharray="4 6"
        />
        <circle cx="520" cy="220" r="3.5" fill="#7DD3FC" fillOpacity="0.6" />
        <circle cx="1060" cy="115" r="4" fill="#FFFFFF" fillOpacity="0.7" />
        <circle
          cx="1060"
          cy="115"
          r="11"
          stroke="rgba(255, 255, 255, 0.28)"
          strokeWidth="1"
        />
        <circle
          cx="1090"
          cy="95"
          r="72"
          stroke="rgba(186, 230, 253, 0.12)"
          strokeWidth="1"
          strokeDasharray="3 5"
        />
      </svg>

      {/* 極薄透かしタイポグラフィ */}
      <span className="absolute bottom-3 right-6 hidden text-xl font-black uppercase tracking-[0.24em] text-white/[0.08] sm:block md:text-2xl">
        {watermarkText}
      </span>
    </div>
  );
};
