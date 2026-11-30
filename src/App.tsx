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
import { useAppState } from './hooks/useAppState';

export default function App() {
  const {
    state,
    loading,
    error,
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
    resetToDemoCurriculum,
    resetProgressOnly,
  } = useAppState();

  const [mode, setMode] = useState<'student' | 'admin'>('student');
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

  const handleEnterAdminFromGate = () => {
    if (state.settings.adminPinEnabled) {
      setPinModalOpen(true);
    } else {
      setMode('admin');
      setGateView('closed');
    }
  };

  const handleToggleMode = () => {
    if (mode === 'admin') {
      setMode('student');
      return;
    }
    if (state.settings.adminPinEnabled) {
      setPinModalOpen(true);
    } else {
      setMode('admin');
    }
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
          expectedPin={state.settings.adminPinCode}
          onSuccess={() => {
            setPinModalOpen(false);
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
          expectedPin={state.settings.adminPinCode}
          onSuccess={() => {
            setPinModalOpen(false);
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
              setMode('student');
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
        {mode === 'student' ? (
          <StudentWorkspace
            key={state.profile.id}
            state={state}
            activeTab={studentTab}
            onChangeTab={setStudentTab}
            onUpdateSelection={updateProfileSelection}
            onToggleSound={(enabled) => saveSettings({ soundEnabled: enabled })}
            onUpdateSettings={saveSettings}
            onOpenWelcomeGate={() => setGateView('profile_gate')}
            onMarkLessonLearned={markLessonLearned}
            onCompleteQuiz={completeQuizSession}
          />
        ) : (
          <AdminWorkspace
            state={state}
            actions={{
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
              saveSettings,
              exportCurriculumJson,
              importCurriculumJson,
              exportFullBackupJson,
              importFullBackupJson,
              resetToDemoCurriculum,
              resetProgressOnly,
            }}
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
          <span>أكاديمية رُقي (RUQI ACADEMY) · ارتقِ بعلمك · تعمل محلياً دون اتصال بالإنترنت</span>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setGateView('landing')}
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
        expectedPin={state.settings.adminPinCode}
        onSuccess={() => {
          setPinModalOpen(false);
          setMode('admin');
        }}
        onCancel={() => setPinModalOpen(false)}
      />
    </div>
  );
}
