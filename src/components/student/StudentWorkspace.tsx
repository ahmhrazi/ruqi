/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Box,
  CheckCircle2,
  CircleDot,
  Clock,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  HelpCircle,
  Layers,
  Medal,
  Moon,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Tv,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { ARCADE_TEMPLATES, type ArcadeGameId } from '../../core/arcadeGames';
import {
  ACHIEVEMENT_CATALOG,
  buildStudentAnalytics,
  selectQuestionsForSession,
} from '../../core/engine';
import { getQuestionTypeSpec } from '../../core/questionRegistry';
import { resolvePublicAsset } from '../../core/media';
import { soundEffects } from '../../core/sound';
import type { FullAppState } from '../../core/storage';
import type {
  AppSettings,
  DifficultyLevel,
  GameModeId,
  Lesson,
  Question,
  QuestionAttemptDetail,
  ReadingFontScale,
  Unit,
  UnlockedAchievement,
} from '../../core/types';
import { getAvatarIcon } from '../auth/ProfileSetupGate';
import { WordwallGamesModal } from '../games/WordwallGamesModal';
import { QuizRunnerModal } from '../quiz/QuizRunnerModal';
import { StudentGuidedTour } from './StudentGuidedTour';

export type StudentTab = 'home' | 'lessons' | 'challenges' | 'reports' | 'achievements';

interface StudentWorkspaceProps {
  state: FullAppState;
  activeTab: StudentTab;
  autoSyncedCurriculum?: boolean;
  onDismissAutoSyncedNotice?: () => void;
  onChangeTab: (tab: StudentTab) => void;
  onUpdateSelection: (patch: {
    activeSubjectId?: string;
    activeGradeId?: string;
    name?: string;
    hasCompletedTour?: boolean;
  }) => Promise<void>;
  onToggleSound: (enabled: boolean) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onOpenWelcomeGate: () => void;
  onMarkLessonLearned: (lessonId: string) => Promise<void>;
  onCompleteQuiz: (params: {
    mode: GameModeId;
    lessonId?: string;
    unitId?: string;
    subjectId?: string;
    details: QuestionAttemptDetail[];
  }) => Promise<{ newlyUnlocked: UnlockedAchievement[]; accuracyPercent: number; earnedPoints: number }>;
  onImportStudentCurriculum: (
    raw: unknown
  ) => Promise<{ subjectsCount: number; lessonsCount: number; questionsCount: number }>;
}

const BADGE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  BookOpen,
  Target,
  Crown,
  Sparkles,
  Award,
  Medal,
  ShieldCheck,
};

export const StudentWorkspace: React.FC<StudentWorkspaceProps> = ({
  state,
  activeTab,
  autoSyncedCurriculum = false,
  onDismissAutoSyncedNotice,
  onChangeTab,
  onUpdateSelection,
  onToggleSound,
  onUpdateSettings,
  onOpenWelcomeGate,
  onMarkLessonLearned,
  onCompleteQuiz,
  onImportStudentCurriculum,
}) => {
  const curriculumImportInputRef = React.useRef<HTMLInputElement | null>(null);
  const [importNotice, setImportNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [importingCurriculum, setImportingCurriculum] = useState(false);

  const handleStudentCurriculumFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingCurriculum(true);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('تعذر قراءة الملف؛ تأكد من اختيار ملف منهج بصيغة JSON.');
      }
      const summary = await onImportStudentCurriculum(parsed);
      soundEffects.playCorrect(state.settings.soundEnabled, state.settings.soundPack);
      setImportNotice({
        kind: 'success',
        text: `تم استيراد الدروس بنجاح (${summary.subjectsCount} مواد، ${summary.lessonsCount} درساً، ${summary.questionsCount} سؤالاً) مع الحفاظ الكامل على نقاطك وتقدمك.`,
      });
    } catch (err) {
      setImportNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'تعذر استيراد ملف الدروس.',
      });
    } finally {
      setImportingCurriculum(false);
      if (curriculumImportInputRef.current) {
        curriculumImportInputRef.current.value = '';
      }
    }
  };
  const [studyingLessonId, setStudyingLessonId] = useState<string | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [readingFontScale, setReadingFontScale] = useState<ReadingFontScale>(
    state.settings.readingFontScale ?? 'normal'
  );
  const [readingDimEnabled, setReadingDimEnabled] = useState<boolean>(
    Boolean(state.settings.readingDimEnabled)
  );

  useEffect(() => {
    setReadingFontScale(state.settings.readingFontScale ?? 'normal');
  }, [state.settings.readingFontScale]);

  useEffect(() => {
    setReadingDimEnabled(Boolean(state.settings.readingDimEnabled));
  }, [state.settings.readingDimEnabled]);

  const handleChangeFontScale = useCallback(
    (scale: ReadingFontScale) => {
      soundEffects.playTap(state.settings.soundEnabled, state.settings.soundPack);
      setReadingFontScale(scale);
      void onUpdateSettings({ readingFontScale: scale });
    },
    [onUpdateSettings, state.settings.soundEnabled, state.settings.soundPack]
  );

  const handleToggleReadingDim = useCallback(
    (nextDim?: boolean) => {
      soundEffects.playTap(state.settings.soundEnabled, state.settings.soundPack);
      const target = typeof nextDim === 'boolean' ? nextDim : !readingDimEnabled;
      setReadingDimEnabled(target);
      void onUpdateSettings({ readingDimEnabled: target });
    },
    [onUpdateSettings, readingDimEnabled, state.settings.soundEnabled, state.settings.soundPack]
  );

  const isFirstSignInForTour =
    state.profile.hasCompletedTour === false ||
    (state.profile.hasCompletedTour === undefined &&
      state.profile.totalPoints === 0 &&
      state.attempts.length === 0 &&
      state.lessonProgress.length === 0);

  const [tourOpen, setTourOpen] = useState<boolean>(isFirstSignInForTour);

  const handleEnsureHomeTab = useCallback(() => {
    setStudyingLessonId(null);
    if (activeTab !== 'home') {
      onChangeTab('home');
    }
  }, [activeTab, onChangeTab]);

  const handleFinishTour = useCallback(async () => {
    setTourOpen(false);
    if (!state.profile.hasCompletedTour) {
      await onUpdateSelection({ hasCompletedTour: true });
    }
  }, [onUpdateSelection, state.profile.hasCompletedTour]);

  const handleReplayTour = useCallback(() => {
    setStudyingLessonId(null);
    if (activeTab !== 'home') {
      onChangeTab('home');
    }
    setTourOpen(true);
  }, [activeTab, onChangeTab]);

  // Active quiz session state
  const [quizSession, setQuizSession] = useState<{
    open: boolean;
    title: string;
    mode: GameModeId;
    questions: Question[];
    timePerQuestionSeconds: number;
    lessonId?: string;
    unitId?: string;
    subjectId?: string;
  } | null>(null);

  // Active Wordwall-style arcade activity state
  const [arcadeScope, setArcadeScope] = useState<string>('all');
  const [arcadeSession, setArcadeSession] = useState<{
    open: boolean;
    gameId: ArcadeGameId;
    scopeTitle: string;
    questions: Question[];
    lessons: Lesson[];
    lessonId?: string;
    unitId?: string;
    subjectId?: string;
  } | null>(null);

  // Escape exits dimmed reading focus smoothly
  useEffect(() => {
    if (!studyingLessonId || !readingDimEnabled || quizSession?.open || arcadeSession?.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleToggleReadingDim(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [arcadeSession?.open, handleToggleReadingDim, quizSession?.open, readingDimEnabled, studyingLessonId]);

  // Challenge builder state
  const [challengeMode, setChallengeMode] = useState<GameModeId>('timed_challenge');
  const [challengeUnitId, setChallengeUnitId] = useState<string>('all');
  const [challengeCount, setChallengeCount] = useState<number>(state.settings.defaultQuizQuestionCount || 6);
  const [challengeTime, setChallengeTime] = useState<number>(25);
  const [challengeDiff, setChallengeDiff] = useState<'all' | DifficultyLevel>('all');

  // Resolve active Subject & Grade dynamically from loaded curriculum
  const activeSubject = useMemo(() => {
    return (
      state.subjects.find((s) => s.id === state.profile.activeSubjectId) ??
      state.subjects[0]
    );
  }, [state.profile.activeSubjectId, state.subjects]);

  const subjectGrades = useMemo(() => {
    if (!activeSubject) return [];
    return state.grades.filter((g) => g.subjectId === activeSubject.id);
  }, [activeSubject, state.grades]);

  const activeGrade = useMemo(() => {
    return (
      subjectGrades.find((g) => g.id === state.profile.activeGradeId) ??
      subjectGrades[0]
    );
  }, [state.profile.activeGradeId, subjectGrades]);

  const gradeUnits = useMemo(() => {
    if (!activeGrade) return [];
    return state.units.filter((u) => u.gradeId === activeGrade.id);
  }, [activeGrade, state.units]);

  const effectiveChallengeUnitId = useMemo(() => {
    if (challengeUnitId === 'all') return 'all';
    return gradeUnits.some((u) => u.id === challengeUnitId) ? challengeUnitId : 'all';
  }, [challengeUnitId, gradeUnits]);

  const gradeLessons = useMemo(() => {
    const unitIds = new Set(gradeUnits.map((u) => u.id));
    return state.lessons.filter((l) => unitIds.has(l.unitId));
  }, [gradeUnits, state.lessons]);

  const progressByLesson = useMemo(() => {
    return new Map(state.lessonProgress.map((p) => [p.lessonId, p]));
  }, [state.lessonProgress]);

  const analytics = useMemo(
    () =>
      buildStudentAnalytics(
        state.lessons,
        state.lessonProgress,
        state.attempts,
        state.mistakes
      ),
    [state.attempts, state.lessonProgress, state.lessons, state.mistakes]
  );

  const studyingLesson = useMemo(
    () => state.lessons.find((l) => l.id === studyingLessonId) ?? null,
    [state.lessons, studyingLessonId]
  );

  const launchLessonQuiz = (lesson: Lesson) => {
    const questions = selectQuestionsForSession(state.questions, state.lessons, state.mistakes, {
      mode: 'lesson_quiz',
      lessonId: lesson.id,
      questionCount: 50,
      timePerQuestionSeconds: state.settings.defaultQuestionTimeSeconds,
      difficultyFilter: 'all',
    });
    setQuizSession({
      open: true,
      title: `اختبار: ${lesson.title}`,
      mode: 'lesson_quiz',
      questions,
      timePerQuestionSeconds: state.settings.defaultQuestionTimeSeconds,
      lessonId: lesson.id,
      subjectId: activeSubject?.id,
    });
  };

  const launchUnitQuiz = (unit: Unit) => {
    const questions = selectQuestionsForSession(state.questions, state.lessons, state.mistakes, {
      mode: 'unit_challenge',
      unitId: unit.id,
      questionCount: 15,
      timePerQuestionSeconds: state.settings.defaultQuestionTimeSeconds,
      difficultyFilter: 'all',
    });
    setQuizSession({
      open: true,
      title: `تحدي الوحدة: ${unit.title}`,
      mode: 'unit_challenge',
      questions,
      timePerQuestionSeconds: state.settings.defaultQuestionTimeSeconds,
      unitId: unit.id,
      subjectId: activeSubject?.id,
    });
  };

  const launchMistakesReview = () => {
    const questions = selectQuestionsForSession(state.questions, state.lessons, state.mistakes, {
      mode: 'mistakes_review',
      questionCount: 15,
      timePerQuestionSeconds: 0,
      difficultyFilter: 'all',
    });
    setQuizSession({
      open: true,
      title: 'مراجعة الأخطاء السابقة',
      mode: 'mistakes_review',
      questions,
      timePerQuestionSeconds: 0,
      subjectId: activeSubject?.id,
    });
  };

  const launchConfiguredChallenge = () => {
    const effectiveTime = challengeMode === 'timed_challenge' ? Math.max(10, challengeTime) : 0;
    const questions = selectQuestionsForSession(state.questions, state.lessons, state.mistakes, {
      mode: challengeMode,
      unitId: effectiveChallengeUnitId === 'all' ? undefined : effectiveChallengeUnitId,
      questionCount: challengeCount,
      timePerQuestionSeconds: effectiveTime,
      difficultyFilter: challengeDiff,
    });
    setQuizSession({
      open: true,
      title:
        challengeMode === 'timed_challenge'
          ? 'تحدي السرعة والتركيز'
          : challengeMode === 'mistakes_review'
          ? 'جولة تصحيح الأخطاء'
          : 'جولة التدريب المفتوح',
      mode: challengeMode,
      questions,
      timePerQuestionSeconds: effectiveTime,
      unitId: effectiveChallengeUnitId === 'all' ? undefined : effectiveChallengeUnitId,
      subjectId: activeSubject?.id,
    });
  };

  const launchArcadeGame = (
    gameId: ArcadeGameId,
    override?: { scopeTitle: string; lessons: Lesson[]; questions: Question[]; lessonId?: string; unitId?: string }
  ) => {
    if (override) {
      setArcadeSession({
        open: true,
        gameId,
        scopeTitle: override.scopeTitle,
        lessons: override.lessons,
        questions: override.questions,
        lessonId: override.lessonId,
        unitId: override.unitId,
        subjectId: activeSubject?.id,
      });
      return;
    }

    let scopedLessons: Lesson[] = gradeLessons.length > 0 ? gradeLessons : state.lessons;
    let scopeTitle = activeGrade
      ? `${activeSubject?.name ?? ''} · ${activeGrade.name}`
      : 'جميع الدروس المتاحة';
    let targetLessonId: string | undefined;
    let targetUnitId: string | undefined;

    if (arcadeScope.startsWith('lesson:')) {
      const id = arcadeScope.slice('lesson:'.length);
      const foundLesson = state.lessons.find((l) => l.id === id);
      if (foundLesson) {
        scopedLessons = [foundLesson];
        scopeTitle = `درس: ${foundLesson.title}`;
        targetLessonId = foundLesson.id;
        targetUnitId = foundLesson.unitId;
      }
    } else if (arcadeScope.startsWith('unit:')) {
      const id = arcadeScope.slice('unit:'.length);
      const foundUnit = state.units.find((u) => u.id === id);
      if (foundUnit) {
        scopedLessons = state.lessons.filter((l) => l.unitId === foundUnit.id);
        scopeTitle = `وحدة: ${foundUnit.title}`;
        targetUnitId = foundUnit.id;
      }
    }

    const lessonIdSet = new Set(scopedLessons.map((l) => l.id));
    const scopedQuestions = state.questions.filter((q) => lessonIdSet.has(q.lessonId));

    setArcadeSession({
      open: true,
      gameId,
      scopeTitle,
      lessons: scopedLessons,
      questions: scopedQuestions,
      lessonId: targetLessonId,
      unitId: targetUnitId,
      subjectId: activeSubject?.id,
    });
  };

  const openLessonStudy = (lesson: Lesson) => {
    setStudyingLessonId(lesson.id);
    setCardIndex(0);
  };

  const nextRecommendedLesson = useMemo(() => {
    return (
      gradeLessons.find((l) => (progressByLesson.get(l.id)?.masteryLevel ?? 0) < 80) ??
      gradeLessons[0]
    );
  }, [gradeLessons, progressByLesson]);

  // Focused Lesson Study View
  if (studyingLesson) {
    const cards = studyingLesson.learningCards;
    const activeCard = cards[cardIndex];
    const lessonProg = progressByLesson.get(studyingLesson.id);
    const lessonQuestionsCount = state.questions.filter((q) => q.lessonId === studyingLesson.id).length;
    const isDimmedFocus = readingDimEnabled && !quizSession?.open && !arcadeSession?.open;

    const fontScaleStyles: Record<
      ReadingFontScale,
      {
        lessonTitle: string;
        lessonSummary: string;
        cardTitle: string;
        cardBody: string;
        takeaway: string;
      }
    > = {
      normal: {
        lessonTitle: 'text-2xl sm:text-3xl',
        lessonSummary: 'text-sm sm:text-base leading-relaxed',
        cardTitle: 'text-xl',
        cardBody: 'text-base leading-loose',
        takeaway: 'text-sm leading-relaxed',
      },
      large: {
        lessonTitle: 'text-2xl sm:text-4xl',
        lessonSummary: 'text-base sm:text-lg leading-relaxed',
        cardTitle: 'text-2xl',
        cardBody: 'text-lg sm:text-xl leading-[2.05]',
        takeaway: 'text-base leading-relaxed',
      },
      xlarge: {
        lessonTitle: 'text-3xl sm:text-4xl',
        lessonSummary: 'text-lg sm:text-xl leading-loose',
        cardTitle: 'text-2xl sm:text-3xl',
        cardBody: 'text-xl sm:text-2xl leading-[2.15]',
        takeaway: 'text-lg leading-loose',
      },
    };

    const currentFont = fontScaleStyles[readingFontScale];

    return (
      <div className="relative mx-auto max-w-4xl px-3 sm:px-4 py-5 sm:py-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12">
        {/* Ambient Dimming Veil for Distraction-Free Reading Mode */}
        {isDimmedFocus && (
          <div
            onClick={() => handleToggleReadingDim(false)}
            aria-label="إنهاء تقليل الإضاءة المحيطة"
            className="fixed inset-0 z-40 bg-[#08192C]/84 backdrop-blur-[2px] transition-opacity duration-300"
          />
        )}

        <div className={`relative space-y-5 sm:space-y-6 ${isDimmedFocus ? 'z-[45]' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStudyingLessonId(null)}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                isDimmedFocus
                  ? 'border-[#DDD3BE] bg-[#FAF6EC] text-[#102D4B] hover:bg-[#F1E9D6]'
                  : 'border-[#E3DFD3] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowRight className="h-4 w-4" />
              العودة إلى قائمة الدروس
            </button>

            <div
              className={`text-xs font-medium transition-colors ${
                isDimmedFocus ? 'text-[#E8D9BB]' : 'text-slate-500'
              }`}
            >
              <span>{activeSubject?.name}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>{activeGrade?.name}</span>
              {studyingLesson.isDemo && (
                <>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className={isDimmedFocus ? 'text-[#83D0D8] font-semibold' : 'text-amber-700 font-semibold'}>
                    درس تجريبي
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Reading Mode Toolbar: Font Size & Surrounding Light Dimming */}
          <div
            aria-label="أدوات وضع القراءة"
            className={`rounded-2xl border p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-300 ${
              isDimmedFocus
                ? 'border-[#DDD3BE] bg-[#FAF6EC] shadow-lg'
                : 'border-[#E3DFD3] bg-white'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102D4B] px-1">
                <Type className="h-4 w-4 text-[#3287B8]" />
                <span>حجم الخط:</span>
              </span>
              <div
                role="group"
                aria-label="اختيار حجم خط القراءة"
                className="inline-flex items-center rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] p-1 gap-1"
              >
                {(
                  [
                    { id: 'normal', label: 'عادي' },
                    { id: 'large', label: 'كبير' },
                    { id: 'xlarge', label: 'كبير جداً' },
                  ] as Array<{ id: ReadingFontScale; label: string }>
                ).map((opt) => {
                  const active = readingFontScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChangeFontScale(opt.id)}
                      aria-pressed={active}
                      className={`min-h-[38px] rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#3287B8] text-white shadow-xs'
                          : 'text-[#102D4B]/75 hover:bg-white hover:text-[#102D4B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleReadingDim()}
              aria-pressed={readingDimEnabled}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                readingDimEnabled
                  ? 'border-[#102D4B] bg-[#102D4B] text-[#E8D9BB] hover:bg-[#193F66]'
                  : 'border-[#E3DFD3] bg-[#F6F5F0] text-[#102D4B] hover:bg-[#ECEAE2]'
              }`}
            >
              {readingDimEnabled ? (
                <>
                  <Sun className="h-4 w-4 text-[#E8D9BB]" />
                  <span>وضع القراءة الهادئ مفعّل · إنهاء</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-[#3287B8]" />
                  <span>وضع القراءة (تقليل الإضاءة المحيطة)</span>
                </>
              )}
            </button>
          </div>

          <section
            className={`rounded-3xl border p-6 sm:p-8 transition-colors duration-300 ${
              isDimmedFocus
                ? 'border-[#DDD3BE] bg-[#FAF6EC] shadow-2xl'
                : 'border-[#E3DFD3] bg-white shadow-xs'
            }`}
          >
            <h1 className={`font-display font-extrabold text-[#102D4B] ${currentFont.lessonTitle}`}>
              {studyingLesson.title}
            </h1>
            <p className={`mt-2 text-slate-700 ${currentFont.lessonSummary}`}>
              {studyingLesson.summary}
            </p>

            {cards.length > 0 && activeCard ? (
              <div className="mt-7 space-y-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span className="tabular-nums">
                    بطاقة التعلم {cardIndex + 1} من {cards.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {cards.map((c, idx) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCardIndex(idx)}
                        className={`h-2.5 rounded-full transition-all ${
                          idx === cardIndex ? 'w-7 bg-[#3287B8]' : 'w-2.5 bg-[#E3DFD3]'
                        }`}
                        aria-label={`البطاقة ${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 md:grid-cols-12 gap-6 items-center rounded-2xl border p-5 sm:p-6 transition-colors duration-300 ${
                    isDimmedFocus
                      ? 'border-[#DFD5C0] bg-[#F3EDE0]'
                      : 'border-[#ECEAE2] bg-[#F6F5F0]'
                  }`}
                >
                  {activeCard.mediaUrl && (
                    <div className="md:col-span-5 overflow-hidden rounded-2xl border border-[#E3DFD3] bg-white">
                      <img
                        src={resolvePublicAsset(activeCard.mediaUrl)}
                        alt={activeCard.title}
                        referrerPolicy="no-referrer"
                        className="h-52 w-full object-cover"
                      />
                    </div>
                  )}

                  <div className={`${activeCard.mediaUrl ? 'md:col-span-7' : 'md:col-span-12'} space-y-3`}>
                    <h2 className={`font-display font-bold text-[#102D4B] ${currentFont.cardTitle}`}>
                      {activeCard.title}
                    </h2>
                    <p className={`text-slate-800 ${currentFont.cardBody}`}>{activeCard.body}</p>
                    {activeCard.keyTakeaway && (
                      <div
                        className={`rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-amber-950 ${currentFont.takeaway}`}
                      >
                        <span className="font-bold">فكرة مهمة للتذكّر: </span>
                        <span>{activeCard.keyTakeaway}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cardIndex === 0}
                      onClick={() => setCardIndex((i) => Math.max(0, i - 1))}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3DFD3] bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowRight className="h-4 w-4" />
                      السابق
                    </button>
                    <button
                      type="button"
                      disabled={cardIndex >= cards.length - 1}
                      onClick={() => setCardIndex((i) => Math.min(cards.length - 1, i + 1))}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3DFD3] bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      التالي
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onMarkLessonLearned(studyingLesson.id)}
                      className={`min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold transition-colors ${
                        lessonProg?.learningCompleted
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-[#3287B8] bg-white text-[#3287B8] hover:bg-[#83D0D8]/15'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {lessonProg?.learningCompleted ? 'تم إتمام القراءة' : 'أتممت دراسة الدرس'}
                    </button>

                    {lessonQuestionsCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onMarkLessonLearned(studyingLesson.id);
                          launchLessonQuiz(studyingLesson);
                        }}
                        className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#3287B8] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#276E98] transition-colors"
                      >
                        <Play className="h-4 w-4" />
                        ابدأ اختبار الدرس ({lessonQuestionsCount})
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`mt-6 rounded-2xl border p-6 text-center ${
                  isDimmedFocus ? 'border-[#DFD5C0] bg-[#F3EDE0]' : 'border-[#ECEAE2] bg-[#F6F5F0]'
                }`}
              >
                <p className={`text-slate-700 ${currentFont.lessonSummary}`}>
                  لا توجد بطاقات شرح مضافة لهذا الدرس بعد. يمكنك البدء بالاختبار مباشرة أو إضافة بطاقات من لوحة الإدارة.
                </p>
                {lessonQuestionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => launchLessonQuiz(studyingLesson)}
                    className="mt-4 min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#3287B8] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#276E98]"
                  >
                    <Play className="h-4 w-4" />
                    ابدأ الاختبار ({lessonQuestionsCount} أسئلة)
                  </button>
                )}
              </div>
            )}

            {(lessonQuestionsCount > 0 || cards.length >= 2) && (
              <div className="mt-6 border-t border-[#E3DFD3] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="font-display text-sm font-bold text-[#102D4B]">
                    أنشطة وألعاب تفاعلية على هذا الدرس
                  </p>
                  <span className="text-xs text-slate-500">اختر نمط اللعب للمراجعة الممتعة</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ARCADE_TEMPLATES.map((tpl) => {
                    const tplIcons: Record<ArcadeGameId, React.ComponentType<{ className?: string }>> = {
                      spin_wheel: CircleDot,
                      memory_match: Layers,
                      gameshow_quiz: Tv,
                      open_box: Box,
                      balloon_pop: Gamepad2,
                    };
                    const TplIcon = tplIcons[tpl.id];
                    const lessonQs = state.questions.filter((q) => q.lessonId === studyingLesson.id);
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          launchArcadeGame(tpl.id, {
                            scopeTitle: `درس: ${studyingLesson.title}`,
                            lessons: [studyingLesson],
                            questions: lessonQs,
                            lessonId: studyingLesson.id,
                            unitId: studyingLesson.unitId,
                          })
                        }
                        className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] px-3.5 py-2 text-xs font-bold text-[#102D4B] hover:border-[#3287B8] hover:bg-white transition-colors"
                      >
                        <TplIcon className={`h-4 w-4 ${tpl.accentText}`} />
                        <span>{tpl.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {quizSession && (
          <QuizRunnerModal
            open={quizSession.open}
            title={quizSession.title}
            mode={quizSession.mode}
            questions={quizSession.questions}
            timePerQuestionSeconds={quizSession.timePerQuestionSeconds}
            soundEnabled={state.settings.soundEnabled}
            soundPack={state.settings.soundPack}
            onToggleSound={onToggleSound}
            lessonId={quizSession.lessonId}
            unitId={quizSession.unitId}
            subjectId={quizSession.subjectId}
            onComplete={onCompleteQuiz}
            onClose={() => setQuizSession(null)}
          />
        )}

        {arcadeSession && (
          <WordwallGamesModal
            open={arcadeSession.open}
            gameId={arcadeSession.gameId}
            scopeTitle={arcadeSession.scopeTitle}
            questions={arcadeSession.questions}
            lessons={arcadeSession.lessons}
            lessonId={arcadeSession.lessonId}
            unitId={arcadeSession.unitId}
            subjectId={arcadeSession.subjectId}
            soundEnabled={state.settings.soundEnabled}
            soundPack={state.settings.soundPack}
            onToggleSound={onToggleSound}
            onComplete={onCompleteQuiz}
            onClose={() => setArcadeSession(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-4 py-5 sm:py-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12 space-y-6 sm:space-y-8">
      <input
        ref={curriculumImportInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleStudentCurriculumFile}
        className="hidden"
      />

      {autoSyncedCurriculum && !importNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              تم تحديث المواد والدروس تلقائياً بأحدث نسخة من المنصة مع الحفاظ الكامل على نقاطك وتقدمك.
            </span>
          </div>
          {onDismissAutoSyncedNotice && (
            <button
              type="button"
              onClick={onDismissAutoSyncedNotice}
              aria-label="إغلاق الإشعار"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-100 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {importNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
            importNotice.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{importNotice.text}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            aria-label="إغلاق الإشعار"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-black/5 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* HOME TAB */}
      {activeTab === 'home' && (
        <>
          {/* Hero Split */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#3287B8]">
                    {activeSubject ? `${activeSubject.name} · ${activeGrade?.name ?? 'اختر الصف'}` : 'مرحباً بك في رحلة التعلم'}
                    {activeSubject?.isDemo && ' · محتوى تجريبي'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 max-w-full">
                    <button
                      type="button"
                      onClick={handleReplayTour}
                      className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-white px-3 py-1.5 text-xs font-bold text-[#3287B8] hover:bg-[#83D0D8]/15 transition-colors"
                    >
                      <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>جولة سريعة</span>
                    </button>

                    <button
                      type="button"
                      data-tour="profile-switcher"
                      onClick={onOpenWelcomeGate}
                      className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-[#ECEAE2] transition-colors max-w-full"
                    >
                      {React.createElement(getAvatarIcon(state.profile.avatarId), { className: 'h-3.5 w-3.5 shrink-0 text-[#3287B8]' })}
                      <span className="truncate">{state.profile.name} · تبديل الطالب</span>
                    </button>
                  </div>
                </div>

                <h1 className="mt-3 font-display text-2xl sm:text-4xl font-extrabold leading-tight text-[#102D4B]">
                  أهلاً بك يا {state.profile.name}، رحلة استكشاف جديدة بانتظارك اليوم
                </h1>

                <p className="mt-3 text-base leading-relaxed text-slate-600 max-w-xl">
                  تعلّم خطوة بخطوة عبر بطاقات مبسطة، واختبر معلوماتك بألعاب وأسئلة تفاعلية ممتعة تحفظ تقدمك وتمنحك نقاطاً وشارات تشجيعية.
                </p>
              </div>

              <div data-tour="hero-cta" className="mt-6 flex flex-wrap items-center gap-3">
                {nextRecommendedLesson ? (
                  <button
                    type="button"
                    onClick={() => openLessonStudy(nextRecommendedLesson)}
                    className="min-h-[48px] inline-flex items-center gap-2.5 rounded-2xl bg-[#3287B8] px-6 py-3 font-display text-sm font-bold text-white hover:bg-[#276E98] transition-colors"
                  >
                    <BookOpen className="h-5 w-5" />
                    <span>تعلّم: {nextRecommendedLesson.title}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onChangeTab('lessons')}
                    className="min-h-[48px] inline-flex items-center gap-2.5 rounded-2xl bg-[#3287B8] px-6 py-3 font-display text-sm font-bold text-white hover:bg-[#276E98] transition-colors"
                  >
                    <Compass className="h-5 w-5" />
                    <span>استعرض الدروس</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onChangeTab('challenges')}
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] px-5 py-3 text-sm font-bold text-slate-800 hover:bg-[#ECEAE2] transition-colors"
                >
                  <Gamepad2 className="h-5 w-5 text-amber-600" />
                  <span>مركز التحديات والألعاب</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 overflow-hidden rounded-3xl border border-[#E3DFD3] bg-white">
              <img
                src={resolvePublicAsset('/src/assets/images/hero_learning_adventure_1796069849306.jpg')}
                alt="مكتب مستكشف المعرفة والكتب والأدوات التعليمية"
                referrerPolicy="no-referrer"
                className="h-64 lg:h-full w-full object-cover"
              />
            </div>
          </section>

          {/* 4-column KPI Strip */}
          <section data-tour="kpi-strip" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>مجموع النقاط</span>
                <Sparkles className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                {state.profile.totalPoints}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>أيام المواظبة</span>
                <Flame className="h-4 w-4 text-orange-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                {state.profile.currentStreakDays} يوم
              </p>
            </div>

            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>الدروس المنجزة</span>
                <BookOpen className="h-4 w-4 text-[#3287B8]" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                {analytics.completedLessonsCount} / {analytics.totalLessonsCount}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>متوسط الإتقان</span>
                <TrendingUp className="h-4 w-4 text-sky-700" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                {analytics.averageMasteryPercent}%
              </p>
            </div>
          </section>

          {/* Subject & Grade Switcher */}
          <section data-tour="subjects-switcher" className="rounded-3xl border border-[#E3DFD3] bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#102D4B]">المواد والصفوف المتاحة</h2>
                <p className="text-sm text-slate-500">اختر المادة والصف الدراسي للانتقال إلى وحداتها ودروسها.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={importingCurriculum}
                  onClick={() => curriculumImportInputRef.current?.click()}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] px-3.5 py-2 text-xs font-bold text-[#102D4B] hover:border-[#3287B8] hover:bg-[#83D0D8]/15 transition-colors disabled:opacity-60"
                >
                  <Upload className="h-4 w-4 text-[#3287B8]" />
                  <span>{importingCurriculum ? 'جاري استيراد الدروس...' : 'استيراد دروس من ملف'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('lessons')}
                  className="text-sm font-bold text-[#3287B8] hover:underline"
                >
                  عرض جميع الوحدات والدروس
                </button>
              </div>
            </div>

            {state.subjects.length === 0 ? (
              <p className="rounded-2xl bg-[#F6F5F0] p-6 text-center text-sm text-slate-600">
                لا توجد مواد دراسية مضافة حالياً. انتقل إلى لوحة الإدارة لإضافة أول مادة.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {state.subjects.map((subject) => {
                  const gradesForSubject = state.grades.filter((g) => g.subjectId === subject.id);
                  const isSelected = activeSubject?.id === subject.id;
                  return (
                    <div
                      key={subject.id}
                      className={`rounded-2xl border p-5 transition-colors ${
                        isSelected
                          ? 'border-[#3287B8] bg-[#83D0D8]/12'
                          : 'border-[#E3DFD3] bg-[#F6F5F0]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            {gradesForSubject.length} صفوف
                            {subject.isDemo ? ' · محتوى تجريبي' : ''}
                          </p>
                          <h3 className="mt-1 font-display text-lg font-bold text-[#102D4B]">
                            {subject.name}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSelection({
                              activeSubjectId: subject.id,
                              activeGradeId: gradesForSubject[0]?.id,
                            });
                            onChangeTab('lessons');
                          }}
                          className="min-h-[44px] sm:min-h-[38px] rounded-xl bg-white border border-[#E3DFD3] px-3.5 py-1.5 text-xs font-bold text-[#3287B8] hover:bg-[#3287B8] hover:text-white transition-colors shrink-0"
                        >
                          فتح المادة
                        </button>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-slate-600 line-clamp-2">
                        {subject.description}
                      </p>

                      {gradesForSubject.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {gradesForSubject.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => {
                                onUpdateSelection({
                                  activeSubjectId: subject.id,
                                  activeGradeId: g.id,
                                });
                                onChangeTab('lessons');
                              }}
                              className={`min-h-[40px] sm:min-h-0 rounded-lg border px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs font-semibold transition-colors ${
                                activeGrade?.id === g.id
                                  ? 'border-[#3287B8] bg-[#3287B8] text-white'
                                  : 'border-[#E3DFD3] bg-white text-slate-700 hover:border-[#3287B8]'
                              }`}
                            >
                              {g.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* LESSONS & UNITS TAB */}
      {activeTab === 'lessons' && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#3287B8]">خريطة المنهج الدراسي</p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
                الوحدات والدروس
              </h1>
            </div>

            {/* Subject & Grade Filters + Student Import */}
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
              <select
                value={activeSubject?.id ?? ''}
                onChange={(e) => {
                  const nextSubId = e.target.value;
                  const firstGrade = state.grades.find((g) => g.subjectId === nextSubId);
                  onUpdateSelection({ activeSubjectId: nextSubId, activeGradeId: firstGrade?.id });
                }}
                aria-label="اختيار المادة"
                className="min-h-[44px] w-full sm:w-auto rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-base sm:text-sm font-semibold text-slate-800 focus:border-[#3287B8] focus:outline-none"
              >
                {state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.isDemo ? '(تجريبي)' : ''}
                  </option>
                ))}
              </select>

              <select
                value={activeGrade?.id ?? ''}
                onChange={(e) => onUpdateSelection({ activeGradeId: e.target.value })}
                aria-label="اختيار الصف"
                className="min-h-[44px] w-full sm:w-auto rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-base sm:text-sm font-semibold text-slate-800 focus:border-[#3287B8] focus:outline-none"
              >
                {subjectGrades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={importingCurriculum}
                onClick={() => curriculumImportInputRef.current?.click()}
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#102D4B] hover:border-[#3287B8] hover:bg-[#83D0D8]/12 transition-colors disabled:opacity-60"
              >
                <Upload className="h-4 w-4 text-[#3287B8]" />
                <span>{importingCurriculum ? 'جاري الاستيراد...' : 'استيراد دروس من ملف'}</span>
              </button>
            </div>
          </div>

          {gradeUnits.length === 0 ? (
            <div className="rounded-3xl border border-[#E3DFD3] bg-white p-10 text-center space-y-3">
              <Layers className="mx-auto h-10 w-10 text-slate-400" />
              <h2 className="font-display text-lg font-bold text-[#102D4B]">
                لا توجد وحدات في هذا الصف بعد
              </h2>
              <p className="text-sm text-slate-600">
                يمكنك استيراد ملف الدروس المرسل من المعلم مباشرة، أو إضافتها من لوحة إدارة المحتوى.
              </p>
              <button
                type="button"
                disabled={importingCurriculum}
                onClick={() => curriculumImportInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#3287B8] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#276E98] transition-colors disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                <span>استيراد دروس من ملف</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {gradeUnits.map((unit, unitIdx) => {
                const unitLessons = state.lessons.filter((l) => l.unitId === unit.id);
                const unitQuestionCount = unitLessons.reduce(
                  (sum, l) => sum + state.questions.filter((q) => q.lessonId === l.id).length,
                  0
                );
                const unitAvgMastery =
                  unitLessons.length > 0
                    ? Math.round(
                        unitLessons.reduce(
                          (sum, l) => sum + (progressByLesson.get(l.id)?.masteryLevel ?? 0),
                          0
                        ) / unitLessons.length
                      )
                    : 0;

                return (
                  <div
                    key={unit.id}
                    className="rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-7 space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          الوحدة {unitIdx + 1} · {unitLessons.length} دروس · إتقان الوحدة {unitAvgMastery}%
                          {unit.isDemo ? ' · وحدة تجريبية' : ''}
                        </p>
                        <h2 className="mt-1 font-display text-xl font-bold text-[#102D4B]">
                          {unit.title}
                        </h2>
                        {unit.description && (
                          <p className="mt-1 text-sm text-slate-600">{unit.description}</p>
                        )}
                      </div>

                      {unitQuestionCount > 0 && (
                        <button
                          type="button"
                          onClick={() => launchUnitQuiz(unit)}
                          className="min-h-[44px] shrink-0 inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 transition-colors"
                        >
                          <Gamepad2 className="h-4 w-4 text-amber-700" />
                          تحدي الوحدة ({unitQuestionCount} أسئلة)
                        </button>
                      )}
                    </div>

                    {unitLessons.length === 0 ? (
                      <p className="text-sm text-slate-500 py-3">
                        لم تُضف دروس في هذه الوحدة بعد.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {unitLessons.map((lesson) => {
                          const prog = progressByLesson.get(lesson.id);
                          const mastery = prog?.masteryLevel ?? 0;
                          const qCount = state.questions.filter((q) => q.lessonId === lesson.id).length;

                          return (
                            <article
                              key={lesson.id}
                              className="flex flex-col justify-between rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-5"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                                  <span>
                                    {lesson.estimatedMinutes} دقائق · {lesson.learningCards.length} بطاقات · {qCount} أسئلة
                                  </span>
                                  <span className="font-bold text-[#3287B8] tabular-nums">
                                    إتقان {mastery}%
                                  </span>
                                </div>

                                <h3 className="mt-2 font-display text-lg font-bold text-[#102D4B]">
                                  {lesson.title}
                                </h3>
                                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                                  {lesson.summary}
                                </p>

                                {/* Mastery bar */}
                                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#E3DFD3]">
                                  <div
                                    className="h-full rounded-full bg-[#3287B8] transition-all"
                                    style={{ width: `${mastery}%` }}
                                  />
                                </div>
                              </div>

                              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => openLessonStudy(lesson)}
                                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#3287B8] px-4 py-2 text-sm font-bold text-white hover:bg-[#276E98] transition-colors"
                                >
                                  <BookOpen className="h-4 w-4" />
                                  تعلّم الدرس
                                </button>
                                <button
                                  type="button"
                                  disabled={qCount === 0}
                                  onClick={() => launchLessonQuiz(lesson)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3DFD3] bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                                >
                                  <Play className="h-4 w-4 text-amber-600" />
                                  اختبر نفسك
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* CHALLENGES & GAMES TAB */}
      {activeTab === 'challenges' && (
        <section className="space-y-7">
          <div>
            <p className="text-xs font-semibold text-[#3287B8]">محرك الألعاب التعليمية</p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
              التحديات والألعاب
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              اختر نشاطاً تفاعلياً مرحاً من الألعاب الصفية، أو صمّم جولة تحدٍّ مخصصة بالوقت والصعوبة.
            </p>
          </div>

          {/* Wordwall-style Interactive Classroom Games */}
          <div className="rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold text-[#3287B8]">أنشطة صفية تفاعلية</p>
                <h2 className="mt-1 font-display text-xl font-extrabold text-[#102D4B]">
                  ألعاب المراجعة والتشويق
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-600">
                  تتولّد الألعاب تلقائياً من أسئلة وبطاقات المنهج وتحسب نقاطك فوراً.
                </p>
              </div>

              <div className="w-full sm:w-72">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  نطاق محتوى الألعاب
                </label>
                <select
                  value={arcadeScope}
                  onChange={(e) => setArcadeScope(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] px-3.5 py-2 text-sm font-semibold text-[#102D4B] focus:border-[#3287B8] focus:outline-none"
                >
                  <option value="all">
                    كل دروس {activeGrade?.name ?? 'المنهج المتاح'}
                  </option>
                  {gradeUnits.map((u) => (
                    <option key={`unit:${u.id}`} value={`unit:${u.id}`}>
                      وحدة: {u.title}
                    </option>
                  ))}
                  {gradeLessons.map((l) => (
                    <option key={`lesson:${l.id}`} value={`lesson:${l.id}`}>
                      درس: {l.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ARCADE_TEMPLATES.map((game) => {
                const iconMap: Record<ArcadeGameId, React.ComponentType<{ className?: string }>> = {
                  spin_wheel: CircleDot,
                  memory_match: Layers,
                  gameshow_quiz: Tv,
                  open_box: Box,
                  balloon_pop: Gamepad2,
                };
                const GameIcon = iconMap[game.id];

                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => launchArcadeGame(game.id)}
                    className="group flex flex-col justify-between rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-5 text-right hover:border-[#3287B8] hover:bg-white transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${game.accentBg} ${game.accentText}`}>
                          <GameIcon className="h-5 w-5" />
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#3287B8] group-hover:translate-x-[-2px] transition-transform">
                          العب الآن
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <h3 className="mt-3.5 font-display text-base font-extrabold text-[#102D4B]">
                        {game.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {game.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-3xl border border-[#E3DFD3] bg-white p-6 sm:p-7 space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102D4B]">1. اختر نمط اللعب</h2>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'timed_challenge' as GameModeId,
                      title: 'تحدي الزمن',
                      desc: 'مؤقت لكل سؤال لزيادة الحماس وسرعة البديهة',
                      icon: Clock,
                    },
                    {
                      id: 'practice' as GameModeId,
                      title: 'تدريب مريح',
                      desc: 'بدون مؤقت للتفكير بهدوء وقراءة الشرح',
                      icon: Target,
                    },
                    {
                      id: 'mistakes_review' as GameModeId,
                      title: 'مراجعة الأخطاء',
                      desc: `تدريب خاص على الأسئلة الصعبة (${analytics.unresolvedMistakesCount})`,
                      icon: RotateCcw,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = challengeMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setChallengeMode(item.id)}
                        className={`rounded-2xl border p-4 text-right transition-all ${
                          active
                            ? 'border-[#3287B8] bg-[#83D0D8]/15 ring-2 ring-[#3287B8]/25'
                            : 'border-[#E3DFD3] bg-[#F6F5F0] hover:border-[#3287B8]'
                        }`}
                      >
                        <Icon className={`h-5 w-5 ${active ? 'text-[#3287B8]' : 'text-slate-600'}`} />
                        <p className="mt-2 font-display text-sm font-bold text-[#102D4B]">{item.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    نطاق الأسئلة
                  </label>
                  <select
                    value={effectiveChallengeUnitId}
                    onChange={(e) => setChallengeUnitId(e.target.value)}
                    disabled={challengeMode === 'mistakes_review'}
                    className="min-h-[44px] w-full rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-base sm:text-sm font-medium text-slate-800 disabled:opacity-50"
                  >
                    <option value="all">جميع الوحدات المتاحة</option>
                    {gradeUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    مستوى الصعوبة
                  </label>
                  <select
                    value={challengeDiff}
                    onChange={(e) => setChallengeDiff(e.target.value as 'all' | DifficultyLevel)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E3DFD3] bg-white px-3.5 py-2 text-base sm:text-sm font-medium text-slate-800"
                  >
                    <option value="all">كل المستويات</option>
                    <option value="easy">سهل</option>
                    <option value="medium">متوسط</option>
                    <option value="hard">متقدم</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    عدد الأسئلة: <span className="tabular-nums text-[#3287B8]">{challengeCount}</span>
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={20}
                    value={challengeCount}
                    onChange={(e) => setChallengeCount(Number(e.target.value))}
                    className="w-full accent-[#3287B8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    زمن السؤال:{' '}
                    <span className="tabular-nums text-[#3287B8]">
                      {challengeMode === 'timed_challenge' ? `${challengeTime} ثانية` : 'مفتوح بدون وقت'}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={60}
                    step={5}
                    disabled={challengeMode !== 'timed_challenge'}
                    value={challengeTime}
                    onChange={(e) => setChallengeTime(Number(e.target.value))}
                    className="w-full accent-[#3287B8] disabled:opacity-40"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={launchConfiguredChallenge}
                className="min-h-[52px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3287B8] px-8 py-3 font-display text-base font-bold text-white hover:bg-[#276E98] transition-colors"
              >
                <Gamepad2 className="h-5 w-5" />
                ابدأ التحدي الآن
              </button>
            </div>

            <aside className="lg:col-span-4 rounded-3xl border border-[#E3DFD3] bg-white p-6 flex flex-col justify-between space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102D4B]">بنك الأخطاء للمراجعة</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  كل سؤال تخطئ فيه يُحفظ هنا لتتدرّب عليه لاحقاً، وبمجرد حله بشكل صحيح يختفي من قائمة الأخطاء وتكسب شارة المثابر.
                </p>
                <div className="mt-4 rounded-2xl border border-[#ECEAE2] bg-[#F6F5F0] p-4">
                  <p className="text-xs text-slate-500">أسئلة بانتظار المراجعة</p>
                  <p className="mt-1 font-display text-3xl font-extrabold text-amber-600 tabular-nums">
                    {analytics.unresolvedMistakesCount}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={analytics.unresolvedMistakesCount === 0}
                onClick={launchMistakesReview}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                تحدّى أخطائي الآن
              </button>
            </aside>
          </div>
        </section>
      )}

      {/* REPORTS & PROGRESS TAB */}
      {activeTab === 'reports' && (
        <section className="space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#3287B8]">التقارير والأداء المحفوظ محلياً</p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
              نتائجي وتقدمي
            </h1>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <p className="text-xs text-slate-500">الدروس المكتملة</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                {analytics.completedLessonsCount} / {analytics.totalLessonsCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <p className="text-xs text-slate-500">عدد الاختبارات</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                {analytics.totalQuizzesCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <p className="text-xs text-slate-500">نسبة الإجابات الصحيحة</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#3287B8] tabular-nums">
                {analytics.overallAccuracyPercent}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#E3DFD3] bg-white p-5">
              <p className="text-xs text-slate-500">مجموع النقاط</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-amber-600 tabular-nums">
                {state.profile.totalPoints}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Performance Trend Chart */}
            <div className="lg:col-span-6 rounded-3xl border border-[#E3DFD3] bg-white p-6">
              <h2 className="font-display text-lg font-bold text-[#102D4B]">
                تطور الأداء عبر المحاولات الأخيرة
              </h2>
              {analytics.recentTrend.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">
                  لم تخض أي اختبار بعد. ابدأ أول اختبار ليظهر منحنى تقدمك هنا.
                </p>
              ) : (
                <div className="mt-6 overflow-x-auto pb-1">
                  <div className="min-w-[260px] flex items-end gap-2 sm:gap-3 h-44 border-b border-slate-200 pb-2">
                    {analytics.recentTrend.map((point, idx) => (
                      <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                        <span className="text-[11px] sm:text-xs font-bold text-slate-700 tabular-nums">
                          {point.accuracyPercent}%
                        </span>
                        <div
                          className="w-full max-w-[40px] rounded-t-xl bg-[#3287B8] transition-all"
                          style={{ height: `${Math.max(8, point.accuracyPercent)}%` }}
                        />
                        <span className="text-[10px] sm:text-[11px] text-slate-500 truncate max-w-full">
                          {point.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Lesson Mastery Breakdown */}
            <div className="lg:col-span-6 rounded-3xl border border-[#E3DFD3] bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#102D4B]">مستوى إتقان الدروس</h2>
              {state.lessons.length === 0 ? (
                <p className="text-sm text-slate-500">لا توجد دروس مسجلة حالياً.</p>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto pl-1">
                  {state.lessons.map((lesson) => {
                    const prog = progressByLesson.get(lesson.id);
                    const mastery = prog?.masteryLevel ?? 0;
                    return (
                      <div key={lesson.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-slate-800 truncate">{lesson.title}</span>
                          <span className="font-bold text-[#3287B8] tabular-nums shrink-0 mr-2">
                            {mastery}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#ECEAE2]">
                          <div
                            className="h-full rounded-full bg-[#3287B8]"
                            style={{ width: `${mastery}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Unresolved Mistakes Bank */}
          <div className="rounded-3xl border border-[#E3DFD3] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102D4B]">
                  الأسئلة التي تحتاج إلى مراجعة
                </h2>
                <p className="text-xs text-slate-500">
                  يتم إزالتها تلقائياً بمجرد إجابتك عليها بشكل صحيح في جولة المراجعة.
                </p>
              </div>
              {analytics.unresolvedMistakesCount > 0 && (
                <button
                  type="button"
                  onClick={launchMistakesReview}
                  className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  ابدأ مراجعة الأخطاء ({analytics.unresolvedMistakesCount})
                </button>
              )}
            </div>

            {analytics.unresolvedMistakesCount === 0 ? (
              <p className="rounded-2xl bg-[#F6F5F0] p-5 text-sm text-slate-600">
                ممتاز! لا توجد أسئلة خاطئة معلّقة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {state.mistakes
                  .filter((m) => !m.resolved)
                  .map((m) => {
                    const q = state.questions.find((item) => item.id === m.questionId);
                    if (!q) return null;
                    const spec = getQuestionTypeSpec(q.type);
                    return (
                      <div key={m.questionId} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">{q.prompt}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {spec?.labelAr} · عدد الأخطاء: <span className="tabular-nums">{m.wrongCount}</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ACHIEVEMENTS TAB */}
      {activeTab === 'achievements' && (
        <section className="space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#3287B8]">حوافز ومكافآت التعلم</p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
              سجل الإنجازات والشارات
            </h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ACHIEVEMENT_CATALOG.map((badge) => {
              const unlocked = state.achievements.find((a) => a.achievementId === badge.id);
              const Icon = BADGE_ICON_MAP[badge.iconName] ?? Award;

              return (
                <div
                  key={badge.id}
                  className={`rounded-3xl border p-6 transition-colors ${
                    unlocked
                      ? 'border-amber-300 bg-white'
                      : 'border-[#E3DFD3] bg-[#F6F5F0] opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                        unlocked
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        unlocked ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {unlocked ? 'مفتوحة' : 'قيد السعي'}
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-lg font-bold text-[#102D4B]">
                    {badge.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{badge.description}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Quiz Runner Overlay */}
      {quizSession && (
        <QuizRunnerModal
          open={quizSession.open}
          title={quizSession.title}
          mode={quizSession.mode}
          questions={quizSession.questions}
          timePerQuestionSeconds={quizSession.timePerQuestionSeconds}
          soundEnabled={state.settings.soundEnabled}
          soundPack={state.settings.soundPack}
          onToggleSound={onToggleSound}
          lessonId={quizSession.lessonId}
          unitId={quizSession.unitId}
          subjectId={quizSession.subjectId}
          onComplete={onCompleteQuiz}
          onClose={() => setQuizSession(null)}
        />
      )}

      {/* Wordwall-style Arcade Games Overlay */}
      {arcadeSession && (
        <WordwallGamesModal
          open={arcadeSession.open}
          gameId={arcadeSession.gameId}
          scopeTitle={arcadeSession.scopeTitle}
          questions={arcadeSession.questions}
          lessons={arcadeSession.lessons}
          lessonId={arcadeSession.lessonId}
          unitId={arcadeSession.unitId}
          subjectId={arcadeSession.subjectId}
          soundEnabled={state.settings.soundEnabled}
          soundPack={state.settings.soundPack}
          onToggleSound={onToggleSound}
          onComplete={onCompleteQuiz}
          onClose={() => setArcadeSession(null)}
        />
      )}

      {/* First Sign-In Guided Tour Overlay */}
      <StudentGuidedTour
        open={tourOpen && !quizSession?.open && !arcadeSession?.open}
        studentName={state.profile.name}
        soundEnabled={state.settings.soundEnabled}
        soundPack={state.settings.soundPack}
        onEnsureHomeTab={handleEnsureHomeTab}
        onFinish={handleFinishTour}
      />
    </div>
  );
};
