import React from 'react';
import { X } from 'lucide-react';

export type ModalKind = 'help' | 'legal' | null;

interface LegalModalProps {
  kind: ModalKind;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ kind, onClose }) => {
  if (!kind) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-fadeIn max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            {kind === 'help' ? 'TRAVEL ROUTE HUB の使い方' : '運営者情報・免責事項・プライバシーポリシー'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-700"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {kind === 'help' ? (
          <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-600 sm:text-sm">
            <div>
              <h3 className="font-bold text-slate-900">1. 10秒で4大移動手段を比較</h3>
              <p className="mt-1">
                出発地・目的地・出発日・人数を選ぶと、飛行機・新幹線・高速バス・自家用車（高速代＋ガソリン代＋割り勘）の目安が一目で比較できます。よく使う出発地は上部のチップに登録して保存できます。
              </p>
            </div>
            <div>
              <h3 className="font-bold text-slate-900">2. 「1ヶ月前10時」をカレンダー通知</h3>
              <p className="mt-1">
                新幹線（1ヶ月前10:00）やJR高速バス（1ヶ月と1日前10:00）、WILLER（2ヶ月前）の発売日を自動逆算します。GoogleカレンダーまたはiPhone用
                <code className="mx-1 rounded bg-stone-100 px-1">.ics</code>
                で10分前アラーム付き登録が可能です。
              </p>
            </div>
            <div>
              <h3 className="font-bold text-slate-900">3. 早期割引セール＆自動同期カレンダー</h3>
              <p className="mt-1">
                国内主要航空会社10社・新幹線早特・高速バスの早期割引セール情報を1日4回自動巡回しています（初回更新は毎朝5時台）。「早期割引セール・自動通知」タブからiPhoneやGoogleカレンダーを1回購読しておくと、新着セール案内が出たタイミングで開始日時と公式セールページURLが自動でカレンダーに反映されます。
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-600">
            <div>
              <h3 className="font-bold text-slate-900">運営者情報</h3>
              <p className="mt-1">
                サイト名: TRAVEL ROUTE HUB（トラベルルートハブ）
                <br />
                運営: 個人開発プロジェクト（お問い合わせ: GitHubリポジトリまたは公式Xアカウントよりご連絡ください）
              </p>
            </div>
            <div>
              <h3 className="font-bold text-slate-900">免責事項（料金・セール・予約開始日時について）</h3>
              <p className="mt-1">
                当サイトで表示する航空券・新幹線・高速バスの運賃、高速道路料金、ガソリン代、所要時間は、距離・一般的な料金体系・設定燃費等に基づく参考目安です。実際の料金・空席・対象便・予約開始日時は各交通事業者および予約サイトの公式案内を必ずご確認ください。当サイトの情報利用により生じた損害について責任を負いかねます。
              </p>
            </div>
            <div>
              <h3 className="font-bold text-slate-900">広告・アフィリエイトプログラムについて</h3>
              <p className="mt-1">
                当サイトは楽天トラベル等のアフィリエイトプログラムを利用しており、掲載リンク経由の予約等により紹介料を受け取る場合があります（PR表記対象）。なお、掲載内容・価格計算ロジックは利用者の利便性を基準に中立的に算出しています。
              </p>
            </div>
            <div>
              <h3 className="font-bold text-slate-900">プライバシーとローカル保存</h3>
              <p className="mt-1">
                登録した出発地や車の燃費設定はご利用中のブラウザ内（localStorage）にのみ保存され、個人情報をサーバーへ送信・収集することはありません。
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
