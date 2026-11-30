/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';

interface PinModalProps {
  open: boolean;
  expectedPin: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
  open,
  expectedPin,
  onSuccess,
  onCancel,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPinInput('');
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setPinInput('');
    setError(null);
    onCancel();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === expectedPin.trim()) {
      setPinInput('');
      setError(null);
      onSuccess();
    } else {
      setError('الرمز غير صحيح. تأكد من رمز المعلم وحاول مرة أخرى.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">دخول المعلم</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-600">
          أدخل رمز المعلم المكوّن من 4 أرقام للوصول إلى لوحة إدارة المحتوى.
        </p>

        <input
          type="password"
          inputMode="numeric"
          maxLength={8}
          value={pinInput}
          onChange={(e) => {
            setPinInput(e.target.value);
            setError(null);
          }}
          placeholder="••••"
          autoFocus
          className="mt-4 min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-center font-display text-xl tracking-[0.4em] text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums"
        />

        {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[#102D4B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#193F66]"
          >
            دخول
          </button>
        </div>
      </form>
    </div>
  );
};
