/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Flame, HelpCircle, Percent, Plus, Sparkles, XCircle } from 'lucide-react';
import type { ArcadeChoiceItem } from '../../core/arcadeGames';
import { soundEffects } from '../../core/sound';
import type { QuestionAttemptDetail, SoundPackId } from '../../core/types';

interface GameshowQuizGameProps {
  items: ArcadeChoiceItem[];
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onScoreChange?: (score: number) => void;
  onFinish: (details: QuestionAttemptDetail[]) => void;
}

const QUESTION_SECONDS = 20;

export const GameshowQuizGame: React.FC<GameshowQuizGameProps> = ({
  items,
  soundEnabled,
  soundPack = 'classic_chime',
  onScoreChange,
  onFinish,
}) => {
  const [index, setIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [eliminatedIds, setEliminatedIds] = useState<string[]>([]);
  const [hintVisible, setHintVisible] = useState(false);

  // One-time lifelines per game
  const [usedFiftyFifty, setUsedFiftyFifty] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const [usedExtraTime, setUsedExtraTime] = useState(false);

  const [details, setDetails] = useState<QuestionAttemptDetail[]>([]);

  const currentItem = items[index];
  const answered = selectedOptionId !== null || timedOut;
  const multiplier = streak >= 3 ? 3 : streak >= 1 ? 2 : 1;

  useEffect(() => {
    if (!currentItem || answered) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setTimedOut(true);
          setStreak(0);
          soundEffects.playWrong(soundEnabled, soundPack);
          setDetails((d) => [
            ...d,
            {
              questionId: currentItem.sourceQuestionId ?? currentItem.id,
              questionPrompt: currentItem.prompt,
              questionType: currentItem.questionType,
              isCorrect: false,
              earnedPoints: 0,
              timeSpentSeconds: QUESTION_SECONDS,
            },
          ]);
          return 0;
        }
        if (prev <= 5) {
          soundEffects.playTimerTick(soundEnabled);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [answered, currentItem, index, soundEnabled, soundPack]);

  if (!currentItem) return null;

  const handleSelectOption = (optionId: string) => {
    if (answered || eliminatedIds.includes(optionId)) return;
    setSelectedOptionId(optionId);
    const chosen = currentItem.options.find((o) => o.id === optionId);
    const isCorrect = Boolean(chosen?.isCorrect);
    const timeSpentSeconds = Math.max(1, QUESTION_SECONDS - secondsLeft);

    const earned = isCorrect ? currentItem.points * multiplier : 0;
    const nextStreak = isCorrect ? streak + 1 : 0;
    const nextScore = score + earned;

    setStreak(nextStreak);
    setScore(nextScore);
    onScoreChange?.(nextScore);

    if (isCorrect) {
      if (nextStreak >= 2) {
        soundEffects.playStreak(soundEnabled, soundPack);
      } else {
        soundEffects.playCorrect(soundEnabled, soundPack);
      }
    } else {
      soundEffects.playWrong(soundEnabled, soundPack);
    }

    setDetails((prev) => [
      ...prev,
      {
        questionId: currentItem.sourceQuestionId ?? currentItem.id,
        questionPrompt: currentItem.prompt,
        questionType: currentItem.questionType,
        isCorrect,
        earnedPoints: earned,
        timeSpentSeconds,
      },
    ]);
  };

  const handleFiftyFifty = () => {
    if (usedFiftyFifty || answered || currentItem.options.length < 3) return;
    const wrongIds = currentItem.options.filter((o) => !o.isCorrect).map((o) => o.id);
    const toEliminate = wrongIds.slice(0, Math.min(2, wrongIds.length - 1 || 1));
    setEliminatedIds(toEliminate);
    setUsedFiftyFifty(true);
    soundEffects.playTap(soundEnabled, soundPack);
  };

  const handleRevealHint = () => {
    if (usedHint || answered) return;
    setHintVisible(true);
    setUsedHint(true);
    soundEffects.playTap(soundEnabled, soundPack);
  };

  const handleExtraTime = () => {
    if (usedExtraTime || answered) return;
    setSecondsLeft((prev) => prev + 15);
    setUsedExtraTime(true);
    soundEffects.playBoxOpen(soundEnabled, soundPack);
  };

  const handleNext = () => {
    if (index + 1 >= items.length) {
      onFinish(details);
      return;
    }
    setIndex((i) => i + 1);
    setSecondsLeft(QUESTION_SECONDS);
    setSelectedOptionId(null);
    setTimedOut(false);
    setEliminatedIds([]);
    setHintVisible(false);
    soundEffects.playTap(soundEnabled, soundPack);
  };

  const timePercent = Math.min(100, Math.round((secondsLeft / QUESTION_SECONDS) * 100));
  const letters = ['أ', 'ب', 'ج', 'د'];

  return (
    <div className="rounded-3xl bg-[#102D4B] text-white p-5 sm:p-8 shadow-md space-y-6">
      {/* Studio HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-bold">
          <span className="text-[#83D0D8] tabular-nums">
            السؤال {index + 1} من {items.length}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#E8D9BB] tabular-nums">
            <Flame className="h-4 w-4 text-amber-400" />
            مضاعف ×{multiplier}
          </span>
        </div>

        <div className="flex items-center gap-4 text-sm font-bold tabular-nums">
          <span
            className={`inline-flex items-center gap-1.5 ${
              secondsLeft <= 5 ? 'text-amber-300' : 'text-white'
            }`}
          >
            <Clock className="h-4 w-4" />
            {secondsLeft} ث
          </span>
          <span className="rounded-xl bg-white/10 px-3 py-1 text-[#E8D9BB]">
            الرصيد: {score}
          </span>
        </div>
      </div>

      {/* Timer Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
        <div
          className={`h-full transition-all duration-500 ${
            secondsLeft <= 5 ? 'bg-amber-400' : 'bg-[#83D0D8]'
          }`}
          style={{ width: `${timePercent}%` }}
        />
      </div>

      {/* Lifelines Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xs font-semibold text-white/75">وسائل المساعدة المتاحة:</span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={usedFiftyFifty || answered || currentItem.options.length < 3}
            onClick={handleFiftyFifty}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-35 transition-colors whitespace-nowrap"
          >
            <Percent className="h-3.5 w-3.5 text-[#E8D9BB]" />
            حذف إجابتين
          </button>
          <button
            type="button"
            disabled={usedHint || answered}
            onClick={handleRevealHint}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-35 transition-colors whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#83D0D8]" />
            تلميح ذكي
          </button>
          <button
            type="button"
            disabled={usedExtraTime || answered}
            onClick={handleExtraTime}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-35 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-300" />
            15 ثانية إضافية
          </button>
        </div>
      </div>

      {/* Question Card */}
      <div className="rounded-2xl border border-white/15 bg-white/6 p-5 sm:p-6 space-y-3">
        <h3 className="font-display text-lg sm:text-2xl font-extrabold leading-relaxed text-white">
          {currentItem.prompt}
        </h3>
        {hintVisible && (
          <div className="flex items-start gap-2 rounded-xl border border-[#83D0D8]/40 bg-[#83D0D8]/12 p-3 text-xs sm:text-sm text-[#EAF8FA]">
            <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-[#83D0D8]" />
            <span>
              {currentItem.hint || currentItem.explanation}
            </span>
          </div>
        )}
      </div>

      {/* Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {currentItem.options.map((opt, idx) => {
          const isEliminated = eliminatedIds.includes(opt.id);
          const isSelected = selectedOptionId === opt.id;

          let btnStyle =
            'border-white/20 bg-white text-[#102D4B] hover:border-[#E8D9BB] hover:bg-[#FAF8F2]';
          if (isEliminated) {
            btnStyle = 'border-white/10 bg-white/5 text-white/25 line-through cursor-not-allowed';
          } else if (answered) {
            if (opt.isCorrect) {
              btnStyle = 'border-emerald-400 bg-emerald-500 text-white font-bold';
            } else if (isSelected && !opt.isCorrect) {
              btnStyle = 'border-rose-400 bg-rose-600 text-white';
            } else {
              btnStyle = 'border-white/10 bg-white/10 text-white/50';
            }
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered || isEliminated}
              onClick={() => handleSelectOption(opt.id)}
              className={`min-h-[58px] flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-right text-sm sm:text-base font-bold transition-colors ${btnStyle}`}
            >
              <span className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#102D4B]/10 text-xs font-extrabold">
                  {letters[idx] ?? idx + 1}
                </span>
                <span>{opt.text}</span>
              </span>
              {answered && opt.isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0" />}
              {answered && isSelected && !opt.isCorrect && <XCircle className="h-5 w-5 shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Feedback & Next */}
      {answered && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/15 bg-white/10 p-4">
          <div className="text-sm text-white/90 leading-relaxed">
            {timedOut ? 'انتهى الوقت! ' : ''}
            {currentItem.explanation}
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[48px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#E8D9BB] px-6 py-2.5 font-display text-sm font-extrabold text-[#102D4B] hover:bg-[#DFCA9F] transition-colors"
          >
            <span>{index + 1 >= items.length ? 'عرض النتيجة' : 'السؤال التالي'}</span>
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
