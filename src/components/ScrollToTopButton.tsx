import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface ScrollToTopButtonProps {
  isMobileMode?: boolean;
}

/**
 * 画面右下に常駐し、スクロール後にクリックすると一番上へスムーズに戻るフローティングボタン
 */
export const ScrollToTopButton: React.FC<ScrollToTopButtonProps> = ({ isMobileMode = false }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 300);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!visible) return null;

  const buttonElement = (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="一番上へ戻る"
      title="一番上へ戻る"
      className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-teal-400/50 bg-teal-700/90 px-3 py-2 text-xs font-black text-white shadow-lg shadow-slate-900/30 backdrop-blur-xs transition-all select-none cursor-pointer hover:bg-teal-600 active:scale-95 sm:px-3.5 sm:py-2.5 sm:text-sm"
    >
      <ArrowUp className="h-4 w-4 stroke-[2.6]" />
      <span className="hidden sm:inline">TOPへ</span>
    </button>
  );

  // スマホ専用モード時は下部ボトムナビと重ならない位置にフレーム内で固定表示
  if (isMobileMode) {
    return (
      <div className="pointer-events-none sticky bottom-[68px] z-40 flex h-0 justify-end overflow-visible px-4">
        <div className="-translate-y-11">{buttonElement}</div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed bottom-5 right-4 z-40 sm:bottom-7 sm:right-6">
      {buttonElement}
    </div>
  );
};
