/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import {
  ALL_ADMIN_PERMISSIONS,
  claimOwnerPasscode,
  isOwnerConfigured,
  verifyAdminLoginAttempt,
} from '../../core/adminAuth';
import type { AdminSecurityConfig, AdminSession, AppSettings } from '../../core/types';

interface PinModalProps {
  open: boolean;
  settings: AppSettings;
  onSaveSecurity: (security: AdminSecurityConfig) => Promise<void>;
  onSaveDeviceActivation: (
    token: string,
    updatedSecurity?: AdminSecurityConfig
  ) => Promise<void>;
  onSuccess: (session: AdminSession) => void;
  onCancel: () => void;
}

const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_MS = 15_000;

export const PinModal: React.FC<PinModalProps> = ({
  open,
  settings,
  onSaveSecurity,
  onSaveDeviceActivation,
  onSuccess,
  onCancel,
}) => {
  const ownerReady = isOwnerConfigured(settings);

  // Unlock mode state
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [copiedDeviceId, setCopiedDeviceId] = useState(false);

  // First-run owner claim mode state
  const [ownerName, setOwnerName] = useState('المشرف العام');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showClaimCodes, setShowClaimCodes] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (!open) {
      setAccessCode('');
      setShowCode(false);
      setCopiedDeviceId(false);
      setNewPasscode('');
      setConfirmPasscode('');
      setShowClaimCodes(false);
      setError(null);
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(remaining);
      if (remaining === 0) {
        setCooldownUntil(0);
        setFailedAttempts(0);
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  if (!open) return null;

  const handleClose = () => {
    if (busy) return;
    setAccessCode('');
    setNewPasscode('');
    setConfirmPasscode('');
    setError(null);
    onCancel();
  };

  const handleCopyDeviceId = async () => {
    if (!settings.deviceId) return;
    try {
      await navigator.clipboard.writeText(settings.deviceId);
      setCopiedDeviceId(true);
      window.setTimeout(() => setCopiedDeviceId(false), 2500);
    } catch {
      setError('تعذر النسخ التلقائي؛ يمكنك تحديد رقم الجهاز ونسخه يدوياً.');
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const security = await claimOwnerPasscode(settings, {
        ownerName,
        passcode: newPasscode,
        confirmPasscode,
      });
      await onSaveSecurity(security);
      setNewPasscode('');
      setConfirmPasscode('');
      onSuccess({
        role: 'owner',
        displayName: security.ownerName,
        permissions: [...ALL_ADMIN_PERMISSIONS],
        authenticatedAt: Date.now(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ رمز المشرف العام.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (cooldownUntil > Date.now()) {
      setError(`يرجى الانتظار ${cooldownSeconds} ثانية قبل المحاولة مجدداً.`);
      return;
    }
    if (!accessCode.trim()) {
      setError('أدخل رمز الدخول أو مفتاح التفعيل للمتابعة.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await verifyAdminLoginAttempt(settings.adminSecurity, accessCode, {
        deviceId: settings.deviceId,
        activatedTokens: settings.activatedDeviceTokens,
      });
      if (!result.ok) {
        if (result.reason !== 'device_activation_required') {
          const nextFailed = failedAttempts + 1;
          setFailedAttempts(nextFailed);
          if (nextFailed >= MAX_FAILED_ATTEMPTS) {
            setCooldownUntil(Date.now() + COOLDOWN_MS);
            setError('تجاوزت الحد المسموح من المحاولات. انتظر 15 ثانية ثم حاول مرة أخرى.');
            return;
          }
        }
        setError(result.message);
        return;
      }

      setFailedAttempts(0);
      setCooldownUntil(0);
      if (result.newlyActivatedToken) {
        await onSaveDeviceActivation(
          result.newlyActivatedToken,
          result.session.role === 'admin_user' ? result.updatedSecurity : undefined
        );
      } else if (result.session.role === 'admin_user') {
        await onSaveSecurity(result.updatedSecurity);
      }
      setAccessCode('');
      onSuccess(result.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء التحقق من الرمز.');
    } finally {
      setBusy(false);
    }
  };

  if (!ownerReady) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
      >
        <form
          onSubmit={handleClaimOwner}
          className="w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#102D4B]">
                  تعيين المشرف العام لأول مرة
                </h3>
                <p className="text-xs text-slate-500">حماية لوحة الإدارة وإدارة الصلاحيات</p>
              </div>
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

          <p className="text-sm leading-relaxed text-slate-600">
            لوحة الإدارة مقفلة لحماية المناهج والإعدادات. أنشئ رمز الدخول الرئيسي الخاص بك بصفتك المشرف العام؛ وبعد الدخول يمكنك إنشاء رموز خاصة محدودة الصلاحية لأي مستخدم إداري آخر.
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                اسم المشرف العام
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="مثال: أ. أبو مهدي"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base sm:text-sm text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رمز المشرف العام الرئيسي (6 أحرف أو أرقام على الأقل)
              </label>
              <div className="relative">
                <input
                  type={showClaimCodes ? 'text' : 'password'}
                  dir="ltr"
                  autoFocus
                  required
                  minLength={6}
                  value={newPasscode}
                  onChange={(e) => {
                    setNewPasscode(e.target.value);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-3.5 text-center font-mono text-base tracking-widest text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowClaimCodes((v) => !v)}
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
                  aria-label={showClaimCodes ? 'إخفاء الرمز' : 'إظهار الرمز'}
                >
                  {showClaimCodes ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                تأكيد رمز المشرف العام
              </label>
              <input
                type={showClaimCodes ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={6}
                value={confirmPasscode}
                onChange={(e) => {
                  setConfirmPasscode(e.target.value);
                  setError(null);
                }}
                placeholder="••••••••"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-center font-mono text-base tracking-widest text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums"
              />
            </div>
          </div>

          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-xl bg-[#102D4B] px-5 py-2 text-sm font-bold text-white hover:bg-[#193F66] disabled:opacity-60"
            >
              {busy ? 'جاري الحفظ...' : 'حفظ الرمز والدخول'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleVerifyAccess}
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#102D4B]">دخول لوحة الإدارة</h3>
              <p className="text-xs text-slate-500">دخول مقيد بالصلاحيات</p>
            </div>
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

        <p className="text-sm leading-relaxed text-slate-600">
          أدخل رمز المشرف العام، أو رمزك الشخصي، أو مفتاح التفعيل الخاص بهذا الجهاز (<span dir="ltr" className="font-mono text-xs">RQACT...</span>).
        </p>

        <div className="relative">
          <input
            type={showCode ? 'text' : 'password'}
            dir="ltr"
            value={accessCode}
            onChange={(e) => {
              setAccessCode(e.target.value);
              setError(null);
            }}
            placeholder="RQ-XXXX-XXXX أو RQACT..."
            autoFocus
            disabled={cooldownSeconds > 0}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-4 py-3 text-center font-mono text-sm sm:text-base tracking-wider text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="absolute left-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
            aria-label={showCode ? 'إخفاء الرمز' : 'إظهار الرمز'}
          >
            {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {settings.deviceId && (
          <div className="rounded-xl border border-slate-200 bg-[#F6F5F0] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#102D4B]">
                <Smartphone className="h-3.5 w-3.5 text-[#3287B8]" />
                رقم هذا الجهاز (للتفعيل المرتبط بالجهاز)
              </span>
              <button
                type="button"
                onClick={handleCopyDeviceId}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#102D4B] hover:bg-slate-50"
              >
                {copiedDeviceId ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedDeviceId ? 'تم النسخ' : 'نسخ'}</span>
              </button>
            </div>
            <p
              dir="ltr"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-center font-mono text-xs sm:text-sm font-bold tracking-wider text-[#102D4B] select-all tabular-nums"
            >
              {settings.deviceId}
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              إذا كان حسابك مقيداً بجهاز واحد، أرسل هذا الرقم للمشرف العام ليصدر لك مفتاح التفعيل الخاص بهذا الجهاز.
            </p>
          </div>
        )}

        {cooldownSeconds > 0 && (
          <p className="text-xs font-semibold text-amber-700 tabular-nums">
            تم إيقاف المحاولات مؤقتاً · المتبقي {cooldownSeconds} ثانية
          </p>
        )}

        {error && <p className="text-xs font-semibold text-rose-600 leading-relaxed">{error}</p>}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
            <KeyRound className="h-3.5 w-3.5" />
            صلاحيات محددة لكل رمز
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={busy || cooldownSeconds > 0}
              className="min-h-[44px] rounded-xl bg-[#102D4B] px-5 py-2 text-sm font-bold text-white hover:bg-[#193F66] disabled:opacity-60"
            >
              {busy ? 'تحقق...' : 'دخول'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
