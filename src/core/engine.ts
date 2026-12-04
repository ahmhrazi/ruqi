/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getQuestionTypeSpec } from './questionRegistry';
import type {
  AchievementDefinition,
  DifficultyLevel,
  GameModeId,
  GradeResult,
  Lesson,
  LessonProgress,
  MistakeRecord,
  Question,
  QuestionAttemptDetail,
  QuizAttempt,
  StudentAnswer,
  StudentProfile,
  UnlockedAchievement,
} from './types';

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_lesson',
    title: 'خطوة البداية',
    description: 'أكملت تعلم أول درس بنجاح.',
    iconName: 'BookOpen',
    targetValue: 1,
  },
  {
    id: 'first_quiz',
    title: 'المتحدي الصغير',
    description: 'أنهيت أول اختبار تفاعلي.',
    iconName: 'Target',
    targetValue: 1,
  },
  {
    id: 'perfect_score',
    title: 'درجة كاملة',
    description: 'حققت 100% في أحد الاختبارات.',
    iconName: 'Crown',
    targetValue: 100,
  },
  {
    id: 'points_100',
    title: 'جامع النقاط',
    description: 'وصلت إلى 100 نقطة تعليمية.',
    iconName: 'Sparkles',
    targetValue: 100,
  },
  {
    id: 'points_500',
    title: 'نجم المعرفة',
    description: 'جمعت 500 نقطة من الدروس والتحديات.',
    iconName: 'Award',
    targetValue: 500,
  },
  {
    id: 'mastery_3',
    title: 'متقن متميز',
    description: 'وصلت إلى إتقان 80% أو أكثر في 3 دروس.',
    iconName: 'Medal',
    targetValue: 3,
  },
  {
    id: 'mistake_fixer',
    title: 'المثابر الذكي',
    description: 'تغلبت على أخطائك السابقة وأجبت عليها بشكل صحيح.',
    iconName: 'ShieldCheck',
    targetValue: 1,
  },
];

export interface QuizConfig {
  mode: GameModeId;
  lessonId?: string;
  unitId?: string;
  subjectId?: string;
  questionCount: number;
  timePerQuestionSeconds: number; // 0 = untimed
  difficultyFilter: 'all' | DifficultyLevel;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function selectQuestionsForSession(
  allQuestions: Question[],
  lessons: Lesson[],
  mistakes: MistakeRecord[],
  config: QuizConfig
): Question[] {
  let pool: Question[] = [];

  if (config.mode === 'mistakes_review') {
    const activeMistakeIds = new Set(mistakes.filter((m) => !m.resolved).map((m) => m.questionId));
    pool = allQuestions.filter((q) => activeMistakeIds.has(q.id));
  } else if (config.lessonId) {
    pool = allQuestions.filter((q) => q.lessonId === config.lessonId);
  } else if (config.unitId) {
    const unitLessonIds = new Set(lessons.filter((l) => l.unitId === config.unitId).map((l) => l.id));
    pool = allQuestions.filter((q) => unitLessonIds.has(q.lessonId));
  } else {
    pool = [...allQuestions];
  }

  if (config.difficultyFilter !== 'all') {
    const filtered = pool.filter((q) => q.difficulty === config.difficultyFilter);
    if (filtered.length > 0) {
      pool = filtered;
    }
  }

  const ordered = config.mode === 'lesson_quiz' ? [...pool].sort((a, b) => a.order - b.order) : shuffleArray(pool);
  return ordered.slice(0, Math.max(1, config.questionCount));
}

export function gradeQuestion(question: Question, answer: StudentAnswer): GradeResult {
  const spec = getQuestionTypeSpec(question.type);
  if (!spec) {
    return {
      isCorrect: false,
      scoreRatio: 0,
      earnedPoints: 0,
      correctSummary: 'نوع سؤال غير معروف',
    };
  }
  return spec.grade(question, answer);
}

export function calculateLessonMastery(
  learningCompleted: boolean,
  recentAttemptsAccuracy: number[]
): number {
  const learnScore = learningCompleted ? 25 : 0;
  if (recentAttemptsAccuracy.length === 0) {
    return learnScore;
  }
  const latest = recentAttemptsAccuracy[0] ?? 0;
  const best = Math.max(...recentAttemptsAccuracy);
  const quizWeight = Math.round(latest * 0.45 + best * 0.3);
  return Math.min(100, learnScore + quizWeight);
}

export function getTodayDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function updateStreakDays(profile: StudentProfile, now = new Date()): { currentStreakDays: number; lastActiveDate: string } {
  const today = getTodayDateString(now);
  if (profile.lastActiveDate === today) {
    return {
      currentStreakDays: Math.max(1, profile.currentStreakDays),
      lastActiveDate: today,
    };
  }

  if (!profile.lastActiveDate) {
    return { currentStreakDays: 1, lastActiveDate: today };
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = getTodayDateString(yesterday);

  if (profile.lastActiveDate === yesterdayStr) {
    return {
      currentStreakDays: profile.currentStreakDays + 1,
      lastActiveDate: today,
    };
  }

  return { currentStreakDays: 1, lastActiveDate: today };
}

export interface SessionOutcomeUpdate {
  attempt: QuizAttempt;
  updatedProfile: StudentProfile;
  updatedLessonProgress: LessonProgress | null;
  updatedMistakes: MistakeRecord[];
  newlyUnlockedAchievements: UnlockedAchievement[];
}

export function processCompletedQuizSession(params: {
  mode: GameModeId;
  lessonId?: string;
  unitId?: string;
  subjectId?: string;
  details: QuestionAttemptDetail[];
  questionsById: Map<string, Question>;
  profile: StudentProfile;
  existingProgress: LessonProgress[];
  existingMistakes: MistakeRecord[];
  existingAttempts: QuizAttempt[];
  existingAchievements: UnlockedAchievement[];
  now?: number;
}): SessionOutcomeUpdate {
  const now = params.now ?? Date.now();
  const totalQuestions = params.details.length;
  const correctCount = params.details.filter((d) => d.isCorrect).length;
  const earnedPoints = params.details.reduce((acc, d) => acc + d.earnedPoints, 0);
  const maxPoints = params.details.reduce((acc, d) => {
    const q = params.questionsById.get(d.questionId);
    return acc + (q?.points ?? 10);
  }, 0);
  const durationSeconds = params.details.reduce((acc, d) => acc + d.timeSpentSeconds, 0);
  const accuracyPercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const attempt: QuizAttempt = {
    id: `attempt_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    lessonId: params.lessonId,
    unitId: params.unitId,
    subjectId: params.subjectId,
    mode: params.mode,
    totalQuestions,
    correctCount,
    earnedPoints,
    maxPoints,
    accuracyPercent,
    durationSeconds,
    details: params.details,
    completedAt: now,
  };

  // Update mistakes bank
  const mistakeMap = new Map<string, MistakeRecord>(
    params.existingMistakes.map((m) => [m.questionId, { ...m }])
  );
  let resolvedAtLeastOneMistake = false;

  for (const detail of params.details) {
    const q = params.questionsById.get(detail.questionId);
    const lessonId = q?.lessonId ?? params.lessonId ?? '';
    const existing = mistakeMap.get(detail.questionId);

    if (!detail.isCorrect) {
      if (q) {
        mistakeMap.set(detail.questionId, {
          questionId: detail.questionId,
          lessonId,
          wrongCount: (existing?.wrongCount ?? 0) + 1,
          resolved: false,
          lastWrongAt: now,
        });
      }
    } else if (existing && !existing.resolved) {
      mistakeMap.set(detail.questionId, {
        ...existing,
        resolved: true,
      });
      resolvedAtLeastOneMistake = true;
    }
  }

  const updatedMistakes = Array.from(mistakeMap.values());

  // Update lesson progress if tied to a lesson
  let updatedLessonProgress: LessonProgress | null = null;
  const progressList = [...params.existingProgress];

  if (params.lessonId) {
    const prev = progressList.find((p) => p.lessonId === params.lessonId);
    const priorLessonAttempts = params.existingAttempts
      .filter((a) => a.lessonId === params.lessonId)
      .map((a) => a.accuracyPercent);
    const accuracies = [accuracyPercent, ...priorLessonAttempts];

    const learningCompleted = prev?.learningCompleted ?? false;
    const masteryLevel = calculateLessonMastery(learningCompleted, accuracies);

    updatedLessonProgress = {
      lessonId: params.lessonId,
      learningCompleted,
      attemptsCount: (prev?.attemptsCount ?? 0) + 1,
      bestScorePercent: Math.max(prev?.bestScorePercent ?? 0, accuracyPercent),
      lastScorePercent: accuracyPercent,
      masteryLevel,
      lastStudiedAt: now,
    };

    const idx = progressList.findIndex((p) => p.lessonId === params.lessonId);
    if (idx >= 0) {
      progressList[idx] = updatedLessonProgress;
    } else {
      progressList.push(updatedLessonProgress);
    }
  }

  // Update profile points & streak
  const streak = updateStreakDays(params.profile, new Date(now));
  const updatedProfile: StudentProfile = {
    ...params.profile,
    totalPoints: params.profile.totalPoints + earnedPoints,
    currentStreakDays: streak.currentStreakDays,
    lastActiveDate: streak.lastActiveDate,
  };

  // Evaluate newly unlocked achievements
  const alreadyUnlocked = new Set(params.existingAchievements.map((a) => a.achievementId));
  const candidates: string[] = [];

  if (progressList.some((p) => p.learningCompleted)) candidates.push('first_lesson');
  candidates.push('first_quiz');
  if (accuracyPercent === 100 && totalQuestions > 0) candidates.push('perfect_score');
  if (updatedProfile.totalPoints >= 100) candidates.push('points_100');
  if (updatedProfile.totalPoints >= 500) candidates.push('points_500');
  if (progressList.filter((p) => p.masteryLevel >= 80).length >= 3) candidates.push('mastery_3');
  if (resolvedAtLeastOneMistake || updatedMistakes.some((m) => m.resolved)) {
    candidates.push('mistake_fixer');
  }

  const newlyUnlockedAchievements: UnlockedAchievement[] = candidates
    .filter((id) => !alreadyUnlocked.has(id))
    .map((achievementId) => ({
      achievementId,
      unlockedAt: now,
    }));

  return {
    attempt,
    updatedProfile,
    updatedLessonProgress,
    updatedMistakes,
    newlyUnlockedAchievements,
  };
}

export interface StudentAnalyticsSummary {
  completedLessonsCount: number;
  totalLessonsCount: number;
  totalQuizzesCount: number;
  overallAccuracyPercent: number;
  averageMasteryPercent: number;
  unresolvedMistakesCount: number;
  recentTrend: Array<{ label: string; accuracyPercent: number; points: number }>;
}

export function buildStudentAnalytics(
  lessons: Lesson[],
  lessonProgress: LessonProgress[],
  attempts: QuizAttempt[],
  mistakes: MistakeRecord[]
): StudentAnalyticsSummary {
  const validLessonIds = new Set(lessons.map((l) => l.id));
  const validProgress = lessonProgress.filter((p) => validLessonIds.has(p.lessonId));

  const completedLessonsCount = validProgress.filter((p) => p.learningCompleted || p.masteryLevel >= 60).length;
  const totalLessonsCount = lessons.length;
  const totalQuizzesCount = attempts.length;

  const totalQsAnswered = attempts.reduce((acc, a) => acc + a.totalQuestions, 0);
  const totalQsCorrect = attempts.reduce((acc, a) => acc + a.correctCount, 0);
  const overallAccuracyPercent = totalQsAnswered > 0 ? Math.round((totalQsCorrect / totalQsAnswered) * 100) : 0;

  const totalMastery = validProgress.reduce((acc, p) => acc + p.masteryLevel, 0);
  const averageMasteryPercent = totalLessonsCount > 0 ? Math.round(totalMastery / totalLessonsCount) : 0;

  const unresolvedMistakesCount = mistakes.filter((m) => !m.resolved).length;

  const recentTrend = [...attempts]
    .slice(0, 8)
    .reverse()
    .map((a, index) => ({
      label: `محاولة ${index + 1}`,
      accuracyPercent: a.accuracyPercent,
      points: a.earnedPoints,
    }));

  return {
    completedLessonsCount,
    totalLessonsCount,
    totalQuizzesCount,
    overallAccuracyPercent,
    averageMasteryPercent,
    unresolvedMistakesCount,
    recentTrend,
  };
}
