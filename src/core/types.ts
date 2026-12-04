/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CoreQuestionTypeId =
  | 'multiple_choice'
  | 'true_false'
  | 'order_events'
  | 'matching'
  | 'fill_blank'
  | 'image_choice';

export type QuestionTypeId = CoreQuestionTypeId | (string & {});

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface Subject {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  iconName: string;
  order: number;
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Grade {
  id: string;
  subjectId: string;
  name: string;
  description: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface Unit {
  id: string;
  gradeId: string;
  title: string;
  description: string;
  order: number;
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LearningCard {
  id: string;
  title: string;
  body: string;
  keyTakeaway?: string;
  mediaUrl?: string;
}

export type ArcadeChoiceGameTarget =
  | 'spin_wheel'
  | 'gameshow_quiz'
  | 'open_box'
  | 'balloon_pop';

export interface CustomArcadeChoiceQuestion {
  id: string;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  hint?: string;
  explanation?: string;
  points: number;
  /** When empty or omitted, applies to all 4 choice-based games */
  targetGames?: ArcadeChoiceGameTarget[];
}

export interface CustomArcadeMemoryPair {
  id: string;
  leftText: string;
  rightText: string;
  hint?: string;
}

export interface LessonArcadeConfig {
  choiceSourceMode?: 'merge' | 'custom_only';
  memorySourceMode?: 'merge' | 'custom_only';
  customChoiceItems: CustomArcadeChoiceQuestion[];
  customMemoryPairs: CustomArcadeMemoryPair[];
  updatedAt?: number;
}

export interface Lesson {
  id: string;
  unitId: string;
  title: string;
  summary: string;
  order: number;
  estimatedMinutes: number;
  isDemo?: boolean;
  learningCards: LearningCard[];
  customArcade?: LessonArcadeConfig;
  createdAt: number;
  updatedAt: number;
}

// Payloads for the 6 core question types
export interface MultipleChoicePayload {
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
}

export interface TrueFalsePayload {
  correctAnswer: boolean;
}

export interface OrderEventsPayload {
  // Stored in the correct chronological / logical order
  items: Array<{ id: string; text: string; hint?: string }>;
}

export interface MatchingPayload {
  pairs: Array<{ id: string; left: string; right: string }>;
}

export interface FillBlankPayload {
  // Prompt can contain ___ or {{blank}} marker
  acceptedAnswers: string[];
  wordBank?: string[];
  caseSensitive?: boolean;
}

export interface ImageChoicePayload {
  options: Array<{
    id: string;
    label: string;
    imageUrl: string;
  }>;
  correctOptionId: string;
}

export type QuestionPayloadMap = {
  multiple_choice: MultipleChoicePayload;
  true_false: TrueFalsePayload;
  order_events: OrderEventsPayload;
  matching: MatchingPayload;
  fill_blank: FillBlankPayload;
  image_choice: ImageChoicePayload;
};

export interface Question<T extends QuestionTypeId = QuestionTypeId> {
  id: string;
  lessonId: string;
  type: T;
  prompt: string;
  mediaUrl?: string;
  explanation: string;
  difficulty: DifficultyLevel;
  points: number;
  order: number;
  payload: T extends keyof QuestionPayloadMap ? QuestionPayloadMap[T] : Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

// Student answers shape per question type
export type StudentAnswer =
  | { type: 'multiple_choice'; selectedOptionId: string }
  | { type: 'true_false'; selectedValue: boolean }
  | { type: 'order_events'; orderedIds: string[] }
  | { type: 'matching'; matches: Record<string, string> } // leftPairId -> rightPairId
  | { type: 'fill_blank'; text: string }
  | { type: 'image_choice'; selectedOptionId: string }
  | { type: 'custom'; customType: string; value: unknown };

export interface GradeResult {
  isCorrect: boolean;
  scoreRatio: number; // 0 to 1
  earnedPoints: number;
  correctSummary: string;
}

// Student Progress & Reporting
export interface LessonProgress {
  lessonId: string;
  learningCompleted: boolean;
  attemptsCount: number;
  bestScorePercent: number;
  lastScorePercent: number;
  masteryLevel: number; // 0 - 100
  lastStudiedAt: number;
}

export interface QuestionAttemptDetail {
  questionId: string;
  questionPrompt: string;
  questionType: QuestionTypeId;
  isCorrect: boolean;
  earnedPoints: number;
  timeSpentSeconds: number;
}

export type GameModeId =
  | 'lesson_quiz'
  | 'timed_challenge'
  | 'practice'
  | 'mistakes_review'
  | 'unit_challenge'
  | 'spin_wheel'
  | 'memory_match'
  | 'gameshow_quiz'
  | 'open_box'
  | 'balloon_pop';

export interface QuizAttempt {
  id: string;
  lessonId?: string;
  unitId?: string;
  subjectId?: string;
  mode: GameModeId;
  totalQuestions: number;
  correctCount: number;
  earnedPoints: number;
  maxPoints: number;
  accuracyPercent: number;
  durationSeconds: number;
  details: QuestionAttemptDetail[];
  completedAt: number;
}

export interface MistakeRecord {
  questionId: string;
  lessonId: string;
  wrongCount: number;
  resolved: boolean;
  lastWrongAt: number;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  iconName: string;
  targetValue: number;
}

export interface UnlockedAchievement {
  achievementId: string;
  unlockedAt: number;
}

export interface StudentProfile {
  id: string;
  name: string;
  avatarId?: string;
  totalPoints: number;
  currentStreakDays: number;
  lastActiveDate: string; // YYYY-MM-DD
  activeSubjectId?: string;
  activeGradeId?: string;
  hasCompletedTour?: boolean;
}

export interface StudentWorkspaceRecord {
  profileId: string;
  lessonProgress: LessonProgress[];
  attempts: QuizAttempt[];
  mistakes: MistakeRecord[];
  achievements: UnlockedAchievement[];
}

export type SoundPackId = 'classic_chime' | 'arcade_playful' | 'wooden_calm';

export type ReadingFontScale = 'normal' | 'large' | 'xlarge';

export type AdminPermission =
  | 'curriculum_manage'
  | 'curriculum_transfer'
  | 'game_settings';

export interface AdminUserAccount {
  id: string;
  name: string;
  note?: string;
  codePrefix: string;
  codeSalt: string;
  codeHash: string;
  permissions: AdminPermission[];
  scopeMode?: 'all' | 'restricted';
  allowedSubjectIds?: string[];
  allowedGradeIds?: string[];
  deviceBound?: boolean;
  lastActivatedDeviceId?: string;
  status: 'active' | 'suspended';
  expiresAt?: number;
  usageCount: number;
  lastUsedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface AdminSecurityConfig {
  ownerName: string;
  ownerPasscodeSalt: string;
  ownerPasscodeHash: string;
  ownerClaimedAt?: number;
  presetLockVersion?: number;
  signingPublicKeyHex?: string;
  signingPrivateKeyHex?: string;
  adminUsers: AdminUserAccount[];
}

export type AdminSession =
  | {
      role: 'owner';
      displayName: string;
      permissions: AdminPermission[];
      authenticatedAt: number;
    }
  | {
      role: 'admin_user';
      userId: string;
      displayName: string;
      permissions: AdminPermission[];
      scopeMode: 'all' | 'restricted';
      allowedSubjectIds: string[];
      allowedGradeIds: string[];
      authenticatedAt: number;
    };

export interface AppSettings {
  id: 'default';
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  activeProfileId?: string;
  skipWelcomeGate?: boolean;
  readingFontScale?: ReadingFontScale;
  readingDimEnabled?: boolean;
  defaultQuestionTimeSeconds: number; // 0 = no timer
  defaultQuizQuestionCount: number;
  defaultDifficultyFilter: 'all' | DifficultyLevel;
  adminPinEnabled: boolean;
  adminPinCode: string; // Deprecated legacy field; kept empty
  adminSecurity?: AdminSecurityConfig;
  deviceId?: string;
  activatedDeviceTokens?: string[];
  lastPreseedSyncAt?: number;
}

export interface CurriculumSnapshot {
  schemaVersion: number;
  exportedAt: number;
  subjects: Subject[];
  grades: Grade[];
  units: Unit[];
  lessons: Lesson[];
  questions: Question[];
}

export interface BackupBundle {
  schemaVersion: number;
  kind: 'full_backup';
  exportedAt: number;
  curriculum: CurriculumSnapshot;
  student: {
    profile: StudentProfile;
    profiles?: StudentProfile[];
    workspaces?: StudentWorkspaceRecord[];
    defaultWorkspace?: StudentWorkspaceRecord;
    lessonProgress: LessonProgress[];
    attempts: QuizAttempt[];
    mistakes: MistakeRecord[];
    achievements: UnlockedAchievement[];
    settings: AppSettings;
  };
}

export interface PreseedBundle {
  schemaVersion: number;
  kind: 'ruqi_preseed';
  exportedAt: number;
  issuedToName?: string;
  curriculum: CurriculumSnapshot;
  adminSecurity: AdminSecurityConfig;
  gameSettings?: Pick<
    AppSettings,
    | 'soundEnabled'
    | 'soundPack'
    | 'defaultQuestionTimeSeconds'
    | 'defaultQuizQuestionCount'
    | 'defaultDifficultyFilter'
    | 'skipWelcomeGate'
  >;
}
