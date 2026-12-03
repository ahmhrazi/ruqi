/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  KeyRound,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  ADMIN_PERMISSION_SPECS,
  changeOwnerPasscode,
  createAdminUserAccount,
  deleteAdminUserAccount,
  ensureOwnerSigningKeys,
  issueDeviceActivationToken,
  regenerateAdminUserCode,
  updateAdminUserAccount,
} from '../../core/adminAuth';
import type {
  AdminPermission,
  AdminSecurityConfig,
  AdminUserAccount,
  Grade,
  PreseedBundle,
  Subject,
} from '../../core/types';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface AdminAccessManagerProps {
  security: AdminSecurityConfig;
  subjects: Subject[];
  grades: Grade[];
  onSaveSecurity: (updated: AdminSecurityConfig) => Promise<void>;
  onExportPreseed: (targetUserId?: string) => Promise<PreseedBundle>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const EXPIRY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'دائم (بدون تاريخ انتهاء)' },
  { value: 7, label: 'صالح لمدة 7 أيام' },
  { value: 30, label: 'صالح لمدة 30 يوماً' },
  { value: 90, label: 'صالح لمدة 90 يوماً' },
];

export const AdminAccessManager: React.FC<AdminAccessManagerProps> = ({
  security,
  subjects,
  grades,
  onSaveSecurity,
  onExportPreseed,
  onNotify,
}) => {
  // Create user form
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [permissions, setPermissions] = useState<AdminPermission[]>(['curriculum_manage']);
  const [scopeMode, setScopeMode] = useState<'all' | 'restricted'>('restricted');
  const [allowedSubjectIds, setAllowedSubjectIds] = useState<string[]>(
    subjects[0] ? [subjects[0].id] : []
  );
  const [allowedGradeIds, setAllowedGradeIds] = useState<string[]>(
    subjects[0]
      ? grades.filter((g) => g.subjectId === subjects[0].id).map((g) => g.id)
      : []
  );
  const [deviceBound, setDeviceBound] = useState<boolean>(true);
  const [initialDeviceId, setInitialDeviceId] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<number>(0);
  const [useCustomCode, setUseCustomCode] = useState(false);
  const [customCode, setCustomCode] = useState('');
  const [creating, setCreating] = useState(false);

  // Newly issued plain code banner (shown once until dismissed)
  const [issuedBanner, setIssuedBanner] = useState<{
    account: AdminUserAccount;
    plainCode: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Newly issued device-bound activation token banner
  const [issuedActivationBanner, setIssuedActivationBanner] = useState<{
    userName: string;
    deviceId: string;
    token: string;
  } | null>(null);
  const [copiedActivationToken, setCopiedActivationToken] = useState(false);

  // Device activation modal state
  const [activationTarget, setActivationTarget] = useState<AdminUserAccount | null>(null);
  const [activationDeviceId, setActivationDeviceId] = useState('');
  const [activationExpiryDays, setActivationExpiryDays] = useState<number>(0);

  // Edit user modal
  const [editingUser, setEditingUser] = useState<{
    id: string;
    name: string;
    note: string;
    permissions: AdminPermission[];
    scopeMode: 'all' | 'restricted';
    allowedSubjectIds: string[];
    allowedGradeIds: string[];
    deviceBound: boolean;
  } | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AdminUserAccount | null>(null);

  // Owner passcode change form
  const [ownerNameInput, setOwnerNameInput] = useState(security.ownerName || 'المشرف العام');
  const [currentOwnerCode, setCurrentOwnerCode] = useState('');
  const [newOwnerCode, setNewOwnerCode] = useState('');
  const [confirmOwnerCode, setConfirmOwnerCode] = useState('');
  const [updatingOwner, setUpdatingOwner] = useState(false);

  useEffect(() => {
    if (!security.signingPublicKeyHex) {
      const upgraded = ensureOwnerSigningKeys(security);
      void onSaveSecurity(upgraded);
    }
  }, [onSaveSecurity, security]);

  const togglePermission = (perm: AdminPermission) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      onNotify('error', 'تعذر النسخ التلقائي؛ انسخ الرمز يدوياً من المربع.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const result = await createAdminUserAccount(security, {
        name,
        note,
        permissions,
        scopeMode,
        allowedSubjectIds,
        allowedGradeIds,
        deviceBound,
        customCode: useCustomCode ? customCode : undefined,
        expiresInDays: expiresInDays > 0 ? expiresInDays : null,
      });

      let finalSecurity = result.updatedSecurity;
      let issuedToken: string | null = null;
      const trimmedDeviceId = initialDeviceId.trim().toUpperCase();
      if (deviceBound && trimmedDeviceId) {
        const activation = issueDeviceActivationToken(result.updatedSecurity, {
          userId: result.account.id,
          deviceId: trimmedDeviceId,
          expiresInDays: expiresInDays > 0 ? expiresInDays : undefined,
        });
        finalSecurity = activation.updatedSecurity;
        issuedToken = activation.token;
      }

      await onSaveSecurity(finalSecurity);
      setIssuedBanner({ account: result.account, plainCode: result.plainCode });
      setCopiedCode(false);
      if (issuedToken) {
        setIssuedActivationBanner({
          userName: result.account.name,
          deviceId: trimmedDeviceId,
          token: issuedToken,
        });
        setCopiedActivationToken(false);
      }
      setName('');
      setNote('');
      setInitialDeviceId('');
      setCustomCode('');
      setUseCustomCode(false);
      onNotify(
        'success',
        issuedToken
          ? `تم إنشاء حساب "${result.account.name}" وإصدار مفتاح التفعيل المرتبط بجهازه بنجاح.`
          : `تم إنشاء رمز دخول خاص للمستخدم "${result.account.name}".`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر إنشاء المستخدم الإداري.');
    } finally {
      setCreating(false);
    }
  };

  const handleIssueDeviceToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationTarget) return;
    try {
      const result = issueDeviceActivationToken(security, {
        userId: activationTarget.id,
        deviceId: activationDeviceId,
        expiresInDays: activationExpiryDays > 0 ? activationExpiryDays : undefined,
      });
      await onSaveSecurity(result.updatedSecurity);
      setIssuedActivationBanner({
        userName: activationTarget.name,
        deviceId: activationDeviceId.trim().toUpperCase(),
        token: result.token,
      });
      setCopiedActivationToken(false);
      setActivationTarget(null);
      setActivationDeviceId('');
      onNotify('success', `تم إصدار مفتاح التفعيل المرتبط بجهاز "${activationTarget.name}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر إصدار مفتاح التفعيل.');
    }
  };

  const handleCopyActivationToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedActivationToken(true);
      window.setTimeout(() => setCopiedActivationToken(false), 2500);
    } catch {
      onNotify('error', 'تعذر النسخ التلقائي؛ انسخ مفتاح التفعيل يدوياً.');
    }
  };

  const handleRegenerateCode = async (user: AdminUserAccount) => {
    try {
      const result = await regenerateAdminUserCode(security, user.id);
      await onSaveSecurity(result.updatedSecurity);
      setIssuedBanner({ account: result.account, plainCode: result.plainCode });
      setCopiedCode(false);
      onNotify('success', `تم إصدار رمز دخول جديد لـ "${user.name}" وإلغاء الرمز السابق.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تجديد الرمز.');
    }
  };

  const handleToggleStatus = async (user: AdminUserAccount) => {
    const nextStatus = user.status === 'active' ? 'suspended' : 'active';
    const updated = updateAdminUserAccount(security, user.id, { status: nextStatus });
    await onSaveSecurity(updated);
    onNotify(
      'success',
      nextStatus === 'active'
        ? `تم تفعيل صلاحية دخول "${user.name}".`
        : `تم إيقاف دخول "${user.name}" مؤقتاً.`
    );
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (editingUser.permissions.length === 0) {
      onNotify('error', 'يجب إبقاء صلاحية واحدة على الأقل للمستخدم.');
      return;
    }
    if (
      editingUser.scopeMode === 'restricted' &&
      editingUser.allowedSubjectIds.length === 0 &&
      editingUser.allowedGradeIds.length === 0
    ) {
      onNotify('error', 'اختر مادة أو صفاً واحداً على الأقل عند تفعيل التقييد.');
      return;
    }
    const updated = updateAdminUserAccount(security, editingUser.id, {
      name: editingUser.name,
      note: editingUser.note,
      permissions: editingUser.permissions,
      scopeMode: editingUser.scopeMode,
      allowedSubjectIds: editingUser.allowedSubjectIds,
      allowedGradeIds: editingUser.allowedGradeIds,
      deviceBound: editingUser.deviceBound,
    });
    await onSaveSecurity(updated);
    setEditingUser(null);
    onNotify('success', 'تم تحديث بيانات وصلاحيات المستخدم الإداري.');
  };

  const handleUpdateOwnerPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (updatingOwner) return;
    setUpdatingOwner(true);
    try {
      const updated = await changeOwnerPasscode(security, {
        currentPasscode: currentOwnerCode,
        newPasscode: newOwnerCode,
        confirmPasscode: confirmOwnerCode,
        ownerName: ownerNameInput,
      });
      await onSaveSecurity(updated);
      setCurrentOwnerCode('');
      setNewOwnerCode('');
      setConfirmOwnerCode('');
      onNotify('success', 'تم تحديث بيانات ورمز المشرف العام بنجاح.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تحديث رمز المشرف العام.');
    } finally {
      setUpdatingOwner(false);
    }
  };

  const handleExportTeacherPackage = async (user?: AdminUserAccount) => {
    try {
      const bundle = await onExportPreseed(user?.id);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'ruqi-seed.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotify(
        'success',
        user
          ? `تم تصدير ملف التجهيز المسبق (ruqi-seed.json) الخاص بـ "${user.name}". ضعه داخل مجلد dist قبل إرساله له.`
          : 'تم تصدير ملف التجهيز المسبق العام (ruqi-seed.json) شامل القفل والمناهج.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تصدير حزمة التجهيز المسبق.');
    }
  };

  const formatDate = (ts?: number) => {
    if (!ts) return 'لم يستخدم بعد';
    return new Intl.DateTimeFormat('ar', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts);
  };

  const formatUserScope = (user: AdminUserAccount): string => {
    if (user.scopeMode !== 'restricted') {
      return 'جميع المواد والصفوف (المواد والصفوف مقفلة على المشرف العام)';
    }
    const gIds = new Set(user.allowedGradeIds ?? []);
    const sIds = new Set(user.allowedSubjectIds ?? []);
    const parts: string[] = [];
    for (const subj of subjects) {
      const subjGrades = grades.filter((g) => g.subjectId === subj.id && gIds.has(g.id));
      if (subjGrades.length > 0) {
        parts.push(`${subj.name} (${subjGrades.map((g) => g.name).join('، ')})`);
      } else if (sIds.has(subj.id)) {
        parts.push(subj.name);
      }
    }
    return parts.length > 0 ? parts.join(' · ') : 'لم تُحدَّد مواد أو صفوف بعد';
  };

  const renderScopeSelector = (
    currentMode: 'all' | 'restricted',
    currentSubjectIds: string[],
    currentGradeIds: string[],
    onChange: (next: {
      scopeMode: 'all' | 'restricted';
      allowedSubjectIds: string[];
      allowedGradeIds: string[];
    }) => void
  ) => {
    const toggleSubject = (subj: Subject) => {
      const subjGrades = grades.filter((g) => g.subjectId === subj.id).map((g) => g.id);
      const isSelected =
        currentSubjectIds.includes(subj.id) ||
        subjGrades.some((gid) => currentGradeIds.includes(gid));

      if (isSelected) {
        onChange({
          scopeMode: currentMode,
          allowedSubjectIds: currentSubjectIds.filter((id) => id !== subj.id),
          allowedGradeIds: currentGradeIds.filter((gid) => !subjGrades.includes(gid)),
        });
      } else {
        onChange({
          scopeMode: currentMode,
          allowedSubjectIds: Array.from(new Set([...currentSubjectIds, subj.id])),
          allowedGradeIds: Array.from(new Set([...currentGradeIds, ...subjGrades])),
        });
      }
    };

    const toggleGrade = (subj: Subject, grade: Grade) => {
      const hasGrade = currentGradeIds.includes(grade.id);
      const nextGradeIds = hasGrade
        ? currentGradeIds.filter((id) => id !== grade.id)
        : [...currentGradeIds, grade.id];
      const remainingForSubj = grades.some(
        (g) => g.subjectId === subj.id && nextGradeIds.includes(g.id)
      );
      const nextSubjectIds = remainingForSubj
        ? Array.from(new Set([...currentSubjectIds, subj.id]))
        : currentSubjectIds.filter((id) => id !== subj.id);

      onChange({
        scopeMode: currentMode,
        allowedSubjectIds: nextSubjectIds,
        allowedGradeIds: nextGradeIds,
      });
    };

    return (
      <div className="space-y-2.5 pt-1 border-t border-slate-100">
        <label className="block text-xs font-bold text-slate-700">
          تقييد المواد والصفوف لهذا المستخدم
        </label>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          لا يستطيع المستخدم الإداري إضافة أو تعديل المواد والصفوف نهائياً؛ يضيف فقط الوحدات والدروس والأسئلة ضمن النطاق المحدد له هنا.
        </p>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() =>
              onChange({
                scopeMode: 'restricted',
                allowedSubjectIds: currentSubjectIds,
                allowedGradeIds: currentGradeIds,
              })
            }
            className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
              currentMode === 'restricted'
                ? 'bg-[#102D4B] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            مواد وصفوف محددة
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                scopeMode: 'all',
                allowedSubjectIds: currentSubjectIds,
                allowedGradeIds: currentGradeIds,
              })
            }
            className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
              currentMode === 'all'
                ? 'bg-[#102D4B] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            كل المواد والصفوف
          </button>
        </div>

        {currentMode === 'restricted' && (
          <div className="max-h-56 overflow-y-auto space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            {subjects.length === 0 ? (
              <p className="text-xs text-slate-500">
                أضف المواد والصفوف من تبويب «شجرة المنهج» أولاً لتحديدها للمعلمين.
              </p>
            ) : (
              subjects.map((subj) => {
                const subjGrades = grades.filter((g) => g.subjectId === subj.id);
                const subjChecked =
                  currentSubjectIds.includes(subj.id) ||
                  subjGrades.some((g) => currentGradeIds.includes(g.id));
                return (
                  <div
                    key={subj.id}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2"
                  >
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={subjChecked}
                        onChange={() => toggleSubject(subj)}
                        className="h-4 w-4 accent-[#102D4B]"
                      />
                      <span className="text-xs font-bold text-slate-900">{subj.name}</span>
                    </label>

                    {subjGrades.length > 0 && (
                      <div className="flex flex-wrap gap-2 pr-6">
                        {subjGrades.map((grade) => {
                          const gChecked = currentGradeIds.includes(grade.id);
                          return (
                            <label
                              key={grade.id}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                                gChecked
                                  ? 'border-[#3287B8] bg-[#83D0D8]/15 font-bold text-[#102D4B]'
                                  : 'border-slate-200 bg-slate-50 text-slate-600'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={gChecked}
                                onChange={() => toggleGrade(subj, grade)}
                                className="h-3.5 w-3.5 accent-[#3287B8]"
                              />
                              <span>{grade.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* One-time issued personal code banner */}
      {issuedBanner && (
        <div className="rounded-2xl border border-[#3287B8] bg-[#102D4B] text-[#F6F5F0] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#83D0D8]">
                تم إصدار رمز دخول شخصي لـ {issuedBanner.account.name}
              </p>
              <h3 className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                انسخ الرمز الشخصي أو أصدر مفتاح تفعيل لجهاز المعلم
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIssuedBanner(null)}
              className="min-h-[38px] rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-[#F6F5F0] hover:bg-white/10"
            >
              إخفاء البطاقة
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/10 border border-white/15 px-4 py-3">
            <span
              dir="ltr"
              className="font-mono text-xl sm:text-2xl font-bold tracking-wider text-[#E8D9BB] tabular-nums select-all"
            >
              {issuedBanner.plainCode}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyCode(issuedBanner.plainCode)}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#E8D9BB] px-4 py-2 text-xs font-extrabold text-[#102D4B] hover:bg-[#DFCA9F]"
              >
                {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copiedCode ? 'تم النسخ' : 'نسخ الرمز'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivationTarget(issuedBanner.account);
                  setActivationDeviceId(issuedBanner.account.lastActivatedDeviceId ?? '');
                  setActivationExpiryDays(0);
                }}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-extrabold text-emerald-950 hover:bg-emerald-300"
              >
                <Smartphone className="h-4 w-4" />
                <span>إصدار مفتاح لجهاز المعلم (RQACT)</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-[#F6F5F0]/85 leading-relaxed">
            تنبيه مهم للأجهزة الأخرى: إذا أرسلت للمعلم رابط التطبيق مباشرة دون ملف <span dir="ltr" className="font-mono">ruqi-seed.json</span>، فأصدر له أولاً «مفتاح التفعيل الموقّع (<span dir="ltr" className="font-mono">RQACT...</span>)» برقم جهازه؛ وبمجرد إدخاله على جهازه يتفعل الحساب والرمز الشخصي على ذلك الجهاز تلقائياً.
          </p>
        </div>
      )}

      {/* Device-bound signed activation token banner */}
      {issuedActivationBanner && (
        <div className="rounded-2xl border border-emerald-500 bg-emerald-950 text-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-emerald-300">
                مفتاح تفعيل موقّع رقمياً · {issuedActivationBanner.userName} · الجهاز{' '}
                <span dir="ltr" className="font-mono">
                  {issuedActivationBanner.deviceId}
                </span>
              </p>
              <h3 className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                أرسل مفتاح التفعيل هذا للمعلم ليعمل على جهازه فقط
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIssuedActivationBanner(null)}
              className="min-h-[38px] rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              إخفاء
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-black/25 border border-white/15 px-4 py-3">
            <span
              dir="ltr"
              className="font-mono text-xs sm:text-sm text-emerald-100 break-all select-all leading-relaxed"
            >
              {issuedActivationBanner.token}
            </span>
            <button
              type="button"
              onClick={() => handleCopyActivationToken(issuedActivationBanner.token)}
              className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-extrabold text-emerald-950 hover:bg-emerald-300"
            >
              {copiedActivationToken ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copiedActivationToken ? 'تم النسخ' : 'نسخ مفتاح التفعيل'}</span>
            </button>
          </div>

          <p className="text-xs text-emerald-100/85 leading-relaxed">
            يدخل المعلم هذا المفتاح في خانة دخول لوحة الإدارة على جهازه؛ ولن يعمل هذا المفتاح ولا الرمز الشخصي على أي جهاز آخر نهائياً.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Column 1: Create New Delegated Admin User */}
        <form
          onSubmit={handleCreateUser}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                منح صلاحية لمستخدم إداري
              </h2>
              <p className="text-xs text-slate-500">إصدار رمز دخول شخصي بصلاحيات محددة</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              اسم المستخدم الإداري
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: أ. سارة - معلمة التاريخ"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base sm:text-sm focus:border-[#3287B8] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ملاحظة أو صفة المستخدم (اختياري)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: مسؤول إعداد أسئلة الصف الخامس"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base sm:text-sm focus:border-[#3287B8] focus:outline-none"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="block text-xs font-bold text-slate-700">
              الصلاحيات المسموحة لهذا الرمز
            </label>
            <div className="space-y-2">
              {ADMIN_PERMISSION_SPECS.map((spec) => {
                const checked = permissions.includes(spec.id);
                return (
                  <label
                    key={spec.id}
                    className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#3287B8] bg-[#83D0D8]/10'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(spec.id)}
                      className="mt-0.5 h-4 w-4 accent-[#102D4B]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">{spec.labelAr}</p>
                      <p className="text-xs text-slate-500 leading-relaxed">{spec.descriptionAr}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {renderScopeSelector(scopeMode, allowedSubjectIds, allowedGradeIds, (next) => {
            setScopeMode(next.scopeMode);
            setAllowedSubjectIds(next.allowedSubjectIds);
            setAllowedGradeIds(next.allowedGradeIds);
          })}

          <label className="flex items-start gap-2.5 rounded-xl border border-[#3287B8]/30 bg-[#83D0D8]/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={deviceBound}
              onChange={(e) => setDeviceBound(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#102D4B]"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#102D4B]">
                تقييد الحساب بجهاز واحد (التفعيل برقم الجهاز)
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed mt-0.5">
                عند تفعيله، لن يعمل هذا الحساب عند أي شخص ينقل إليه المعلم البرنامج إلا بعد إدخال مفتاح تفعيل موقّع برقم جهازه تصدره له أنت.
              </p>
            </div>
          </label>

          {deviceBound && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رقم جهاز المعلم (اختياري — لإصدار مفتاح التفعيل <span dir="ltr" className="font-mono">RQACT</span> فوراً)
              </label>
              <input
                type="text"
                dir="ltr"
                value={initialDeviceId}
                onChange={(e) => setInitialDeviceId(e.target.value)}
                placeholder="RQ-DEV-XXXX-XXXX"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-center font-mono text-sm tracking-wider text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                إذا كان المعلم فتح الرابط وأرسل لك رقم جهازه، ألصقه هنا لإصدار مفتاح التفعيل الموقّع مباشرة مع إنشاء الحساب.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              مدة صلاحية الرمز
            </label>
            <select
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
            >
              {EXPIRY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-1 border-t border-slate-100">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={useCustomCode}
                onChange={(e) => setUseCustomCode(e.target.checked)}
                className="h-4 w-4 accent-[#102D4B]"
              />
              <span>تعيين رمز دخول مخصص يدوياً بدلاً من التوليد التلقائي</span>
            </label>

            {useCustomCode && (
              <input
                type="text"
                dir="ltr"
                minLength={6}
                required={useCustomCode}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                placeholder="6 أحرف أو أرقام على الأقل"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-center font-mono text-sm tracking-wider tabular-nums"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={creating}
            className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#102D4B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#193F66] disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4 text-[#E8D9BB]" />
            <span>{creating ? 'جاري إصدار الرمز...' : 'إنشاء وإصدار رمز الدخول'}</span>
          </button>
        </form>

        {/* Column 2: Authorized Admin Users + Owner Security Settings */}
        <div className="lg:col-span-7 space-y-6">
          {/* Authorized Users List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  المستخدمون الإداريون المصرّح لهم
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  العدد الحالي: {security.adminUsers.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleExportTeacherPackage()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#3287B8]/40 bg-[#3287B8]/10 px-3 py-1.5 text-xs font-bold text-[#102D4B] hover:bg-[#3287B8]/20 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#3287B8]" />
                <span>تصدير ruqi-seed.json عام</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F6F5F0] p-3.5 text-xs leading-relaxed text-[#102D4B]/85 space-y-1.5">
              <p className="font-bold text-[#102D4B]">
                طريقتا تفعيل المعلم على جهاز مختلف (بدون إنترنت أو عبر الرابط):
              </p>
              <p>
                • <span className="font-bold">الطريقة السريعة (عبر الرابط أو نسخة قائمة):</span> يرسل لك المعلم «رقم هذا الجهاز» (<span dir="ltr" className="font-mono">RQ-DEV-...</span>) فتضعه عند إنشاء الحساب أو عبر زر «مفتاح تفعيل لجهاز»، ثم ترسل له مفتاح <span dir="ltr" className="font-mono font-bold">RQACT...</span> ليدخل به مباشرة على جهازه فقط (ويتفعل رمزه الشخصي على نفس الجهاز تلقائياً بعد التفعيل).
              </p>
              <p>
                • <span className="font-bold">التصدير المسبق مع المناهج (<span dir="ltr" className="font-mono">ruqi-seed.json</span>):</span> اضغط «تصدير نسخة لهذا المعلم» وضع الملف داخل مجلد <span dir="ltr" className="font-mono font-bold">dist</span> بجانب <span dir="ltr" className="font-mono font-bold">index.html</span> قبل إرساله.
              </p>
            </div>

            {security.adminUsers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">
                  لا يوجد مستخدمون إداريون فرعيون بعد
                </p>
                <p className="text-xs text-slate-500">
                  لوحة الإدارة حالياً محصورة برمز المشرف العام فقط. يمكنك من النموذج الجانبي إصدار رمز خاص لأي معلم أو مشرف.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {security.adminUsers.map((user) => {
                  const isExpired = Boolean(user.expiresAt && user.expiresAt <= Date.now());
                  const permLabels = user.permissions
                    .map(
                      (pid) => ADMIN_PERMISSION_SPECS.find((s) => s.id === pid)?.labelAr ?? pid
                    )
                    .join(' · ');

                  return (
                    <div
                      key={user.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-display text-base font-bold text-slate-900">
                              {user.name}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            {user.status === 'suspended' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <PauseCircle className="h-3.5 w-3.5" />
                                موقوف مؤقتاً
                              </span>
                            ) : isExpired ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                منتهي الصلاحية
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                نشط
                              </span>
                            )}
                          </div>

                          {user.note && <p className="text-xs text-slate-600">{user.note}</p>}

                          <p className="text-xs text-slate-700">
                            <span className="font-semibold">الصلاحيات: </span>
                            {permLabels}
                          </p>

                          <p className="text-xs text-[#102D4B]">
                            <span className="font-semibold">نطاق المواد والصفوف: </span>
                            {formatUserScope(user)}
                          </p>

                          <p className="text-xs text-slate-500 tabular-nums">
                            الرمز: <span dir="ltr" className="font-mono">{user.codePrefix}</span>
                            {' · '}
                            {user.deviceBound
                              ? user.lastActivatedDeviceId
                                ? `مقيد بجهاز (${user.lastActivatedDeviceId})`
                                : 'مقيد بجهاز واحد (بانتظار التفعيل)'
                              : 'رمز مرن (يعمل على أي جهاز)'}
                            {' · '}مرات الدخول: {user.usageCount}
                            {' · '}آخر دخول: {formatDate(user.lastUsedAt)}
                          </p>
                          {user.expiresAt && (
                            <p className="text-xs text-slate-500 tabular-nums">
                              ينتهي في: {formatDate(user.expiresAt)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActivationTarget(user);
                            setActivationDeviceId(user.lastActivatedDeviceId ?? '');
                            setActivationExpiryDays(0);
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                          title="إصدار مفتاح تفعيل خاص برقم جهاز المعلم"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          مفتاح تفعيل لجهاز
                        </button>

                        <button
                          type="button"
                          onClick={() => handleExportTeacherPackage(user)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#3287B8] bg-[#3287B8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#276E98] whitespace-nowrap"
                          title="تصدير ملف ruqi-seed.json مخصص لهذا المعلم فقط"
                        >
                          <Download className="h-3.5 w-3.5" />
                          تصدير نسخة لهذا المعلم
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setEditingUser({
                              id: user.id,
                              name: user.name,
                              note: user.note ?? '',
                              permissions: [...user.permissions],
                              scopeMode: user.scopeMode ?? 'all',
                              allowedSubjectIds: [...(user.allowedSubjectIds ?? [])],
                              allowedGradeIds: [...(user.allowedGradeIds ?? [])],
                              deviceBound: Boolean(user.deviceBound),
                            })
                          }
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          تعديل الصلاحيات
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRegenerateCode(user)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#102D4B] hover:bg-slate-100 whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          إصدار رمز جديد
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStatus(user)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          {user.status === 'active' ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                              إيقاف
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                              تفعيل
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(user)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          حذف
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Owner Master Passcode Update */}
          <form
            onSubmit={handleUpdateOwnerPasscode}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                تحديث رمز المشرف العام
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                رمز المشرف العام يفتح كافة أقسام الإدارة وإصدار الرموز. عند تصدير «نسخة احتياطية كاملة» من تبويب النسخ الاحتياطي، تُحفظ هذه الرموز والصلاحيات معها للأجهزة الأخرى.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  اسم المشرف العام
                </label>
                <input
                  type="text"
                  value={ownerNameInput}
                  onChange={(e) => setOwnerNameInput(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الرمز الحالي للمشرف العام
                </label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={currentOwnerCode}
                  onChange={(e) => setCurrentOwnerCode(e.target.value)}
                  placeholder="••••••"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-center font-mono text-sm tracking-wider tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الرمز الجديد (6 أحرف/أرقام على الأقل)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  minLength={6}
                  value={newOwnerCode}
                  onChange={(e) => setNewOwnerCode(e.target.value)}
                  placeholder="••••••"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-center font-mono text-sm tracking-wider tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  تأكيد الرمز الجديد
                </label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  minLength={6}
                  value={confirmOwnerCode}
                  onChange={(e) => setConfirmOwnerCode(e.target.value)}
                  placeholder="••••••"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-center font-mono text-sm tracking-wider tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={updatingOwner}
                className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {updatingOwner ? 'جاري التحديث...' : 'حفظ رمز المشرف العام الجديد'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Edit User Permissions Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditUser}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              تعديل صلاحيات {editingUser.name}
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الاسم</label>
              <input
                type="text"
                required
                value={editingUser.name}
                onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظة</label>
              <input
                type="text"
                value={editingUser.note}
                onChange={(e) => setEditingUser({ ...editingUser, note: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base sm:text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">الصلاحيات</label>
              {ADMIN_PERMISSION_SPECS.map((spec) => {
                const checked = editingUser.permissions.includes(spec.id);
                return (
                  <label
                    key={spec.id}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setEditingUser({
                          ...editingUser,
                          permissions: checked
                            ? editingUser.permissions.filter((p) => p !== spec.id)
                            : [...editingUser.permissions, spec.id],
                        })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#102D4B]"
                    />
                    <span className="text-sm font-semibold text-slate-800">{spec.labelAr}</span>
                  </label>
                );
              })}
            </div>

            {renderScopeSelector(
              editingUser.scopeMode,
              editingUser.allowedSubjectIds,
              editingUser.allowedGradeIds,
              (next) =>
                setEditingUser({
                  ...editingUser,
                  scopeMode: next.scopeMode,
                  allowedSubjectIds: next.allowedSubjectIds,
                  allowedGradeIds: next.allowedGradeIds,
                })
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={editingUser.deviceBound}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, deviceBound: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#102D4B]"
              />
              <span className="text-xs font-bold text-slate-800 leading-relaxed">
                تقييد الحساب بجهاز واحد (يتطلب مفتاح تفعيل خاصاً برقم الجهاز)
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#102D4B] px-5 py-2 text-sm font-bold text-white hover:bg-[#193F66]"
              >
                حفظ التغييرات
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Issue Device-Bound Activation Token Modal */}
      {activationTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleIssueDeviceToken}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  إصدار مفتاح تفعيل لجهاز المعلم
                </h3>
                <p className="text-xs text-slate-500">المعلم: {activationTarget.name}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              اطلب من المعلم فتح صفحة الدخول في التطبيق على جهازه ونسخ «رقم هذا الجهاز» ثم ألصقه هنا لتوليد مفتاح تفعيل مشفّر لا يعمل إلا على جهازه وحده.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رقم جهاز المعلم (Device ID)
              </label>
              <input
                type="text"
                dir="ltr"
                required
                autoFocus
                value={activationDeviceId}
                onChange={(e) => setActivationDeviceId(e.target.value)}
                placeholder="RQ-DEV-XXXX-XXXX"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-center font-mono text-sm tracking-wider uppercase tabular-nums focus:border-[#3287B8] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                صلاحية مفتاح التفعيل
              </label>
              <select
                value={activationExpiryDays}
                onChange={(e) => setActivationExpiryDays(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
              >
                <option value={0}>حسب إعداد المستخدم الأصلي</option>
                <option value={7}>7 أيام</option>
                <option value={30}>30 يوماً</option>
                <option value={90}>90 يوماً</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActivationTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800"
              >
                توليد مفتاح التفعيل
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Admin User */}
      {deleteTarget && (
        <ConfirmDialog
          open={!!deleteTarget}
          title="حذف المستخدم الإداري"
          message={`هل تريد حذف "${deleteTarget.name}" وإلغاء رمز دخوله فوراً؟ لن يتمكن بعد ذلك من فتح لوحة الإدارة.`}
          onConfirm={async () => {
            const updated = deleteAdminUserAccount(security, deleteTarget.id);
            await onSaveSecurity(updated);
            setDeleteTarget(null);
            onNotify('success', 'تم حذف المستخدم الإداري وإلغاء رمزه.');
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};
