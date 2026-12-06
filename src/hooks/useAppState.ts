/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  calculateLessonMastery,
  processCompletedQuizSession,
} from '../core/engine';
import { resolvePublicAsset } from '../core/media';
import {
  createEntityId,
  DEFAULT_APP_SETTINGS,
  DEFAULT_STUDENT_PROFILE,
  FullAppState,
  storage,
} from '../core/storage';
import type {
  AppSettings,
  BackupBundle,
  CurriculumSnapshot,
  GameModeId,
  Grade,
  Lesson,
  LessonProgress,
  Question,
  QuestionAttemptDetail,
  StudentProfile,
  Subject,
  Unit,
  UnlockedAchievement,
} from '../core/types';
import { INITIAL_CURRICULUM } from '../data/initialCurriculum';

const EMPTY_STATE: FullAppState = {
  subjects: [],
  grades: [],
  units: [],
  lessons: [],
  questions: [],
  lessonProgress: [],
  attempts: [],
  mistakes: [],
  achievements: [],
  profile: DEFAULT_STUDENT_PROFILE,
  profiles: [DEFAULT_STUDENT_PROFILE],
  settings: DEFAULT_APP_SETTINGS,
};

export function useAppState() {
  const [state, setState] = useState<FullAppState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoSyncedCurriculum, setAutoSyncedCurriculum] = useState(false);

  const dismissAutoSyncedNotice = useCallback(() => {
    setAutoSyncedCurriculum(false);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const loaded = await storage.loadAll();
      setState(loaded);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء تحميل البيانات المحلية.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        let syncedFromHost = false;
        let hadCurriculumBefore = false;
        try {
          const beforeLoad = await storage.exportCurriculum();
          hadCurriculumBefore = beforeLoad.subjects.length > 0;
        } catch {
          hadCurriculumBefore = false;
        }

        try {
          const seedRes = await fetch(resolvePublicAsset('/ruqi-seed.json'), {
            cache: 'no-store',
          });
          if (seedRes.ok) {
            const rawText = await seedRes.text();
            const parsed = JSON.parse(rawText);
            if (storage.validatePreseedBundle(parsed)) {
              syncedFromHost = await storage.syncFromPreseedIfNewer(parsed);
            }
          }
        } catch {
          // Optional ruqi-seed.json not present or invalid; fall back silently to demo seed
        }
        await storage.replaceLegacyDemoIfUntouched(INITIAL_CURRICULUM);
        await storage.seedIfEmpty(INITIAL_CURRICULUM);
        const loaded = await storage.loadAll();
        if (active) {
          setState(loaded);
          if (syncedFromHost && hadCurriculumBefore) {
            setAutoSyncedCurriculum(true);
          }
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'تعذر تهيئة قاعدة البيانات المحلية.');
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Curriculum mutations
  const saveSubject = useCallback(async (input: Omit<Subject, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => {
    const now = Date.now();
    const existing = input.id ? state.subjects.find((s) => s.id === input.id) : undefined;
    const record: Subject = {
      id: existing?.id ?? createEntityId('subj'),
      name: input.name.trim(),
      description: input.description.trim(),
      accentColor: input.accentColor,
      iconName: input.iconName,
      order: input.order ?? existing?.order ?? state.subjects.length,
      isDemo: input.isDemo ?? existing?.isDemo,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await storage.saveSubject(record);
    await refresh();
    return record;
  }, [refresh, state.subjects]);

  const deleteSubject = useCallback(async (subjectId: string) => {
    await storage.deleteSubjectCascade(subjectId);
    await refresh();
  }, [refresh]);

  const saveGrade = useCallback(async (input: Omit<Grade, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => {
    const now = Date.now();
    const existing = input.id ? state.grades.find((g) => g.id === input.id) : undefined;
    const siblings = state.grades.filter((g) => g.subjectId === input.subjectId);
    const record: Grade = {
      id: existing?.id ?? createEntityId('grade'),
      subjectId: input.subjectId,
      name: input.name.trim(),
      description: input.description.trim(),
      order: input.order ?? existing?.order ?? siblings.length,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await storage.saveGrade(record);
    await refresh();
    return record;
  }, [refresh, state.grades]);

  const deleteGrade = useCallback(async (gradeId: string) => {
    await storage.deleteGradeCascade(gradeId);
    await refresh();
  }, [refresh]);

  const saveUnit = useCallback(async (input: Omit<Unit, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => {
    const now = Date.now();
    const existing = input.id ? state.units.find((u) => u.id === input.id) : undefined;
    const siblings = state.units.filter((u) => u.gradeId === input.gradeId);
    const record: Unit = {
      id: existing?.id ?? createEntityId('unit'),
      gradeId: input.gradeId,
      title: input.title.trim(),
      description: input.description.trim(),
      order: input.order ?? existing?.order ?? siblings.length,
      isDemo: input.isDemo ?? existing?.isDemo,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await storage.saveUnit(record);
    await refresh();
    return record;
  }, [refresh, state.units]);

  const reorderUnit = useCallback(async (unitId: string, direction: 'up' | 'down') => {
    const target = state.units.find((u) => u.id === unitId);
    if (!target) return;
    const siblings = state.units
      .filter((u) => u.gradeId === target.gradeId)
      .sort((a, b) => a.order - b.order);
    const idx = siblings.findIndex((u) => u.id === unitId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    const updated = reordered.map((u, i) => ({ ...u, order: i, updatedAt: Date.now() }));
    await storage.saveUnitsOrder(updated);
    await refresh();
  }, [refresh, state.units]);

  const duplicateUnit = useCallback(async (unitId: string) => {
    const cloned = await storage.duplicateUnit(unitId);
    await refresh();
    return cloned;
  }, [refresh]);

  const deleteUnit = useCallback(async (unitId: string) => {
    await storage.deleteUnitCascade(unitId);
    await refresh();
  }, [refresh]);

  const saveLesson = useCallback(async (input: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => {
    const now = Date.now();
    const existing = input.id ? state.lessons.find((l) => l.id === input.id) : undefined;
    const siblings = state.lessons.filter((l) => l.unitId === input.unitId);
    const record: Lesson = {
      id: existing?.id ?? createEntityId('lesson'),
      unitId: input.unitId,
      title: input.title.trim(),
      summary: input.summary.trim(),
      estimatedMinutes: Math.max(1, input.estimatedMinutes || 5),
      learningCards: input.learningCards,
      customArcade: input.customArcade !== undefined ? input.customArcade : existing?.customArcade,
      order: input.order ?? existing?.order ?? siblings.length,
      isDemo: input.isDemo ?? existing?.isDemo,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await storage.saveLesson(record);
    await refresh();
    return record;
  }, [refresh, state.lessons]);

  const reorderLesson = useCallback(async (lessonId: string, direction: 'up' | 'down') => {
    const target = state.lessons.find((l) => l.id === lessonId);
    if (!target) return;
    const siblings = state.lessons
      .filter((l) => l.unitId === target.unitId)
      .sort((a, b) => a.order - b.order);
    const idx = siblings.findIndex((l) => l.id === lessonId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    const updated = reordered.map((l, i) => ({ ...l, order: i, updatedAt: Date.now() }));
    await storage.saveLessonsOrder(updated);
    await refresh();
  }, [refresh, state.lessons]);

  const duplicateLesson = useCallback(async (lessonId: string) => {
    const cloned = await storage.duplicateLesson(lessonId);
    await refresh();
    return cloned;
  }, [refresh]);

  const deleteLesson = useCallback(async (lessonId: string) => {
    await storage.deleteLessonCascade(lessonId);
    await refresh();
  }, [refresh]);

  const saveQuestion = useCallback(async (input: Omit<Question, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => {
    const now = Date.now();
    const existing = input.id ? state.questions.find((q) => q.id === input.id) : undefined;
    const siblings = state.questions.filter((q) => q.lessonId === input.lessonId);
    const record: Question = {
      ...input,
      id: existing?.id ?? createEntityId('q'),
      prompt: input.prompt.trim(),
      explanation: input.explanation.trim(),
      order: input.order ?? existing?.order ?? siblings.length,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await storage.saveQuestion(record);
    await refresh();
    return record;
  }, [refresh, state.questions]);

  const deleteQuestion = useCallback(async (questionId: string) => {
    await storage.deleteQuestion(questionId);
    await refresh();
  }, [refresh]);

  // Student interactions
  const updateProfileSelection = useCallback(async (patch: Partial<StudentProfile>) => {
    await storage.saveProfilePatch(state.profile.id, patch);
    await refresh();
  }, [refresh, state.profile.id]);

  const createAndSelectProfile = useCallback(async (input: {
    name: string;
    avatarId?: string;
    activeSubjectId?: string;
    activeGradeId?: string;
  }) => {
    const created = await storage.createStudentProfile(input);
    await refresh();
    return created;
  }, [refresh]);

  const selectProfile = useCallback(async (profileId: string) => {
    await storage.switchActiveProfile(profileId);
    await refresh();
  }, [refresh]);

  const deleteProfile = useCallback(async (profileId: string) => {
    await storage.deleteStudentProfile(profileId);
    await refresh();
  }, [refresh]);

  const markLessonLearned = useCallback(async (lessonId: string) => {
    const now = Date.now();
    const profileId = state.profile.id;
    const existing = state.lessonProgress.find((p) => p.lessonId === lessonId);
    const lessonAttempts = state.attempts
      .filter((a) => a.lessonId === lessonId)
      .map((a) => a.accuracyPercent);

    const updatedProgress: LessonProgress = {
      lessonId,
      learningCompleted: true,
      attemptsCount: existing?.attemptsCount ?? 0,
      bestScorePercent: existing?.bestScorePercent ?? 0,
      lastScorePercent: existing?.lastScorePercent ?? 0,
      masteryLevel: calculateLessonMastery(true, lessonAttempts),
      lastStudiedAt: now,
    };
    await storage.saveLessonProgress(updatedProgress, profileId);

    // Reward 5 points for first-time lesson completion
    if (!existing?.learningCompleted) {
      await storage.saveProfile({
        ...state.profile,
        totalPoints: state.profile.totalPoints + 5,
      });
      const hasFirstLesson = state.achievements.some((a) => a.achievementId === 'first_lesson');
      if (!hasFirstLesson) {
        await storage.saveAchievements([{ achievementId: 'first_lesson', unlockedAt: now }], profileId);
      }
    }
    await refresh();
  }, [refresh, state.achievements, state.attempts, state.lessonProgress, state.profile]);

  const completeQuizSession = useCallback(async (params: {
    mode: GameModeId;
    lessonId?: string;
    unitId?: string;
    subjectId?: string;
    details: QuestionAttemptDetail[];
  }): Promise<{ newlyUnlocked: UnlockedAchievement[]; accuracyPercent: number; earnedPoints: number }> => {
    const profileId = state.profile.id;
    const questionsById = new Map(state.questions.map((q) => [q.id, q]));
    const outcome = processCompletedQuizSession({
      ...params,
      questionsById,
      profile: state.profile,
      existingProgress: state.lessonProgress,
      existingMistakes: state.mistakes,
      existingAttempts: state.attempts,
      existingAchievements: state.achievements,
    });

    await storage.saveQuizAttempt(outcome.attempt, profileId);
    await storage.saveProfile(outcome.updatedProfile);
    if (outcome.updatedLessonProgress) {
      await storage.saveLessonProgress(outcome.updatedLessonProgress, profileId);
    }
    if (outcome.updatedMistakes.length > 0) {
      await storage.saveMistakes(outcome.updatedMistakes, profileId);
    }
    if (outcome.newlyUnlockedAchievements.length > 0) {
      await storage.saveAchievements(outcome.newlyUnlockedAchievements, profileId);
    }
    await refresh();

    return {
      newlyUnlocked: outcome.newlyUnlockedAchievements,
      accuracyPercent: outcome.attempt.accuracyPercent,
      earnedPoints: outcome.attempt.earnedPoints,
    };
  }, [refresh, state.achievements, state.attempts, state.lessonProgress, state.mistakes, state.profile, state.questions]);

  const saveSettings = useCallback(async (patch: Partial<AppSettings>) => {
    await storage.saveSettingsPatch(patch);
    await refresh();
  }, [refresh]);

  // Import / Export / Reset
  const exportCurriculumJson = useCallback(() => storage.exportCurriculum(), []);
  const importCurriculumJson = useCallback(async (snapshot: CurriculumSnapshot, mode: 'replace' | 'merge') => {
    await storage.importCurriculum(snapshot, mode);
    await refresh();
  }, [refresh]);

  const exportFullBackupJson = useCallback(() => storage.exportFullBackup(), []);
  const importFullBackupJson = useCallback(async (bundle: BackupBundle) => {
    await storage.importFullBackup(bundle);
    await refresh();
  }, [refresh]);
  const exportPreseedJson = useCallback(
    (targetUserId?: string) => storage.exportPreseedBundle({ targetUserId }),
    []
  );

  const importStudentCurriculum = useCallback(
    async (
      raw: unknown
    ): Promise<{ subjectsCount: number; lessonsCount: number; questionsCount: number }> => {
      const snapshot = storage.extractStudentCurriculumSnapshot(raw);
      await storage.importCurriculum(snapshot, 'merge');

      const currentSubject = state.subjects.find((s) => s.id === state.profile.activeSubjectId);
      const preferredSubject =
        snapshot.subjects.find((s) => !s.isDemo) ?? snapshot.subjects[0];

      if (preferredSubject && (!currentSubject || currentSubject.isDemo)) {
        const firstGrade = snapshot.grades.find((g) => g.subjectId === preferredSubject.id);
        await storage.saveProfilePatch(state.profile.id, {
          activeSubjectId: preferredSubject.id,
          activeGradeId: firstGrade?.id,
        });
      }

      await refresh();
      return {
        subjectsCount: snapshot.subjects.length,
        lessonsCount: snapshot.lessons.length,
        questionsCount: snapshot.questions.length,
      };
    },
    [refresh, state.profile.activeSubjectId, state.profile.id, state.subjects]
  );

  const resetToDemoCurriculum = useCallback(async () => {
    await storage.importCurriculum(INITIAL_CURRICULUM, 'replace');
    await storage.saveProfile({
      ...state.profile,
      activeSubjectId: INITIAL_CURRICULUM.subjects[0]?.id,
      activeGradeId: INITIAL_CURRICULUM.grades[0]?.id,
    });
    await refresh();
  }, [refresh, state.profile]);

  const resetProgressOnly = useCallback(async () => {
    await storage.resetStudentProgressOnly(state.profile.id);
    await refresh();
  }, [refresh, state.profile.id]);

  return {
    state,
    loading,
    error,
    autoSyncedCurriculum,
    dismissAutoSyncedNotice,
    refresh,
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
  };
}
