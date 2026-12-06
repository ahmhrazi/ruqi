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

  it('seeds adopted default curriculum only when database is empty and migrates untouched legacy demo safely', async () => {
    const seededFirst = await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    expect(seededFirst).toBe(true);

    const state = await storage.loadAll();
    expect(state.subjects).toHaveLength(1);
    expect(state.subjects[0].name).toBe('الجغرافيا');
    expect(state.subjects[0].isDemo).toBe(false);
    expect(state.units[0].title).toBe('الجغرافية الإقتصادية في اليمن');
    expect(state.lessons[0].title).toBe('الزراعة والرعي');
    expect(state.lessons[0].isDemo).toBe(false);
    expect(state.lessons[0].learningCards).toHaveLength(5);
    expect(state.questions.length).toBeGreaterThanOrEqual(1);
    expect(state.questions.every((q) => !q.prompt.includes('[سؤال تجريبي]'))).toBe(true);

    // Calling seedIfEmpty again must NOT overwrite user changes
    const seededSecond = await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    expect(seededSecond).toBe(false);

    // Untouched legacy History demo is auto-replaced on startup, while customized curricula are preserved
    const LEGACY_TS = 1764500000000;
    await storage.importCurriculum(
      {
        schemaVersion: 1,
        exportedAt: LEGACY_TS,
        subjects: [
          {
            id: 'subj_history_demo',
            name: 'التاريخ',
            description: 'قديم',
            accentColor: '#3287B8',
            iconName: 'BookOpen',
            order: 0,
            isDemo: true,
            createdAt: LEGACY_TS,
            updatedAt: LEGACY_TS,
          },
        ],
        grades: [
          {
            id: 'grade_5_history',
            subjectId: 'subj_history_demo',
            name: 'الصف الخامس',
            description: '',
            order: 0,
            createdAt: LEGACY_TS,
            updatedAt: LEGACY_TS,
          },
        ],
        units: [
          {
            id: 'unit_demo_intro',
            gradeId: 'grade_5_history',
            title: 'وحدة قديمة',
            description: '',
            order: 0,
            isDemo: true,
            createdAt: LEGACY_TS,
            updatedAt: LEGACY_TS,
          },
        ],
        lessons: [
          {
            id: 'lesson_demo_sources',
            unitId: 'unit_demo_intro',
            title: 'درس قديم',
            summary: '',
            order: 0,
            estimatedMinutes: 5,
            isDemo: true,
            learningCards: [],
            createdAt: LEGACY_TS,
            updatedAt: LEGACY_TS,
          },
        ],
        questions: [],
      },
      'replace'
    );
    const migrated = await storage.replaceLegacyDemoIfUntouched(INITIAL_DEMO_CURRICULUM);
    expect(migrated).toBe(true);
    const afterMigrate = await storage.loadAll();
    expect(afterMigrate.subjects[0].name).toBe('الجغرافيا');

    // Subsequent run must NOT overwrite the adopted (non-legacy) curriculum
    const migratedAgain = await storage.replaceLegacyDemoIfUntouched(INITIAL_DEMO_CURRICULUM);
    expect(migratedAgain).toBe(false);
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
    const extraTfQuestion: Question<'true_false'> = {
      id: 'q_track_tf',
      lessonId: 'lesson_demo_sources',
      type: 'true_false',
      prompt: 'تشتهر اليمن بالزراعة في المدرجات الجبلية.',
      explanation: 'نعم.',
      difficulty: 'easy',
      points: 10,
      order: 1,
      payload: { correctAnswer: true },
      createdAt: 1764500000000,
      updatedAt: 1764500000000,
    };
    const questionsById = new Map([
      ...state.questions.map((q) => [q.id, q] as const),
      [extraTfQuestion.id, extraTfQuestion],
    ]);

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
          questionId: 'q_track_tf',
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
    expect(outcome1.updatedMistakes.find((m) => m.questionId === 'q_track_tf')?.resolved).toBe(false);
    expect(outcome1.newlyUnlockedAchievements.some((a) => a.achievementId === 'first_quiz')).toBe(true);

    // Attempt 2: mistakes_review fixes q_track_tf
    const outcome2 = processCompletedQuizSession({
      mode: 'mistakes_review',
      lessonId: 'lesson_demo_sources',
      details: [
        {
          questionId: 'q_track_tf',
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

    expect(outcome2.updatedMistakes.find((m) => m.questionId === 'q_track_tf')?.resolved).toBe(true);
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

describe('Phase 3: Admin Lock, Owner Claim & Scoped Admin Codes', () => {
  it('claims Owner passcode once with salted hashing, verifies access, and blocks re-claiming', async () => {
    const {
      claimOwnerPasscode,
      changeOwnerPasscode,
      isOwnerConfigured,
      verifyAdminAccessCode,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    expect(isOwnerConfigured(DEFAULT_APP_SETTINGS)).toBe(false);

    // Reject short passcode (< 6 chars)
    await expect(
      claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
        ownerName: 'أبو مهدي',
        passcode: '1234',
        confirmPasscode: '1234',
      })
    ).rejects.toThrow();

    const security = await claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
      ownerName: 'أبو مهدي',
      passcode: 'Owner#2026',
      confirmPasscode: 'Owner#2026',
    });

    // No plaintext stored
    expect(security.ownerPasscodeHash).not.toContain('Owner#2026');
    expect(security.ownerPasscodeSalt.length).toBeGreaterThanOrEqual(16);

    const updatedSettings = await storage.saveSettingsPatch({
      adminSecurity: security,
    });
    expect(isOwnerConfigured(updatedSettings)).toBe(true);

    // Cannot re-claim once configured
    await expect(
      claimOwnerPasscode(updatedSettings, {
        ownerName: 'مهاجم',
        passcode: 'Hack#9999',
        confirmPasscode: 'Hack#9999',
      })
    ).rejects.toThrow();

    // Verify wrong code fails, valid Owner code succeeds
    expect(await verifyAdminAccessCode(security, 'WrongCode1')).toBeNull();
    const verified = await verifyAdminAccessCode(security, 'Owner#2026');
    expect(verified?.session.role).toBe('owner');
    expect(verified?.session.displayName).toBe('أبو مهدي');

    // Change Owner passcode invalidates old code and activates new code
    const rotated = await changeOwnerPasscode(security, {
      currentPasscode: 'Owner#2026',
      newPasscode: 'OwnerNew#99',
      confirmPasscode: 'OwnerNew#99',
    });
    expect(await verifyAdminAccessCode(rotated, 'Owner#2026')).toBeNull();
    expect((await verifyAdminAccessCode(rotated, 'OwnerNew#99'))?.session.role).toBe('owner');
  });

  it('issues scoped personal admin codes, tracks usage, and enforces suspension, expiry & RBAC', async () => {
    const {
      claimOwnerPasscode,
      createAdminUserAccount,
      hasAdminPermission,
      regenerateAdminUserCode,
      updateAdminUserAccount,
      verifyAdminAccessCode,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    const ownerSecurity = await claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
      ownerName: 'المشرف العام',
      passcode: 'MasterCode88',
      confirmPasscode: 'MasterCode88',
    });

    // Owner cannot create a delegated user with the Owner passcode itself
    await expect(
      createAdminUserAccount(ownerSecurity, {
        name: 'أ. خالد',
        permissions: ['curriculum_manage'],
        customCode: 'MasterCode88',
      })
    ).rejects.toThrow();

    // Issue a personal code with curriculum_manage only
    const created = await createAdminUserAccount(ownerSecurity, {
      name: 'أ. سارة',
      note: 'معلمة',
      permissions: ['curriculum_manage'],
      expiresInDays: 30,
      now: 1764500000000,
    });

    expect(created.plainCode).toMatch(/^RQ-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(created.account.codeHash).not.toContain(created.plainCode);

    // Verify delegated user login
    const loginRes = await verifyAdminAccessCode(
      created.updatedSecurity,
      created.plainCode,
      1764500060000
    );
    expect(loginRes).not.toBeNull();
    expect(loginRes?.session.role).toBe('admin_user');
    expect(loginRes?.session.displayName).toBe('أ. سارة');
    expect(hasAdminPermission(loginRes!.session, 'curriculum_manage')).toBe(true);
    expect(hasAdminPermission(loginRes!.session, 'curriculum_transfer')).toBe(false);
    expect(hasAdminPermission(loginRes!.session, 'owner_only')).toBe(false);
    expect(loginRes?.updatedSecurity.adminUsers[0].usageCount).toBe(1);

    // Suspend user immediately blocks login
    const suspendedSec = updateAdminUserAccount(
      loginRes!.updatedSecurity,
      created.account.id,
      { status: 'suspended' }
    );
    expect(await verifyAdminAccessCode(suspendedSec, created.plainCode, 1764500120000)).toBeNull();

    // Reactivate & verify expiry check (> 30 days later)
    const reactivatedSec = updateAdminUserAccount(suspendedSec, created.account.id, {
      status: 'active',
    });
    const afterExpiry = 1764500000000 + 31 * 24 * 60 * 60 * 1000;
    expect(await verifyAdminAccessCode(reactivatedSec, created.plainCode, afterExpiry)).toBeNull();

    // Regenerate code invalidates previous code and activates the new one
    const rotated = await regenerateAdminUserCode(
      reactivatedSec,
      created.account.id,
      undefined,
      1764500180000
    );
    expect(
      await verifyAdminAccessCode(rotated.updatedSecurity, created.plainCode, 1764500180000)
    ).toBeNull();
    const newLogin = await verifyAdminAccessCode(
      rotated.updatedSecurity,
      rotated.plainCode,
      1764500190000
    );
    expect(newLogin?.session.role).toBe('admin_user');
  });

  it('exports per-teacher ruqi-seed bundle and locks fresh devices on first run without overwriting initialized DBs', async () => {
    const {
      claimOwnerPasscode,
      createAdminUserAccount,
      isOwnerConfigured,
      verifyAdminAccessCode,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS, STORES } = await import('../core/storage');

    // Seed demo curriculum and set Owner + 2 teachers on Owner's machine
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const ownerSec = await claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
      ownerName: 'المشرف الرئيسي',
      passcode: 'OwnerSecret#2026',
      confirmPasscode: 'OwnerSecret#2026',
    });

    const t1 = await createAdminUserAccount(ownerSec, {
      name: 'معلم 1',
      permissions: ['curriculum_manage'],
    });
    const t2 = await createAdminUserAccount(t1.updatedSecurity, {
      name: 'معلم 2',
      permissions: ['game_settings'],
    });
    await storage.saveSettingsPatch({ adminSecurity: t2.updatedSecurity });

    // Export tailored preseed for Teacher 1 only
    const preseed = await storage.exportPreseedBundle({ targetUserId: t1.account.id });
    expect(storage.validatePreseedBundle(preseed)).toBe(true);
    expect(preseed.issuedToName).toBe('معلم 1');
    expect(preseed.adminSecurity.adminUsers).toHaveLength(1);
    expect(preseed.adminSecurity.adminUsers[0].id).toBe(t1.account.id);

    // Non-empty Owner DB must ignore seedFromPreseedIfEmpty
    const skippedOnInitialized = await storage.seedFromPreseedIfEmpty(preseed);
    expect(skippedOnInitialized).toBe(false);

    // Wipe DB cleanly to simulate Teacher 1's fresh device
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
    await storage.saveSettings({ ...DEFAULT_APP_SETTINGS, adminSecurity: undefined });

    const seededOnFresh = await storage.seedFromPreseedIfEmpty(preseed);
    expect(seededOnFresh).toBe(true);

    const freshLoaded = await storage.loadAll();
    expect(freshLoaded.subjects).toHaveLength(1);
    expect(isOwnerConfigured(freshLoaded.settings)).toBe(true);

    // Teacher 1 can log in with their personal code; Teacher 2's code is NOT present
    const t1Auth = await verifyAdminAccessCode(freshLoaded.settings.adminSecurity, t1.plainCode);
    expect(t1Auth?.session.role).toBe('admin_user');
    expect(t1Auth?.session.displayName).toBe('معلم 1');

    const t2Auth = await verifyAdminAccessCode(freshLoaded.settings.adminSecurity, t2.plainCode);
    expect(t2Auth).toBeNull();
    void STORES;
  });

  it('restricts delegated admin accounts to specific Subjects & Grades and exports filtered ruqi-seed bundles', async () => {
    const {
      claimOwnerPasscode,
      createAdminUserAccount,
      isGradeAllowedForSession,
      isSubjectAllowedForSession,
      verifyAdminAccessCode,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    const now = Date.now();
    await storage.importCurriculum(
      {
        schemaVersion: 1,
        exportedAt: now,
        subjects: [
          {
            id: 'subj_quran',
            name: 'القرآن الكريم',
            description: 'تلاوة وتجويد',
            accentColor: '#047857',
            iconName: 'BookOpen',
            order: 0,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'subj_math',
            name: 'الرياضيات',
            description: 'حساب وهندسة',
            accentColor: '#2563EB',
            iconName: 'Calculator',
            order: 1,
            createdAt: now,
            updatedAt: now,
          },
        ],
        grades: [
          {
            id: 'g4_quran',
            subjectId: 'subj_quran',
            name: 'الصف الرابع',
            description: '',
            order: 0,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'g5_quran',
            subjectId: 'subj_quran',
            name: 'الصف الخامس',
            description: '',
            order: 1,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'g6_quran',
            subjectId: 'subj_quran',
            name: 'الصف السادس',
            description: '',
            order: 2,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'g4_math',
            subjectId: 'subj_math',
            name: 'الصف الرابع رياضيات',
            description: '',
            order: 0,
            createdAt: now,
            updatedAt: now,
          },
        ],
        units: [
          { id: 'u_q4', gradeId: 'g4_quran', title: 'وحدة 4', description: '', order: 0, createdAt: now, updatedAt: now },
          { id: 'u_q5', gradeId: 'g5_quran', title: 'وحدة 5', description: '', order: 0, createdAt: now, updatedAt: now },
          { id: 'u_q6', gradeId: 'g6_quran', title: 'وحدة 6', description: '', order: 0, createdAt: now, updatedAt: now },
          { id: 'u_m4', gradeId: 'g4_math', title: 'وحدة رياضيات 4', description: '', order: 0, createdAt: now, updatedAt: now },
        ],
        lessons: [
          { id: 'l_q4', unitId: 'u_q4', title: 'درس 4', summary: '', order: 0, estimatedMinutes: 5, learningCards: [], createdAt: now, updatedAt: now },
          { id: 'l_q6', unitId: 'u_q6', title: 'درس 6', summary: '', order: 0, estimatedMinutes: 5, learningCards: [], createdAt: now, updatedAt: now },
          { id: 'l_m4', unitId: 'u_m4', title: 'درس رياضيات 4', summary: '', order: 0, estimatedMinutes: 5, learningCards: [], createdAt: now, updatedAt: now },
        ],
        questions: [
          {
            id: 'q_q4',
            lessonId: 'l_q4',
            type: 'true_false',
            prompt: 'سؤال صف رابع',
            explanation: '',
            difficulty: 'easy',
            points: 10,
            order: 0,
            payload: { correctAnswer: true },
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'q_q6',
            lessonId: 'l_q6',
            type: 'true_false',
            prompt: 'سؤال صف سادس',
            explanation: '',
            difficulty: 'easy',
            points: 10,
            order: 0,
            payload: { correctAnswer: true },
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
      'replace'
    );

    const ownerSec = await claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
      ownerName: 'المشرف العام',
      passcode: 'Owner#Master99',
      confirmPasscode: 'Owner#Master99',
    });

    // Restricted account with empty subjects & grades must fail
    await expect(
      createAdminUserAccount(ownerSec, {
        name: 'معلم بدون نطاق',
        permissions: ['curriculum_manage'],
        scopeMode: 'restricted',
        allowedSubjectIds: [],
        allowedGradeIds: [],
      })
    ).rejects.toThrow();

    // Assign Teacher Ali ONLY to Quran Grades 4 & 5 (NOT Grade 6, NOT Math)
    const ali = await createAdminUserAccount(ownerSec, {
      name: 'المعلم علي',
      permissions: ['curriculum_manage'],
      scopeMode: 'restricted',
      allowedSubjectIds: ['subj_quran'],
      allowedGradeIds: ['g4_quran', 'g5_quran'],
    });
    await storage.saveSettingsPatch({ adminSecurity: ali.updatedSecurity });

    const allBefore = await storage.loadAll();
    const aliAuth = await verifyAdminAccessCode(ali.updatedSecurity, ali.plainCode);
    expect(aliAuth?.session.role).toBe('admin_user');
    if (aliAuth?.session.role === 'admin_user') {
      expect(aliAuth.session.scopeMode).toBe('restricted');
      expect(aliAuth.session.allowedGradeIds).toEqual(['g4_quran', 'g5_quran']);
    }

    expect(isSubjectAllowedForSession(aliAuth!.session, 'subj_quran', allBefore.grades)).toBe(true);
    expect(isSubjectAllowedForSession(aliAuth!.session, 'subj_math', allBefore.grades)).toBe(false);
    expect(isGradeAllowedForSession(aliAuth!.session, 'g4_quran', allBefore.grades)).toBe(true);
    expect(isGradeAllowedForSession(aliAuth!.session, 'g5_quran', allBefore.grades)).toBe(true);
    expect(isGradeAllowedForSession(aliAuth!.session, 'g6_quran', allBefore.grades)).toBe(false);
    expect(isGradeAllowedForSession(aliAuth!.session, 'g4_math', allBefore.grades)).toBe(false);

    // Export Teacher Ali's ruqi-seed.json: only Quran + Grades 4 & 5 should be included
    const aliSeed = await storage.exportPreseedBundle({ targetUserId: ali.account.id });
    expect(aliSeed.curriculum.subjects.map((s) => s.id)).toEqual(['subj_quran']);
    expect(aliSeed.curriculum.grades.map((g) => g.id)).toEqual(['g4_quran', 'g5_quran']);
    expect(aliSeed.curriculum.units.map((u) => u.id)).toEqual(['u_q4', 'u_q5']);
    expect(aliSeed.curriculum.lessons.map((l) => l.id)).toEqual(['l_q4']);
    expect(aliSeed.curriculum.questions.map((q) => q.id)).toEqual(['q_q4']);

    // Simulate Teacher Ali's fresh device receiving only that bundle
    await storage.importCurriculum(
      { schemaVersion: 1, exportedAt: now, subjects: [], grades: [], units: [], lessons: [], questions: [] },
      'replace'
    );
    await storage.saveSettings({ ...DEFAULT_APP_SETTINGS, adminSecurity: undefined });

    expect(await storage.seedFromPreseedIfEmpty(aliSeed)).toBe(true);
    const aliDeviceState = await storage.loadAll();
    expect(aliDeviceState.subjects.map((s) => s.id)).toEqual(['subj_quran']);
    expect(aliDeviceState.grades.map((g) => g.id)).toEqual(['g4_quran', 'g5_quran']);
  });

  it('enforces Ed25519 device-bound activation, strips private signing key from ruqi-seed, and rejects copied devices/tampered tokens', async () => {
    const {
      claimOwnerPasscode,
      createAdminUserAccount,
      issueDeviceActivationToken,
      updateAdminUserAccount,
      verifyAdminLoginAttempt,
      verifyDeviceActivationToken,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    const ownerSec = await claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
      ownerName: 'المشرف العام',
      passcode: 'Owner#Ed25519',
      confirmPasscode: 'Owner#Ed25519',
    });
    expect(ownerSec.signingPublicKeyHex).toMatch(/^[0-9a-f]{64}$/);
    expect(ownerSec.signingPrivateKeyHex).toMatch(/^[0-9a-f]{64}$/);

    const ali = await createAdminUserAccount(ownerSec, {
      name: 'المعلم علي',
      permissions: ['curriculum_manage'],
      scopeMode: 'restricted',
      allowedSubjectIds: ['subj_history_demo'],
      allowedGradeIds: ['grade_5_history'],
      deviceBound: true,
    });
    await storage.saveSettingsPatch({ adminSecurity: ali.updatedSecurity });

    // Preseed export MUST contain public key and MUST NOT leak private signing key
    const preseed = await storage.exportPreseedBundle({ targetUserId: ali.account.id });
    expect(preseed.adminSecurity.signingPublicKeyHex).toBe(ownerSec.signingPublicKeyHex);
    expect(preseed.adminSecurity.signingPrivateKeyHex).toBeUndefined();

    // Device A (Teacher Ali's actual device)
    const deviceA = 'RQ-DEV-AAAA-1111';
    const deviceB = 'RQ-DEV-BBBB-2222';

    // Personal code alone MUST be rejected on Device A before device activation
    const beforeActivation = await verifyAdminLoginAttempt(
      preseed.adminSecurity,
      ali.plainCode,
      { deviceId: deviceA, activatedTokens: [] }
    );
    expect(beforeActivation.ok).toBe(false);
    if (!beforeActivation.ok) {
      expect(beforeActivation.reason).toBe('device_activation_required');
    }

    // Owner generates signed activation token for Device A
    const issued = issueDeviceActivationToken(ali.updatedSecurity, {
      userId: ali.account.id,
      deviceId: deviceA,
    });
    expect(issued.token.startsWith('RQACT.')).toBe(true);
    expect(issued.updatedSecurity.adminUsers[0].lastActivatedDeviceId).toBe(deviceA);

    // Device A activates using RQACT token
    const tokenLoginA = await verifyAdminLoginAttempt(
      preseed.adminSecurity,
      issued.token,
      { deviceId: deviceA, activatedTokens: [] }
    );
    expect(tokenLoginA.ok).toBe(true);
    if (tokenLoginA.ok) {
      expect(tokenLoginA.newlyActivatedToken).toBe(issued.token);
      expect(tokenLoginA.session.role).toBe('admin_user');
      expect(tokenLoginA.session.displayName).toBe('المعلم علي');
    }

    // Subsequent login on Device A with personal code now succeeds because token is stored on Device A
    const codeLoginA = await verifyAdminLoginAttempt(
      preseed.adminSecurity,
      ali.plainCode,
      { deviceId: deviceA, activatedTokens: [issued.token] }
    );
    expect(codeLoginA.ok).toBe(true);

    // If Teacher Ali forwards the app + code + RQACT token to Teacher B (Device B), BOTH fail:
    const codeLoginB = await verifyAdminLoginAttempt(
      preseed.adminSecurity,
      ali.plainCode,
      { deviceId: deviceB, activatedTokens: [] }
    );
    expect(codeLoginB.ok).toBe(false);
    if (!codeLoginB.ok) {
      expect(codeLoginB.reason).toBe('device_activation_required');
    }

    const tokenLoginB = await verifyAdminLoginAttempt(
      preseed.adminSecurity,
      issued.token,
      { deviceId: deviceB, activatedTokens: [issued.token] }
    );
    expect(tokenLoginB.ok).toBe(false);
    if (!tokenLoginB.ok) {
      expect(tokenLoginB.reason).toBe('device_mismatch');
    }

    // Tampered token (even 1 character modified) fails Ed25519 signature verification
    const parts = issued.token.split('.');
    const tamperedPayload = `${parts[1].slice(0, -1)}${parts[1].endsWith('A') ? 'B' : 'A'}`;
    const tamperedToken = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
    const tamperedCheck = verifyDeviceActivationToken(
      preseed.adminSecurity,
      tamperedToken,
      deviceA
    );
    expect(tamperedCheck.ok).toBe(false);
    if (!tamperedCheck.ok) {
      expect(tamperedCheck.reason).toBe('invalid_token');
    }

    // Suspended user also rejects even a valid device token
    const suspendedSec = updateAdminUserAccount(preseed.adminSecurity, ali.account.id, {
      status: 'suspended',
    });
    const suspendedTokenCheck = verifyDeviceActivationToken(suspendedSec, issued.token, deviceA);
    expect(suspendedTokenCheck.ok).toBe(false);
    if (!suspendedTokenCheck.ok) {
      expect(suspendedTokenCheck.reason).toBe('suspended');
    }
  });

  it('auto-configures the preset salted PBKDF2 Owner lock on fresh and existing DBs without storing plaintext', async () => {
    const {
      createAdminUserAccount,
      isOwnerConfigured,
      verifyAdminAccessCode,
      verifyPasscodeHash,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS, PRESET_OWNER_SECURITY } = await import('../core/storage');

    // Simulate a truly fresh device (empty curriculum + empty settings)
    await storage.importCurriculum(
      { schemaVersion: 1, exportedAt: Date.now(), subjects: [], grades: [], units: [], lessons: [], questions: [] },
      'replace'
    );
    await storage.saveSettings({ ...DEFAULT_APP_SETTINGS, adminSecurity: undefined });

    // Fresh DB seeded via seedIfEmpty gets PRESET_OWNER_SECURITY automatically
    expect(await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM)).toBe(true);
    const loadedFresh = await storage.loadAll();
    expect(isOwnerConfigured(loadedFresh.settings)).toBe(true);
    expect(loadedFresh.settings.adminSecurity?.ownerPasscodeHash).toBe(
      PRESET_OWNER_SECURITY.ownerPasscodeHash
    );
    expect(loadedFresh.settings.adminSecurity?.ownerPasscodeHash.startsWith('pbkdf2:')).toBe(true);
    expect(loadedFresh.settings.adminSecurity?.adminUsers).toEqual([]);

    // Wrong passcode must be rejected
    expect(await verifyAdminAccessCode(loadedFresh.settings.adminSecurity, 'WrongPass#99')).toBeNull();
    expect(
      await verifyPasscodeHash(
        'AnotherWrongPass',
        PRESET_OWNER_SECURITY.ownerPasscodeSalt,
        PRESET_OWNER_SECURITY.ownerPasscodeHash
      )
    ).toBe(false);

    // Existing DB lacking adminSecurity is backfilled automatically on loadAll()
    await storage.saveSettings({ ...DEFAULT_APP_SETTINGS, adminSecurity: undefined });
    const loadedExisting = await storage.loadAll();
    expect(isOwnerConfigured(loadedExisting.settings)).toBe(true);
    expect(loadedExisting.settings.adminSecurity?.ownerPasscodeHash).toBe(
      PRESET_OWNER_SECURITY.ownerPasscodeHash
    );

    // Creating a delegated user on preset Owner security auto-initializes Ed25519 signing keys
    const created = await createAdminUserAccount(loadedExisting.settings.adminSecurity!, {
      name: 'أ. فيصل',
      permissions: ['curriculum_manage'],
    });
    expect(created.updatedSecurity.signingPublicKeyHex).toMatch(/^[0-9a-f]{64}$/);
    expect(created.updatedSecurity.signingPrivateKeyHex).toMatch(/^[0-9a-f]{64}$/);

    // Legacy browser IndexedDB with an older Owner hash (lacking presetLockVersion) migrates
    // automatically to PRESET_OWNER_SECURITY while keeping existing delegated teachers & signing keys
    const legacySecurity = {
      ...created.updatedSecurity,
      ownerPasscodeSalt: 'legacy_salt_123456',
      ownerPasscodeHash: 'pbkdf2:legacy_hash_value',
      presetLockVersion: undefined,
    };
    await storage.saveSettings({
      ...DEFAULT_APP_SETTINGS,
      adminSecurity: legacySecurity,
    });
    const migrated = await storage.loadAll();
    expect(migrated.settings.adminSecurity?.presetLockVersion).toBe(2);
    expect(migrated.settings.adminSecurity?.ownerPasscodeHash).toBe(
      PRESET_OWNER_SECURITY.ownerPasscodeHash
    );
    expect(migrated.settings.adminSecurity?.adminUsers.map((u) => u.id)).toEqual([created.account.id]);
    expect(migrated.settings.adminSecurity?.signingPublicKeyHex).toBe(
      PRESET_OWNER_SECURITY.signingPublicKeyHex
    );

    // Eastern Arabic numerals normalize to ASCII digits cleanly
    const { normalizeAccessCode, changeOwnerPasscode } = await import('../core/adminAuth');
    expect(normalizeAccessCode('  ١٢٣٤٥٦a ')).toBe('123456a');

    // Intentional Owner passcode change after migration is preserved across future loadAll() calls
    const customSec = await changeOwnerPasscode(
      {
        ...migrated.settings.adminSecurity!,
        ownerPasscodeSalt: 'old_salt_abcdef12',
        ownerPasscodeHash: await (await import('../core/adminAuth')).derivePasscodeHash(
          'TempOwner1',
          'old_salt_abcdef12'
        ),
      },
      {
        currentPasscode: 'TempOwner1',
        newPasscode: 'RotatedOwner99',
        confirmPasscode: 'RotatedOwner99',
      }
    );
    await storage.saveSettingsPatch({ adminSecurity: customSec });
    const afterCustomReload = await storage.loadAll();
    expect(afterCustomReload.settings.adminSecurity?.presetLockVersion).toBe(2);
    expect((await verifyAdminAccessCode(afterCustomReload.settings.adminSecurity, 'RotatedOwner99'))?.session.role).toBe('owner');
  });

  it('activates a remote fresh device (empty adminUsers) via signed RQACT token without prior ruqi-seed and syncs personal code for that device only', async () => {
    const {
      claimOwnerPasscode,
      createAdminUserAccount,
      issueDeviceActivationToken,
      verifyAdminLoginAttempt,
    } = await import('../core/adminAuth');
    const { DEFAULT_APP_SETTINGS } = await import('../core/storage');

    // Simulate Owner claiming or unlocking Owner passcode (which holds deterministic Ed25519 signing keys)
    const ownerBase = await claimOwnerPasscode(DEFAULT_APP_SETTINGS, {
      ownerName: 'المشرف العام',
      passcode: 'OwnerCrossDev#1',
      confirmPasscode: 'OwnerCrossDev#1',
    });

    // Simulate Owner logging in when only public key was present (private key derived from Owner passcode)
    const ownerPublicOnly = {
      ...ownerBase,
      signingPrivateKeyHex: undefined,
    };
    const ownerUnlock = await verifyAdminLoginAttempt(ownerPublicOnly, 'OwnerCrossDev#1');
    expect(ownerUnlock.ok).toBe(true);
    if (!ownerUnlock.ok) throw new Error('expected owner unlock');
    expect(ownerUnlock.updatedSecurity.signingPrivateKeyHex).toBe(ownerBase.signingPrivateKeyHex);

    // Owner creates teacher account and issues RQACT token for Remote Device B
    const teacher = await createAdminUserAccount(ownerUnlock.updatedSecurity, {
      name: 'أ. خالد',
      permissions: ['curriculum_manage'],
      scopeMode: 'restricted',
      allowedSubjectIds: ['subj_quran'],
      allowedGradeIds: ['g4_quran'],
      deviceBound: true,
    });
    const deviceB = 'RQ-DEV-REM2-9988';
    const deviceC = 'RQ-DEV-FORW-7766';
    const issued = issueDeviceActivationToken(teacher.updatedSecurity, {
      userId: teacher.account.id,
      deviceId: deviceB,
    });

    // Remote Device B ONLY has the app's preset public verification key and EMPTY adminUsers[]
    const remoteDeviceBSecurity = {
      ownerName: 'المشرف العام',
      ownerPasscodeSalt: ownerBase.ownerPasscodeSalt,
      ownerPasscodeHash: ownerBase.ownerPasscodeHash,
      presetLockVersion: 2,
      signingPublicKeyHex: ownerBase.signingPublicKeyHex,
      adminUsers: [],
    };

    // 1. Remote Device B activates cleanly with RQACT token even though adminUsers was empty!
    const activationRes = await verifyAdminLoginAttempt(remoteDeviceBSecurity, issued.token, {
      deviceId: deviceB,
      activatedTokens: [],
    });
    expect(activationRes.ok).toBe(true);
    if (!activationRes.ok) throw new Error('expected device B activation to succeed');
    expect(activationRes.session.role).toBe('admin_user');
    expect(activationRes.session.displayName).toBe('أ. خالد');
    expect(activationRes.updatedSecurity.adminUsers).toHaveLength(1);

    // 2. Subsequent login on Device B using the short personal code (RQ-XXXX-XXXX) ALSO works now!
    const personalCodeLoginB = await verifyAdminLoginAttempt(
      activationRes.updatedSecurity,
      teacher.plainCode,
      {
        deviceId: deviceB,
        activatedTokens: [issued.token],
      }
    );
    expect(personalCodeLoginB.ok).toBe(true);

    // 3. Forwarding RQACT token or personal code to Device C STILL fails!
    const forwardedTokenC = await verifyAdminLoginAttempt(remoteDeviceBSecurity, issued.token, {
      deviceId: deviceC,
      activatedTokens: [],
    });
    expect(forwardedTokenC.ok).toBe(false);
    if (!forwardedTokenC.ok) {
      expect(forwardedTokenC.reason).toBe('device_mismatch');
    }

    // 4. Delegated teacher changes their own code after login on Device B
    const { changeOwnAdminUserCode } = await import('../core/adminAuth');

    // Cannot pick Owner passcode
    await expect(
      changeOwnAdminUserCode(activationRes.updatedSecurity, {
        userId: teacher.account.id,
        newCode: 'OwnerCrossDev#1',
        confirmCode: 'OwnerCrossDev#1',
      })
    ).rejects.toThrow();

    // Pick a custom code of their own choice
    const ownChanged = await changeOwnAdminUserCode(activationRes.updatedSecurity, {
      userId: teacher.account.id,
      newCode: 'RaqiTeacher#99',
      confirmCode: 'RaqiTeacher#99',
    });

    // Old code no longer works on Device B; new custom code works cleanly on Device B
    const oldCodeAttempt = await verifyAdminLoginAttempt(ownChanged.updatedSecurity, teacher.plainCode, {
      deviceId: deviceB,
      activatedTokens: [issued.token],
    });
    expect(oldCodeAttempt.ok).toBe(false);

    const newCodeAttemptB = await verifyAdminLoginAttempt(ownChanged.updatedSecurity, 'RaqiTeacher#99', {
      deviceId: deviceB,
      activatedTokens: [issued.token],
    });
    expect(newCodeAttemptB.ok).toBe(true);

    // Device-binding still blocks Device C even with the new custom code
    const newCodeAttemptC = await verifyAdminLoginAttempt(ownChanged.updatedSecurity, 'RaqiTeacher#99', {
      deviceId: deviceC,
      activatedTokens: [],
    });
    expect(newCodeAttemptC.ok).toBe(false);
    if (!newCodeAttemptC.ok) {
      expect(newCodeAttemptC.reason).toBe('device_activation_required');
    }
  });

  it('auto-syncs newer ruqi-seed.json for returning students without erasing points/progress and extracts student-safe curriculum files', async () => {
    const { resolvePublicAsset } = await import('../core/media');
    const { DEFAULT_APP_SETTINGS, PRESET_OWNER_SECURITY } = await import('../core/storage');

    // Reset DB to simulate a returning student who already has demo curriculum & earned points
    await storage.importCurriculum(INITIAL_DEMO_CURRICULUM, 'replace');
    await storage.saveSettings({
      ...DEFAULT_APP_SETTINGS,
      adminSecurity: PRESET_OWNER_SECURITY,
    });
    await storage.saveProfile({
      ...DEFAULT_STUDENT_PROFILE,
      name: 'مريم',
      totalPoints: 120,
      currentStreakDays: 4,
    });
    await storage.saveLessonProgress(
      {
        lessonId: 'lesson_demo_sources',
        learningCompleted: true,
        attemptsCount: 2,
        bestScorePercent: 100,
        lastScorePercent: 100,
        masteryLevel: 100,
        lastStudiedAt: 1764500000000,
      },
      'default'
    );

    const t1 = 1764800000000;
    const preseedV1 = {
      schemaVersion: 1,
      kind: 'ruqi_preseed' as const,
      exportedAt: t1,
      curriculum: {
        schemaVersion: 1,
        exportedAt: t1,
        subjects: [
          {
            id: 'subj_science_new',
            name: 'العلوم',
            description: 'منهج العلوم الجديد',
            accentColor: '#3287B8',
            iconName: 'BookOpen',
            order: 1,
            createdAt: t1,
            updatedAt: t1,
          },
        ],
        grades: [
          {
            id: 'grade_5_sci',
            subjectId: 'subj_science_new',
            name: 'الصف الخامس',
            description: '',
            order: 0,
            createdAt: t1,
            updatedAt: t1,
          },
        ],
        units: [
          {
            id: 'unit_sci_1',
            gradeId: 'grade_5_sci',
            title: 'الطاقة والحركة',
            description: '',
            order: 0,
            createdAt: t1,
            updatedAt: t1,
          },
        ],
        lessons: [
          {
            id: 'lesson_sci_1',
            unitId: 'unit_sci_1',
            title: 'مصادر الطاقة',
            summary: 'درس مضاف عبر التحديث التلقائي',
            order: 0,
            estimatedMinutes: 5,
            learningCards: [],
            createdAt: t1,
            updatedAt: t1,
          },
        ],
        questions: [],
      },
      adminSecurity: {
        ...PRESET_OWNER_SECURITY,
        ownerPasscodeHash: 'pbkdf2:should_not_overwrite_local_security',
      },
    };

    // First sync applies new curriculum on returning student's DB while preserving points & security
    expect(await storage.syncFromPreseedIfNewer(preseedV1)).toBe(true);
    const afterV1 = await storage.loadAll();
    expect(afterV1.subjects.some((s) => s.id === 'subj_science_new')).toBe(true);
    expect(afterV1.lessons.some((l) => l.id === 'lesson_sci_1')).toBe(true);
    expect(afterV1.profile.totalPoints).toBe(120);
    expect(afterV1.lessonProgress).toHaveLength(1);
    expect(afterV1.settings.lastPreseedSyncAt).toBe(t1);
    expect(afterV1.settings.adminSecurity?.ownerPasscodeHash).toBe(
      PRESET_OWNER_SECURITY.ownerPasscodeHash
    );

    // Same timestamp skips redundant sync
    expect(await storage.syncFromPreseedIfNewer(preseedV1)).toBe(false);

    // Newer timestamp T2 applies incremental update
    const t2 = t1 + 60_000;
    const preseedV2 = {
      ...preseedV1,
      exportedAt: t2,
      curriculum: {
        ...preseedV1.curriculum,
        exportedAt: t2,
        lessons: [
          ...preseedV1.curriculum.lessons,
          {
            id: 'lesson_sci_2',
            unitId: 'unit_sci_1',
            title: 'أشكال الطاقة',
            summary: 'الدرس الثاني',
            order: 1,
            estimatedMinutes: 6,
            learningCards: [],
            createdAt: t2,
            updatedAt: t2,
          },
        ],
      },
    };
    expect(await storage.syncFromPreseedIfNewer(preseedV2)).toBe(true);
    const afterV2 = await storage.loadAll();
    expect(afterV2.lessons.some((l) => l.id === 'lesson_sci_2')).toBe(true);
    expect(afterV2.profile.totalPoints).toBe(120);

    // Student-safe JSON extractor supports both curriculum snapshots & preseed bundles, rejects backups
    const extractedFromSnapshot = storage.extractStudentCurriculumSnapshot(preseedV2.curriculum);
    expect(extractedFromSnapshot.lessons).toHaveLength(2);

    const extractedFromPreseed = storage.extractStudentCurriculumSnapshot(preseedV2);
    expect(extractedFromPreseed.lessons).toHaveLength(2);

    const backup = await storage.exportFullBackup();
    expect(() => storage.extractStudentCurriculumSnapshot(backup)).toThrow();
    expect(() =>
      storage.extractStudentCurriculumSnapshot({
        schemaVersion: 1,
        exportedAt: t2,
        subjects: [],
        grades: [],
        units: [],
        lessons: [],
        questions: [],
      })
    ).toThrow();

    // Asset resolver handles /ruqi-seed.json cleanly and rejects unsafe schemes
    expect(resolvePublicAsset('/ruqi-seed.json')).toContain('ruqi-seed.json');
    expect(resolvePublicAsset('javascript:alert(1)')).toBe('');
  });
});

describe('Phase 4: Automatic Question Generation & Document Import (.docx / PDF / TXT)', () => {
  it('auto-generates diverse validated questions from lesson cards and avoids duplicating existing prompts', async () => {
    const { generateQuestionsFromLesson } = await import('../core/questionGenerator');
    const now = Date.now();

    const sampleLesson: Lesson = {
      id: 'lesson_solar',
      unitId: 'unit_space',
      title: 'النظام الشمسي',
      summary: 'تعرف على الشمس والكواكب الدائرة حولها.',
      order: 0,
      estimatedMinutes: 6,
      learningCards: [
        {
          id: 'c1',
          title: 'الشمس',
          body: 'نجم مضيء يمد الأرض بالضوء والحرارة اللازمين للحياة.',
          keyTakeaway: 'الشمس مركز النظام الشمسي وأكبر أجرامه.',
        },
        {
          id: 'c2',
          title: 'عطارد',
          body: 'أقرب الكواكب إلى الشمس ويدور حولها بسرعة كبيرة.',
          keyTakeaway: 'عطارد أصغر كواكب المجموعة الشمسية وأقربها للشمس.',
        },
        {
          id: 'c3',
          title: 'المشتري',
          body: 'كوكب غازي ضخم يمتاز ببقعته الحمراء الشهيرة.',
          keyTakeaway: 'المشتري أكبر كواكب المجموعة الشمسية حجماً.',
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const drafts = generateQuestionsFromLesson({
      lesson: sampleLesson,
      maxCount: 8,
    });

    expect(drafts.length).toBeGreaterThanOrEqual(5);
    expect(new Set(drafts.map((d) => d.type)).size).toBeGreaterThanOrEqual(3);

    for (const draft of drafts) {
      const spec = getQuestionTypeSpec(draft.type);
      expect(
        spec?.validatePayload(draft.payload as unknown as Record<string, unknown>)
      ).toBeNull();
    }

    // Re-running with existingQuestions excludes already-generated prompts
    const savedSubset: Question[] = drafts.slice(0, 3).map((d, idx) => ({
      ...d,
      id: `q_existing_${idx}`,
      order: idx,
      createdAt: now,
      updatedAt: now,
    }));
    const secondRun = generateQuestionsFromLesson({
      lesson: sampleLesson,
      existingQuestions: savedSubset,
      maxCount: 8,
    });
    const savedPrompts = new Set(savedSubset.map((q) => q.prompt));
    for (const d of secondRun) {
      expect(savedPrompts.has(d.prompt)).toBe(false);
    }
  });

  it('extracts structured Arabic lesson cards and formatted questions from Word (.docx) archives and rejects legacy .doc', async () => {
    const JSZip = (await import('jszip')).default;
    const {
      extractParagraphsFromDocxBytes,
      extractParagraphsFromPlainText,
      parseParagraphsToLessonDraft,
      parseParagraphsToQuestionDrafts,
    } = await import('../core/documentParser');

    // 1. Legacy binary .doc magic header must produce a clear Arabic error
    const legacyDoc = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]).buffer;
    await expect(extractParagraphsFromDocxBytes(legacyDoc)).rejects.toThrow(/\.docx/);

    // 2. Build a real .docx ZIP archive with Arabic Heading1 + body + takeaway
    const zip = new JSZip();
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>حالات المادة الثلاث</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>الحالة الصلبة</w:t></w:r></w:p>
          <w:p><w:r><w:t>للمادة الصلبة شكل ثابت وحجم محدد لا يتغير بسهولة.</w:t></w:r></w:p>
          <w:p><w:r><w:t>فكرة مهمة: جزيئات المادة الصلبة متقاربة جداً.</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>الحالة السائلة</w:t></w:r></w:p>
          <w:p><w:r><w:t>تأخذ السوائل شكل الإناء الذي توضع فيه ولها حجم ثابت.</w:t></w:r></w:p>
        </w:body>
      </w:document>`;
    zip.file('word/document.xml', documentXml);
    const docxBuffer = await zip.generateAsync({ type: 'arraybuffer' });

    const paragraphs = await extractParagraphsFromDocxBytes(docxBuffer);
    expect(paragraphs.length).toBeGreaterThanOrEqual(5);

    const lessonDraft = parseParagraphsToLessonDraft(paragraphs, 'matter.docx');
    expect(lessonDraft.title).toBe('حالات المادة الثلاث');
    expect(lessonDraft.cards).toHaveLength(2);
    expect(lessonDraft.cards[0].title).toBe('الحالة الصلبة');
    expect(lessonDraft.cards[0].keyTakeaway).toContain('جزيئات المادة الصلبة');
    expect(lessonDraft.cards[1].title).toBe('الحالة السائلة');

    // Fallback: prose document passed into question parser auto-generates valid questions
    const proseQuestions = parseParagraphsToQuestionDrafts(paragraphs, 'lesson_matter', 'matter.docx');
    expect(proseQuestions.usedAutoFallback).toBe(true);
    expect(proseQuestions.drafts.length).toBeGreaterThanOrEqual(2);

    // 3. Formatted Arabic exam text parses into exact multiple-choice, true/false & fill-blank drafts
    const quizText = [
      '1. ما عاصمة المملكة العربية السعودية؟',
      'أ) جدة',
      'ب) الرياض *',
      'ج) الدمام',
      '2. تدور الأرض حول الشمس مرة كل سنة. (صح)',
      '3. العنصر المسؤول عن امتصاص الضوء في النبات هو ______.',
      'الإجابة: الكلوروفيل',
    ].join('\n');

    const quizParagraphs = extractParagraphsFromPlainText(quizText);
    const parsedQuiz = parseParagraphsToQuestionDrafts(quizParagraphs, 'lesson_quiz_1');
    expect(parsedQuiz.usedAutoFallback).toBe(false);
    expect(parsedQuiz.drafts).toHaveLength(3);
    expect(parsedQuiz.drafts[0].type).toBe('multiple_choice');
    expect(parsedQuiz.drafts[1].type).toBe('true_false');
    expect(parsedQuiz.drafts[2].type).toBe('fill_blank');

    for (const q of parsedQuiz.drafts) {
      expect(
        getQuestionTypeSpec(q.type)?.validatePayload(
          q.payload as unknown as Record<string, unknown>
        )
      ).toBeNull();
    }
  });
});

describe('Phase 5: Wordwall-style Arcade Games Engine & Session Scoring', () => {
  it('adapts all question types and learning cards into choice decks, memory pairs, and open-box boards', async () => {
    const {
      ARCADE_TEMPLATES,
      buildArcadeChoiceDeck,
      buildMemoryMatchPairs,
      buildOpenBoxBoard,
    } = await import('../core/arcadeGames');
    const now = Date.now();

    expect(ARCADE_TEMPLATES.map((t) => t.id)).toEqual([
      'spin_wheel',
      'memory_match',
      'gameshow_quiz',
      'open_box',
      'balloon_pop',
    ]);

    const lessons: Lesson[] = [
      {
        id: 'lesson_arcade_1',
        unitId: 'unit_arcade_1',
        title: 'الكائنات الحية',
        summary: 'خصائص الكائنات الحية وتصنيفها.',
        order: 0,
        estimatedMinutes: 5,
        learningCards: [
          {
            id: 'card_a',
            title: 'التنفس الخلوي',
            body: 'عملية حيوية تنتج الطاقة داخل الخلية.',
            keyTakeaway: 'إنتاج الطاقة في الخلايا الحية',
          },
          {
            id: 'card_b',
            title: 'البناء الضوئي',
            body: 'يصنع النبات غذاءه باستخدام ضوء الشمس.',
            keyTakeaway: 'صنع الغذاء في النباتات الخضراء',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ];

    const questions: Question[] = [
      {
        id: 'q_arc_mc',
        lessonId: 'lesson_arcade_1',
        type: 'multiple_choice',
        prompt: 'أي مما يلي يميز النبات الأخضر؟',
        explanation: 'يصنع النبات غذاءه بالبناء الضوئي.',
        difficulty: 'easy',
        points: 10,
        order: 0,
        payload: {
          options: [
            { id: 'o1', text: 'البناء الضوئي' },
            { id: 'o2', text: 'الطيران' },
            { id: 'o3', text: 'الغوص' },
          ],
          correctOptionId: 'o1',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'q_arc_tf',
        lessonId: 'lesson_arcade_1',
        type: 'true_false',
        prompt: 'تحتاج الكائنات الحية إلى الماء للنمو.',
        explanation: 'الماء ضروري لجميع الكائنات الحية.',
        difficulty: 'easy',
        points: 10,
        order: 1,
        payload: { correctAnswer: true },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'q_arc_match',
        lessonId: 'lesson_arcade_1',
        type: 'matching',
        prompt: 'طابق كل عضو بوظيفته',
        explanation: 'لكل عضو دور محدد.',
        difficulty: 'medium',
        points: 15,
        order: 2,
        payload: {
          pairs: [
            { id: 'p1', left: 'الجذر', right: 'امتصاص الماء' },
            { id: 'p2', left: 'الورقة', right: 'صنع الغذاء' },
          ],
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'q_arc_fill',
        lessonId: 'lesson_arcade_1',
        type: 'fill_blank',
        prompt: 'وحدة بناء جسم الكائن الحي هي ______.',
        explanation: 'الخلية هي وحدة البناء.',
        difficulty: 'medium',
        points: 10,
        order: 3,
        payload: {
          acceptedAnswers: ['الخلية'],
          wordBank: ['الخلية', 'الذرة', 'الصخرة'],
        },
        createdAt: now,
        updatedAt: now,
      },
    ];

    const deck = buildArcadeChoiceDeck({ questions, lessons, maxItems: 8 });
    expect(deck.length).toBeGreaterThanOrEqual(4);
    for (const item of deck) {
      expect(item.options.length).toBeGreaterThanOrEqual(2);
      expect(item.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }

    const pairs = buildMemoryMatchPairs({ questions, lessons, maxPairs: 6 });
    expect(pairs.length).toBeGreaterThanOrEqual(4);
    const leftSet = new Set(pairs.map((p) => p.leftText));
    expect(leftSet.size).toBe(pairs.length);

    const boxes = buildOpenBoxBoard({ choiceItems: deck, totalBoxes: 8 });
    expect(boxes.length).toBeGreaterThanOrEqual(4);
    expect(boxes.some((b) => b.kind === 'question')).toBe(true);
    expect(boxes.some((b) => b.kind === 'bonus')).toBe(true);
  });

  it('credits arcade quiz sessions and skips dangling mistake records for card-derived prompts', () => {
    const realQuestion: Question = {
      id: 'q_real_1',
      lessonId: 'lesson_1',
      type: 'true_false',
      prompt: 'سؤال حقيقي',
      explanation: 'شرح',
      difficulty: 'easy',
      points: 10,
      order: 0,
      payload: { correctAnswer: true },
      createdAt: 1,
      updatedAt: 1,
    };

    const outcome = processCompletedQuizSession({
      mode: 'spin_wheel',
      lessonId: 'lesson_1',
      details: [
        {
          questionId: 'q_real_1',
          questionPrompt: 'سؤال حقيقي',
          questionType: 'true_false',
          isCorrect: true,
          earnedPoints: 10,
          timeSpentSeconds: 4,
        },
        {
          questionId: 'arcade_card_lesson_1_card_1',
          questionPrompt: 'بطاقة مضافة من الملخص',
          questionType: 'multiple_choice',
          isCorrect: false,
          earnedPoints: 0,
          timeSpentSeconds: 5,
        },
      ],
      questionsById: new Map([['q_real_1', realQuestion]]),
      profile: DEFAULT_STUDENT_PROFILE,
      existingProgress: [],
      existingMistakes: [],
      existingAttempts: [],
      existingAchievements: [],
      now: 1764500090000,
    });

    expect(outcome.attempt.mode).toBe('spin_wheel');
    expect(outcome.updatedProfile.totalPoints).toBe(10);
    // Card-derived synthetic prompt must NOT pollute unresolved mistakes bank
    expect(outcome.updatedMistakes).toHaveLength(0);
  });

  it('supports per-lesson and per-game custom questions, custom_only mode, and persists customArcade in curriculum snapshots', async () => {
    const {
      buildArcadeChoiceDeck,
      buildMemoryMatchPairs,
      convertLessonToEditableCustomArcade,
    } = await import('../core/arcadeGames');
    const now = Date.now();

    const baseQuestions: Question[] = [
      {
        id: 'q_formal_1',
        lessonId: 'lesson_custom_arc',
        type: 'true_false',
        prompt: 'سؤال اختبار رسمي لا يجب أن يظهر في وضع المخصص فقط',
        explanation: 'توضيح',
        difficulty: 'easy',
        points: 10,
        order: 0,
        payload: { correctAnswer: true },
        createdAt: now,
        updatedAt: now,
      },
    ];

    const lessonWithCustom: Lesson = {
      id: 'lesson_custom_arc',
      unitId: 'unit_demo_intro',
      title: 'درس الطاقة',
      summary: 'ملخص الطاقة',
      order: 0,
      estimatedMinutes: 5,
      learningCards: [
        {
          id: 'c_ener',
          title: 'الطاقة الحركية',
          body: 'الطاقة الناتجة عن حركة الجسم.',
          keyTakeaway: 'طاقة ناتجة عن الحركة',
        },
      ],
      customArcade: {
        choiceSourceMode: 'custom_only',
        memorySourceMode: 'custom_only',
        customChoiceItems: [
          {
            id: 'cg_spin_only',
            prompt: 'سؤال مخصص لعجلة الحظ فقط',
            options: [
              { id: 'a', text: 'إجابة عجلة صحيحة' },
              { id: 'b', text: 'خيار آخر' },
            ],
            correctOptionId: 'a',
            points: 15,
            targetGames: ['spin_wheel'],
          },
          {
            id: 'cg_balloon',
            prompt: 'سؤال عام لجميع الألعاب',
            options: [
              { id: 'a', text: 'إجابة البالون الصحيحة' },
              { id: 'b', text: 'خيار مضلل' },
            ],
            correctOptionId: 'a',
            points: 10,
          },
        ],
        customMemoryPairs: [
          { id: 'mp1', leftText: 'وحدة قياس الطاقة', rightText: 'الجول' },
          { id: 'mp2', leftText: 'وحدة قياس القوة', rightText: 'النيوتن' },
        ],
        updatedAt: now,
      },
      createdAt: now,
      updatedAt: now,
    };

    const spinDeck = buildArcadeChoiceDeck({
      questions: baseQuestions,
      lessons: [lessonWithCustom],
      gameId: 'spin_wheel',
    });
    expect(spinDeck.map((d) => d.prompt)).toContain('سؤال مخصص لعجلة الحظ فقط');
    expect(spinDeck.map((d) => d.prompt)).toContain('سؤال عام لجميع الألعاب');
    expect(spinDeck.map((d) => d.prompt)).not.toContain(
      'سؤال اختبار رسمي لا يجب أن يظهر في وضع المخصص فقط'
    );

    const balloonDeck = buildArcadeChoiceDeck({
      questions: baseQuestions,
      lessons: [lessonWithCustom],
      gameId: 'balloon_pop',
    });
    expect(balloonDeck.map((d) => d.prompt)).toEqual(['سؤال عام لجميع الألعاب']);

    const memoryDeck = buildMemoryMatchPairs({
      questions: baseQuestions,
      lessons: [lessonWithCustom],
    });
    expect(memoryDeck).toHaveLength(2);
    expect(memoryDeck.some((p) => p.rightText === 'الجول')).toBe(true);

    // Helper extracts base questions cleanly for teacher cloning
    const cloned = convertLessonToEditableCustomArcade({
      lesson: lessonWithCustom,
      lessonQuestions: baseQuestions,
    });
    expect(cloned.choiceItems).toHaveLength(1);
    expect(cloned.memoryPairs.length).toBeGreaterThanOrEqual(1);

    // Persists inside IndexedDB and curriculum export
    await storage.seedIfEmpty(INITIAL_DEMO_CURRICULUM);
    await storage.saveLesson(lessonWithCustom);
    const exported = await storage.exportCurriculum();
    const saved = exported.lessons.find((l) => l.id === 'lesson_custom_arc');
    expect(saved?.customArcade?.customChoiceItems).toHaveLength(2);
    expect(saved?.customArcade?.customMemoryPairs).toHaveLength(2);
  });
});
