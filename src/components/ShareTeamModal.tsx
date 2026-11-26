import { useEffect, useState } from 'react';
import { Check, Copy, Users, X } from 'lucide-react';
import { SHARED_APP_URL } from '../services/workSync';

interface ShareTeamModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShareTeamModal({ isOpen, onClose }: ShareTeamModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const shareUrl = SHARED_APP_URL;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141916]/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-team-title"
    >
      <div
        className="w-full max-w-lg bg-white rounded-3xl border border-[#141916]/10 shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#f4f5f4] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-[#141916]" aria-hidden="true" />
            </div>
            <div>
              <h2 id="share-team-title" className="text-lg font-semibold text-[#141916]">
                Share with Coworkers
              </h2>
              <p className="text-xs text-[#5b655e] mt-0.5">
                Live real-time sync across every worker&rsquo;s device
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[#141916]/10 text-[#141916] flex items-center justify-center hover:bg-[#141916] hover:text-white transition-colors"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <label htmlFor="shared-app-link" className="block text-xs font-semibold text-[#141916] mb-1.5">
              Team App Link
            </label>
            <div className="flex items-center gap-2">
              <input
                id="shared-app-link"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 h-11 px-3.5 rounded-xl border border-[#141916]/15 bg-[#f8f9f8] text-xs sm:text-sm text-[#141916] select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl text-xs font-semibold bg-[#141916] text-white hover:bg-[#27302a] transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          </div>

          <ol className="space-y-2 text-xs sm:text-sm text-[#464f49] pt-2 border-t border-[#141916]/[0.08]">
            <li>
              <span className="font-semibold text-[#141916]">1.</span> Click <span className="font-semibold text-[#141916]">Share</span> (or <span className="font-semibold text-[#141916]">Deploy</span>) in the top-right AI Studio bar to activate this live link, then send it to your coworkers.
            </li>
            <li>
              <span className="font-semibold text-[#141916]">2.</span> Each coworker signs in with their Google account to view and edit the shared catalog.
            </li>
            <li>
              <span className="font-semibold text-[#141916]">3.</span> Any piece, angle, or price added or updated by one worker appears immediately for everyone.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
