import React, { useEffect, useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  return (
    <div className="relative no-print">
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void promptInstall();
          } else {
            setShowIOSGuide((prev) => !prev);
          }
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Install App
      </button>

      {showIOSGuide && (
        <div
          className="absolute right-0 bottom-full mb-2 z-30 w-64 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-left text-xs text-[var(--ink)] shadow-lg"
          role="dialog"
          aria-label="Install on iOS"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">Install on iPhone / iPad</p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              aria-label="Close install instructions"
              className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1.5 leading-relaxed text-[var(--ink-muted)]">
            Tap the <Share className="inline h-3.5 w-3.5 text-[var(--ink)]" aria-hidden="true" /> Share icon in Safari, then choose <span className="font-semibold text-[var(--ink)]">Add to Home Screen</span> for offline field access.
          </p>
        </div>
      )}
    </div>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      className="no-print border-b border-[var(--border)] bg-[var(--amber-soft)] px-4 py-2 text-center text-xs font-medium text-[var(--amber)]"
      role="status"
    >
      <span className="inline-flex items-center gap-1.5">
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Offline mode — local scans, plots, checklist, and Field Guide remain available.
      </span>
    </div>
  );
}
