/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Gamepad2,
  Layers,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { convertLessonToEditableCustomArcade } from '../../core/arcadeGames';
import type {
  ArcadeChoiceGameTarget,
  CustomArcadeChoiceQuestion,
  CustomArcadeMemoryPair,
  Lesson,
  LessonArcadeConfig,
  Question,
} from '../../core/types';

interface GameQuestionsEditorModalProps {
  open: boolean;
  lesson: Lesson;
  lessonQuestions: Question[];
  onSave: (config: LessonArcadeConfig) => Promise<void>;
  onClose: () => void;
}

const TARGET_GAME_LABELS: Array<{ id: ArcadeChoiceGameTarget; label: string }> = [
  { id: 'spin_wheel', label: 'عجلة الحظ' },
  { id: 'gameshow_quiz', label: 'مسابقة العرض' },
  { id: 'open_box', label: 'افتح الصندوق' },
  { id: 'balloon_pop', label: 'صيد البالونات' },
];

function uid(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const GameQuestionsEditorModal: React.FC<GameQuestionsEditorModalProps> = ({
  open,
  lesson,
  lessonQuestions,
  onSave,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'choice' | 'memory'>('choice');
  const [choiceSourceMode, setChoiceSourceMode] = useState<'merge' | 'custom_only'>('merge');
  const [memorySourceMode, setMemorySourceMode] = useState<'merge' | 'custom_only'>('merge');
  const [choiceItems, setChoiceItems] = useState<CustomArcadeChoiceQuestion[]>([]);
  const [memoryPairs, setMemoryPairs] = useState<CustomArcadeMemoryPair[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const cfg = lesson.customArcade;
    setChoiceSourceMode(cfg?.choiceSourceMode ?? 'merge');
    setMemorySourceMode(cfg?.memorySourceMode ?? 'merge');
    setChoiceItems(
      (cfg?.customChoiceItems ?? []).map((item) => ({
        ...item,
        options: item.options.map((o) => ({ ...o })),
        targetGames: item.targetGames ? [...item.targetGames] : undefined,
      }))
    );
    setMemoryPairs((cfg?.customMemoryPairs ?? []).map((p) => ({ ...p })));
    setErrorMsg(null);
  }, [lesson, open]);

  if (!open) return null;

  const handleAddChoiceQuestion = () => {
    const opt1 = uid('opt');
    const opt2 = uid('opt');
    const opt3 = uid('opt');
    setChoiceItems((prev) => [
      ...prev,
      {
        id: uid('cg'),
        prompt: '',
        options: [
          { id: opt1, text: '' },
          { id: opt2, text: '' },
          { id: opt3, text: '' },
        ],
        correctOptionId: opt1,
        hint: '',
        explanation: '',
        points: 10,
      },
    ]);
  };

  const handleCloneFromLessonQuestions = () => {
    const cloned = convertLessonToEditableCustomArcade({ lesson, lessonQuestions });
    if (cloned.choiceItems.length === 0) {
      setErrorMsg('لا توجد أسئلة قابلة للنسخ في بنك هذا الدرس بعد.');
      return;
    }
    const existingPrompts = new Set(choiceItems.map((c) => c.prompt.trim()));
    const fresh = cloned.choiceItems.filter((c) => !existingPrompts.has(c.prompt.trim()));
    if (fresh.length === 0) {
      setErrorMsg('جميع أسئلة الدرس منسوخة مسبقاً في القائمة.');
      return;
    }
    setChoiceItems((prev) => [...prev, ...fresh]);
    setErrorMsg(null);
  };

  const handleAddMemoryPair = () => {
    setMemoryPairs((prev) => [
      ...prev,
      {
        id: uid('mp'),
        leftText: '',
        rightText: '',
        hint: '',
      },
    ]);
  };

  const handleCloneMemoryFromLesson = () => {
    const cloned = convertLessonToEditableCustomArcade({ lesson, lessonQuestions });
    if (cloned.memoryPairs.length === 0) {
      setErrorMsg('لا توجد بطاقات أو أسئلة كافية لاستخراج أزواج ذاكرة من هذا الدرس.');
      return;
    }
    const existingLefts = new Set(memoryPairs.map((p) => p.leftText.trim()));
    const fresh = cloned.memoryPairs.filter((p) => !existingLefts.has(p.leftText.trim()));
    if (fresh.length === 0) {
      setErrorMsg('جميع أزواج هذا الدرس منسوخة مسبقاً في القائمة.');
      return;
    }
    setMemoryPairs((prev) => [...prev, ...fresh]);
    setErrorMsg(null);
  };

  const handleToggleTargetGame = (itemIndex: number, gameId: ArcadeChoiceGameTarget) => {
    setChoiceItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== itemIndex) return item;
        const current = item.targetGames ?? [];
        // If currently targeting ALL (empty), toggling one picks ONLY that game;
        // otherwise toggle membership cleanly (and revert to ALL if none remain selected)
        let next: ArcadeChoiceGameTarget[];
        if (current.length === 0) {
          next = [gameId];
        } else if (current.includes(gameId)) {
          next = current.filter((g) => g !== gameId);
        } else {
          next = [...current, gameId];
        }
        return {
          ...item,
          targetGames: next.length === TARGET_GAME_LABELS.length || next.length === 0 ? undefined : next,
        };
      })
    );
  };

  const handleSave = async () => {
    setErrorMsg(null);

    const cleanedChoices: CustomArcadeChoiceQuestion[] = [];
    for (let i = 0; i < choiceItems.length; i++) {
      const item = choiceItems[i];
      const prompt = item.prompt.trim();
      const nonEmptyOpts = item.options
        .map((o) => ({ ...o, text: o.text.trim() }))
        .filter((o) => o.text.length > 0);

      if (!prompt && nonEmptyOpts.length === 0) {
        continue; // ignore completely blank draft card
      }
      if (!prompt) {
        setActiveTab('choice');
        setErrorMsg(`يرجى كتابة نص سؤال اللعبة رقم ${i + 1}.`);
        return;
      }
      if (nonEmptyOpts.length < 2) {
        setActiveTab('choice');
        setErrorMsg(`يجب كتابة خيارين على الأقل في سؤال اللعبة رقم ${i + 1}.`);
        return;
      }
      const hasValidCorrect = nonEmptyOpts.some((o) => o.id === item.correctOptionId);
      cleanedChoices.push({
        ...item,
        prompt,
        options: nonEmptyOpts,
        correctOptionId: hasValidCorrect ? item.correctOptionId : nonEmptyOpts[0].id,
        hint: item.hint?.trim() || undefined,
        explanation: item.explanation?.trim() || undefined,
      });
    }

    const cleanedPairs: CustomArcadeMemoryPair[] = [];
    for (let i = 0; i < memoryPairs.length; i++) {
      const pair = memoryPairs[i];
      const leftText = pair.leftText.trim();
      const rightText = pair.rightText.trim();
      if (!leftText && !rightText) continue;
      if (!leftText || !rightText) {
        setActiveTab('memory');
        setErrorMsg(`يرجى إكمال طرفي الزوج رقم ${i + 1} (المفهوم والإجابة).`);
        return;
      }
      cleanedPairs.push({
        ...pair,
        leftText,
        rightText,
        hint: pair.hint?.trim() || undefined,
      });
    }

    if (choiceSourceMode === 'custom_only' && cleanedChoices.length === 0) {
      setActiveTab('choice');
      setErrorMsg('عند اختيار «الأسئلة المخصصة فقط» يجب إضافة سؤال لعبة واحد على الأقل.');
      return;
    }
    if (memorySourceMode === 'custom_only' && cleanedPairs.length < 2) {
      setActiveTab('memory');
      setErrorMsg('عند اختيار «الأزواج المخصصة فقط» يجب إضافة زوجين على الأقل للعبة الذاكرة.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        choiceSourceMode,
        memorySourceMode,
        customChoiceItems: cleanedChoices,
        customMemoryPairs: cleanedPairs,
        updatedAt: Date.now(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ إعدادات أسئلة الألعاب.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="تخصيص أسئلة الألعاب الصفية"
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E3DFD3] bg-[#F6F5F0] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E3DFD3] bg-white px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#102D4B] truncate">
                تخصيص أسئلة الألعاب الصفية
              </h2>
              <p className="text-xs text-slate-500 truncate">
                درس: {lesson.title} · تعديل مستقل عن اختبار الدرس الرئيسي
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 border-b border-[#E3DFD3] bg-white px-5 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('choice')}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
              activeTab === 'choice'
                ? 'bg-[#102D4B] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Gamepad2 className="h-4 w-4" />
            <span>أسئلة الألعاب التفاعلية ({choiceItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('memory')}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
              activeTab === 'memory'
                ? 'bg-[#102D4B] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>أزواج مطابقة الذاكرة ({memoryPairs.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {activeTab === 'choice' && (
            <div className="space-y-5">
              {/* Source Mode Selector */}
              <div className="rounded-2xl border border-[#E3DFD3] bg-white p-4 space-y-3">
                <p className="text-xs font-bold text-[#102D4B]">
                  مصدر أسئلة (عجلة الحظ · مسابقة العرض · افتح الصندوق · صيد البالونات):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setChoiceSourceMode('merge')}
                    className={`rounded-xl border p-3 text-right transition-colors ${
                      choiceSourceMode === 'merge'
                        ? 'border-[#3287B8] bg-[#83D0D8]/15'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-[#102D4B]">
                      الدمج مع بنك أسئلة الدرس
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      تُعرض أسئلتك المخصصة أولاً ثم تُستكمل الجولة من أسئلة الدرس.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChoiceSourceMode('custom_only')}
                    className={`rounded-xl border p-3 text-right transition-colors ${
                      choiceSourceMode === 'custom_only'
                        ? 'border-[#3287B8] bg-[#83D0D8]/15'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-[#102D4B]">
                      الاعتماد على الأسئلة المخصصة فقط
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      تظهر في الألعاب الأسئلة المكتوبة هنا حصرياً دون سحب أسئلة الاختبار.
                    </p>
                  </button>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddChoiceQuestion}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287B8] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#276E98]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>إضافة سؤال لعبة</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCloneFromLessonQuestions}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#102D4B] hover:bg-slate-50"
                  >
                    <Copy className="h-4 w-4 text-[#3287B8]" />
                    <span>نسخ من أسئلة الدرس للتعديل</span>
                  </button>
                </div>
              </div>

              {/* Editable Custom Choice Cards */}
              {choiceItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#102D4B]">
                    لا توجد أسئلة مخصصة للألعاب في هذا الدرس بعد
                  </p>
                  <p className="text-xs text-slate-500">
                    اضغط «إضافة سؤال لعبة» لكتابة سؤال جديد، أو «نسخ من أسئلة الدرس للتعديل» لتكييف أسئلة الدرس مع الألعاب دون تغيير الاختبار الرئيسي.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {choiceItems.map((item, qIdx) => {
                    const isAllGames = !item.targetGames || item.targetGames.length === 0;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-[#E3DFD3] bg-white p-4 sm:p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <span className="font-display text-sm font-bold text-[#102D4B] tabular-nums">
                            سؤال لعبة #{qIdx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <select
                              value={item.points}
                              onChange={(e) =>
                                setChoiceItems((prev) =>
                                  prev.map((c, idx) =>
                                    idx === qIdx ? { ...c, points: Number(e.target.value) } : c
                                  )
                                )
                              }
                              aria-label="نقاط السؤال"
                              className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700"
                            >
                              <option value={10}>10 نقاط</option>
                              <option value={15}>15 نقطة</option>
                              <option value={20}>20 نقطة</option>
                              <option value={25}>25 نقطة</option>
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                setChoiceItems((prev) => prev.filter((_, idx) => idx !== qIdx))
                              }
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                              aria-label="حذف سؤال اللعبة"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            نص السؤال
                          </label>
                          <input
                            type="text"
                            value={item.prompt}
                            onChange={(e) =>
                              setChoiceItems((prev) =>
                                prev.map((c, idx) =>
                                  idx === qIdx ? { ...c, prompt: e.target.value } : c
                                )
                              )
                            }
                            placeholder="اكتب سؤالاً واضحاً ومختصراً يناسب الألعاب..."
                            className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#3287B8] focus:outline-none"
                          />
                        </div>

                        {/* Options */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700">
                              الخيارات (حدّد الدائرة بجانب الإجابة الصحيحة)
                            </span>
                            {item.options.length < 4 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setChoiceItems((prev) =>
                                    prev.map((c, idx) =>
                                      idx === qIdx
                                        ? {
                                            ...c,
                                            options: [...c.options, { id: uid('opt'), text: '' }],
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="text-xs font-bold text-[#3287B8] hover:underline"
                              >
                                + إضافة خيار
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {item.options.map((opt, optIdx) => {
                              const isCorrect = item.correctOptionId === opt.id;
                              return (
                                <div
                                  key={opt.id}
                                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                                    isCorrect
                                      ? 'border-emerald-400 bg-emerald-50/70'
                                      : 'border-slate-200 bg-slate-50'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setChoiceItems((prev) =>
                                        prev.map((c, idx) =>
                                          idx === qIdx ? { ...c, correctOptionId: opt.id } : c
                                        )
                                      )
                                    }
                                    aria-label="تعيين كإجابة صحيحة"
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                      isCorrect
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-300 bg-white text-slate-400 hover:border-emerald-400'
                                    }`}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </button>

                                  <input
                                    type="text"
                                    value={opt.text}
                                    onChange={(e) =>
                                      setChoiceItems((prev) =>
                                        prev.map((c, idx) =>
                                          idx === qIdx
                                            ? {
                                                ...c,
                                                options: c.options.map((o) =>
                                                  o.id === opt.id
                                                    ? { ...o, text: e.target.value }
                                                    : o
                                                ),
                                              }
                                            : c
                                        )
                                      )
                                    }
                                    placeholder={`الخيار ${optIdx + 1}`}
                                    className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
                                  />

                                  {item.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setChoiceItems((prev) =>
                                          prev.map((c, idx) => {
                                            if (idx !== qIdx) return c;
                                            const nextOpts = c.options.filter(
                                              (o) => o.id !== opt.id
                                            );
                                            const nextCorrect =
                                              c.correctOptionId === opt.id
                                                ? nextOpts[0].id
                                                : c.correctOptionId;
                                            return {
                                              ...c,
                                              options: nextOpts,
                                              correctOptionId: nextCorrect,
                                            };
                                          })
                                        )
                                      }
                                      className="text-slate-400 hover:text-rose-600 px-1"
                                      aria-label="حذف الخيار"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Optional Hint / Explanation */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={item.hint ?? ''}
                            onChange={(e) =>
                              setChoiceItems((prev) =>
                                prev.map((c, idx) =>
                                  idx === qIdx ? { ...c, hint: e.target.value } : c
                                )
                              )
                            }
                            placeholder="تلميح اختياري (يظهر في مسابقة العرض والصندوق)"
                            className="min-h-[38px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:border-[#3287B8] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={item.explanation ?? ''}
                            onChange={(e) =>
                              setChoiceItems((prev) =>
                                prev.map((c, idx) =>
                                  idx === qIdx ? { ...c, explanation: e.target.value } : c
                                )
                              )
                            }
                            placeholder="تعليق أو شرح قصير بعد الإجابة (اختياري)"
                            className="min-h-[38px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:border-[#3287B8] focus:outline-none"
                          />
                        </div>

                        {/* Target Games Selector */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] font-bold text-slate-500">
                            الألعاب المستهدفة:
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setChoiceItems((prev) =>
                                prev.map((c, idx) =>
                                  idx === qIdx ? { ...c, targetGames: undefined } : c
                                )
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              isAllGames
                                ? 'border-[#102D4B] bg-[#102D4B] text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            جميع الألعاب
                          </button>
                          {TARGET_GAME_LABELS.map((tg) => {
                            const selected = !isAllGames && item.targetGames?.includes(tg.id);
                            return (
                              <button
                                key={tg.id}
                                type="button"
                                onClick={() => handleToggleTargetGame(qIdx, tg.id)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                  selected
                                    ? 'border-[#3287B8] bg-[#3287B8] text-white'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#3287B8]'
                                }`}
                              >
                                {tg.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'memory' && (
            <div className="space-y-5">
              {/* Memory Source Selector */}
              <div className="rounded-2xl border border-[#E3DFD3] bg-white p-4 space-y-3">
                <p className="text-xs font-bold text-[#102D4B]">
                  مصدر أزواج لعبة «مطابقة البطاقات والذاكرة»:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMemorySourceMode('merge')}
                    className={`rounded-xl border p-3 text-right transition-colors ${
                      memorySourceMode === 'merge'
                        ? 'border-[#3287B8] bg-[#83D0D8]/15'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-[#102D4B]">
                      الدمج مع بطاقات وأسئلة الدرس
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      تُعرض أزواجك المخصصة أولاً ثم تُكمَل اللوحة من بطاقات الدرس.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemorySourceMode('custom_only')}
                    className={`rounded-xl border p-3 text-right transition-colors ${
                      memorySourceMode === 'custom_only'
                        ? 'border-[#3287B8] bg-[#83D0D8]/15'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-[#102D4B]">
                      استخدام الأزواج المخصصة فقط
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      تعتمد لعبة الذاكرة على هذه الأزواج المكتوبة هنا فقط (أضف زوجين فأكثر).
                    </p>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddMemoryPair}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287B8] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#276E98]"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة زوج جديد</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloneMemoryFromLesson}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#102D4B] hover:bg-slate-50"
                >
                  <Copy className="h-4 w-4 text-[#3287B8]" />
                  <span>نسخ أزواج من بطاقات وأسئلة الدرس</span>
                </button>
              </div>

              {memoryPairs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#102D4B]">
                    لا توجد أزواج ذاكرة مخصصة بعد
                  </p>
                  <p className="text-xs text-slate-500">
                    أضف أزواجاً قصيرة (مثل: المصطلح ↔ تعريفه، أو السؤال ↔ الإجابة) لتظهر كبطاقات متقابلة في لعبة الذاكرة.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {memoryPairs.map((pair, idx) => (
                    <div
                      key={pair.id}
                      className="rounded-2xl border border-[#E3DFD3] bg-white p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                    >
                      <span className="font-display text-xs font-bold text-slate-400 tabular-nums shrink-0">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={pair.leftText}
                        onChange={(e) =>
                          setMemoryPairs((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, leftText: e.target.value } : p))
                          )
                        }
                        placeholder="المفهوم / السؤال"
                        className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#3287B8] focus:outline-none"
                      />
                      <span className="hidden sm:inline text-slate-400 font-bold">↔</span>
                      <input
                        type="text"
                        value={pair.rightText}
                        onChange={(e) =>
                          setMemoryPairs((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, rightText: e.target.value } : p))
                          )
                        }
                        placeholder="الإجابة / المطابقة"
                        className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#3287B8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMemoryPairs((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 shrink-0"
                        aria-label="حذف الزوج"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E3DFD3] bg-white px-5 py-3.5">
          <p className="text-xs text-slate-500">
            تُصدّر التعديلات تلقائياً مع ملف المنهج أو ملف الجاهز للنشر (ruqi-seed).
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#102D4B] px-5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#193F66] disabled:opacity-50"
            >
              <Save className="h-4 w-4 text-[#E8D9BB]" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ أسئلة الألعاب'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
