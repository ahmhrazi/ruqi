/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#3287B8] hover:bg-[#83D0D8]/15 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#3287B8] hover:bg-[#83D0D8]/15 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>تثبيت على الهاتف</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <h3 className="font-display text-lg font-bold text-slate-900">
                تثبيت التطبيق على iPhone / iPad
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                1. اضغط على زر <strong>المشاركة</strong> في شريط متصفح Safari.
                <br />
                2. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-[#3287B8] py-2.5 text-sm font-semibold text-white hover:bg-[#276E98]"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-40 flex items-center justify-center sm:justify-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-md">
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
      <span>وضع عدم الاتصال — يعمل التطبيق محلياً بالكامل</span>
    </div>
  );
};
