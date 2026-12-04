/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Award, BookOpen, Compass, Gamepad2, Lock, TrendingUp } from 'lucide-react';
import { AdminWorkspace } from './components/admin/AdminWorkspace';
import { LandingPage } from './components/auth/LandingPage';
import { ProfileSetupGate } from './components/auth/ProfileSetupGate';
import { OfflineIndicator, PWAInstallButton } from './components/common/PWAInstallButton';
import { PinModal } from './components/common/PinModal';
import { RuqiLogo } from './components/common/RuqiLogo';
import { StudentTab, StudentWorkspace } from './components/student/StudentWorkspace';
import {
  changeOwnAdminUserCode,
  hasAdminPermission,
  isGradeAllowedForSession,
} from './core/adminAuth';
import type { AdminPermission, AdminSecurityConfig, AdminSession, AppSettings } from './core/types';
import { useAppState } from './hooks/useAppState';

export default function App() {
  const {
    state,
    loading,
    error,
    autoSyncedCurriculum,
    dismissAutoSyncedNotice,
    saveSubject,
    deleteSubject,
    saveGrade,
    deleteGrade,
    saveUnit,
    reorderUnit,
    duplicateUnit,
    deleteUnit,
    saveLesson,
    reorderLesson,
    duplicateLesson,
    deleteLesson,
    saveQuestion,
    deleteQuestion,
    updateProfileSelection,
    createAndSelectProfile,
    selectProfile,
    deleteProfile,
    markLessonLearned,
    completeQuizSession,
    saveSettings,
    exportCurriculumJson,
    importCurriculumJson,
    exportFullBackupJson,
    importFullBackupJson,
    exportPreseedJson,
    importStudentCurriculum,
    resetToDemoCurriculum,
    resetProgressOnly,
  } = useAppState();

  const [mode, setMode] = useState<'student' | 'admin'>('student');
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [studentTab, setStudentTab] = useState<StudentTab>('home');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [gateView, setGateView] = useState<'closed' | 'landing' | 'profile_gate'>('landing');
  const [gateInitialized, setGateInitialized] = useState(false);

  useEffect(() => {
    if (!loading && !gateInitialized) {
      setGateView(state.settings.skipWelcomeGate ? 'closed' : 'landing');
      setGateInitialized(true);
    }
  }, [gateInitialized, loading, state.settings.skipWelcomeGate]);

  const lockAdminSession = () => {
    setAdminSession(null);
    setMode('student');
  };

  const handleSaveSecurity = async (security: AdminSecurityConfig) => {
    await saveSettings({
      adminPinEnabled: true,
      adminPinCode: '',
      adminSecurity: security,
    });
  };

  const handleSaveDeviceActivation = async (
    token: string,
    updatedSecurity?: AdminSecurityConfig
  ) => {
    const existingTokens = state.settings.activatedDeviceTokens ?? [];
    const nextTokens = existingTokens.includes(token)
      ? existingTokens
      : [token, ...existingTokens];
    await saveSettings({
      activatedDeviceTokens: nextTokens,
      ...(updatedSecurity ? { adminSecurity: updatedSecurity } : {}),
    });
  };

  const handleEnterAdminFromGate = () => {
    setPinModalOpen(true);
  };

  const handleToggleMode = () => {
    if (mode === 'admin') {
      lockAdminSession();
      return;
    }
    setPinModalOpen(true);
  };

  const requireAdminPermission = (perm: AdminPermission | 'owner_only') => {
    if (!hasAdminPermission(adminSession, perm)) {
      throw new Error('ليست لديك صلاحية لتنفيذ هذا الإجراء. راجع المشرف العام.');
    }
  };

  const assertGradeInScope = (gradeId: string) => {
    const grade = state.grades.find((g) => g.id === gradeId);
    if (!grade || !isGradeAllowedForSession(adminSession, gradeId, state.grades)) {
      throw new Error('هذا الصف الدراسي خارج نطاق الصلاحيات المخصصة لحسابك.');
    }
  };

  const assertUnitInScope = (unitId: string) => {
    const unit = state.units.find((u) => u.id === unitId);
    if (!unit) {
      throw new Error('الوحدة الدراسية غير موجودة.');
    }
    assertGradeInScope(unit.gradeId);
  };

  const assertLessonInScope = (lessonId: string) => {
    const lesson = state.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new Error('الدرس غير موجود.');
    }
    assertUnitInScope(lesson.unitId);
  };

  const assertQuestionInScope = (questionId: string) => {
    const question = state.questions.find((q) => q.id === questionId);
    if (!question) {
      throw new Error('السؤال غير موجود.');
    }
    assertLessonInScope(question.lessonId);
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F6F5F0] px-4">
        <div className="text-center space-y-3">
          <div className="mx-auto h-10 w-10 rounded-full border-3 border-[#3287B8] border-t-transparent animate-spin" />
          <p className="font-display text-base font-bold text-[#102D4B]">
            جاري تجهيز أكاديمية رُقي...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F6F5F0] px-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="font-display text-lg font-bold text-rose-800">تعذر تشغيل التخزين المحلي</h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  if (gateView === 'landing') {
    return (
      <>
        <LandingPage
          state={state}
          onStartAdventure={() => setGateView('profile_gate')}
          onEnterAdmin={handleEnterAdminFromGate}
        />
        <OfflineIndicator />
        <PinModal
          open={pinModalOpen}
          settings={state.settings}
          onSaveSecurity={handleSaveSecurity}
          onSaveDeviceActivation={handleSaveDeviceActivation}
          onSuccess={(session) => {
            setPinModalOpen(false);
            setAdminSession(session);
            setMode('admin');
            setGateView('closed');
          }}
          onCancel={() => setPinModalOpen(false)}
        />
      </>
    );
  }

  if (gateView === 'profile_gate') {
    return (
      <>
        <ProfileSetupGate
          state={state}
          onBackToLanding={() => setGateView('landing')}
          onEnterAsExistingProfile={async ({ profile, rememberChoice }) => {
            await selectProfile(profile.id);
            await saveSettings({ skipWelcomeGate: rememberChoice });
            setMode('student');
            setStudentTab('home');
            setGateView('closed');
          }}
          onCreateAndEnterProfile={async ({
            name,
            avatarId,
            subjectId,
            gradeId,
            rememberChoice,
          }) => {
            await createAndSelectProfile({
              name,
              avatarId,
              activeSubjectId: subjectId,
              activeGradeId: gradeId,
            });
            await saveSettings({ skipWelcomeGate: rememberChoice });
            setMode('student');
            setStudentTab('home');
            setGateView('closed');
          }}
          onDeleteProfile={deleteProfile}
          onEnterAdmin={handleEnterAdminFromGate}
        />
        <OfflineIndicator />
        <PinModal
          open={pinModalOpen}
          settings={state.settings}
          onSaveSecurity={handleSaveSecurity}
          onSaveDeviceActivation={handleSaveDeviceActivation}
          onSuccess={(session) => {
            setPinModalOpen(false);
            setAdminSession(session);
            setMode('admin');
            setGateView('closed');
          }}
          onCancel={() => setPinModalOpen(false)}
        />
      </>
    );
  }

  const navItems: Array<{ id: StudentTab; label: string; icon: typeof Compass }> = [
    { id: 'home', label: 'الرئيسية', icon: Compass },
    { id: 'lessons', label: 'الدروس', icon: BookOpen },
    { id: 'challenges', label: 'التحديات', icon: Gamepad2 },
    { id: 'reports', label: 'التقدم', icon: TrendingUp },
    { id: 'achievements', label: 'الإنجازات', icon: Award },
  ];

  return (
    <div className={`min-h-dvh flex flex-col ${mode === 'student' ? 'bg-[#F6F5F0]' : 'bg-slate-50'}`}>
      {/* Clean 3-Zone Top Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          mode === 'student'
            ? 'border-[#E3DFD3] bg-white/95'
            : 'border-slate-200 bg-white/95'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:gap-8 px-3 sm:px-4 py-2.5">
          {/* Zone 1: Brand Lockup */}
          <button
            type="button"
            onClick={() => {
              lockAdminSession();
              setStudentTab('home');
            }}
            className="min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0"
          >
            <RuqiLogo variant="light" compact />
          </button>

          {/* Zone 2: Single-line Nav Links */}
          {mode === 'student' ? (
            <nav
              data-tour="student-nav"
              className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#102D4B]/70"
            >
              {navItems.map((item) => {
                const active = studentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStudentTab(item.id)}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                      active
                        ? 'border-[#3287B8] text-[#102D4B]'
                        : 'border-transparent hover:text-[#102D4B]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <span className="hidden md:inline-block text-sm font-bold text-[#102D4B] whitespace-nowrap shrink-0">
              وضع المعلم وإدارة المناهج
            </span>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMode}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                mode === 'student'
                  ? 'bg-[#102D4B] text-[#F6F5F0] hover:bg-[#193F66]'
                  : 'bg-[#3287B8] text-white hover:bg-[#276E98]'
              }`}
            >
              {mode === 'student' && state.settings.adminPinEnabled && (
                <Lock className="h-3.5 w-3.5 text-[#E8D9BB]" />
              )}
              <span>{mode === 'student' ? 'لوحة الإدارة' : 'واجهة الطالب'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {mode === 'admin' && adminSession ? (
          <AdminWorkspace
            state={state}
            session={adminSession}
            onLockAdmin={lockAdminSession}
            actions={{
              saveSubject: async (input) => {
                requireAdminPermission('owner_only');
                return saveSubject(input);
              },
              deleteSubject: async (subjectId) => {
                requireAdminPermission('owner_only');
                return deleteSubject(subjectId);
              },
              saveGrade: async (input) => {
                requireAdminPermission('owner_only');
                return saveGrade(input);
              },
              deleteGrade: async (gradeId) => {
                requireAdminPermission('owner_only');
                return deleteGrade(gradeId);
              },
              saveUnit: async (input) => {
                requireAdminPermission('curriculum_manage');
                assertGradeInScope(input.gradeId);
                if (input.id) assertUnitInScope(input.id);
                return saveUnit(input);
              },
              reorderUnit: async (unitId, direction) => {
                requireAdminPermission('curriculum_manage');
                assertUnitInScope(unitId);
                return reorderUnit(unitId, direction);
              },
              duplicateUnit: async (unitId) => {
                requireAdminPermission('curriculum_manage');
                assertUnitInScope(unitId);
                return duplicateUnit(unitId);
              },
              deleteUnit: async (unitId) => {
                requireAdminPermission('curriculum_manage');
                assertUnitInScope(unitId);
                return deleteUnit(unitId);
              },
              saveLesson: async (input) => {
                requireAdminPermission('curriculum_manage');
                assertUnitInScope(input.unitId);
                if (input.id) assertLessonInScope(input.id);
                return saveLesson(input);
              },
              reorderLesson: async (lessonId, direction) => {
                requireAdminPermission('curriculum_manage');
                assertLessonInScope(lessonId);
                return reorderLesson(lessonId, direction);
              },
              duplicateLesson: async (lessonId) => {
                requireAdminPermission('curriculum_manage');
                assertLessonInScope(lessonId);
                return duplicateLesson(lessonId);
              },
              deleteLesson: async (lessonId) => {
                requireAdminPermission('curriculum_manage');
                assertLessonInScope(lessonId);
                return deleteLesson(lessonId);
              },
              saveQuestion: async (input) => {
                requireAdminPermission('curriculum_manage');
                assertLessonInScope(input.lessonId);
                if (input.id) assertQuestionInScope(input.id);
                return saveQuestion(input);
              },
              deleteQuestion: async (questionId) => {
                requireAdminPermission('curriculum_manage');
                assertQuestionInScope(questionId);
                return deleteQuestion(questionId);
              },
              saveSettings: async (patch: Partial<AppSettings>) => {
                const touchingSecurity =
                  patch.adminSecurity !== undefined ||
                  patch.adminPinEnabled !== undefined ||
                  patch.adminPinCode !== undefined ||
                  patch.skipWelcomeGate !== undefined;
                requireAdminPermission(touchingSecurity ? 'owner_only' : 'game_settings');
                return saveSettings(patch);
              },
              exportCurriculumJson: async () => {
                requireAdminPermission('curriculum_transfer');
                const snapshot = await exportCurriculumJson();
                if (adminSession?.role !== 'owner' && adminSession?.scopeMode === 'restricted') {
                  const allowedGradeIds = new Set(
                    snapshot.grades
                      .filter((g) => isGradeAllowedForSession(adminSession, g.id, snapshot.grades))
                      .map((g) => g.id)
                  );
                  const allowedSubjectIds = new Set(
                    snapshot.grades
                      .filter((g) => allowedGradeIds.has(g.id))
                      .map((g) => g.subjectId)
                  );
                  const units = snapshot.units.filter((u) => allowedGradeIds.has(u.gradeId));
                  const allowedUnitIds = new Set(units.map((u) => u.id));
                  const lessons = snapshot.lessons.filter((l) => allowedUnitIds.has(l.unitId));
                  const allowedLessonIds = new Set(lessons.map((l) => l.id));
                  return {
                    ...snapshot,
                    subjects: snapshot.subjects.filter((s) => allowedSubjectIds.has(s.id)),
                    grades: snapshot.grades.filter((g) => allowedGradeIds.has(g.id)),
                    units,
                    lessons,
                    questions: snapshot.questions.filter((q) => allowedLessonIds.has(q.lessonId)),
                  };
                }
                return snapshot;
              },
              importCurriculumJson: async (snapshot, importMode) => {
                requireAdminPermission('curriculum_transfer');
                if (adminSession?.role !== 'owner') {
                  const allowedGradeIds = new Set(
                    state.grades
                      .filter((g) => isGradeAllowedForSession(adminSession, g.id, state.grades))
                      .map((g) => g.id)
                  );
                  const existingAllowedUnitIds = new Set(
                    state.units.filter((u) => allowedGradeIds.has(u.gradeId)).map((u) => u.id)
                  );
                  const filteredUnits = snapshot.units.filter((u) => allowedGradeIds.has(u.gradeId));
                  const allowedUnitIds = new Set([
                    ...existingAllowedUnitIds,
                    ...filteredUnits.map((u) => u.id),
                  ]);
                  const existingAllowedLessonIds = new Set(
                    state.lessons.filter((l) => allowedUnitIds.has(l.unitId)).map((l) => l.id)
                  );
                  const filteredLessons = snapshot.lessons.filter((l) =>
                    allowedUnitIds.has(l.unitId)
                  );
                  const allowedLessonIds = new Set([
                    ...existingAllowedLessonIds,
                    ...filteredLessons.map((l) => l.id),
                  ]);
                  const filteredQuestions = snapshot.questions.filter((q) =>
                    allowedLessonIds.has(q.lessonId)
                  );

                  if (
                    filteredUnits.length === 0 &&
                    filteredLessons.length === 0 &&
                    filteredQuestions.length === 0
                  ) {
                    throw new Error(
                      'الملف لا يحتوي على وحدات أو دروس ضمن الصفوف المخصصة لحسابك (تعديل المواد والصفوف مقصور على المشرف العام).'
                    );
                  }

                  return importCurriculumJson(
                    {
                      ...snapshot,
                      subjects: [],
                      grades: [],
                      units: filteredUnits,
                      lessons: filteredLessons,
                      questions: filteredQuestions,
                    },
                    'merge'
                  );
                }
                return importCurriculumJson(snapshot, importMode);
              },
              exportFullBackupJson: async () => {
                requireAdminPermission('owner_only');
                return exportFullBackupJson();
              },
              importFullBackupJson: async (bundle) => {
                requireAdminPermission('owner_only');
                return importFullBackupJson(bundle);
              },
              exportPreseedJson: async (targetUserId?: string) => {
                requireAdminPermission('owner_only');
                return exportPreseedJson(targetUserId);
              },
              changeOwnAccessCode: async (params: { newCode: string; confirmCode: string }) => {
                if (adminSession?.role !== 'admin_user') {
                  throw new Error('هذا الإجراء مخصص لحسابات المستخدمين الإداريين.');
                }
                const security = state.settings.adminSecurity;
                if (!security) {
                  throw new Error('إعدادات الأمان غير متوفرة.');
                }
                const res = await changeOwnAdminUserCode(security, {
                  userId: adminSession.userId,
                  newCode: params.newCode,
                  confirmCode: params.confirmCode,
                  fallbackSession: adminSession,
                  fallbackDeviceId: state.settings.deviceId,
                });
                await saveSettings({ adminSecurity: res.updatedSecurity });
              },
              resetToDemoCurriculum: async () => {
                requireAdminPermission('owner_only');
                return resetToDemoCurriculum();
              },
              resetProgressOnly: async () => {
                requireAdminPermission('owner_only');
                return resetProgressOnly();
              },
            }}
          />
        ) : (
          <StudentWorkspace
            key={state.profile.id}
            state={state}
            activeTab={studentTab}
            autoSyncedCurriculum={autoSyncedCurriculum}
            onDismissAutoSyncedNotice={dismissAutoSyncedNotice}
            onChangeTab={setStudentTab}
            onUpdateSelection={updateProfileSelection}
            onToggleSound={(enabled) => saveSettings({ soundEnabled: enabled })}
            onUpdateSettings={saveSettings}
            onOpenWelcomeGate={() => setGateView('profile_gate')}
            onMarkLessonLearned={markLessonLearned}
            onCompleteQuiz={completeQuizSession}
            onImportStudentCurriculum={importStudentCurriculum}
          />
        )}
      </div>

      {/* Footer with PWA Install Trigger & Gate Switch (Mobile + Desktop) */}
      <footer
        className={`border-t border-[#E3DFD3] px-4 py-4 ${
          mode === 'student'
            ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-4'
            : 'pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-4'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#102D4B]/65 text-center sm:text-right">
          <span>
            جميع الحقوق محفوظة © 2026 أكاديمية رُقي (RUQI ACADEMY) · إعداد وتصميم: المعلمة راقية العبدي
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => {
                lockAdminSession();
                setGateView('landing');
              }}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center font-semibold text-[#3287B8] hover:underline px-2 sm:px-0"
            >
              صفحة الترحيب وتبديل الطالب
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Navigation (Thumb Zone) */}
      {mode === 'student' && (
        <nav
          data-tour="student-nav"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#E3DFD3] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = studentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStudentTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[44px] h-full transition-colors ${
                    active ? 'text-[#3287B8] font-bold' : 'text-[#102D4B]/60'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[11px] whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <OfflineIndicator />

      <PinModal
        open={pinModalOpen}
        settings={state.settings}
        onSaveSecurity={handleSaveSecurity}
        onSaveDeviceActivation={handleSaveDeviceActivation}
        onSuccess={(session) => {
          setPinModalOpen(false);
          setAdminSession(session);
          setMode('admin');
        }}
        onCancel={() => setPinModalOpen(false)}
      />
    </div>
  );
}
