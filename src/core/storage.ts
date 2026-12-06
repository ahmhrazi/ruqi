/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  AdminSecurityConfig,
  AppSettings,
  BackupBundle,
  CurriculumSnapshot,
  Grade,
  Lesson,
  LessonProgress,
  MistakeRecord,
  PreseedBundle,
  Question,
  QuizAttempt,
  StudentProfile,
  StudentWorkspaceRecord,
  Subject,
  Unit,
  UnlockedAchievement,
} from './types';

export const DB_NAME = 'midad_offline_edu_db';
export const DB_VERSION = 2;
export const SCHEMA_VERSION = 1;

export const STORES = {
  SUBJECTS: 'subjects',
  GRADES: 'grades',
  UNITS: 'units',
  LESSONS: 'lessons',
  QUESTIONS: 'questions',
  LESSON_PROGRESS: 'lesson_progress',
  QUIZ_ATTEMPTS: 'quiz_attempts',
  MISTAKES: 'mistakes',
  ACHIEVEMENTS: 'achievements',
  PROFILE: 'profile',
  SETTINGS: 'settings',
  STUDENT_WORKSPACES: 'student_workspaces',
} as const;

export const DEFAULT_STUDENT_PROFILE: StudentProfile = {
  id: 'default',
  name: 'مستكشف المعرفة',
  avatarId: 'compass',
  totalPoints: 0,
  currentStreakDays: 0,
  lastActiveDate: '',
  hasCompletedTour: false,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'default',
  soundEnabled: true,
  soundPack: 'classic_chime',
  activeProfileId: 'default',
  skipWelcomeGate: false,
  readingFontScale: 'normal',
  readingDimEnabled: false,
  defaultQuestionTimeSeconds: 0,
  defaultQuizQuestionCount: 10,
  defaultDifficultyFilter: 'all',
  adminPinEnabled: true,
  adminPinCode: '',
};

export const PRESET_LOCK_VERSION = 2;

// Pre-hashed salted PBKDF2-SHA256 Owner lock + Ed25519 PUBLIC verification key only
// (never stores plaintext passcode or private signing key)
export const PRESET_OWNER_SECURITY: AdminSecurityConfig = {
  ownerName: 'المشرف العام',
  ownerPasscodeSalt: '2fd41b0ab1b841e82105ecebb1742629',
  ownerPasscodeHash:
    'pbkdf2:92d5a695b082cbb14aee9f216e9a37c226820d7eaf84b2773a3906d21e28c2c8',
  ownerClaimedAt: 1764796900000,
  presetLockVersion: PRESET_LOCK_VERSION,
  signingPublicKeyHex: '43b7a6def4a95f3960248834c1d8e08b12b995773dc69a3f32ff0e24427bcd67',
  adminUsers: [],
};

function createPresetOwnerSecurity(): AdminSecurityConfig {
  return {
    ...PRESET_OWNER_SECURITY,
    adminUsers: [],
  };
}

export function createEntityId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEVICE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateDeviceId(): string {
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => DEVICE_ALPHABET[b % DEVICE_ALPHABET.length]);
  return `RQ-DEV-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB غير مدعوم في هذا المتصفح.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORES.SUBJECTS)) {
        db.createObjectStore(STORES.SUBJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.GRADES)) {
        const grades = db.createObjectStore(STORES.GRADES, { keyPath: 'id' });
        grades.createIndex('subjectId', 'subjectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.UNITS)) {
        const units = db.createObjectStore(STORES.UNITS, { keyPath: 'id' });
        units.createIndex('gradeId', 'gradeId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.LESSONS)) {
        const lessons = db.createObjectStore(STORES.LESSONS, { keyPath: 'id' });
        lessons.createIndex('unitId', 'unitId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.QUESTIONS)) {
        const questions = db.createObjectStore(STORES.QUESTIONS, { keyPath: 'id' });
        questions.createIndex('lessonId', 'lessonId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.LESSON_PROGRESS)) {
        db.createObjectStore(STORES.LESSON_PROGRESS, { keyPath: 'lessonId' });
      }
      if (!db.objectStoreNames.contains(STORES.QUIZ_ATTEMPTS)) {
        db.createObjectStore(STORES.QUIZ_ATTEMPTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.MISTAKES)) {
        db.createObjectStore(STORES.MISTAKES, { keyPath: 'questionId' });
      }
      if (!db.objectStoreNames.contains(STORES.ACHIEVEMENTS)) {
        db.createObjectStore(STORES.ACHIEVEMENTS, { keyPath: 'achievementId' });
      }
      if (!db.objectStoreNames.contains(STORES.PROFILE)) {
        db.createObjectStore(STORES.PROFILE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
        db.createObjectStore(STORES.SETTINGS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.STUDENT_WORKSPACES)) {
        db.createObjectStore(STORES.STUDENT_WORKSPACES, { keyPath: 'profileId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('تعذر فتح قاعدة البيانات المحلية.'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function getByKey<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function putRecord<T>(storeName: string, record: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function putManyRecords<T>(storeName: string, records: T[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of records) {
      store.put(item);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function deleteByKeys(storeName: string, keys: IDBValidKey[]): Promise<void> {
  if (keys.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const k of keys) {
      store.delete(k);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function clearStores(storeNames: string[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export interface FullAppState {
  subjects: Subject[];
  grades: Grade[];
  units: Unit[];
  lessons: Lesson[];
  questions: Question[];
  lessonProgress: LessonProgress[];
  attempts: QuizAttempt[];
  mistakes: MistakeRecord[];
  achievements: UnlockedAchievement[];
  profile: StudentProfile;
  profiles: StudentProfile[];
  settings: AppSettings;
}

export const storage = {
  async loadAll(explicitProfileId?: string): Promise<FullAppState> {
    const [
      subjects,
      grades,
      units,
      lessons,
      questions,
      allProfiles,
      settingsRecord,
    ] = await Promise.all([
      getAllFromStore<Subject>(STORES.SUBJECTS),
      getAllFromStore<Grade>(STORES.GRADES),
      getAllFromStore<Unit>(STORES.UNITS),
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
      getAllFromStore<StudentProfile>(STORES.PROFILE),
      getByKey<AppSettings>(STORES.SETTINGS, 'default'),
    ]);

    const needsDeviceId = !settingsRecord?.deviceId;
    const needsPresetOwnerMigration = Boolean(
      !settingsRecord?.adminSecurity?.ownerPasscodeHash ||
        !settingsRecord?.adminSecurity?.ownerPasscodeSalt ||
        !settingsRecord?.adminSecurity?.signingPublicKeyHex ||
        (settingsRecord?.adminSecurity?.presetLockVersion ?? 0) < PRESET_LOCK_VERSION
    );
    const keepMatchingPrivateKey =
      settingsRecord?.adminSecurity?.signingPublicKeyHex === PRESET_OWNER_SECURITY.signingPublicKeyHex
        ? settingsRecord?.adminSecurity?.signingPrivateKeyHex
        : undefined;
    const resolvedSecurity: AdminSecurityConfig = needsPresetOwnerMigration
      ? {
          ...(settingsRecord?.adminSecurity ?? {}),
          ...createPresetOwnerSecurity(),
          signingPrivateKeyHex: keepMatchingPrivateKey,
          adminUsers: settingsRecord?.adminSecurity?.adminUsers ?? [],
        }
      : settingsRecord!.adminSecurity!;

    const settings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...(settingsRecord ?? {}),
      adminPinEnabled: true,
      adminPinCode: '',
      deviceId: settingsRecord?.deviceId || generateDeviceId(),
      adminSecurity: resolvedSecurity,
    };
    if (needsDeviceId || needsPresetOwnerMigration) {
      await putRecord(STORES.SETTINGS, settings);
    }
    const profiles = allProfiles.length > 0 ? allProfiles : [{ ...DEFAULT_STUDENT_PROFILE }];
    const targetProfileId = explicitProfileId ?? settings.activeProfileId ?? 'default';
    const activeProfile =
      profiles.find((p) => p.id === targetProfileId) ??
      profiles[0] ?? { ...DEFAULT_STUDENT_PROFILE };

    let lessonProgress: LessonProgress[] = [];
    let attempts: QuizAttempt[] = [];
    let mistakes: MistakeRecord[] = [];
    let achievements: UnlockedAchievement[] = [];

    if (activeProfile.id === 'default') {
      [lessonProgress, attempts, mistakes, achievements] = await Promise.all([
        getAllFromStore<LessonProgress>(STORES.LESSON_PROGRESS),
        getAllFromStore<QuizAttempt>(STORES.QUIZ_ATTEMPTS),
        getAllFromStore<MistakeRecord>(STORES.MISTAKES),
        getAllFromStore<UnlockedAchievement>(STORES.ACHIEVEMENTS),
      ]);
    } else {
      const workspace = await getByKey<StudentWorkspaceRecord>(
        STORES.STUDENT_WORKSPACES,
        activeProfile.id
      );
      if (workspace) {
        lessonProgress = workspace.lessonProgress ?? [];
        attempts = workspace.attempts ?? [];
        mistakes = workspace.mistakes ?? [];
        achievements = workspace.achievements ?? [];
      }
    }

    return {
      subjects: [...subjects].sort((a, b) => a.order - b.order),
      grades: [...grades].sort((a, b) => a.order - b.order),
      units: [...units].sort((a, b) => a.order - b.order),
      lessons: [...lessons].sort((a, b) => a.order - b.order),
      questions: [...questions].sort((a, b) => a.order - b.order),
      lessonProgress,
      attempts: [...attempts].sort((a, b) => b.completedAt - a.completedAt),
      mistakes,
      achievements,
      profile: activeProfile,
      profiles,
      settings,
    };
  },

  async seedIfEmpty(initialData: CurriculumSnapshot): Promise<boolean> {
    const existingSubjects = await getAllFromStore<Subject>(STORES.SUBJECTS);
    if (existingSubjects.length > 0) {
      return false;
    }
    await this.importCurriculum(initialData, 'replace');
    const existingProfile = await getByKey<StudentProfile>(STORES.PROFILE, 'default');
    if (!existingProfile) {
      await putRecord(STORES.PROFILE, {
        ...DEFAULT_STUDENT_PROFILE,
        activeSubjectId: initialData.subjects[0]?.id,
        activeGradeId: initialData.grades[0]?.id,
      });
    }
    const existingSettings = await getByKey<AppSettings>(STORES.SETTINGS, 'default');
    if (!existingSettings) {
      await putRecord(STORES.SETTINGS, {
        ...DEFAULT_APP_SETTINGS,
        deviceId: generateDeviceId(),
        adminSecurity: createPresetOwnerSecurity(),
      });
    } else if (
      !existingSettings.adminSecurity?.ownerPasscodeHash ||
      !existingSettings.adminSecurity?.ownerPasscodeSalt ||
      !existingSettings.adminSecurity?.signingPublicKeyHex ||
      (existingSettings.adminSecurity?.presetLockVersion ?? 0) < PRESET_LOCK_VERSION
    ) {
      const keepMatchingPrivateKey =
        existingSettings.adminSecurity?.signingPublicKeyHex ===
        PRESET_OWNER_SECURITY.signingPublicKeyHex
          ? existingSettings.adminSecurity?.signingPrivateKeyHex
          : undefined;
      await putRecord(STORES.SETTINGS, {
        ...existingSettings,
        adminPinEnabled: true,
        adminPinCode: '',
        deviceId: existingSettings.deviceId || generateDeviceId(),
        adminSecurity: {
          ...(existingSettings.adminSecurity ?? {}),
          ...createPresetOwnerSecurity(),
          signingPrivateKeyHex: keepMatchingPrivateKey,
          adminUsers: existingSettings.adminSecurity?.adminUsers ?? [],
        },
      });
    }
    return true;
  },

  async replaceLegacyDemoIfUntouched(nextDefault: CurriculumSnapshot): Promise<boolean> {
    const [subjects, units, lessons, questions, profiles] = await Promise.all([
      getAllFromStore<Subject>(STORES.SUBJECTS),
      getAllFromStore<Unit>(STORES.UNITS),
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
      getAllFromStore<StudentProfile>(STORES.PROFILE),
    ]);

    const LEGACY_DEMO_TS = 1764500000000;
    const isUntouchedLegacyDemo =
      subjects.length === 1 &&
      subjects[0].id === 'subj_history_demo' &&
      subjects[0].isDemo === true &&
      subjects[0].updatedAt === LEGACY_DEMO_TS &&
      units.length > 0 &&
      units.every((u) => u.isDemo === true && u.updatedAt === LEGACY_DEMO_TS) &&
      lessons.length > 0 &&
      lessons.every((l) => l.isDemo === true && l.updatedAt === LEGACY_DEMO_TS) &&
      questions.every((q) => q.updatedAt === LEGACY_DEMO_TS);

    if (!isUntouchedLegacyDemo) {
      return false;
    }

    await this.importCurriculum(nextDefault, 'replace');

    const defaultSubjId = nextDefault.subjects[0]?.id;
    const defaultGradeId = nextDefault.grades[0]?.id;
    const updatedProfiles = profiles
      .filter((p) => !p.activeSubjectId || p.activeSubjectId === 'subj_history_demo')
      .map((p) => ({
        ...p,
        activeSubjectId: defaultSubjId,
        activeGradeId: defaultGradeId,
      }));
    if (updatedProfiles.length > 0) {
      await putManyRecords(STORES.PROFILE, updatedProfiles);
    }

    return true;
  },

  // Curriculum CRUD
  async saveSubject(subject: Subject): Promise<void> {
    await putRecord(STORES.SUBJECTS, subject);
  },

  async saveGrade(grade: Grade): Promise<void> {
    await putRecord(STORES.GRADES, grade);
  },

  async saveUnit(unit: Unit): Promise<void> {
    await putRecord(STORES.UNITS, unit);
  },

  async saveUnitsOrder(units: Unit[]): Promise<void> {
    await putManyRecords(STORES.UNITS, units);
  },

  async saveLesson(lesson: Lesson): Promise<void> {
    await putRecord(STORES.LESSONS, lesson);
  },

  async saveLessonsOrder(lessons: Lesson[]): Promise<void> {
    await putManyRecords(STORES.LESSONS, lessons);
  },

  async saveQuestion(question: Question): Promise<void> {
    await putRecord(STORES.QUESTIONS, question);
  },

  async saveQuestionsOrder(questions: Question[]): Promise<void> {
    await putManyRecords(STORES.QUESTIONS, questions);
  },

  // Cascading Deletes
  async deleteSubjectCascade(subjectId: string): Promise<void> {
    const [grades, units, lessons, questions] = await Promise.all([
      getAllFromStore<Grade>(STORES.GRADES),
      getAllFromStore<Unit>(STORES.UNITS),
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
    ]);
    const gradeIds = grades.filter((g) => g.subjectId === subjectId).map((g) => g.id);
    const unitIds = units.filter((u) => gradeIds.includes(u.gradeId)).map((u) => u.id);
    const lessonIds = lessons.filter((l) => unitIds.includes(l.unitId)).map((l) => l.id);
    const questionIds = questions.filter((q) => lessonIds.includes(q.lessonId)).map((q) => q.id);

    await Promise.all([
      deleteByKeys(STORES.SUBJECTS, [subjectId]),
      deleteByKeys(STORES.GRADES, gradeIds),
      deleteByKeys(STORES.UNITS, unitIds),
      deleteByKeys(STORES.LESSONS, lessonIds),
      deleteByKeys(STORES.QUESTIONS, questionIds),
    ]);
  },

  async deleteGradeCascade(gradeId: string): Promise<void> {
    const [units, lessons, questions] = await Promise.all([
      getAllFromStore<Unit>(STORES.UNITS),
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
    ]);
    const unitIds = units.filter((u) => u.gradeId === gradeId).map((u) => u.id);
    const lessonIds = lessons.filter((l) => unitIds.includes(l.unitId)).map((l) => l.id);
    const questionIds = questions.filter((q) => lessonIds.includes(q.lessonId)).map((q) => q.id);

    await Promise.all([
      deleteByKeys(STORES.GRADES, [gradeId]),
      deleteByKeys(STORES.UNITS, unitIds),
      deleteByKeys(STORES.LESSONS, lessonIds),
      deleteByKeys(STORES.QUESTIONS, questionIds),
    ]);
  },

  async deleteUnitCascade(unitId: string): Promise<void> {
    const [lessons, questions] = await Promise.all([
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
    ]);
    const lessonIds = lessons.filter((l) => l.unitId === unitId).map((l) => l.id);
    const questionIds = questions.filter((q) => lessonIds.includes(q.lessonId)).map((q) => q.id);

    await Promise.all([
      deleteByKeys(STORES.UNITS, [unitId]),
      deleteByKeys(STORES.LESSONS, lessonIds),
      deleteByKeys(STORES.QUESTIONS, questionIds),
    ]);
  },

  async deleteLessonCascade(lessonId: string): Promise<void> {
    const questions = await getAllFromStore<Question>(STORES.QUESTIONS);
    const questionIds = questions.filter((q) => q.lessonId === lessonId).map((q) => q.id);

    await Promise.all([
      deleteByKeys(STORES.LESSONS, [lessonId]),
      deleteByKeys(STORES.QUESTIONS, questionIds),
    ]);
  },

  async deleteQuestion(questionId: string): Promise<void> {
    await deleteByKeys(STORES.QUESTIONS, [questionId]);
  },

  // Clone / Duplicate Lesson or Unit
  async duplicateLesson(lessonId: string): Promise<Lesson | null> {
    const lessons = await getAllFromStore<Lesson>(STORES.LESSONS);
    const source = lessons.find((l) => l.id === lessonId);
    if (!source) return null;

    const now = Date.now();
    const siblingCount = lessons.filter((l) => l.unitId === source.unitId).length;
    const newLessonId = createEntityId('lesson');
    const clonedLesson: Lesson = {
      ...source,
      id: newLessonId,
      title: `${source.title} (نسخة)`,
      order: siblingCount,
      learningCards: source.learningCards.map((c) => ({
        ...c,
        id: createEntityId('card'),
      })),
      createdAt: now,
      updatedAt: now,
    };

    const questions = await getAllFromStore<Question>(STORES.QUESTIONS);
    const sourceQuestions = questions.filter((q) => q.lessonId === lessonId);
    const clonedQuestions: Question[] = sourceQuestions.map((q) => ({
      ...q,
      id: createEntityId('q'),
      lessonId: newLessonId,
      createdAt: now,
      updatedAt: now,
    }));

    await putRecord(STORES.LESSONS, clonedLesson);
    await putManyRecords(STORES.QUESTIONS, clonedQuestions);
    return clonedLesson;
  },

  async duplicateUnit(unitId: string): Promise<Unit | null> {
    const [units, lessons, questions] = await Promise.all([
      getAllFromStore<Unit>(STORES.UNITS),
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
    ]);
    const sourceUnit = units.find((u) => u.id === unitId);
    if (!sourceUnit) return null;

    const now = Date.now();
    const siblingCount = units.filter((u) => u.gradeId === sourceUnit.gradeId).length;
    const newUnitId = createEntityId('unit');
    const clonedUnit: Unit = {
      ...sourceUnit,
      id: newUnitId,
      title: `${sourceUnit.title} (نسخة)`,
      order: siblingCount,
      createdAt: now,
      updatedAt: now,
    };

    const sourceLessons = lessons.filter((l) => l.unitId === unitId);
    const clonedLessons: Lesson[] = [];
    const clonedQuestions: Question[] = [];

    for (const lesson of sourceLessons) {
      const newLessonId = createEntityId('lesson');
      clonedLessons.push({
        ...lesson,
        id: newLessonId,
        unitId: newUnitId,
        learningCards: lesson.learningCards.map((c) => ({
          ...c,
          id: createEntityId('card'),
        })),
        createdAt: now,
        updatedAt: now,
      });

      const lessonQuestions = questions.filter((q) => q.lessonId === lesson.id);
      for (const q of lessonQuestions) {
        clonedQuestions.push({
          ...q,
          id: createEntityId('q'),
          lessonId: newLessonId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await putRecord(STORES.UNITS, clonedUnit);
    await putManyRecords(STORES.LESSONS, clonedLessons);
    await putManyRecords(STORES.QUESTIONS, clonedQuestions);
    return clonedUnit;
  },

  // Student Progress & Settings
  async _getOrInitWorkspace(profileId: string): Promise<StudentWorkspaceRecord> {
    const existing = await getByKey<StudentWorkspaceRecord>(STORES.STUDENT_WORKSPACES, profileId);
    return (
      existing ?? {
        profileId,
        lessonProgress: [],
        attempts: [],
        mistakes: [],
        achievements: [],
      }
    );
  },

  async saveLessonProgress(progress: LessonProgress, profileId = 'default'): Promise<void> {
    if (profileId === 'default') {
      await putRecord(STORES.LESSON_PROGRESS, progress);
      return;
    }
    const ws = await this._getOrInitWorkspace(profileId);
    const idx = ws.lessonProgress.findIndex((p) => p.lessonId === progress.lessonId);
    if (idx >= 0) ws.lessonProgress[idx] = progress;
    else ws.lessonProgress.push(progress);
    await putRecord(STORES.STUDENT_WORKSPACES, ws);
  },

  async saveQuizAttempt(attempt: QuizAttempt, profileId = 'default'): Promise<void> {
    if (profileId === 'default') {
      await putRecord(STORES.QUIZ_ATTEMPTS, attempt);
      return;
    }
    const ws = await this._getOrInitWorkspace(profileId);
    ws.attempts.push(attempt);
    await putRecord(STORES.STUDENT_WORKSPACES, ws);
  },

  async saveMistakes(mistakes: MistakeRecord[], profileId = 'default'): Promise<void> {
    if (profileId === 'default') {
      await putManyRecords(STORES.MISTAKES, mistakes);
      return;
    }
    const ws = await this._getOrInitWorkspace(profileId);
    const map = new Map(ws.mistakes.map((m) => [m.questionId, m]));
    for (const m of mistakes) map.set(m.questionId, m);
    ws.mistakes = Array.from(map.values());
    await putRecord(STORES.STUDENT_WORKSPACES, ws);
  },

  async saveAchievements(achievements: UnlockedAchievement[], profileId = 'default'): Promise<void> {
    if (profileId === 'default') {
      await putManyRecords(STORES.ACHIEVEMENTS, achievements);
      return;
    }
    const ws = await this._getOrInitWorkspace(profileId);
    const map = new Map(ws.achievements.map((a) => [a.achievementId, a]));
    for (const a of achievements) map.set(a.achievementId, a);
    ws.achievements = Array.from(map.values());
    await putRecord(STORES.STUDENT_WORKSPACES, ws);
  },

  async saveProfile(profile: StudentProfile): Promise<void> {
    await putRecord(STORES.PROFILE, profile);
  },

  async saveProfilePatch(profileId: string, patch: Partial<StudentProfile>): Promise<StudentProfile | null> {
    const current =
      (await getByKey<StudentProfile>(STORES.PROFILE, profileId)) ??
      (profileId === 'default' ? { ...DEFAULT_STUDENT_PROFILE } : undefined);
    if (!current) return null;
    const updated: StudentProfile = { ...current, ...patch, id: current.id };
    await putRecord(STORES.PROFILE, updated);
    return updated;
  },

  async createStudentProfile(input: {
    name: string;
    avatarId?: string;
    activeSubjectId?: string;
    activeGradeId?: string;
  }): Promise<StudentProfile> {
    const newProfile: StudentProfile = {
      id: createEntityId('stu'),
      name: input.name.trim() || 'طالب جديد',
      avatarId: input.avatarId ?? 'compass',
      totalPoints: 0,
      currentStreakDays: 0,
      lastActiveDate: '',
      activeSubjectId: input.activeSubjectId,
      activeGradeId: input.activeGradeId,
      hasCompletedTour: false,
    };
    await putRecord(STORES.PROFILE, newProfile);
    await putRecord(STORES.STUDENT_WORKSPACES, {
      profileId: newProfile.id,
      lessonProgress: [],
      attempts: [],
      mistakes: [],
      achievements: [],
    });
    const settings = (await getByKey<AppSettings>(STORES.SETTINGS, 'default')) ?? {
      ...DEFAULT_APP_SETTINGS,
    };
    await putRecord(STORES.SETTINGS, { ...settings, activeProfileId: newProfile.id });
    return newProfile;
  },

  async switchActiveProfile(profileId: string): Promise<void> {
    const settings = (await getByKey<AppSettings>(STORES.SETTINGS, 'default')) ?? {
      ...DEFAULT_APP_SETTINGS,
    };
    await putRecord(STORES.SETTINGS, { ...settings, activeProfileId: profileId });
  },

  async deleteStudentProfile(profileId: string): Promise<void> {
    if (profileId === 'default') return;
    await deleteByKeys(STORES.PROFILE, [profileId]);
    await deleteByKeys(STORES.STUDENT_WORKSPACES, [profileId]);
    const settings = (await getByKey<AppSettings>(STORES.SETTINGS, 'default')) ?? {
      ...DEFAULT_APP_SETTINGS,
    };
    if (settings.activeProfileId === profileId) {
      await putRecord(STORES.SETTINGS, { ...settings, activeProfileId: 'default' });
    }
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    await putRecord(STORES.SETTINGS, settings);
  },

  async saveSettingsPatch(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = (await getByKey<AppSettings>(STORES.SETTINGS, 'default')) ?? {
      ...DEFAULT_APP_SETTINGS,
    };
    const updated: AppSettings = { ...current, ...patch, id: 'default' };
    await putRecord(STORES.SETTINGS, updated);
    return updated;
  },

  // Import / Export & Backup
  async exportCurriculum(): Promise<CurriculumSnapshot> {
    const [subjects, grades, units, lessons, questions] = await Promise.all([
      getAllFromStore<Subject>(STORES.SUBJECTS),
      getAllFromStore<Grade>(STORES.GRADES),
      getAllFromStore<Unit>(STORES.UNITS),
      getAllFromStore<Lesson>(STORES.LESSONS),
      getAllFromStore<Question>(STORES.QUESTIONS),
    ]);
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: Date.now(),
      subjects,
      grades,
      units,
      lessons,
      questions,
    };
  },

  validateCurriculumSnapshot(raw: unknown): raw is CurriculumSnapshot {
    if (!raw || typeof raw !== 'object') return false;
    const data = raw as Record<string, unknown>;
    return (
      Array.isArray(data.subjects) &&
      Array.isArray(data.grades) &&
      Array.isArray(data.units) &&
      Array.isArray(data.lessons) &&
      Array.isArray(data.questions)
    );
  },

  async importCurriculum(
    snapshot: CurriculumSnapshot,
    mode: 'replace' | 'merge' = 'merge'
  ): Promise<void> {
    if (!this.validateCurriculumSnapshot(snapshot)) {
      throw new Error('ملف المنهج غير صالح أو يفتقد إلى الحقول الأساسية.');
    }
    if (mode === 'replace') {
      await clearStores([
        STORES.SUBJECTS,
        STORES.GRADES,
        STORES.UNITS,
        STORES.LESSONS,
        STORES.QUESTIONS,
      ]);
    }
    await Promise.all([
      putManyRecords(STORES.SUBJECTS, snapshot.subjects),
      putManyRecords(STORES.GRADES, snapshot.grades),
      putManyRecords(STORES.UNITS, snapshot.units),
      putManyRecords(STORES.LESSONS, snapshot.lessons),
      putManyRecords(STORES.QUESTIONS, snapshot.questions),
    ]);
  },

  async exportFullBackup(): Promise<BackupBundle> {
    const [state, workspaces, defProgress, defAttempts, defMistakes, defAchievements] =
      await Promise.all([
        this.loadAll(),
        getAllFromStore<StudentWorkspaceRecord>(STORES.STUDENT_WORKSPACES),
        getAllFromStore<LessonProgress>(STORES.LESSON_PROGRESS),
        getAllFromStore<QuizAttempt>(STORES.QUIZ_ATTEMPTS),
        getAllFromStore<MistakeRecord>(STORES.MISTAKES),
        getAllFromStore<UnlockedAchievement>(STORES.ACHIEVEMENTS),
      ]);

    const defaultWorkspace: StudentWorkspaceRecord =
      state.profile.id === 'default'
        ? {
            profileId: 'default',
            lessonProgress: state.lessonProgress,
            attempts: state.attempts,
            mistakes: state.mistakes,
            achievements: state.achievements,
          }
        : {
            profileId: 'default',
            lessonProgress: defProgress,
            attempts: defAttempts,
            mistakes: defMistakes,
            achievements: defAchievements,
          };

    return {
      schemaVersion: SCHEMA_VERSION,
      kind: 'full_backup',
      exportedAt: Date.now(),
      curriculum: {
        schemaVersion: SCHEMA_VERSION,
        exportedAt: Date.now(),
        subjects: state.subjects,
        grades: state.grades,
        units: state.units,
        lessons: state.lessons,
        questions: state.questions,
      },
      student: {
        profile: state.profile,
        profiles: state.profiles,
        workspaces,
        defaultWorkspace,
        lessonProgress: state.lessonProgress,
        attempts: state.attempts,
        mistakes: state.mistakes,
        achievements: state.achievements,
        settings: state.settings,
      },
    };
  },

  validateBackupBundle(raw: unknown): raw is BackupBundle {
    if (!raw || typeof raw !== 'object') return false;
    const data = raw as Record<string, unknown>;
    if (data.kind !== 'full_backup') return false;
    if (!this.validateCurriculumSnapshot(data.curriculum)) return false;
    if (!data.student || typeof data.student !== 'object') return false;
    return true;
  },

  async importFullBackup(bundle: BackupBundle): Promise<void> {
    if (!this.validateBackupBundle(bundle)) {
      throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
    }

    const existingDeviceSettings = await getByKey<AppSettings>(STORES.SETTINGS, 'default');
    // Clear all stores safely only AFTER validation passes
    await clearStores(Object.values(STORES));

    const restoredProfile = bundle.student.profile ?? { ...DEFAULT_STUDENT_PROFILE };
    const restoredSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...(bundle.student.settings ?? {}),
      adminPinEnabled: true,
      adminPinCode: '',
      deviceId:
        existingDeviceSettings?.deviceId ||
        bundle.student.settings?.deviceId ||
        generateDeviceId(),
    };

    const profilesMap = new Map<string, StudentProfile>();
    if (Array.isArray(bundle.student.profiles)) {
      for (const p of bundle.student.profiles) {
        profilesMap.set(p.id, p);
      }
    }
    profilesMap.set(restoredProfile.id, restoredProfile);
    if (!profilesMap.has('default')) {
      profilesMap.set('default', { ...DEFAULT_STUDENT_PROFILE });
    }

    const defWs: StudentWorkspaceRecord =
      bundle.student.defaultWorkspace ??
      (restoredProfile.id === 'default'
        ? {
            profileId: 'default',
            lessonProgress: bundle.student.lessonProgress ?? [],
            attempts: bundle.student.attempts ?? [],
            mistakes: bundle.student.mistakes ?? [],
            achievements: bundle.student.achievements ?? [],
          }
        : {
            profileId: 'default',
            lessonProgress: [],
            attempts: [],
            mistakes: [],
            achievements: [],
          });

    const workspacesMap = new Map<string, StudentWorkspaceRecord>();
    if (Array.isArray(bundle.student.workspaces)) {
      for (const ws of bundle.student.workspaces) {
        if (ws.profileId !== 'default') {
          workspacesMap.set(ws.profileId, ws);
        }
      }
    }
    if (restoredProfile.id !== 'default') {
      workspacesMap.set(restoredProfile.id, {
        profileId: restoredProfile.id,
        lessonProgress: bundle.student.lessonProgress ?? [],
        attempts: bundle.student.attempts ?? [],
        mistakes: bundle.student.mistakes ?? [],
        achievements: bundle.student.achievements ?? [],
      });
    }

    await this.importCurriculum(bundle.curriculum, 'merge');
    await Promise.all([
      putManyRecords(STORES.PROFILE, Array.from(profilesMap.values())),
      putRecord(STORES.SETTINGS, restoredSettings),
      putManyRecords(STORES.LESSON_PROGRESS, defWs.lessonProgress ?? []),
      putManyRecords(STORES.QUIZ_ATTEMPTS, defWs.attempts ?? []),
      putManyRecords(STORES.MISTAKES, defWs.mistakes ?? []),
      putManyRecords(STORES.ACHIEVEMENTS, defWs.achievements ?? []),
      putManyRecords(STORES.STUDENT_WORKSPACES, Array.from(workspacesMap.values())),
    ]);
  },

  async resetStudentProgressOnly(profileId = 'default'): Promise<void> {
    if (profileId === 'default') {
      await clearStores([
        STORES.LESSON_PROGRESS,
        STORES.QUIZ_ATTEMPTS,
        STORES.MISTAKES,
        STORES.ACHIEVEMENTS,
      ]);
      const existing = await getByKey<StudentProfile>(STORES.PROFILE, 'default');
      await putRecord(STORES.PROFILE, {
        ...DEFAULT_STUDENT_PROFILE,
        name: existing?.name ?? DEFAULT_STUDENT_PROFILE.name,
        avatarId: existing?.avatarId ?? DEFAULT_STUDENT_PROFILE.avatarId,
        activeSubjectId: existing?.activeSubjectId,
        activeGradeId: existing?.activeGradeId,
        hasCompletedTour: existing?.hasCompletedTour ?? false,
      });
      return;
    }

    const existing = await getByKey<StudentProfile>(STORES.PROFILE, profileId);
    if (existing) {
      await putRecord(STORES.PROFILE, {
        ...existing,
        totalPoints: 0,
        currentStreakDays: 0,
        lastActiveDate: '',
      });
    }
    await putRecord(STORES.STUDENT_WORKSPACES, {
      profileId,
      lessonProgress: [],
      attempts: [],
      mistakes: [],
      achievements: [],
    });
  },

  async exportPreseedBundle(options?: { targetUserId?: string }): Promise<PreseedBundle> {
    const [curriculum, settingsRecord] = await Promise.all([
      this.exportCurriculum(),
      getByKey<AppSettings>(STORES.SETTINGS, 'default'),
    ]);

    const security = settingsRecord?.adminSecurity;
    if (!security || !security.ownerPasscodeHash || !security.ownerPasscodeSalt) {
      throw new Error('يجب تعيين رمز المشرف العام أولاً قبل تصدير حزمة التجهيز المسبق.');
    }

    const targetId = options?.targetUserId;
    const filteredUsers = targetId
      ? security.adminUsers.filter((u) => u.id === targetId)
      : security.adminUsers;

    if (targetId && filteredUsers.length === 0) {
      throw new Error('المستخدم الإداري المحدد غير موجود.');
    }

    let scopedCurriculum = curriculum;
    const targetUser = targetId ? filteredUsers[0] : undefined;
    if (targetUser && targetUser.scopeMode === 'restricted') {
      const explicitGrades = new Set(targetUser.allowedGradeIds ?? []);
      const explicitSubjects = new Set(targetUser.allowedSubjectIds ?? []);

      const allowedGradeIds = new Set<string>(
        explicitGrades.size > 0
          ? curriculum.grades.filter((g) => explicitGrades.has(g.id)).map((g) => g.id)
          : curriculum.grades.filter((g) => explicitSubjects.has(g.subjectId)).map((g) => g.id)
      );
      const allowedSubjectIds = new Set<string>([
        ...explicitSubjects,
        ...curriculum.grades.filter((g) => allowedGradeIds.has(g.id)).map((g) => g.subjectId),
      ]);

      const scopedSubjects = curriculum.subjects.filter((s) => allowedSubjectIds.has(s.id));
      const scopedGrades = curriculum.grades.filter((g) => allowedGradeIds.has(g.id));
      const scopedUnits = curriculum.units.filter((u) => allowedGradeIds.has(u.gradeId));
      const allowedUnitIds = new Set(scopedUnits.map((u) => u.id));
      const scopedLessons = curriculum.lessons.filter((l) => allowedUnitIds.has(l.unitId));
      const allowedLessonIds = new Set(scopedLessons.map((l) => l.id));
      const scopedQuestions = curriculum.questions.filter((q) =>
        allowedLessonIds.has(q.lessonId)
      );

      scopedCurriculum = {
        ...curriculum,
        subjects: scopedSubjects,
        grades: scopedGrades,
        units: scopedUnits,
        lessons: scopedLessons,
        questions: scopedQuestions,
      };
    }

    const sanitizedUsers = filteredUsers.map((u) => ({
      ...u,
      lastActivatedDeviceId: undefined,
      usageCount: 0,
      lastUsedAt: undefined,
    }));

    return {
      schemaVersion: SCHEMA_VERSION,
      kind: 'ruqi_preseed',
      exportedAt: Date.now(),
      issuedToName: targetId ? filteredUsers[0]?.name : undefined,
      curriculum: scopedCurriculum,
      adminSecurity: {
        ownerName: security.ownerName,
        ownerPasscodeSalt: security.ownerPasscodeSalt,
        ownerPasscodeHash: security.ownerPasscodeHash,
        ownerClaimedAt: security.ownerClaimedAt,
        presetLockVersion: security.presetLockVersion ?? PRESET_LOCK_VERSION,
        signingPublicKeyHex: security.signingPublicKeyHex,
        // signingPrivateKeyHex is strictly kept on Owner's machine and NEVER exported in ruqi-seed.json
        adminUsers: sanitizedUsers,
      },
      gameSettings: {
        soundEnabled: settingsRecord?.soundEnabled ?? DEFAULT_APP_SETTINGS.soundEnabled,
        soundPack: settingsRecord?.soundPack ?? DEFAULT_APP_SETTINGS.soundPack,
        defaultQuestionTimeSeconds:
          settingsRecord?.defaultQuestionTimeSeconds ??
          DEFAULT_APP_SETTINGS.defaultQuestionTimeSeconds,
        defaultQuizQuestionCount:
          settingsRecord?.defaultQuizQuestionCount ?? DEFAULT_APP_SETTINGS.defaultQuizQuestionCount,
        defaultDifficultyFilter:
          settingsRecord?.defaultDifficultyFilter ?? DEFAULT_APP_SETTINGS.defaultDifficultyFilter,
        skipWelcomeGate: settingsRecord?.skipWelcomeGate ?? false,
      },
    };
  },

  validatePreseedBundle(raw: unknown): raw is PreseedBundle {
    if (!raw || typeof raw !== 'object') return false;
    const data = raw as Record<string, unknown>;
    if (data.kind !== 'ruqi_preseed') return false;
    if (!this.validateCurriculumSnapshot(data.curriculum)) return false;
    if (!data.adminSecurity || typeof data.adminSecurity !== 'object') return false;
    const sec = data.adminSecurity as Record<string, unknown>;
    return (
      typeof sec.ownerPasscodeHash === 'string' &&
      sec.ownerPasscodeHash.length > 0 &&
      typeof sec.ownerPasscodeSalt === 'string' &&
      sec.ownerPasscodeSalt.length > 0 &&
      Array.isArray(sec.adminUsers)
    );
  },

  async seedFromPreseedIfEmpty(preseed: PreseedBundle): Promise<boolean> {
    if (!this.validatePreseedBundle(preseed)) {
      return false;
    }
    const [existingSubjects, existingSettings] = await Promise.all([
      getAllFromStore<Subject>(STORES.SUBJECTS),
      getByKey<AppSettings>(STORES.SETTINGS, 'default'),
    ]);

    const alreadyHasCurriculum = existingSubjects.length > 0;
    const alreadyHasOwner = Boolean(
      existingSettings?.adminSecurity?.ownerPasscodeHash &&
        existingSettings?.adminSecurity?.ownerPasscodeSalt
    );

    if (alreadyHasCurriculum || alreadyHasOwner) {
      return false;
    }

    await this.importCurriculum(preseed.curriculum, 'replace');

    const existingProfile = await getByKey<StudentProfile>(STORES.PROFILE, 'default');
    if (!existingProfile) {
      await putRecord(STORES.PROFILE, {
        ...DEFAULT_STUDENT_PROFILE,
        activeSubjectId: preseed.curriculum.subjects[0]?.id,
        activeGradeId: preseed.curriculum.grades[0]?.id,
      });
    }

    const nextSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...(existingSettings ?? {}),
      ...(preseed.gameSettings ?? {}),
      id: 'default',
      adminPinEnabled: true,
      adminPinCode: '',
      deviceId: existingSettings?.deviceId || generateDeviceId(),
      lastPreseedSyncAt:
        typeof preseed.exportedAt === 'number' && Number.isFinite(preseed.exportedAt)
          ? preseed.exportedAt
          : Date.now(),
      adminSecurity: {
        ...preseed.adminSecurity,
        signingPrivateKeyHex: undefined,
      },
    };
    await putRecord(STORES.SETTINGS, nextSettings);
    return true;
  },

  async syncFromPreseedIfNewer(preseed: PreseedBundle): Promise<boolean> {
    if (!this.validatePreseedBundle(preseed)) {
      return false;
    }

    const [existingSubjects, existingSettings] = await Promise.all([
      getAllFromStore<Subject>(STORES.SUBJECTS),
      getByKey<AppSettings>(STORES.SETTINGS, 'default'),
    ]);

    const alreadyHasCurriculum = existingSubjects.length > 0;
    const alreadyHasOwner = Boolean(
      existingSettings?.adminSecurity?.ownerPasscodeHash &&
        existingSettings?.adminSecurity?.ownerPasscodeSalt
    );

    if (!alreadyHasCurriculum && !alreadyHasOwner) {
      return this.seedFromPreseedIfEmpty(preseed);
    }

    const remoteExportedAt =
      typeof preseed.exportedAt === 'number' && Number.isFinite(preseed.exportedAt)
        ? preseed.exportedAt
        : 0;
    const lastSyncedAt = existingSettings?.lastPreseedSyncAt ?? 0;

    if (remoteExportedAt <= lastSyncedAt) {
      return false;
    }

    await this.importCurriculum(preseed.curriculum, 'merge');
    await this.saveSettingsPatch({
      lastPreseedSyncAt: remoteExportedAt,
    });
    return true;
  },

  extractStudentCurriculumSnapshot(raw: unknown): CurriculumSnapshot {
    if (!raw || typeof raw !== 'object') {
      throw new Error('الملف المحدد غير صالح أو تالف.');
    }
    const obj = raw as Record<string, unknown>;
    if (obj.kind === 'full_backup') {
      throw new Error('ملف النسخة الاحتياطية الكاملة مخصص للمشرف العام فقط؛ اطلب من المعلم ملف المنهج JSON.');
    }

    let snapshot: CurriculumSnapshot;
    if (this.validatePreseedBundle(raw)) {
      snapshot = raw.curriculum;
    } else if (this.validateCurriculumSnapshot(raw)) {
      snapshot = raw;
    } else {
      throw new Error('هذا الملف ليس ملف منهج صالحاً. اطلب من المعلم ملف المنهج بصيغة JSON.');
    }

    const totalEntities =
      snapshot.subjects.length +
      snapshot.grades.length +
      snapshot.units.length +
      snapshot.lessons.length +
      snapshot.questions.length;

    if (totalEntities === 0) {
      throw new Error('ملف المنهج فارغ ولا يحتوي على مواد أو دروس.');
    }

    return snapshot;
  },
};
