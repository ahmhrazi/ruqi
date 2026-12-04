/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  FolderTree,
  Gamepad2,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  ensureOwnerSigningKeys,
  hasAdminPermission,
  isGradeAllowedForSession,
  isSubjectAllowedForSession,
} from '../../core/adminAuth';
import { getQuestionTypeSpec } from '../../core/questionRegistry';
import { SOUND_PACKS, soundEffects } from '../../core/sound';
import { FullAppState, storage } from '../../core/storage';
import type {
  AdminSession,
  AppSettings,
  BackupBundle,
  CurriculumSnapshot,
  DifficultyLevel,
  Grade,
  Lesson,
  PreseedBundle,
  Question,
  SoundPackId,
  Subject,
  Unit,
} from '../../core/types';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { AdminAccessManager } from './AdminAccessManager';
import { AutoQuestionGeneratorModal } from './AutoQuestionGeneratorModal';
import { DocumentImportModal } from './DocumentImportModal';
import { GameQuestionsEditorModal } from './GameQuestionsEditorModal';
import { LessonEditorModal } from './LessonEditorModal';
import { QuestionEditorModal } from './QuestionEditorModal';

interface AdminWorkspaceProps {
  state: FullAppState;
  session: AdminSession;
  onLockAdmin: () => void;
  actions: {
    saveSubject: (input: Omit<Subject, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<Subject>;
    deleteSubject: (subjectId: string) => Promise<void>;
    saveGrade: (input: Omit<Grade, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<Grade>;
    deleteGrade: (gradeId: string) => Promise<void>;
    saveUnit: (input: Omit<Unit, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<Unit>;
    reorderUnit: (unitId: string, direction: 'up' | 'down') => Promise<void>;
    duplicateUnit: (unitId: string) => Promise<Unit | null>;
    deleteUnit: (unitId: string) => Promise<void>;
    saveLesson: (input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<Lesson>;
    reorderLesson: (lessonId: string, direction: 'up' | 'down') => Promise<void>;
    duplicateLesson: (lessonId: string) => Promise<Lesson | null>;
    deleteLesson: (lessonId: string) => Promise<void>;
    saveQuestion: (input: Omit<Question, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<Question>;
    deleteQuestion: (questionId: string) => Promise<void>;
    saveSettings: (patch: Partial<AppSettings>) => Promise<void>;
    exportCurriculumJson: () => Promise<CurriculumSnapshot>;
    importCurriculumJson: (snapshot: CurriculumSnapshot, mode: 'replace' | 'merge') => Promise<void>;
    exportFullBackupJson: () => Promise<BackupBundle>;
    importFullBackupJson: (bundle: BackupBundle) => Promise<void>;
    exportPreseedJson: (targetUserId?: string) => Promise<PreseedBundle>;
    changeOwnAccessCode: (params: { newCode: string; confirmCode: string }) => Promise<void>;
    resetToDemoCurriculum: () => Promise<void>;
    resetProgressOnly: () => Promise<void>;
  };
}

type AdminSection = 'curriculum' | 'backup' | 'settings' | 'permissions' | 'my_code';

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  state,
  session,
  onLockAdmin,
  actions,
}) => {
  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: AdminSection; label: string; icon: typeof FolderTree }> = [];
    if (hasAdminPermission(session, 'curriculum_manage')) {
      tabs.push({ id: 'curriculum', label: 'شجرة المنهج والأسئلة', icon: FolderTree });
    }
    if (hasAdminPermission(session, 'curriculum_transfer') || session.role === 'owner') {
      tabs.push({ id: 'backup', label: 'الاستيراد والنسخ الاحتياطي', icon: Database });
    }
    if (hasAdminPermission(session, 'game_settings') || session.role === 'owner') {
      tabs.push({ id: 'settings', label: 'إعدادات اللعب والأمان', icon: Settings });
    }
    if (session.role === 'admin_user') {
      tabs.push({ id: 'my_code', label: 'تغيير رمز الدخول', icon: KeyRound });
    }
    if (session.role === 'owner') {
      tabs.push({ id: 'permissions', label: 'المشرفون والرموز', icon: KeyRound });
    }
    return tabs;
  }, [session]);

  const [section, setSection] = useState<AdminSection>(
    availableTabs[0]?.id ?? 'curriculum'
  );

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === section)) {
      setSection(availableTabs[0].id);
    }
  }, [availableTabs, section]);

  useEffect(() => {
    if (session.role !== 'owner') return;
    const sec = state.settings.adminSecurity;
    if (sec && !sec.signingPublicKeyHex) {
      const upgraded = ensureOwnerSigningKeys(sec);
      void actions.saveSettings({ adminSecurity: upgraded });
    }
  }, [actions, session.role, state.settings.adminSecurity]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(state.subjects[0]?.id ?? '');
  const [selectedGradeId, setSelectedGradeId] = useState<string>(state.grades[0]?.id ?? '');
  const [selectedUnitId, setSelectedUnitId] = useState<string>(state.units[0]?.id ?? '');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(state.lessons[0]?.id ?? '');

  // Inline / Quick modal state for Subject, Grade, Unit
  const [entityForm, setEntityForm] = useState<{
    kind: 'subject' | 'grade' | 'unit';
    id?: string;
    name: string;
    description: string;
    accentColor: string;
  } | null>(null);

  const [lessonEditor, setLessonEditor] = useState<{ open: boolean; lesson?: Lesson | null }>({
    open: false,
  });
  const [questionEditor, setQuestionEditor] = useState<{ open: boolean; question?: Question | null }>({
    open: false,
  });
  const [autoGenOpen, setAutoGenOpen] = useState(false);
  const [gameEditorOpen, setGameEditorOpen] = useState(false);
  const [docImportModal, setDocImportModal] = useState<{
    open: boolean;
    mode: 'lesson' | 'questions';
  }>({ open: false, mode: 'lesson' });

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [statusNotice, setStatusNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  // Self-service custom access code change state for delegated admin users
  const [newOwnCode, setNewOwnCode] = useState('');
  const [confirmOwnCode, setConfirmOwnCode] = useState('');
  const [showOwnCodes, setShowOwnCodes] = useState(false);
  const [savingOwnCode, setSavingOwnCode] = useState(false);

  const curriculumFileRef = useRef<HTMLInputElement>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const isOwner = session.role === 'owner';

  // Keep selections valid and scoped to the signed-in admin session
  const visibleSubjects = useMemo(
    () => state.subjects.filter((s) => isSubjectAllowedForSession(session, s.id, state.grades)),
    [session, state.grades, state.subjects]
  );

  const currentSubject = useMemo(
    () => visibleSubjects.find((s) => s.id === selectedSubjectId) ?? visibleSubjects[0],
    [selectedSubjectId, visibleSubjects]
  );

  const gradesForSubject = useMemo(
    () =>
      currentSubject
        ? state.grades.filter(
            (g) =>
              g.subjectId === currentSubject.id &&
              isGradeAllowedForSession(session, g.id, state.grades)
          )
        : [],
    [currentSubject, session, state.grades]
  );

  const currentGrade = useMemo(
    () => gradesForSubject.find((g) => g.id === selectedGradeId) ?? gradesForSubject[0],
    [gradesForSubject, selectedGradeId]
  );

  const unitsForGrade = useMemo(
    () => (currentGrade ? state.units.filter((u) => u.gradeId === currentGrade.id) : []),
    [currentGrade, state.units]
  );

  const currentUnit = useMemo(
    () => unitsForGrade.find((u) => u.id === selectedUnitId) ?? unitsForGrade[0],
    [selectedUnitId, unitsForGrade]
  );

  const lessonsForUnit = useMemo(
    () => (currentUnit ? state.lessons.filter((l) => l.unitId === currentUnit.id) : []),
    [currentUnit, state.lessons]
  );

  const currentLesson = useMemo(
    () => lessonsForUnit.find((l) => l.id === selectedLessonId) ?? lessonsForUnit[0],
    [lessonsForUnit, selectedLessonId]
  );

  const questionsForLesson = useMemo(
    () => (currentLesson ? state.questions.filter((q) => q.lessonId === currentLesson.id) : []),
    [currentLesson, state.questions]
  );

  const showNotice = (kind: 'success' | 'error', text: string) => {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setStatusNotice({ kind, text });
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 4500);
  };

  const downloadJson = (data: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveEntityForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityForm || !entityForm.name.trim()) return;

    try {
      if (entityForm.kind === 'subject') {
        const saved = await actions.saveSubject({
          id: entityForm.id,
          name: entityForm.name,
          description: entityForm.description,
          accentColor: entityForm.accentColor,
          iconName: 'BookOpen',
          isDemo: false,
        });
        setSelectedSubjectId(saved.id);
        showNotice('success', 'تم حفظ المادة الدراسية بنجاح.');
      } else if (entityForm.kind === 'grade' && currentSubject) {
        const saved = await actions.saveGrade({
          id: entityForm.id,
          subjectId: currentSubject.id,
          name: entityForm.name,
          description: entityForm.description,
        });
        setSelectedGradeId(saved.id);
        showNotice('success', 'تم حفظ الصف الدراسي بنجاح.');
      } else if (entityForm.kind === 'unit' && currentGrade) {
        const saved = await actions.saveUnit({
          id: entityForm.id,
          gradeId: currentGrade.id,
          title: entityForm.name,
          description: entityForm.description,
          isDemo: false,
        });
        setSelectedUnitId(saved.id);
        showNotice('success', 'تم حفظ الوحدة بنجاح.');
      }
      setEntityForm(null);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'تعذر حفظ التغييرات.');
    }
  };

  const handleImportCurriculumFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!storage.validateCurriculumSnapshot(parsed)) {
        throw new Error('بنية ملف JSON لا تطابق مخطط المنهج.');
      }
      await actions.importCurriculumJson(parsed, 'merge');
      showNotice('success', 'تم استيراد المنهج بنجاح ودمجه في قاعدة البيانات.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'فشل استيراد ملف المنهج.');
    } finally {
      if (curriculumFileRef.current) curriculumFileRef.current.value = '';
    }
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!storage.validateBackupBundle(parsed)) {
        throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
      }
      await actions.importFullBackupJson(parsed);
      showNotice('success', 'تمت استعادة النسخة الاحتياطية الكاملة بنجاح.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'تعذر استعادة النسخة الاحتياطية.');
    } finally {
      if (backupFileRef.current) backupFileRef.current.value = '';
    }
  };

  return (
    <div className="min-h-[calc(100dvh-65px)] bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-3 sm:px-4 py-5 sm:py-8 space-y-6">
        {/* Distinct Admin Header Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {session.role === 'owner'
                ? `المشرف العام: ${session.displayName} · صلاحية كاملة`
                : `مستخدم إداري: ${session.displayName} · ${
                    session.scopeMode === 'restricted'
                      ? 'صلاحية مقيدة بمواد وصفوف محددة'
                      : 'المواد والصفوف مقفلة للمشرف العام'
                  }`}
            </p>
            <h1 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900">
              لوحة إدارة المحتوى التعليمي
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 flex-1 sm:flex-none">
              {availableTabs.map((tab) => {
                const Icon = tab.icon;
                const active = section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSection(tab.id)}
                    className={`min-h-[44px] sm:min-h-[40px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onLockAdmin}
              className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
              title="قفل لوحة الإدارة فوراً"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>قفل الإدارة</span>
            </button>
          </div>
        </div>

        {statusNotice && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
              statusNotice.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {statusNotice.text}
          </div>
        )}

        {/* CURRICULUM BUILDER SECTION */}
        {section === 'curriculum' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Column 1: Subjects & Grades */}
            <div className="lg:col-span-3 space-y-5">
              {!isOwner && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 leading-relaxed flex items-start gap-2">
                  <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>المواد والصفوف مهيأة ومقفلة من المشرف العام. يمكنك إدارة الوحدات والدروس والأسئلة داخل نطاقك المخصص فقط.</span>
                </div>
              )}

              {/* Subjects Panel */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900">1. المواد الدراسية</h2>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() =>
                        setEntityForm({
                          kind: 'subject',
                          name: '',
                          description: '',
                          accentColor: '#3287B8',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      مادة
                    </button>
                  )}
                </div>

                {visibleSubjects.length === 0 ? (
                  <p className="text-xs text-slate-500 py-1">
                    {isOwner
                      ? 'لا توجد مواد دراسية بعد. أضف أول مادة للبدء.'
                      : 'لا توجد مواد أو صفوف مخصصة لحسابك حالياً.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {visibleSubjects.map((subj) => {
                      const active = currentSubject?.id === subj.id;
                      return (
                        <div
                          key={subj.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedSubjectId(subj.id)}
                            className="flex-1 text-right text-sm font-semibold truncate"
                          >
                            {subj.name} {subj.isDemo ? '(تجريبي)' : ''}
                          </button>
                          {isOwner && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEntityForm({
                                    kind: 'subject',
                                    id: subj.id,
                                    name: subj.name,
                                    description: subj.description,
                                    accentColor: subj.accentColor,
                                  })
                                }
                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg opacity-80 hover:bg-black/10 hover:opacity-100"
                                aria-label="تعديل المادة"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    open: true,
                                    title: 'حذف المادة الدراسية',
                                    message: `هل أنت متأكد من حذف مادة "${subj.name}" وجميع الصفوف والوحدات والدروس والأسئلة التابعة لها؟`,
                                    onConfirm: async () => {
                                      await actions.deleteSubject(subj.id);
                                      setConfirmState(null);
                                      showNotice('success', 'تم حذف المادة وملحقاتها.');
                                    },
                                  })
                                }
                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg opacity-80 hover:bg-black/10 hover:opacity-100"
                                aria-label="حذف المادة"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Grades Panel */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900">2. الصفوف الدراسية</h2>
                  {isOwner && (
                    <button
                      type="button"
                      disabled={!currentSubject}
                      onClick={() =>
                        setEntityForm({
                          kind: 'grade',
                          name: '',
                          description: '',
                          accentColor: '#3287B8',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      صف
                    </button>
                  )}
                </div>

                {gradesForSubject.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isOwner
                      ? 'أضف صفاً دراسياً لهذه المادة.'
                      : 'لا توجد صفوف مخصصة لحسابك ضمن هذه المادة.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {gradesForSubject.map((grade) => {
                      const active = currentGrade?.id === grade.id;
                      return (
                        <div
                          key={grade.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedGradeId(grade.id)}
                            className="flex-1 text-right text-sm font-semibold truncate"
                          >
                            {grade.name}
                          </button>
                          {isOwner && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEntityForm({
                                    kind: 'grade',
                                    id: grade.id,
                                    name: grade.name,
                                    description: grade.description,
                                    accentColor: '#3287B8',
                                  })
                                }
                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg opacity-80 hover:bg-black/10 hover:opacity-100"
                                aria-label="تعديل الصف"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    open: true,
                                    title: 'حذف الصف الدراسي',
                                    message: `سيتم حذف "${grade.name}" وجميع وحداته ودروسه وأسئلته. هل تريد المتابعة؟`,
                                    onConfirm: async () => {
                                      await actions.deleteGrade(grade.id);
                                      setConfirmState(null);
                                      showNotice('success', 'تم حذف الصف الدراسي.');
                                    },
                                  })
                                }
                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg opacity-80 hover:bg-black/10 hover:opacity-100"
                                aria-label="حذف الصف"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Column 2: Units & Lessons */}
            <div className="lg:col-span-4 space-y-5">
              {/* Units Panel */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    3. الوحدات {currentGrade ? `(${currentGrade.name})` : ''}
                  </h2>
                  <button
                    type="button"
                    disabled={!currentGrade}
                    onClick={() =>
                      setEntityForm({
                        kind: 'unit',
                        name: '',
                        description: '',
                        accentColor: '#3287B8',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    وحدة
                  </button>
                </div>

                {unitsForGrade.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    لا توجد وحدات بعد. أضف أول وحدة لتبدأ بإضافة الدروس.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {unitsForGrade.map((unit, idx) => {
                      const active = currentUnit?.id === unit.id;
                      return (
                        <div
                          key={unit.id}
                          className={`rounded-xl border p-3 transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedUnitId(unit.id)}
                              className="flex-1 text-right text-sm font-bold leading-snug"
                            >
                              {idx + 1}. {unit.title}
                            </button>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1 border-t border-black/10 pt-2">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => actions.reorderUnit(unit.id, 'up')}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-black/10 disabled:opacity-30"
                              title="تحريك للأعلى"
                              aria-label="تحريك الوحدة للأعلى"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === unitsForGrade.length - 1}
                              onClick={() => actions.reorderUnit(unit.id, 'down')}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-black/10 disabled:opacity-30"
                              title="تحريك للأسفل"
                              aria-label="تحريك الوحدة للأسفل"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const cloned = await actions.duplicateUnit(unit.id);
                                if (cloned) {
                                  setSelectedUnitId(cloned.id);
                                  showNotice('success', 'تم نسخ الوحدة بجميع دروسها وأسئلتها.');
                                }
                              }}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-black/10"
                              title="نسخ الوحدة"
                              aria-label="نسخ الوحدة"
                            >
                              <Copy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEntityForm({
                                  kind: 'unit',
                                  id: unit.id,
                                  name: unit.title,
                                  description: unit.description,
                                  accentColor: '#3287B8',
                                })
                              }
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-black/10"
                              title="تعديل الوحدة"
                              aria-label="تعديل الوحدة"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: 'حذف الوحدة',
                                  message: `سيتم حذف وحدة "${unit.title}" وكل دروسها وأسئلتها. هل أنت متأكد؟`,
                                  onConfirm: async () => {
                                    await actions.deleteUnit(unit.id);
                                    setConfirmState(null);
                                    showNotice('success', 'تم حذف الوحدة.');
                                  },
                                })
                              }
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-black/10"
                              title="حذف الوحدة"
                              aria-label="حذف الوحدة"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Lessons Panel */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    4. الدروس {currentUnit ? `(${lessonsForUnit.length})` : ''}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!currentUnit}
                      onClick={() => setDocImportModal({ open: true, mode: 'lesson' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      title="استيراد درس وبطاقات شرح من ملف PDF أو Word"
                    >
                      <FileUp className="h-3.5 w-3.5 text-[#3287B8]" />
                      <span>PDF / Word</span>
                    </button>
                    <button
                      type="button"
                      disabled={!currentUnit}
                      onClick={() => setLessonEditor({ open: true, lesson: null })}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      درس
                    </button>
                  </div>
                </div>

                {lessonsForUnit.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    لا توجد دروس في هذه الوحدة بعد.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {lessonsForUnit.map((lesson, idx) => {
                      const active = currentLesson?.id === lesson.id;
                      const qCount = state.questions.filter((q) => q.lessonId === lesson.id).length;
                      return (
                        <div
                          key={lesson.id}
                          className={`rounded-xl border p-3 transition-colors ${
                            active
                              ? 'border-[#3287B8] bg-[#83D0D8]/15 text-[#102D4B]'
                              : 'border-slate-200 bg-slate-50 text-slate-800'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedLessonId(lesson.id)}
                            className="w-full text-right"
                          >
                            <p className="text-sm font-bold">
                              {idx + 1}. {lesson.title}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                              {lesson.learningCards.length} بطاقات · {qCount} أسئلة
                            </p>
                          </button>

                          <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1 border-t border-slate-200/80 pt-2">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => actions.reorderLesson(lesson.id, 'up')}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-slate-200 disabled:opacity-30"
                              title="تحريك للأعلى"
                              aria-label="تحريك الدرس للأعلى"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === lessonsForUnit.length - 1}
                              onClick={() => actions.reorderLesson(lesson.id, 'down')}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-slate-200 disabled:opacity-30"
                              title="تحريك للأسفل"
                              aria-label="تحريك الدرس للأسفل"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const cloned = await actions.duplicateLesson(lesson.id);
                                if (cloned) {
                                  setSelectedLessonId(cloned.id);
                                  showNotice('success', 'تم نسخ الدرس مع أسئلته.');
                                }
                              }}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-slate-200"
                              title="نسخ الدرس"
                              aria-label="نسخ الدرس"
                            >
                              <Copy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setLessonEditor({ open: true, lesson })}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-slate-200"
                              title="تعديل الدرس"
                              aria-label="تعديل الدرس"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: 'حذف الدرس',
                                  message: `هل أنت متأكد من حذف درس "${lesson.title}" وجميع أسئلته؟`,
                                  onConfirm: async () => {
                                    await actions.deleteLesson(lesson.id);
                                    setConfirmState(null);
                                    showNotice('success', 'تم حذف الدرس.');
                                  },
                                })
                              }
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg hover:bg-rose-100 text-rose-600"
                              title="حذف الدرس"
                              aria-label="حذف الدرس"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Column 3: Questions Manager */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    5. بنك أسئلة الدرس
                  </h2>
                  <p className="text-xs text-slate-500">
                    {currentLesson ? currentLesson.title : 'اختر درساً لإدارة أسئلته'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!currentLesson}
                    onClick={() => setAutoGenOpen(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#102D4B] px-3.5 py-2 text-xs font-bold text-[#E8D9BB] hover:bg-[#193F66] disabled:opacity-40"
                    title="توليد مسودة أسئلة منوعة تلقائياً من بطاقات الدرس مع إمكانية المراجعة والتعديل"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>توليد أسئلة تلقائياً</span>
                  </button>

                  <button
                    type="button"
                    disabled={!currentLesson}
                    onClick={() => setGameEditorOpen(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#3287B8]/40 bg-[#83D0D8]/15 px-3.5 py-2 text-xs font-bold text-[#102D4B] hover:bg-[#83D0D8]/28 disabled:opacity-40"
                    title="تخصيص وتعديل أسئلة عجلة الحظ، الذاكرة، العرض التلفزيوني، افتح الصندوق، والبالونات لهذا الدرس"
                  >
                    <Gamepad2 className="h-4 w-4 text-[#3287B8]" />
                    <span>
                      تخصيص أسئلة الألعاب
                      {currentLesson?.customArcade &&
                      (currentLesson.customArcade.customChoiceItems.length > 0 ||
                        currentLesson.customArcade.customMemoryPairs.length > 0)
                        ? ` (${
                            currentLesson.customArcade.customChoiceItems.length +
                            currentLesson.customArcade.customMemoryPairs.length
                          })`
                        : ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!currentLesson}
                    onClick={() => setDocImportModal({ open: true, mode: 'questions' })}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    title="استيراد أسئلة من ملف PDF أو Word"
                  >
                    <FileUp className="h-4 w-4 text-[#3287B8]" />
                    <span>من PDF / Word</span>
                  </button>

                  <button
                    type="button"
                    disabled={!currentLesson}
                    onClick={() => setQuestionEditor({ open: true, question: null })}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#276E98] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة سؤال
                  </button>
                </div>
              </div>

              {!currentLesson ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  أضف أو اختر درساً من القائمة لعرض أسئلته وتعديلها.
                </p>
              ) : questionsForLesson.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 sm:p-8 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-700">لا توجد أسئلة لهذا الدرس بعد</p>
                  <p className="text-xs text-slate-500">
                    يمكنك توليد الأسئلة تلقائياً من بطاقات الدرس، أو استيرادها من ملف PDF / Word، أو إضافتها يدوياً.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAutoGenOpen(true)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#102D4B] px-4 py-2 text-xs font-bold text-[#E8D9BB] hover:bg-[#193F66]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>توليد أسئلة تلقائياً من الدرس</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocImportModal({ open: true, mode: 'questions' })}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <FileUp className="h-4 w-4 text-[#3287B8]" />
                      <span>استيراد من PDF / Word</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {questionsForLesson.map((q, idx) => {
                    const spec = getQuestionTypeSpec(q.type);
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-slate-500">
                              <span className="tabular-nums">#{idx + 1}</span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span className="font-bold text-[#3287B8]">{spec?.labelAr ?? q.type}</span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span className="tabular-nums">{q.points} نقطة</span>
                            </p>
                            <p className="text-sm font-bold text-slate-900 leading-relaxed">
                              {q.prompt}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setQuestionEditor({ open: true, question: q })}
                              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                              title="تعديل السؤال"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: 'حذف السؤال',
                                  message: 'هل تريد حذف هذا السؤال نهائياً؟',
                                  onConfirm: async () => {
                                    await actions.deleteQuestion(q.id);
                                    setConfirmState(null);
                                    showNotice('success', 'تم حذف السؤال.');
                                  },
                                })
                              }
                              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                              title="حذف السؤال"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {spec && (
                          <p className="text-xs text-slate-600">
                            <span className="font-semibold">الإجابة: </span>
                            {spec.formatCorrectAnswer(q)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* BACKUP & IMPORT/EXPORT SECTION */}
        {section === 'backup' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                تصدير واستيراد المناهج (JSON)
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                شارك المناهج التي أعددتها (المواد والصفوف والوحدات والدروس والأسئلة) كملف JSON مستقل، أو استورد منهجاً جاهزاً لدمجه فوراً.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    const snapshot = await actions.exportCurriculumJson();
                    downloadJson(snapshot, `ruqi-academy-curriculum-${Date.now()}.json`);
                    showNotice('success', 'تم تصدير ملف المنهج بصيغة JSON.');
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" />
                  تصدير المنهج JSON
                </button>

                <input
                  ref={curriculumFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportCurriculumFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => curriculumFileRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Upload className="h-4 w-4" />
                  استيراد منهج JSON
                </button>
              </div>
            </div>

            {session.role === 'owner' ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    النسخ الاحتياطي الشامل (المنهج + تقدم الطالب + الصلاحيات)
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    احفظ نسخة احتياطية كاملة تشمل جميع المناهج ونقاط الطالب وإعداداته، بالإضافة إلى قفل المشرف العام ورموز المستخدمين الإداريين المصرّح لهم.
                  </p>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const bundle = await actions.exportFullBackupJson();
                        downloadJson(bundle, `ruqi-academy-full-backup-${Date.now()}.json`);
                        showNotice('success', 'تم تصدير النسخة الاحتياطية الكاملة.');
                      }}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#3287B8] px-5 py-2 text-sm font-bold text-white hover:bg-[#276E98]"
                    >
                      <Download className="h-4 w-4" />
                      تصدير نسخة احتياطية كاملة
                    </button>

                    <input
                      ref={backupFileRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportBackupFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => backupFileRef.current?.click()}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50"
                    >
                      <Upload className="h-4 w-4" />
                      استعادة نسخة احتياطية
                    </button>
                  </div>
                </div>

                <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      إعادة ضبط البيانات التجريبية أو سجل الطالب
                    </h3>
                    <p className="text-xs text-slate-500">
                      يمكنك إعادة استعادة المحتوى التجريبي لمادة التاريخ للصف الخامس أو تصفير نقاط الطالب فقط.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: 'تصفير تقدم الطالب',
                          message: 'سيتم حذف نقاط الطالب ومحاولاته والشارات مع الإبقاء على المناهج والدروس كما هي.',
                          onConfirm: async () => {
                            await actions.resetProgressOnly();
                            setConfirmState(null);
                            showNotice('success', 'تم تصفير سجل الطالب بنجاح.');
                          },
                        })
                      }
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                      تصفير تقدم الطالب فقط
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: 'استعادة المحتوى التجريبي الافتراضي',
                          message: 'سيتم استبدال المناهج الحالية بالمحتوى التجريبي الأولي لمادة التاريخ للصف الخامس.',
                          onConfirm: async () => {
                            await actions.resetToDemoCurriculum();
                            setConfirmState(null);
                            showNotice('success', 'تمت استعادة البيانات التجريبية الأولية.');
                          },
                        })
                      }
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      استعادة المحتوى التجريبي
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2 flex flex-col justify-center">
                <h2 className="font-display text-base font-bold text-slate-900">
                  النسخ الاحتياطي الكامل وإعادة الضبط
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  استعادة النسخ الكاملة أو تصفير البيانات مقتصرة على المشرف العام فقط لحماية المنصة وصلاحيات الوصول.
                </p>
              </div>
            )}
          </div>
        )}

        {/* SETTINGS & SECURITY SECTION */}
        {section === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                إعدادات الاختبارات والألعاب
              </h2>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-slate-800">تفعيل المؤثرات الصوتية التشجيعية</p>
                  <p className="text-xs text-slate-500">أصوات مدمجة تعمل دون إنترنت عند التفاعل والإجابة الصحيحة أو الخاطئة.</p>
                </div>
                <input
                  type="checkbox"
                  checked={state.settings.soundEnabled}
                  onChange={(e) => actions.saveSettings({ soundEnabled: e.target.checked })}
                  className="h-5 w-5 accent-[#3287B8]"
                />
              </label>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نمط مكتبة الأصوات المدمجة
                  </label>
                  <select
                    value={state.settings.soundPack ?? 'classic_chime'}
                    onChange={(e) =>
                      actions.saveSettings({ soundPack: e.target.value as SoundPackId })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                  >
                    {SOUND_PACKS.map((pack) => (
                      <option key={pack.id} value={pack.id}>
                        {pack.labelAr}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      soundEffects.playCorrect(true, state.settings.soundPack ?? 'classic_chime')
                    }
                    className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    تجربة صوت الإجابة الصحيحة
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      soundEffects.playWrong(true, state.settings.soundPack ?? 'classic_chime')
                    }
                    className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    تجربة صوت المحاولة الخاطئة
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  زمن السؤال الافتراضي في اختبارات الدروس (0 = بدون مؤقت)
                </label>
                <select
                  value={state.settings.defaultQuestionTimeSeconds}
                  onChange={(e) =>
                    actions.saveSettings({ defaultQuestionTimeSeconds: Number(e.target.value) })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                >
                  <option value={0}>بدون مؤقت زمني</option>
                  <option value={15}>15 ثانية لكل سؤال</option>
                  <option value={25}>25 ثانية لكل سؤال</option>
                  <option value={45}>45 ثانية لكل سؤال</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  تصفية الصعوبة الافتراضية
                </label>
                <select
                  value={state.settings.defaultDifficultyFilter}
                  onChange={(e) =>
                    actions.saveSettings({
                      defaultDifficultyFilter: e.target.value as 'all' | DifficultyLevel,
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                >
                  <option value="all">جميع المستويات</option>
                  <option value="easy">سهل</option>
                  <option value="medium">متوسط</option>
                  <option value="hard">متقدم</option>
                </select>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    حماية لوحة الإدارة والوصول المقيّد
                  </h2>
                  <p className="text-xs text-slate-500">مفعّل دائماً لحصر الدخول بالمصرّح لهم</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm text-slate-700">
                <p>
                  <span className="font-bold text-slate-900">حساب الجلسة الحالية: </span>
                  {session.displayName}
                </p>
                <p>
                  <span className="font-bold text-slate-900">مستوى الصلاحية: </span>
                  {session.role === 'owner'
                    ? 'المشرف العام (تحكم كامل وإدارة الرموز)'
                    : 'مستخدم إداري برمز خاص (صلاحيات محددة)'}
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  يُغلق دخول لوحة الإدارة تلقائياً فور العودة إلى واجهة الطالب أو الضغط على «قفل الإدارة»، ولا يُسمح بالدخول إلا برمز المشرف العام أو برمز مستخدم إداري نشط.
                </p>
              </div>

              {session.role === 'owner' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSection('permissions')}
                    className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#102D4B] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#193F66]"
                  >
                    <KeyRound className="h-4 w-4 text-[#E8D9BB]" />
                    <span>إدارة المستخدمين الإداريين وإصدار الرموز</span>
                  </button>

                  <label className="flex items-center justify-between gap-3 cursor-pointer pt-3 border-t border-slate-100">
                    <div>
                      <span className="text-sm font-semibold text-slate-800">
                        إظهار صفحة الترحيب عند فتح التطبيق
                      </span>
                      <p className="text-xs text-slate-500">
                        تعرض صفحة الترحيب وحكاية أكاديمية رُقي وبوابة إعداد ملف الطالب أو دخول المعلم.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={!state.settings.skipWelcomeGate}
                      onChange={(e) => actions.saveSettings({ skipWelcomeGate: !e.target.checked })}
                      className="h-5 w-5 accent-slate-900"
                    />
                  </label>
                </>
              )}
            </div>
          </div>
        )}

        {/* DELEGATED ADMIN USER: SELF-SERVICE ACCESS CODE CHANGE */}
        {section === 'my_code' && session.role === 'admin_user' && (
          <div className="max-w-xl">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (savingOwnCode) return;
                setSavingOwnCode(true);
                try {
                  await actions.changeOwnAccessCode({
                    newCode: newOwnCode,
                    confirmCode: confirmOwnCode,
                  });
                  setNewOwnCode('');
                  setConfirmOwnCode('');
                  showNotice(
                    'success',
                    'تم حفظ رمز الدخول الجديد بنجاح. يمكنك استخدامه من الآن في جميع مرات الدخول على هذا الجهاز.'
                  );
                } catch (err) {
                  showNotice(
                    'error',
                    err instanceof Error ? err.message : 'تعذر تحديث رمز الدخول.'
                  );
                } finally {
                  setSavingOwnCode(false);
                }
              }}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    تغيير رمز الدخول الخاص بك
                  </h2>
                  <p className="text-xs text-slate-500">
                    اختر رمزاً خاصاً يسهل عليك تذكره للدخول إلى حسابك ({session.displayName})
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F6F5F0] p-3.5 text-xs leading-relaxed text-[#102D4B]/85 space-y-1">
                <p>
                  • بعد الحفظ، يمكنك الدخول مباشرة برمزك الجديد على هذا الجهاز دون التأثير على تفعيل الجهاز أو صلاحياتك وموادك.
                </p>
                <p>
                  • يجب أن يتكون الرمز من 6 أحرف أو أرقام على الأقل، وألا يطابق رمزاً لمستخدم آخر.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الرمز الجديد (6 أحرف أو أرقام على الأقل)
                  </label>
                  <div className="relative">
                    <input
                      type={showOwnCodes ? 'text' : 'password'}
                      dir="ltr"
                      required
                      minLength={6}
                      value={newOwnCode}
                      onChange={(e) => setNewOwnCode(e.target.value)}
                      placeholder="••••••"
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-3.5 text-center font-mono text-base tracking-widest text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOwnCodes((v) => !v)}
                      className="absolute left-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
                      aria-label={showOwnCodes ? 'إخفاء الرمز' : 'إظهار الرمز'}
                    >
                      {showOwnCodes ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    تأكيد الرمز الجديد
                  </label>
                  <input
                    type={showOwnCodes ? 'text' : 'password'}
                    dir="ltr"
                    required
                    minLength={6}
                    value={confirmOwnCode}
                    onChange={(e) => setConfirmOwnCode(e.target.value)}
                    placeholder="••••••"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-center font-mono text-base tracking-widest text-[#102D4B] focus:border-[#3287B8] focus:bg-white focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingOwnCode}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#102D4B] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#193F66] disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4 text-[#E8D9BB]" />
                  <span>{savingOwnCode ? 'جاري الحفظ...' : 'حفظ رمز الدخول الجديد'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* OWNER-ONLY: ADMIN USERS & ACCESS CODES MANAGEMENT */}
        {section === 'permissions' && session.role === 'owner' && state.settings.adminSecurity && (
          <AdminAccessManager
            security={state.settings.adminSecurity}
            subjects={state.subjects}
            grades={state.grades}
            onSaveSecurity={(updatedSecurity) =>
              actions.saveSettings({ adminSecurity: updatedSecurity })
            }
            onExportPreseed={actions.exportPreseedJson}
            onNotify={showNotice}
          />
        )}
      </div>

      {/* Quick Form Modal for Subject / Grade / Unit */}
      {entityForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveEntityForm}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              {entityForm.id ? 'تعديل' : 'إضافة'}{' '}
              {entityForm.kind === 'subject'
                ? 'مادة دراسية'
                : entityForm.kind === 'grade'
                ? 'صف دراسي'
                : 'وحدة دراسية'}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">الاسم / العنوان</label>
              <input
                type="text"
                autoFocus
                required
                value={entityForm.name}
                onChange={(e) => setEntityForm({ ...entityForm, name: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">الوصف (اختياري)</label>
              <textarea
                rows={2}
                value={entityForm.description}
                onChange={(e) => setEntityForm({ ...entityForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-3 text-base sm:text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEntityForm(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800"
              >
                حفظ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lesson Editor Modal */}
      {currentUnit && (
        <LessonEditorModal
          open={lessonEditor.open}
          unitId={currentUnit.id}
          initialLesson={lessonEditor.lesson}
          onSave={async (lessonInput) => {
            const saved = await actions.saveLesson(lessonInput);
            setSelectedLessonId(saved.id);
            showNotice('success', 'تم حفظ الدرس بنجاح.');
          }}
          onClose={() => setLessonEditor({ open: false })}
        />
      )}

      {/* Question Editor Modal */}
      {currentLesson && (
        <QuestionEditorModal
          open={questionEditor.open}
          lessonId={currentLesson.id}
          initialQuestion={questionEditor.question}
          onSave={async (questionInput) => {
            await actions.saveQuestion(questionInput);
            showNotice('success', 'تم حفظ السؤال في بنك الدرس.');
          }}
          onClose={() => setQuestionEditor({ open: false })}
        />
      )}

      {/* Auto Question Generator Modal */}
      {currentLesson && (
        <AutoQuestionGeneratorModal
          open={autoGenOpen}
          lesson={currentLesson}
          existingQuestions={questionsForLesson}
          extraLessonCards={lessonsForUnit
            .filter((l) => l.id !== currentLesson.id)
            .flatMap((l) => l.learningCards)}
          onSaveQuestions={async (drafts) => {
            for (const draft of drafts) {
              await actions.saveQuestion(draft);
            }
            showNotice(
              'success',
              `تم توليد وإضافة ${drafts.length} أسئلة إلى الدرس بنجاح. يمكنك تعديل أي سؤال منها يدوياً في أي وقت.`
            );
          }}
          onClose={() => setAutoGenOpen(false)}
        />
      )}

      {/* PDF / Word Document Import Modal */}
      {currentUnit && (
        <DocumentImportModal
          open={docImportModal.open}
          initialMode={docImportModal.mode}
          unitId={currentUnit.id}
          currentLesson={currentLesson ?? null}
          onSaveNewLesson={async (lessonInput) => {
            const saved = await actions.saveLesson(lessonInput);
            setSelectedLessonId(saved.id);
            showNotice(
              'success',
              `تم استيراد الدرس "${saved.title}" ببطاقاته بنجاح. يمكنك الآن الضغط على «توليد أسئلة تلقائياً».`
            );
            return saved;
          }}
          onUpdateLessonCards={async (lesson, mergedCards) => {
            await actions.saveLesson({
              id: lesson.id,
              unitId: lesson.unitId,
              title: lesson.title,
              summary: lesson.summary,
              estimatedMinutes: lesson.estimatedMinutes,
              learningCards: mergedCards,
              order: lesson.order,
            });
            showNotice('success', `تم إلحاق البطاقات المستوردة بالدرس "${lesson.title}".`);
          }}
          onSaveQuestions={async (lessonId, drafts) => {
            for (const draft of drafts) {
              await actions.saveQuestion({ ...draft, lessonId });
            }
            showNotice(
              'success',
              `تم استيراد ${drafts.length} أسئلة إلى الدرس بنجاح. يمكنك تعديل أي سؤال منها يدوياً.`
            );
          }}
          onClose={() => setDocImportModal({ open: false, mode: 'lesson' })}
        />
      )}

      {/* Custom Game Questions Editor Modal */}
      {currentLesson && (
        <GameQuestionsEditorModal
          open={gameEditorOpen}
          lesson={currentLesson}
          lessonQuestions={questionsForLesson}
          onSave={async (customArcade) => {
            await actions.saveLesson({
              id: currentLesson.id,
              unitId: currentLesson.unitId,
              title: currentLesson.title,
              summary: currentLesson.summary,
              estimatedMinutes: currentLesson.estimatedMinutes,
              learningCards: currentLesson.learningCards,
              customArcade,
              order: currentLesson.order,
            });
            showNotice('success', 'تم حفظ أسئلة الألعاب الصفية للدرس بنجاح.');
          }}
          onClose={() => setGameEditorOpen(false)}
        />
      )}

      {/* Confirm Delete Dialog */}
      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          message={confirmState.message}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
};
