/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Link2,
  Sparkles,
  Unlink,
  XCircle,
} from 'lucide-react';
import { shuffleArray } from '../../core/engine';
import { resolvePublicAsset } from '../../core/media';
import { getQuestionTypeSpec } from '../../core/questionRegistry';
import { soundEffects } from '../../core/sound';
import type {
  FillBlankPayload,
  GradeResult,
  ImageChoicePayload,
  MatchingPayload,
  MultipleChoicePayload,
  OrderEventsPayload,
  Question,
  SoundPackId,
  StudentAnswer,
} from '../../core/types';

interface QuestionPlayerProps {
  question: Question;
  submittedResult: GradeResult | null;
  soundEnabled?: boolean;
  soundPack?: SoundPackId;
  onSubmitAnswer: (answer: StudentAnswer) => void;
}

const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const PAIR_COLORS = [
  'bg-[#83D0D8]/18 border-[#3287B8] text-[#102D4B]',
  'bg-amber-50 border-amber-400 text-amber-900',
  'bg-sky-50 border-sky-400 text-sky-900',
  'bg-emerald-50 border-emerald-400 text-emerald-900',
  'bg-orange-50 border-orange-400 text-orange-900',
];

export const QuestionPlayer: React.FC<QuestionPlayerProps> = ({
  question,
  submittedResult,
  soundEnabled = true,
  soundPack = 'classic_chime',
  onSubmitAnswer,
}) => {
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [selectedBool, setSelectedBool] = useState<boolean | null>(null);
  const [fillText, setFillText] = useState<string>('');
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);

  const spec = getQuestionTypeSpec(question.type);

  // Shuffled right-side items for matching
  const shuffledMatchingRight = useMemo(() => {
    if (question.type !== 'matching') return [];
    const payload = question.payload as MatchingPayload;
    return shuffleArray(payload.pairs.map((p) => ({ id: p.id, text: p.right })));
  }, [question]);

  // Reset local interaction state whenever question changes
  useEffect(() => {
    setSelectedOption('');
    setSelectedBool(null);
    setFillText('');
    setMatches({});
    setActiveLeftId(null);

    if (question.type === 'order_events') {
      const payload = question.payload as OrderEventsPayload;
      const ids = payload.items.map((i) => i.id);
      let shuffled = shuffleArray(ids);
      if (ids.length > 1 && shuffled.every((id, idx) => id === ids[idx])) {
        shuffled = [...ids.slice(1), ids[0]];
      }
      setOrderedIds(shuffled);
    } else {
      setOrderedIds([]);
    }
  }, [question]);

  const canSubmit = useMemo(() => {
    if (submittedResult) return false;
    switch (question.type) {
      case 'multiple_choice':
      case 'image_choice':
        return selectedOption.length > 0;
      case 'true_false':
        return selectedBool !== null;
      case 'order_events':
        return orderedIds.length > 0;
      case 'matching': {
        const payload = question.payload as MatchingPayload;
        return Object.keys(matches).length === payload.pairs.length;
      }
      case 'fill_blank':
        return fillText.trim().length > 0;
      default:
        return false;
    }
  }, [fillText, matches, orderedIds, question, selectedBool, selectedOption, submittedResult]);

  const handleConfirm = () => {
    if (!canSubmit) return;
    switch (question.type) {
      case 'multiple_choice':
        onSubmitAnswer({ type: 'multiple_choice', selectedOptionId: selectedOption });
        break;
      case 'image_choice':
        onSubmitAnswer({ type: 'image_choice', selectedOptionId: selectedOption });
        break;
      case 'true_false':
        onSubmitAnswer({ type: 'true_false', selectedValue: Boolean(selectedBool) });
        break;
      case 'order_events':
        onSubmitAnswer({ type: 'order_events', orderedIds });
        break;
      case 'matching':
        onSubmitAnswer({ type: 'matching', matches });
        break;
      case 'fill_blank':
        onSubmitAnswer({ type: 'fill_blank', text: fillText });
        break;
    }
  };

  const moveOrderItem = (index: number, dir: -1 | 1) => {
    if (submittedResult) return;
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= orderedIds.length) return;
    const copy = [...orderedIds];
    [copy[index], copy[nextIdx]] = [copy[nextIdx], copy[index]];
    setOrderedIds(copy);
    soundEffects.playTap(soundEnabled, soundPack);
  };

  const handlePairTap = (rightId: string) => {
    if (submittedResult) return;
    if (!activeLeftId) return;
    setMatches((prev) => {
      const next = { ...prev };
      // Ensure 1-to-1 mapping by removing previous left mapped to this rightId
      for (const [k, v] of Object.entries(next)) {
        if (v === rightId) {
          delete next[k];
        }
      }
      next[activeLeftId] = rightId;
      return next;
    });
    setActiveLeftId(null);
    soundEffects.playTap(soundEnabled, soundPack);
  };

  return (
    <div className="space-y-5">
      {/* Question Type Kicker */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="font-medium text-[#3287B8]">{spec?.labelAr ?? question.type}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{question.points} نقطة</span>
      </div>

      {/* Prompt */}
      <h2 className="font-display text-xl sm:text-2xl font-bold leading-relaxed text-[#102D4B]">
        {question.prompt}
      </h2>

      {/* Optional attached question media */}
      {question.mediaUrl && (
        <div className="overflow-hidden rounded-2xl border border-[#E3DFD3] bg-white">
          <img
            src={resolvePublicAsset(question.mediaUrl)}
            alt="وسائط توضيحية للسؤال"
            referrerPolicy="no-referrer"
            className="max-h-64 w-full object-contain bg-[#F6F5F0]"
          />
        </div>
      )}

      {/* Question Type Specific Input Area */}
      {question.type === 'multiple_choice' && (
        <div className="grid grid-cols-1 gap-3">
          {(question.payload as MultipleChoicePayload).options.map((opt, idx) => {
            const isSelected = selectedOption === opt.id;
            const isCorrectOpt =
              submittedResult &&
              opt.id === (question.payload as MultipleChoicePayload).correctOptionId;
            const isWrongSelected = submittedResult && isSelected && !isCorrectOpt;

            let styleClass =
              'border-[#E3DFD3] bg-white hover:border-[#3287B8] hover:bg-[#83D0D8]/18 text-slate-800';
            if (isCorrectOpt) {
              styleClass = 'border-emerald-500 bg-emerald-50 text-emerald-950';
            } else if (isWrongSelected) {
              styleClass = 'border-amber-500 bg-amber-50 text-amber-950';
            } else if (isSelected) {
              styleClass = 'border-[#3287B8] bg-[#83D0D8]/18 text-[#102D4B] ring-2 ring-[#3287B8]/25';
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={!!submittedResult}
                onClick={() => {
                  setSelectedOption(opt.id);
                  soundEffects.playTap(soundEnabled, soundPack);
                }}
                className={`min-h-[56px] w-full flex items-center gap-3.5 rounded-2xl border px-4 py-3 text-right transition-all ${styleClass}`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-display text-sm font-bold text-slate-700">
                  {ARABIC_LETTERS[idx] ?? idx + 1}
                </span>
                <span className="flex-1 text-base font-medium leading-snug">{opt.text}</span>
                {isCorrectOpt && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                {isWrongSelected && <HelpCircle className="h-5 w-5 shrink-0 text-amber-600" />}
              </button>
            );
          })}
        </div>
      )}

      {question.type === 'true_false' && (
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: true, label: 'صح', icon: CheckCircle2 },
            { value: false, label: 'خطأ', icon: XCircle },
          ].map(({ value, label, icon: Icon }) => {
            const isSelected = selectedBool === value;
            const correctVal = (question.payload as { correctAnswer: boolean }).correctAnswer;
            const isCorrectChoice = submittedResult && value === correctVal;
            const isWrongSelected = submittedResult && isSelected && !isCorrectChoice;

            let styleClass =
              'border-[#E3DFD3] bg-white hover:border-[#3287B8] text-slate-800';
            if (isCorrectChoice) {
              styleClass = 'border-emerald-500 bg-emerald-50 text-emerald-900';
            } else if (isWrongSelected) {
              styleClass = 'border-amber-500 bg-amber-50 text-amber-900';
            } else if (isSelected) {
              styleClass = 'border-[#3287B8] bg-[#83D0D8]/18 text-[#102D4B] ring-2 ring-[#3287B8]/25';
            }

            return (
              <button
                key={String(value)}
                type="button"
                disabled={!!submittedResult}
                onClick={() => {
                  setSelectedBool(value);
                  soundEffects.playTap(soundEnabled, soundPack);
                }}
                className={`min-h-[76px] flex flex-col items-center justify-center gap-2 rounded-2xl border p-4 font-display text-lg font-bold transition-all ${styleClass}`}
              >
                <Icon className="h-6 w-6" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {question.type === 'order_events' && (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-slate-500">
            استخدم الأسهم لترتيب البطاقات من الأقدم / الأول (في الأعلى) إلى الأحدث / الأخير (في الأسفل):
          </p>
          {orderedIds.map((id, idx) => {
            const item = (question.payload as OrderEventsPayload).items.find((i) => i.id === id);
            if (!item) return null;
            return (
              <div
                key={id}
                className="flex items-center gap-3 rounded-2xl border border-[#E3DFD3] bg-white p-3.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#83D0D8]/18 font-display text-sm font-bold text-[#3287B8] tabular-nums">
                  {idx + 1}
                </span>
                <span className="flex-1 text-base font-medium text-slate-800">{item.text}</span>
                {!submittedResult && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveOrderItem(idx, -1)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                      aria-label="تحريك للأعلى"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedIds.length - 1}
                      onClick={() => moveOrderItem(idx, 1)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                      aria-label="تحريك للأسفل"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {question.type === 'matching' && (
        <div className="space-y-3">
          <p className="text-xs font-medium text-slate-500 leading-relaxed">
            {activeLeftId
              ? 'الآن اضغط على العنصر المناسب من القائمة الثانية لإتمام الربط:'
              : 'اضغط على عنصر من القائمة الأولى ثم اضغط على ما يناسبه من القائمة الثانية:'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Right column in RTL (left items) */}
            <div className="space-y-2.5">
              {(question.payload as MatchingPayload).pairs.map((pair, idx) => {
                const isActive = activeLeftId === pair.id;
                const matchedRightId = matches[pair.id];
                const colorClass = matchedRightId
                  ? PAIR_COLORS[idx % PAIR_COLORS.length]
                  : 'border-[#E3DFD3] bg-white text-slate-800';

                return (
                  <div key={pair.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!!submittedResult}
                      onClick={() => setActiveLeftId(isActive ? null : pair.id)}
                      className={`min-h-[52px] flex-1 flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-right text-sm font-semibold transition-all ${
                        isActive
                          ? 'border-[#3287B8] bg-[#83D0D8]/18 ring-2 ring-[#3287B8]/25 text-[#102D4B]'
                          : colorClass
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/80 text-xs font-bold tabular-nums border border-black/10">
                          {idx + 1}
                        </span>
                        <span>{pair.left}</span>
                      </span>
                      {matchedRightId && <Link2 className="h-4 w-4 shrink-0" />}
                    </button>
                    {matchedRightId && !submittedResult && (
                      <button
                        type="button"
                        onClick={() =>
                          setMatches((prev) => {
                            const next = { ...prev };
                            delete next[pair.id];
                            return next;
                          })
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600"
                        aria-label="فك الارتباط"
                      >
                        <Unlink className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Left column in RTL (shuffled right items) */}
            <div className="space-y-2.5">
              {shuffledMatchingRight.map((rightItem) => {
                const linkedLeftEntry = Object.entries(matches).find(([, rId]) => rId === rightItem.id);
                const linkedLeftIdx = linkedLeftEntry
                  ? (question.payload as MatchingPayload).pairs.findIndex(
                      (p) => p.id === linkedLeftEntry[0]
                    )
                  : -1;
                const colorClass =
                  linkedLeftIdx >= 0
                    ? PAIR_COLORS[linkedLeftIdx % PAIR_COLORS.length]
                    : 'border-[#E3DFD3] bg-white text-slate-800 hover:border-[#3287B8]';

                return (
                  <button
                    key={rightItem.id}
                    type="button"
                    disabled={!!submittedResult}
                    onClick={() => handlePairTap(rightItem.id)}
                    className={`min-h-[52px] w-full flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-right text-sm font-medium transition-all ${colorClass}`}
                  >
                    <span>{rightItem.text}</span>
                    {linkedLeftIdx >= 0 && (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/80 text-xs font-bold tabular-nums border border-black/10">
                        {linkedLeftIdx + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {question.type === 'fill_blank' && (
        <div className="space-y-4">
          <input
            type="text"
            disabled={!!submittedResult}
            value={fillText}
            onChange={(e) => setFillText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canSubmit) {
                e.preventDefault();
                handleConfirm();
              }
            }}
            placeholder="اكتب الكلمة الناقصة هنا..."
            className="min-h-[54px] w-full rounded-2xl border border-[#D4CFC2] bg-white px-4 py-3 text-base font-medium text-[#102D4B] placeholder:text-slate-400 focus:border-[#3287B8] focus:outline-none"
          />
          {((question.payload as FillBlankPayload).wordBank ?? []).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">أو اختر من بنك الكلمات:</p>
              <div className="flex flex-wrap gap-2">
                {(question.payload as FillBlankPayload).wordBank?.map((word) => (
                  <button
                    key={word}
                    type="button"
                    disabled={!!submittedResult}
                    onClick={() => {
                      setFillText(word);
                      soundEffects.playTap(soundEnabled, soundPack);
                    }}
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                      fillText === word
                        ? 'border-[#3287B8] bg-[#83D0D8]/18 text-[#102D4B]'
                        : 'border-[#E3DFD3] bg-white text-slate-700 hover:border-[#3287B8]'
                    }`}
                  >
                    {word}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {question.type === 'image_choice' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {(question.payload as ImageChoicePayload).options.map((opt) => {
            const isSelected = selectedOption === opt.id;
            const isCorrectOpt =
              submittedResult &&
              opt.id === (question.payload as ImageChoicePayload).correctOptionId;
            const isWrongSelected = submittedResult && isSelected && !isCorrectOpt;

            let borderClass = 'border-[#E3DFD3] bg-white hover:border-[#3287B8]';
            if (isCorrectOpt) {
              borderClass = 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/20';
            } else if (isWrongSelected) {
              borderClass = 'border-amber-500 bg-amber-50';
            } else if (isSelected) {
              borderClass = 'border-[#3287B8] bg-[#83D0D8]/18 ring-2 ring-[#3287B8]/25';
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={!!submittedResult}
                onClick={() => {
                  setSelectedOption(opt.id);
                  soundEffects.playTap(soundEnabled, soundPack);
                }}
                className={`overflow-hidden rounded-2xl border p-2.5 text-right transition-all ${borderClass}`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F6F5F0]">
                  <img
                    src={resolvePublicAsset(opt.imageUrl)}
                    alt={opt.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
                  <span className="text-sm font-semibold text-slate-800">{opt.label}</span>
                  {isCorrectOpt && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Submit button before grading */}
      {!submittedResult && (
        <div className="pt-2">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="min-h-[52px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3287B8] px-8 py-3 font-display text-base font-bold text-white shadow-sm hover:bg-[#276E98] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Check className="h-5 w-5" />
            تحقق من الإجابة
          </button>
        </div>
      )}

      {/* Immediate Feedback + Explanation */}
      {submittedResult && (
        <div
          className={`rounded-2xl border p-4 sm:p-5 ${
            submittedResult.isCorrect
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
              : 'border-amber-200 bg-amber-50/80 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                submittedResult.isCorrect ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
              }`}
            >
              {submittedResult.isCorrect ? (
                <Sparkles className="h-5 w-5" />
              ) : (
                <Lightbulb className="h-5 w-5" />
              )}
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold">
                  {submittedResult.isCorrect
                    ? 'إجابة رائعة! أحسنت التفكير'
                    : 'محاولة قريبة! لنتعلّم الإجابة الصحيحة معاً'}
                </h3>
                <span className="text-xs font-bold tabular-nums">
                  +{submittedResult.earnedPoints} نقطة
                </span>
              </div>

              {!submittedResult.isCorrect && submittedResult.correctSummary && (
                <p className="text-sm font-semibold text-amber-900">
                  الإجابة الصحيحة: {submittedResult.correctSummary}
                </p>
              )}

              {question.explanation && (
                <p className="text-sm leading-relaxed opacity-90">{question.explanation}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
