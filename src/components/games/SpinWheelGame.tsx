/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, RotateCw, Sparkles, XCircle } from 'lucide-react';
import type { ArcadeChoiceItem } from '../../core/arcadeGames';
import { soundEffects } from '../../core/sound';
import type { QuestionAttemptDetail, SoundPackId } from '../../core/types';

interface SpinWheelGameProps {
  items: ArcadeChoiceItem[];
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onScoreChange?: (score: number) => void;
  onFinish: (details: QuestionAttemptDetail[]) => void;
}

const WEDGE_COLORS = [
  '#102D4B',
  '#3287B8',
  '#0F766E',
  '#B45309',
  '#1D4ED8',
  '#7C2D12',
  '#0369A1',
  '#4338CA',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildWedgePath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

export const SpinWheelGame: React.FC<SpinWheelGameProps> = ({
  items,
  soundEnabled,
  soundPack = 'classic_chime',
  onScoreChange,
  onFinish,
}) => {
  const segments = useMemo(() => items.slice(0, 8), [items]);
  const sliceAngle = 360 / Math.max(1, segments.length);

  const [completedIndices, setCompletedIndices] = useState<number[]>([]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [details, setDetails] = useState<QuestionAttemptDetail[]>([]);
  const [score, setScore] = useState(0);
  const [questionOpenedAt, setQuestionOpenedAt] = useState<number>(Date.now());

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const clearScheduledTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const handleSpin = () => {
    if (spinning || activeIndex !== null) return;
    const remainingIndices = segments
      .map((_, idx) => idx)
      .filter((idx) => !completedIndices.includes(idx));

    if (remainingIndices.length === 0) {
      onFinish(details);
      return;
    }

    const chosenIndex = remainingIndices[Math.floor(Math.random() * remainingIndices.length)];
    const wedgeCenter = (chosenIndex + 0.5) * sliceAngle;
    const safeJitter = (Math.random() - 0.5) * (sliceAngle * 0.42);
    const targetMod = (360 - ((wedgeCenter + safeJitter) % 360) + 360) % 360;
    const currentMod = ((rotationDeg % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const extraSpins = 4 * 360;
    const nextRotation = rotationDeg + extraSpins + delta;

    clearScheduledTimers();
    setSpinning(true);
    setSelectedOptionId(null);
    setRotationDeg(nextRotation);
    soundEffects.playTap(soundEnabled, soundPack);

    // Schedule gentle decelerating tick sounds during the 3.4s spin
    const tickScheduleMs = [120, 260, 420, 610, 830, 1080, 1370, 1700, 2080, 2510, 2980];
    tickScheduleMs.forEach((ms) => {
      const tid = window.setTimeout(() => {
        soundEffects.playWheelTick(soundEnabled);
      }, ms);
      timersRef.current.push(tid);
    });

    const settleId = window.setTimeout(() => {
      setSpinning(false);
      setActiveIndex(chosenIndex);
      setQuestionOpenedAt(Date.now());
      soundEffects.playBoxOpen(soundEnabled, soundPack);
    }, 3450);
    timersRef.current.push(settleId);
  };

  const activeItem = activeIndex !== null ? segments[activeIndex] : null;

  const handleChooseOption = (optionId: string) => {
    if (!activeItem || selectedOptionId !== null || activeIndex === null) return;
    setSelectedOptionId(optionId);
    const picked = activeItem.options.find((o) => o.id === optionId);
    const isCorrect = Boolean(picked?.isCorrect);
    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - questionOpenedAt) / 1000));
    const earned = isCorrect ? activeItem.points : 0;

    if (isCorrect) {
      soundEffects.playCorrect(soundEnabled, soundPack);
    } else {
      soundEffects.playWrong(soundEnabled, soundPack);
    }

    const nextScore = score + earned;
    setScore(nextScore);
    onScoreChange?.(nextScore);

    const newDetail: QuestionAttemptDetail = {
      questionId: activeItem.sourceQuestionId ?? activeItem.id,
      questionPrompt: activeItem.prompt,
      questionType: activeItem.questionType,
      isCorrect,
      earnedPoints: earned,
      timeSpentSeconds,
    };

    setDetails((prev) => [...prev, newDetail]);
  };

  const handleContinueAfterAnswer = () => {
    if (activeIndex === null) return;
    const nextCompleted = [...completedIndices, activeIndex];
    setCompletedIndices(nextCompleted);
    setActiveIndex(null);
    setSelectedOptionId(null);

    if (nextCompleted.length >= segments.length) {
      onFinish(details);
    } else {
      soundEffects.playTap(soundEnabled, soundPack);
    }
  };

  const remainingCount = segments.length - completedIndices.length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      {/* Wheel Stage */}
      <div className="lg:col-span-6 flex flex-col items-center justify-center rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-7">
        <div className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 mb-3">
          <span>الشرائح المتبقية: <strong className="text-[#102D4B] tabular-nums">{remainingCount} / {segments.length}</strong></span>
          <span className="tabular-nums font-bold text-[#3287B8]">النقاط: {score}</span>
        </div>

        <div className="relative flex items-center justify-center w-full max-w-[340px] sm:max-w-[380px] aspect-square my-1">
          {/* Top Pointer Needle */}
          <div
            aria-hidden="true"
            className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
          >
            <div className="h-7 w-7 rotate-45 rounded-md border-2 border-white bg-amber-500 shadow-md" />
          </div>

          {/* Outer Rim */}
          <div className="relative h-full w-full rounded-full border-[6px] border-[#102D4B] bg-[#F6F5F0] shadow-lg overflow-hidden">
            <svg
              viewBox="0 0 360 360"
              className="h-full w-full"
              style={{
                transform: `rotate(${rotationDeg}deg)`,
                transition: spinning ? 'transform 3.4s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
              }}
            >
              {segments.map((seg, idx) => {
                const startDeg = idx * sliceAngle;
                const endDeg = (idx + 1) * sliceAngle;
                const midDeg = startDeg + sliceAngle / 2;
                const done = completedIndices.includes(idx);
                const fill = done ? '#CBD5E1' : WEDGE_COLORS[idx % WEDGE_COLORS.length];
                const textPos = polarToCartesian(180, 180, 114, midDeg);
                const numPos = polarToCartesian(180, 180, 152, midDeg);

                return (
                  <g key={seg.id}>
                    <path
                      d={buildWedgePath(180, 180, 176, startDeg, endDeg)}
                      fill={fill}
                      stroke="#F6F5F0"
                      strokeWidth="2.5"
                    />
                    <text
                      x={numPos.x}
                      y={numPos.y}
                      fill={done ? '#475569' : '#E8D9BB'}
                      fontSize="14"
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {done ? '✓' : idx + 1}
                    </text>
                    <text
                      x={textPos.x}
                      y={textPos.y}
                      fill={done ? '#475569' : '#FFFFFF'}
                      fontSize="11"
                      fontWeight="700"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${midDeg - 90}, ${textPos.x}, ${textPos.y})`}
                    >
                      {seg.shortLabel.slice(0, 14)}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Center Spin Hub */}
            <button
              type="button"
              disabled={spinning || activeIndex !== null}
              onClick={handleSpin}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 h-20 w-20 sm:h-24 sm:w-24 rounded-full border-4 border-white bg-[#E8D9BB] text-[#102D4B] shadow-md hover:bg-[#DFCA9F] disabled:opacity-60 transition-transform active:scale-95 flex flex-col items-center justify-center gap-1"
            >
              <RotateCw className={`h-5 w-5 ${spinning ? 'animate-spin' : ''}`} />
              <span className="font-display text-xs sm:text-sm font-extrabold">
                {spinning ? 'تدور...' : 'أدر'}
              </span>
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={spinning || activeIndex !== null}
          onClick={handleSpin}
          className="mt-4 min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#102D4B] px-7 py-3 font-display text-sm sm:text-base font-bold text-white hover:bg-[#193F66] disabled:opacity-50 transition-colors"
        >
          <RotateCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
          <span>{spinning ? 'جاري تدوير العجلة...' : activeIndex !== null ? 'أجب عن السؤال أولاً' : 'أدر العجلة الآن'}</span>
        </button>
      </div>

      {/* Question Challenge Stage */}
      <div className="lg:col-span-6 rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-7 min-h-[340px] flex flex-col justify-between">
        {!activeItem ? (
          <div className="my-auto text-center space-y-3 py-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#83D0D8]/20 text-[#3287B8]">
              <Sparkles className="h-7 w-7" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#102D4B]">
              {spinning ? 'تستعد العجلة للتوقف...' : 'اضغط «أدر العجلة» لاختيار التحدي'}
            </h3>
            <p className="text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
              تقف العجلة عشوائياً على إحدى الشرائح المرقمة، وعند الإجابة الصحيحة تحصد نقاطها وتقترب من إنهاء الجولة.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <span className="text-xs font-bold text-[#3287B8]">
                الشريحة رقم {(activeIndex ?? 0) + 1} · {activeItem.points} نقطة
              </span>
              <span className="text-xs font-medium text-slate-500">اختر الإجابة الصحيحة</span>
            </div>

            <h3 className="font-display text-lg sm:text-xl font-bold leading-relaxed text-[#102D4B]">
              {activeItem.prompt}
            </h3>

            <div className="space-y-2.5">
              {activeItem.options.map((opt, idx) => {
                const answered = selectedOptionId !== null;
                const isSelected = selectedOptionId === opt.id;
                let styleClass =
                  'border-[#E3DFD3] bg-[#F6F5F0] text-slate-800 hover:border-[#3287B8] hover:bg-white';

                if (answered) {
                  if (opt.isCorrect) {
                    styleClass = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold';
                  } else if (isSelected && !opt.isCorrect) {
                    styleClass = 'border-rose-300 bg-rose-50 text-rose-900';
                  } else {
                    styleClass = 'border-slate-200 bg-slate-50 text-slate-400';
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handleChooseOption(opt.id)}
                    className={`min-h-[48px] w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-right text-sm sm:text-base transition-colors ${styleClass}`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#102D4B] tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{opt.text}</span>
                    </span>
                    {answered && opt.isCorrect && (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    )}
                    {answered && isSelected && !opt.isCorrect && (
                      <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOptionId !== null && (
              <div className="space-y-4 pt-2">
                <div className="rounded-2xl border border-[#ECEAE2] bg-[#FAF9F5] p-3.5 text-sm text-slate-700 leading-relaxed">
                  {activeItem.explanation}
                </div>
                <button
                  type="button"
                  onClick={handleContinueAfterAnswer}
                  className="min-h-[48px] w-full rounded-2xl bg-[#3287B8] px-6 py-3 font-display text-sm sm:text-base font-bold text-white hover:bg-[#276E98] transition-colors"
                >
                  {remainingCount <= 1 ? 'عرض النتيجة النهائية' : 'المتابعة وتدوير العجلة'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
