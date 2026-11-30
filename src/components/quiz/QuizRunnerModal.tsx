/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Clock,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ACHIEVEMENT_CATALOG, gradeQuestion } from '../../core/engine';
import { soundEffects } from '../../core/sound';
import type {
  GameModeId,
  GradeResult,
  Question,
  QuestionAttemptDetail,
  SoundPackId,
  StudentAnswer,
  UnlockedAchievement,
} from '../../core/types';
import { QuestionPlayer } from './QuestionPlayer';

interface QuizRunnerModalProps {
  open: boolean;
  title: string;
  mode: GameModeId;
  questions: Question[];
  timePerQuestionSeconds: number;
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onToggleSound?: (next: boolean) => void;
  lessonId?: string;
  unitId?: string;
  subjectId?: string;
  onComplete: (params: {
    mode: GameModeId;
    lessonId?: string;
    unitId?: string;
    subjectId?: string;
    details: QuestionAttemptDetail[];
  }) => Promise<{
    newlyUnlocked: UnlockedAchievement[];
    accuracyPercent: number;
    earnedPoints: number;
  }>;
  onClose: () => void;
}

export const QuizRunnerModal: React.FC<QuizRunnerModalProps> = ({
  open,
  title,
  mode,
  questions,
  timePerQuestionSeconds,
  soundEnabled,
  soundPack = 'classic_chime',
  onToggleSound,
  lessonId,
  unitId,
  subjectId,
  onComplete,
  onClose,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [submittedResult, setSubmittedResult] = useState<GradeResult | null>(null);
  const [details, setDetails] = useState<QuestionAttemptDetail[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(timePerQuestionSeconds);
  const [consecutiveCorrect, setConsecutiveCorrect] = useState(0);
  const [completingSummary, setCompletingSummary] = useState(false);
  const [summary, setSummary] = useState<{
    newlyUnlocked: UnlockedAchievement[];
    accuracyPercent: number;
    earnedPoints: number;
    correctCount: number;
  } | null>(null);
  const questionStartRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!open) return;
    setCurrentIndex(0);
    setSubmittedResult(null);
    setDetails([]);
    setSummary(null);
    setCompletingSummary(false);
    setConsecutiveCorrect(0);
    setSecondsLeft(timePerQuestionSeconds);
    questionStartRef.current = Date.now();
  }, [open, questions, timePerQuestionSeconds]);

  // Per-question countdown timer when configured > 0
  useEffect(() => {
    if (!open || summary || submittedResult || timePerQuestionSeconds <= 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open, summary, submittedResult, currentIndex, timePerQuestionSeconds]);

  const currentQuestion = questions[currentIndex];

  // Auto-submit as gentle timeout when timer hits 0, and play soft tick for final 5 seconds
  useEffect(() => {
    if (
      open &&
      !summary &&
      !submittedResult &&
      timePerQuestionSeconds > 0 &&
      currentQuestion
    ) {
      if (secondsLeft > 0 && secondsLeft <= 5) {
        soundEffects.playTimerTick(soundEnabled);
      } else if (secondsLeft === 0) {
        handleSubmitAnswer({ type: 'custom', customType: 'timeout', value: null });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  if (!open) return null;

  if (questions.length === 0) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102D4B]/50 backdrop-blur-xs p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#E3DFD3] bg-[#F6F5F0] p-6 text-center shadow-xl">
          <p className="font-display text-lg font-bold text-[#102D4B]">
            لا توجد أسئلة مطابقة لهذا الخيار حالياً
          </p>
          <p className="mt-2 text-sm text-slate-600">
            يمكنك إضافة أسئلة جديدة لهذا الدرس من لوحة الإدارة أو اختيار تحدٍ آخر.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 min-h-[44px] rounded-xl bg-[#3287B8] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#276E98]"
          >
            حسناً
          </button>
        </div>
      </div>
    );
  }

  const handleSubmitAnswer = (answer: StudentAnswer) => {
    if (!currentQuestion || submittedResult) return;
    const result = gradeQuestion(currentQuestion, answer);
    const spent = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));

    if (result.isCorrect) {
      const nextStreak = consecutiveCorrect + 1;
      setConsecutiveCorrect(nextStreak);
      if (nextStreak >= 2) {
        soundEffects.playStreak(soundEnabled, soundPack);
      } else {
        soundEffects.playCorrect(soundEnabled, soundPack);
      }
    } else {
      setConsecutiveCorrect(0);
      soundEffects.playWrong(soundEnabled, soundPack);
    }

    setSubmittedResult(result);
    setDetails((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        questionPrompt: currentQuestion.prompt,
        questionType: currentQuestion.type,
        isCorrect: result.isCorrect,
        earnedPoints: result.earnedPoints,
        timeSpentSeconds: spent,
      },
    ]);
  };

  const handleNext = async () => {
    if (completingSummary) return;
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSubmittedResult(null);
      setSecondsLeft(timePerQuestionSeconds);
      questionStartRef.current = Date.now();
    } else {
      setCompletingSummary(true);
      try {
        const result = await onComplete({
          mode,
          lessonId,
          unitId,
          subjectId,
          details,
        });
        soundEffects.playCelebration(soundEnabled, soundPack);
        setSummary({
          ...result,
          correctCount: details.filter((d) => d.isCorrect).length,
        });
      } finally {
        setCompletingSummary(false);
      }
    }
  };

  const handleRetry = () => {
    setCurrentIndex(0);
    setSubmittedResult(null);
    setDetails([]);
    setSummary(null);
    setCompletingSummary(false);
    setConsecutiveCorrect(0);
    setSecondsLeft(timePerQuestionSeconds);
    questionStartRef.current = Date.now();
  };

  const progressPercent = Math.round(
    ((currentIndex + (submittedResult ? 1 : 0)) / questions.length) * 100
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-[#F6F5F0]">
      {/* Top Quiz Header */}
      <header className="sticky top-0 z-10 border-b border-[#E3DFD3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 truncate">{title}</p>
            {!summary && (
              <p className="font-display text-sm font-bold text-[#102D4B] tabular-nums">
                السؤال {currentIndex + 1} من {questions.length}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {!summary && timePerQuestionSeconds > 0 && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold tabular-nums ${
                  secondsLeft <= 5
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-[#E3DFD3] bg-[#F6F5F0] text-slate-700'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{secondsLeft} ث</span>
              </div>
            )}

            {onToggleSound && (
              <button
                type="button"
                onClick={() => onToggleSound(!soundEnabled)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E3DFD3] bg-white text-slate-600 hover:bg-slate-50"
                aria-label={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
                title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4 text-[#3287B8]" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E3DFD3] bg-white text-slate-600 hover:bg-slate-50"
              aria-label="خروج من الاختبار"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {!summary && (
          <div className="h-1.5 w-full bg-[#ECEAE2]">
            <div
              className="h-full bg-[#3287B8] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-3 sm:px-4 py-5 sm:py-8 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {!summary && currentQuestion && (
          <div className="rounded-3xl border border-[#E3DFD3] bg-white p-4 sm:p-8 shadow-xs">
            <QuestionPlayer
              question={currentQuestion}
              submittedResult={submittedResult}
              soundEnabled={soundEnabled}
              soundPack={soundPack}
              onSubmitAnswer={handleSubmitAnswer}
            />

            {submittedResult && (
              <div className="mt-6 flex justify-end border-t border-slate-100 pt-5">
                <button
                  type="button"
                  disabled={completingSummary}
                  onClick={handleNext}
                  className="min-h-[50px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#102D4B] px-8 py-3 font-display text-base font-bold text-white hover:bg-[#193F66] disabled:opacity-60 transition-colors"
                >
                  <span>
                    {completingSummary
                      ? 'جاري حفظ النتيجة...'
                      : currentIndex + 1 < questions.length
                      ? 'السؤال التالي'
                      : 'عرض النتيجة النهائية'}
                  </span>
                  <ArrowLeft className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        )}

        {summary && (
          <div className="rounded-3xl border border-[#E3DFD3] bg-white p-6 sm:p-10 text-center shadow-xs">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
              <Trophy className="h-10 w-10" />
            </div>

            <h2 className="mt-5 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
              {summary.accuracyPercent >= 80
                ? 'أداء ممتاز يا بطل!'
                : summary.accuracyPercent >= 50
                ? 'أحسنت! خطوة رائعة نحو الإتقان'
                : 'بداية جيدة! كل محاولة تزيدك خبرة'}
            </h2>

            <p className="mt-2 text-sm text-slate-600">
              تم حفظ نتيجتك وتحديث مستوى إتقانك في التقرير الشخصي.
            </p>

            <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-4">
                <p className="text-xs font-medium text-slate-500">الدقة</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#3287B8] tabular-nums">
                  {summary.accuracyPercent}%
                </p>
              </div>
              <div className="rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-4">
                <p className="text-xs font-medium text-slate-500">الإجابات الصحيحة</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                  {summary.correctCount} / {questions.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-4">
                <p className="text-xs font-medium text-slate-500">النقاط المكتسبة</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-amber-600 tabular-nums">
                  +{summary.earnedPoints}
                </p>
              </div>
            </div>

            {summary.newlyUnlocked.length > 0 && (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-right">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-900">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  <span>شارات جديدة فتحتها الآن:</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {summary.newlyUnlocked.map((item) => {
                    const def = ACHIEVEMENT_CATALOG.find((a) => a.id === item.achievementId);
                    return (
                      <div
                        key={item.achievementId}
                        className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        <Award className="h-4 w-4 text-amber-600" />
                        <span>{def?.title ?? item.achievementId}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRetry}
                className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
                إعادة المحاولة
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3287B8] px-8 py-3 text-sm font-bold text-white hover:bg-[#276E98]"
              >
                العودة إلى الدروس
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
