/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Box, CheckCircle2, Gift, Sparkles, XCircle } from 'lucide-react';
import type { OpenBoxSlot } from '../../core/arcadeGames';
import { soundEffects } from '../../core/sound';
import type { QuestionAttemptDetail, SoundPackId } from '../../core/types';

interface OpenBoxGameProps {
  slots: OpenBoxSlot[];
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onScoreChange?: (score: number) => void;
  onFinish: (details: QuestionAttemptDetail[]) => void;
}

type BoxResolution = 'correct' | 'wrong' | 'bonus';

export const OpenBoxGame: React.FC<OpenBoxGameProps> = ({
  slots,
  soundEnabled,
  soundPack = 'classic_chime',
  onScoreChange,
  onFinish,
}) => {
  const [resolvedMap, setResolvedMap] = useState<Record<number, BoxResolution>>({});
  const [activeBox, setActiveBox] = useState<OpenBoxSlot | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [multiplierActive, setMultiplierActive] = useState(false);
  const [freeHintActive, setFreeHintActive] = useState(false);
  const [score, setScore] = useState(0);
  const [bonusTotal, setBonusTotal] = useState(0);
  const [boxOpenedAt, setBoxOpenedAt] = useState<number>(Date.now());
  const [details, setDetails] = useState<QuestionAttemptDetail[]>([]);

  const totalQuestionBoxes = slots.filter((s) => s.kind === 'question').length;
  const resolvedCount = Object.keys(resolvedMap).length;

  const handleOpenBox = (slot: OpenBoxSlot) => {
    if (resolvedMap[slot.boxNumber] || activeBox) return;
    soundEffects.playBoxOpen(soundEnabled, soundPack);
    setActiveBox(slot);
    setSelectedOptionId(null);
    setBoxOpenedAt(Date.now());

    if (slot.kind === 'bonus') {
      if (slot.bonusKind === 'multiplier_2x') {
        setMultiplierActive(true);
      } else if (slot.bonusKind === 'free_hint') {
        setFreeHintActive(true);
      }
      const nextScore = score + slot.bonusPoints;
      setScore(nextScore);
      setBonusTotal((b) => b + slot.bonusPoints);
      onScoreChange?.(nextScore);
      soundEffects.playStreak(soundEnabled, soundPack);
    }
  };

  const handleAnswerQuestionBox = (optionId: string) => {
    if (!activeBox || activeBox.kind !== 'question' || selectedOptionId !== null) return;
    setSelectedOptionId(optionId);
    const chosen = activeBox.item.options.find((o) => o.id === optionId);
    const isCorrect = Boolean(chosen?.isCorrect);
    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - boxOpenedAt) / 1000));

    const earned = isCorrect
      ? activeBox.item.points * (multiplierActive ? 2 : 1)
      : 0;

    if (multiplierActive && isCorrect) {
      setMultiplierActive(false);
    }
    if (freeHintActive) {
      setFreeHintActive(false);
    }

    if (isCorrect) {
      soundEffects.playCorrect(soundEnabled, soundPack);
    } else {
      soundEffects.playWrong(soundEnabled, soundPack);
    }

    const nextScore = score + earned;
    setScore(nextScore);
    onScoreChange?.(nextScore);

    setDetails((prev) => [
      ...prev,
      {
        questionId: activeBox.item.sourceQuestionId ?? activeBox.item.id,
        questionPrompt: activeBox.item.prompt,
        questionType: activeBox.item.questionType,
        isCorrect,
        earnedPoints: earned,
        timeSpentSeconds,
      },
    ]);
  };

  const handleCloseActiveBox = () => {
    if (!activeBox) return;
    const resolution: BoxResolution =
      activeBox.kind === 'bonus'
        ? 'bonus'
        : activeBox.item.options.find((o) => o.id === selectedOptionId)?.isCorrect
        ? 'correct'
        : 'wrong';

    const nextResolved = { ...resolvedMap, [activeBox.boxNumber]: resolution };
    setResolvedMap(nextResolved);
    setActiveBox(null);
    setSelectedOptionId(null);

    const remainingQuestions = slots.filter(
      (s) => s.kind === 'question' && !nextResolved[s.boxNumber]
    ).length;

    if (Object.keys(nextResolved).length >= slots.length || (remainingQuestions === 0 && totalQuestionBoxes > 0 && Object.keys(nextResolved).length >= slots.length)) {
      // Carry bonus points cleanly by crediting the first attempt detail if bonus boxes were opened
      const finalDetails =
        bonusTotal > 0 && details.length > 0
          ? details.map((d, idx) => (idx === 0 ? { ...d, earnedPoints: d.earnedPoints + bonusTotal } : d))
          : details;
      onFinish(finalDetails);
    }
  };

  return (
    <div className="space-y-5">
      {/* Status HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3DFD3] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-bold text-[#102D4B]">
          <span className="tabular-nums">
            الصناديق المفتوحة: {resolvedCount} / {slots.length}
          </span>
          {multiplierActive && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
              <Sparkles className="h-3.5 w-3.5" />
              مضاعف ×2 جاهز للسؤال القادم
            </span>
          )}
          {freeHintActive && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold text-[#102D4B]">
              تلميح مجاني نشط
            </span>
          )}
        </div>

        <span className="font-display text-sm font-extrabold text-[#3287B8] tabular-nums">
          النقاط: {score}
        </span>
      </div>

      {/* Active Box Challenge OR Box Selection Grid */}
      {!activeBox ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
          {slots.map((slot) => {
            const status = resolvedMap[slot.boxNumber];
            const isOpened = Boolean(status);

            let cardClasses =
              'border-[#D5C9B1] bg-gradient-to-b from-[#FAF5EA] to-[#EFE5D1] text-[#102D4B] hover:border-[#3287B8] hover:-translate-y-0.5 shadow-xs';
            if (status === 'correct') {
              cardClasses = 'border-emerald-300 bg-emerald-50 text-emerald-900';
            } else if (status === 'wrong') {
              cardClasses = 'border-rose-200 bg-rose-50 text-rose-800';
            } else if (status === 'bonus') {
              cardClasses = 'border-amber-300 bg-amber-50 text-amber-900';
            }

            return (
              <button
                key={slot.boxNumber}
                type="button"
                disabled={isOpened}
                onClick={() => handleOpenBox(slot)}
                className={`min-h-[126px] sm:min-h-[144px] flex flex-col items-center justify-center gap-2 rounded-3xl border-2 p-4 transition-all ${cardClasses}`}
              >
                {!isOpened ? (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#102D4B] text-[#E8D9BB] shadow-xs">
                      <Box className="h-6 w-6" />
                    </div>
                    <span className="font-display text-xl font-extrabold tabular-nums">
                      صندوق {slot.boxNumber}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600">اضغط للفتح</span>
                  </>
                ) : (
                  <>
                    {status === 'correct' && <CheckCircle2 className="h-7 w-7 text-emerald-600" />}
                    {status === 'wrong' && <XCircle className="h-7 w-7 text-rose-600" />}
                    {status === 'bonus' && <Gift className="h-7 w-7 text-amber-600" />}
                    <span className="font-display text-sm font-bold tabular-nums">
                      صندوق {slot.boxNumber}
                    </span>
                    <span className="text-[11px] font-semibold">
                      {status === 'correct'
                        ? 'إجابة صحيحة'
                        : status === 'wrong'
                        ? 'تمت المحاولة'
                        : 'مكافأة مفتوحة'}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      ) : activeBox.kind === 'bonus' ? (
        <div className="rounded-3xl border-2 border-amber-300 bg-amber-50/80 p-6 sm:p-10 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-100 text-amber-700">
            <Gift className="h-8 w-8" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-800">صندوق رقم {activeBox.boxNumber}</p>
            <h3 className="mt-1 font-display text-2xl font-extrabold text-[#102D4B]">
              {activeBox.title}
            </h3>
            <p className="mt-2 text-sm sm:text-base text-slate-700 max-w-md mx-auto leading-relaxed">
              {activeBox.description}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseActiveBox}
            className="min-h-[48px] inline-flex items-center justify-center rounded-2xl bg-[#102D4B] px-8 py-3 font-display text-sm sm:text-base font-bold text-white hover:bg-[#193F66] transition-colors"
          >
            العودة لاختيار صندوق آخر
          </button>
        </div>
      ) : (
        <div className="rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <span className="text-xs font-bold text-[#3287B8]">
              صندوق رقم {activeBox.boxNumber} · {activeBox.item.points * (multiplierActive ? 2 : 1)} نقطة
              {multiplierActive ? ' (مضاعف ×2!)' : ''}
            </span>
          </div>

          <h3 className="font-display text-lg sm:text-2xl font-bold leading-relaxed text-[#102D4B]">
            {activeBox.item.prompt}
          </h3>

          {freeHintActive && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs sm:text-sm text-[#102D4B]">
              <strong>تلميح الصندوق الذهبي:</strong> {activeBox.item.hint || activeBox.item.explanation}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeBox.item.options.map((opt, idx) => {
              const answered = selectedOptionId !== null;
              const isSelected = selectedOptionId === opt.id;
              let cls =
                'border-[#E3DFD3] bg-[#F6F5F0] text-slate-800 hover:border-[#3287B8] hover:bg-white';

              if (answered) {
                if (opt.isCorrect) {
                  cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold';
                } else if (isSelected && !opt.isCorrect) {
                  cls = 'border-rose-300 bg-rose-50 text-rose-900';
                } else {
                  cls = 'border-slate-200 bg-slate-50 text-slate-400';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={answered}
                  onClick={() => handleAnswerQuestionBox(opt.id)}
                  className={`min-h-[54px] flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-right text-sm sm:text-base transition-colors ${cls}`}
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#102D4B] tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{opt.text}</span>
                  </span>
                  {answered && opt.isCorrect && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />}
                  {answered && isSelected && !opt.isCorrect && <XCircle className="h-5 w-5 text-rose-600 shrink-0" />}
                </button>
              );
            })}
          </div>

          {selectedOptionId !== null && (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl border border-[#ECEAE2] bg-[#FAF9F5] p-3.5 text-sm text-slate-700 leading-relaxed">
                {activeBox.item.explanation}
              </div>
              <button
                type="button"
                onClick={handleCloseActiveBox}
                className="min-h-[48px] w-full sm:w-auto rounded-2xl bg-[#3287B8] px-8 py-3 font-display text-sm sm:text-base font-bold text-white hover:bg-[#276E98] transition-colors"
              >
                {resolvedCount + 1 >= slots.length ? 'عرض النتيجة النهائية' : 'متابعة فتح الصناديق'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
