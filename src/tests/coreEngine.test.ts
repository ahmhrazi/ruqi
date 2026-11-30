/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildStudentAnalytics,
  gradeQuestion,
  processCompletedQuizSession,
  selectQuestionsForSession,
} from '../core/engine';
import {
  getAllQuestionTypeSpecs,
  getQuestionTypeSpec,
  registerQuestionType,
} from '../core/questionRegistry';
import { DEFAULT_STUDENT_PROFILE, storage } from '../core/storage';
import type { Grade, Lesson, Question, Subject, Unit } from '../core/types';
import { INITIAL_DEMO_CURRICULUM } from '../data/initialCurriculum';

describe('Phase 1 & 2: Core Engine, Storage & Curriculum Independence', () => {
  beforeEach(async () => {
    // Reset DB with initial empty or clean snapshot before each test
    await storage.importCurriculum(
      {
        schemaVersion: 1,
        exportedAt: Date.now(),
        subjects: [],
        grades: [],
        units: [],
        lessons: [],
        questions: [],
      },
      'replace'
    );
    await storage.resetStudentProgressOnly();
  });

  it('seeds initial demo curriculum only when database is empty and remains agnostic', async () => {
    const seededFirst = await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    expect(seededFirst).toBe(true);

    const state = await storage.loadAll();
    expect(state.subjects).toHaveLength(1);
    expect(state.subjects[0].name).toBe('التاريخ');
    expect(state.subjects[0].isDemo).toBe(true);
    expect(state.questions.length).toBeGreaterThanOrEqual(6);

    // Calling seedIfEmpty again must NOT overwrite user changes
    const seededSecond = await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    expect(seededSecond).toBe(false);
  });

  it('proves adding a new Subject -> Grade -> Unit -> Lesson -> Questions requires zero core code changes', async () => {
    const now = Date.now();
    const scienceSubject: Subject = {
      id: 'subj_science',
      name: 'العلوم',
      description: 'مادة العلوم الطبيعية',
      accentColor: '#0284C7',
      iconName: 'Atom',
      order: 1,
      createdAt: now,
      updatedAt: now,
    };
    const grade6: Grade = {
      id: 'grade_6_sci',
      subjectId: scienceSubject.id,
      name: 'الصف السادس',
      description: 'المستوى السادس',
      order: 0,
      createdAt: now,
      updatedAt: now,
    };
    const unit1: Unit = {
      id: 'unit_plants',
      gradeId: grade6.id,
      title: 'النباتات والبيئة',
      description: 'وحدة مضافة ديناميكياً',
      order: 0,
      createdAt: now,
      updatedAt: now,
    };
    const lesson1: Lesson = {
      id: 'lesson_photosynthesis',
      unitId: unit1.id,
      title: 'البناء الضوئي',
      summary: 'كيف يصنع النبات غذاءه؟',
      order: 0,
      estimatedMinutes: 5,
      learningCards: [
        {
          id: 'c1',
          title: 'الكلوروفيل',
          body: 'تمتص الأوراق ضوء الشمس لصنع الغذاء.',
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    const q1: Question<'multiple_choice'> = {
      id: 'q_sci_1',
      lessonId: lesson1.id,
      type: 'multiple_choice',
      prompt: 'ما الغاز الذي يمتصه النبات في البناء الضوئي؟',
      explanation: 'يمتص النبات ثاني أكسيد الكربون ويطلق الأكسجين.',
      difficulty: 'easy',
      points: 10,
      order: 0,
      payload: {
        options: [
          { id: 'a', text: 'ثاني أكسيد الكربون' },
          { id: 'b', text: 'النيتروجين' },
        ],
        correctOptionId: 'a',
      },
      createdAt: now,
      updatedAt: now,
    };

    await storage.saveSubject(scienceSubject);
    await storage.saveGrade(grade6);
    await storage.saveUnit(unit1);
    await storage.saveLesson(lesson1);
    await storage.saveQuestion(q1);

    const loaded = await storage.loadAll();
    expect(loaded.subjects.some((s) => s.id === 'subj_science')).toBe(true);
    expect(loaded.lessons.some((l) => l.id === 'lesson_photosynthesis')).toBe(true);

    const sessionQs = selectQuestionsForSession(loaded.questions, loaded.lessons, loaded.mistakes, {
      mode: 'lesson_quiz',
      lessonId: lesson1.id,
      questionCount: 5,
      timePerQuestionSeconds: 0,
      difficultyFilter: 'all',
    });
    expect(sessionQs).toHaveLength(1);
    expect(sessionQs[0].id).toBe('q_sci_1');

    const gradeRes = gradeQuestion(sessionQs[0], {
      type: 'multiple_choice',
      selectedOptionId: 'a',
    });
    expect(gradeRes.isCorrect).toBe(true);
    expect(gradeRes.earnedPoints).toBe(10);
  });

  it('grades all 6 core question types accurately including Arabic normalization', () => {
    const specs = getAllQuestionTypeSpecs();
    expect(specs.length).toBeGreaterThanOrEqual(6);

    const now = Date.now();

    const tfQ: Question<'true_false'> = {
      id: 'q_tf',
      lessonId: 'l1',
      type: 'true_false',
      prompt: 'صح أم خطأ',
      explanation: 'شرح',
      difficulty: 'easy',
      points: 10,
      order: 0,
      payload: { correctAnswer: false },
      createdAt: now,
      updatedAt: now,
    };
    expect(gradeQuestion(tfQ, { type: 'true_false', selectedValue: false }).isCorrect).toBe(true);
    expect(gradeQuestion(tfQ, { type: 'true_false', selectedValue: true }).isCorrect).toBe(false);

    const orderQ: Question<'order_events'> = {
      id: 'q_ord',
      lessonId: 'l1',
      type: 'order_events',
      prompt: 'رتب',
      explanation: 'شرح',
      difficulty: 'medium',
      points: 15,
      order: 1,
      payload: {
        items: [
          { id: '1', text: 'أولاً' },
          { id: '2', text: 'ثانياً' },
          { id: '3', text: 'ثالثاً' },
        ],
      },
      createdAt: now,
      updatedAt: now,
    };
    expect(gradeQuestion(orderQ, { type: 'order_events', orderedIds: ['1', '2', '3'] }).isCorrect).toBe(true);
    expect(gradeQuestion(orderQ, { type: 'order_events', orderedIds: ['2', '1', '3'] }).isCorrect).toBe(false);

    const matchQ: Question<'matching'> = {
      id: 'q_mat',
      lessonId: 'l1',
      type: 'matching',
      prompt: 'صل',
      explanation: 'شرح',
      difficulty: 'medium',
      points: 15,
      order: 2,
      payload: {
        pairs: [
          { id: 'p1', left: 'أ', right: '1' },
          { id: 'p2', left: 'ب', right: '2' },
        ],
      },
      createdAt: now,
      updatedAt: now,
    };
    expect(
      gradeQuestion(matchQ, { type: 'matching', matches: { p1: 'p1', p2: 'p2' } }).isCorrect
    ).toBe(true);

    const fillQ: Question<'fill_blank'> = {
      id: 'q_fill',
      lessonId: 'l1',
      type: 'fill_blank',
      prompt: 'أكمل ______',
      explanation: 'شرح',
      difficulty: 'easy',
      points: 10,
      order: 3,
      payload: { acceptedAnswers: ['الأولية'], caseSensitive: false },
      createdAt: now,
      updatedAt: now,
    };
    // Normalization ignores hamza / tashkeel differences
    expect(gradeQuestion(fillQ, { type: 'fill_blank', text: 'الاولية' }).isCorrect).toBe(true);

    const imgQ: Question<'image_choice'> = {
      id: 'q_img',
      lessonId: 'l1',
      type: 'image_choice',
      prompt: 'اختر الصورة',
      explanation: 'شرح',
      difficulty: 'easy',
      points: 10,
      order: 4,
      payload: {
        options: [
          { id: 'i1', label: 'خيار 1', imageUrl: '/a.jpg' },
          { id: 'i2', label: 'خيار 2', imageUrl: '/b.jpg' },
        ],
        correctOptionId: 'i2',
      },
      createdAt: now,
      updatedAt: now,
    };
    expect(gradeQuestion(imgQ, { type: 'image_choice', selectedOptionId: 'i2' }).isCorrect).toBe(true);
  });

  it('supports registering a new 7th question type dynamically without modifying core files', () => {
    registerQuestionType<{ targetNumber: number }>({
      id: 'numeric_estimate',
      labelAr: 'تقدير رقمي',
      descriptionAr: 'نوع سؤال مضاف خارجياً',
      iconName: 'Hash',
      createDefaultPayload: () => ({ targetNumber: 100 }),
      validatePayload: () => null,
      grade: (q, ans) => {
        const target = (q.payload as { targetNumber: number }).targetNumber;
        const val = Number((ans as { value: unknown }).value);
        const ok = Math.abs(val - target) <= 5;
        return { isCorrect: ok, scoreRatio: ok ? 1 : 0, earnedPoints: ok ? q.points : 0, correctSummary: String(target) };
      },
      formatCorrectAnswer: (q) => String((q.payload as { targetNumber: number }).targetNumber),
    });

    const spec = getQuestionTypeSpec('numeric_estimate');
    expect(spec?.labelAr).toBe('تقدير رقمي');
  });

  it('supports cloning lessons & units, cascade delete, and safe backup import/export', async () => {
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const clonedLesson = await storage.duplicateLesson('lesson_demo_sources');
    expect(clonedLesson).not.toBeNull();
    expect(clonedLesson?.title).toContain('نسخة');

    const clonedUnit = await storage.duplicateUnit('unit_demo_intro');
    expect(clonedUnit).not.toBeNull();

    const backup = await storage.exportFullBackup();
    expect(storage.validateBackupBundle(backup)).toBe(true);
    expect(storage.validateBackupBundle({ bad: true })).toBe(false);

    // Reject malformed backup without destroying existing data
    await expect(storage.importFullBackup({} as never)).rejects.toThrow();

    const afterFailedImport = await storage.loadAll();
    expect(afterFailedImport.units.length).toBe(2);

    // Cascade delete cloned unit
    await storage.deleteUnitCascade(clonedUnit!.id);
    const afterDelete = await storage.loadAll();
    expect(afterDelete.units.length).toBe(1);
  });

  it('tracks points, mastery, mistakes resolution, and achievements accurately', async () => {
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const state = await storage.loadAll();
    const questionsById = new Map(state.questions.map((q) => [q.id, q]));

    // Attempt 1: 1 wrong, 1 right
    const outcome1 = processCompletedQuizSession({
      mode: 'lesson_quiz',
      lessonId: 'lesson_demo_sources',
      subjectId: 'subj_history_demo',
      details: [
        {
          questionId: 'q_demo_mc',
          questionPrompt: 'سؤال 1',
          questionType: 'multiple_choice',
          isCorrect: true,
          earnedPoints: 10,
          timeSpentSeconds: 5,
        },
        {
          questionId: 'q_demo_tf',
          questionPrompt: 'سؤال 2',
          questionType: 'true_false',
          isCorrect: false,
          earnedPoints: 0,
          timeSpentSeconds: 6,
        },
      ],
      questionsById,
      profile: DEFAULT_STUDENT_PROFILE,
      existingProgress: [],
      existingMistakes: [],
      existingAttempts: [],
      existingAchievements: [],
      now: 1764500000000,
    });

    expect(outcome1.updatedProfile.totalPoints).toBe(10);
    expect(outcome1.updatedMistakes.find((m) => m.questionId === 'q_demo_tf')?.resolved).toBe(false);
    expect(outcome1.newlyUnlockedAchievements.some((a) => a.achievementId === 'first_quiz')).toBe(true);

    // Attempt 2: mistakes_review fixes q_demo_tf
    const outcome2 = processCompletedQuizSession({
      mode: 'mistakes_review',
      lessonId: 'lesson_demo_sources',
      details: [
        {
          questionId: 'q_demo_tf',
          questionPrompt: 'سؤال 2',
          questionType: 'true_false',
          isCorrect: true,
          earnedPoints: 10,
          timeSpentSeconds: 4,
        },
      ],
      questionsById,
      profile: outcome1.updatedProfile,
      existingProgress: outcome1.updatedLessonProgress ? [outcome1.updatedLessonProgress] : [],
      existingMistakes: outcome1.updatedMistakes,
      existingAttempts: [outcome1.attempt],
      existingAchievements: outcome1.newlyUnlockedAchievements,
      now: 1764500060000,
    });

    expect(outcome2.updatedMistakes.find((m) => m.questionId === 'q_demo_tf')?.resolved).toBe(true);
    expect(outcome2.newlyUnlockedAchievements.some((a) => a.achievementId === 'mistake_fixer')).toBe(true);

    const analytics = buildStudentAnalytics(
      state.lessons,
      outcome2.updatedLessonProgress ? [outcome2.updatedLessonProgress] : [],
      [outcome2.attempt, outcome1.attempt],
      outcome2.updatedMistakes
    );
    expect(analytics.totalQuizzesCount).toBe(2);
    expect(analytics.unresolvedMistakesCount).toBe(0);
  });

  it('reorders units & lessons and supports JSON curriculum import/export', async () => {
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const now = Date.now();
    await storage.saveUnit({
      id: 'unit_2',
      gradeId: 'grade_5_history',
      title: 'الوحدة الثانية',
      description: 'وحدة مضافة',
      order: 1,
      createdAt: now,
      updatedAt: now,
    });

    const before = await storage.loadAll();
    expect(before.units.map((u) => u.id)).toEqual(['unit_demo_intro', 'unit_2']);

    // Swap order
    const swapped = [
      { ...before.units[1], order: 0 },
      { ...before.units[0], order: 1 },
    ];
    await storage.saveUnitsOrder(swapped);
    const after = await storage.loadAll();
    expect(after.units.map((u) => u.id)).toEqual(['unit_2', 'unit_demo_intro']);

    // Export and re-import curriculum JSON
    const snapshot = await storage.exportCurriculum();
    expect(storage.validateCurriculumSnapshot(snapshot)).toBe(true);
    expect(snapshot.units).toHaveLength(2);
  });

  it('verifies core engine modules contain zero hardcoded history curriculum data', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const coreDir = path.resolve(process.cwd(), 'src/core');
    const coreFiles = fs.readdirSync(coreDir).filter((f) => f.endsWith('.ts'));

    for (const file of coreFiles) {
      const content = fs.readFileSync(path.join(coreDir, file), 'utf8');
      expect(content).not.toContain('التاريخ');
      expect(content).not.toContain('الصف الخامس');
      expect(content).not.toContain('الساعة الشمسية');
    }
  });

  it('supports built-in multi-pack sound library and persists soundPack settings safely', async () => {
    const { SOUND_PACKS, soundEffects } = await import('../core/sound');
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    expect(SOUND_PACKS.length).toBeGreaterThanOrEqual(3);
    for (const pack of SOUND_PACKS) {
      expect(() => soundEffects.playTap(true, pack.id)).not.toThrow();
      expect(() => soundEffects.playCorrect(true, pack.id)).not.toThrow();
      expect(() => soundEffects.playWrong(true, pack.id)).not.toThrow();
      expect(() => soundEffects.playStreak(true, pack.id)).not.toThrow();
      expect(() => soundEffects.playCelebration(true, pack.id)).not.toThrow();
      expect(() => soundEffects.playCorrect(false, pack.id)).not.toThrow();
    }

    await storage.saveSettings({
      ...DEFAULT_APP_SETTINGS,
      soundEnabled: true,
      soundPack: 'arcade_playful',
    });
    const reloaded = await storage.loadAll();
    expect(reloaded.settings.soundPack).toBe('arcade_playful');
  });

  it('isolates student progress across multiple profiles, supports switching/deleting, and persists skipWelcomeGate', async () => {
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    // Clean up any leftover non-default profiles from prior runs if any
    const initial = await storage.loadAll();
    for (const p of initial.profiles) {
      if (p.id !== 'default') {
        await storage.deleteStudentProfile(p.id);
      }
    }
    await storage.switchActiveProfile('default');

    // Record progress on the default profile
    await storage.saveProfile({
      ...DEFAULT_STUDENT_PROFILE,
      totalPoints: 45,
      currentStreakDays: 2,
    });
    await storage.saveLessonProgress(
      {
        lessonId: 'lesson_demo_sources',
        learningCompleted: true,
        attemptsCount: 1,
        bestScorePercent: 100,
        lastScorePercent: 100,
        masteryLevel: 100,
        lastStudiedAt: 1764500000000,
      },
      'default'
    );

    // Create a second student profile
    const sara = await storage.createStudentProfile({
      name: 'سارة',
      avatarId: 'star',
      activeSubjectId: 'subj_history_demo',
      activeGradeId: 'grade_5_history',
    });

    const saraState = await storage.loadAll();
    expect(saraState.profile.id).toBe(sara.id);
    expect(saraState.profile.name).toBe('سارة');
    expect(saraState.profile.totalPoints).toBe(0);
    expect(saraState.lessonProgress).toHaveLength(0);
    expect(saraState.mistakes).toHaveLength(0);
    expect(saraState.achievements).toHaveLength(0);
    expect(saraState.profiles.length).toBeGreaterThanOrEqual(2);

    // Record isolated progress and mistakes for Sara
    await storage.saveProfile({ ...sara, totalPoints: 20 });
    await storage.saveMistakes(
      [
        {
          questionId: 'q_demo_mc',
          lessonId: 'lesson_demo_sources',
          wrongCount: 1,
          resolved: false,
          lastWrongAt: 1764500010000,
        },
      ],
      sara.id
    );
    await storage.saveAchievements(
      [{ achievementId: 'first_quiz', unlockedAt: 1764500010000 }],
      sara.id
    );

    // Persist skipWelcomeGate setting
    await storage.saveSettings({
      ...DEFAULT_APP_SETTINGS,
      activeProfileId: sara.id,
      skipWelcomeGate: true,
    });

    const saraReloaded = await storage.loadAll();
    expect(saraReloaded.profile.totalPoints).toBe(20);
    expect(saraReloaded.mistakes).toHaveLength(1);
    expect(saraReloaded.achievements).toHaveLength(1);
    expect(saraReloaded.settings.skipWelcomeGate).toBe(true);

    // Backup & restore while non-default profile is active preserves her isolated data
    const fullBackup = await storage.exportFullBackup();
    await storage.importFullBackup(fullBackup);
    const afterRestore = await storage.loadAll();
    expect(afterRestore.profile.id).toBe(sara.id);
    expect(afterRestore.mistakes).toHaveLength(1);
    expect(afterRestore.achievements).toHaveLength(1);

    // Switch back to default profile and confirm isolation
    await storage.switchActiveProfile('default');
    const defaultState = await storage.loadAll();
    expect(defaultState.profile.id).toBe('default');
    expect(defaultState.profile.totalPoints).toBe(45);
    expect(defaultState.lessonProgress).toHaveLength(1);
    expect(defaultState.mistakes).toHaveLength(0);

    // Delete Sara's profile and verify fallback
    await storage.switchActiveProfile(sara.id);
    await storage.deleteStudentProfile(sara.id);
    const afterDelete = await storage.loadAll();
    expect(afterDelete.profile.id).toBe('default');
    expect(afterDelete.profiles.some((p) => p.id === sara.id)).toBe(false);
  });

  it('preserves activeProfileId when saveSettingsPatch merges partial settings after profile creation', async () => {
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const omar = await storage.createStudentProfile({
      name: 'عمر',
      avatarId: 'compass',
      activeSubjectId: 'subj_history_demo',
      activeGradeId: 'grade_5_history',
    });

    const updated = await storage.saveSettingsPatch({
      skipWelcomeGate: true,
      soundPack: 'wooden_calm',
    });
    expect(updated.activeProfileId).toBe(omar.id);
    expect(updated.skipWelcomeGate).toBe(true);
    expect(updated.soundPack).toBe('wooden_calm');

    const reloaded = await storage.loadAll();
    expect(reloaded.settings.activeProfileId).toBe(omar.id);
    expect(reloaded.profile.id).toBe(omar.id);
  });

  it('tracks hasCompletedTour per student profile and preserves it on progress reset', async () => {
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const layla = await storage.createStudentProfile({
      name: 'ليلى',
      avatarId: 'star',
      activeSubjectId: 'subj_history_demo',
      activeGradeId: 'grade_5_history',
    });

    expect(layla.hasCompletedTour).toBe(false);

    const updated = await storage.saveProfilePatch(layla.id, { hasCompletedTour: true });
    expect(updated?.hasCompletedTour).toBe(true);

    const reloaded = await storage.loadAll();
    expect(reloaded.profile.hasCompletedTour).toBe(true);

    await storage.switchActiveProfile('default');
    const defAfterSwitch = await storage.loadAll();
    expect(defAfterSwitch.profile.hasCompletedTour).toBe(false);

    await storage.saveProfilePatch('default', { hasCompletedTour: true });
    await storage.resetStudentProgressOnly('default');
    const defAfterReset = await storage.loadAll();
    expect(defAfterReset.profile.hasCompletedTour).toBe(true);

    const readingUpdated = await storage.saveSettingsPatch({
      readingFontScale: 'xlarge',
      readingDimEnabled: true,
    });
    expect(readingUpdated.readingFontScale).toBe('xlarge');
    expect(readingUpdated.readingDimEnabled).toBe(true);
  });
});

