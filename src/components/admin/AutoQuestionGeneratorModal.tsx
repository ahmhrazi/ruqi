/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Check, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import {
  generateQuestionsFromLesson,
  type GeneratedQuestionDraft,
} from '../../core/questionGenerator';
import { getQuestionTypeSpec } from '../../core/questionRegistry';
import type {
  CoreQuestionTypeId,
  DifficultyLevel,
  LearningCard,
  Lesson,
  Question,
} from '../../core/types';

interface AutoQuestionGeneratorModalProps {
  open: boolean;
  lesson: Lesson | null;
  existingQuestions: Question[];
  extraLessonCards?: LearningCard[];
  onSaveQuestions: (drafts: GeneratedQuestionDraft[]) => Promise<void>;
  onClose: () => void;
}

interface EditableGeneratedItem {
  key: string;
  selected: boolean;
  draft: GeneratedQuestionDraft;
}

const GENERATOR_TYPES: Array<{ id: CoreQuestionTypeId; label: string }> = [
  { id: 'multiple_choice', label: 'اختيار من متعدد' },
  { id: 'true_false', label: 'صح أو خطأ' },
  { id: 'matching', label: 'توصيل العناصر' },
  { id: 'order_events', label: 'ترتيب أحداث' },
  { id: 'fill_blank', label: 'إكمال الفراغ' },
];

export const AutoQuestionGeneratorModal: React.FC<AutoQuestionGeneratorModalProps> = ({
  open,
  lesson,
  existingQuestions,
  extraLessonCards = [],
  onSaveQuestions,
  onClose,
}) => {
  const [maxCount, setMaxCount] = useState<number>(6);
  const [selectedTypes, setSelectedTypes] = useState<CoreQuestionTypeId[]>([
    'multiple_choice',
    'true_false',
    'matching',
    'order_events',
    'fill_blank',
  ]);
  const [items, setItems] = useState<EditableGeneratedItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const runGeneration = (
    targetLesson: Lesson,
    count: number,
    types: CoreQuestionTypeId[]
  ) => {
    try {
      setError(null);
      if (types.length === 0) {
        setError('يرجى تحديد نوع واحد على الأقل من الأسئلة.');
        setItems([]);
        return;
      }
      const generated = generateQuestionsFromLesson({
        lesson: targetLesson,
        existingQuestions,
        extraLessonCards,
        maxCount: count,
        allowedTypes: types,
      });
      if (generated.length === 0) {
        setError(
          'لم تتبقَّ أسئلة جديدة غير مكررة لتوليدها من هذا الدرس، أو يمكنك تعديل بطاقات الشرح لإضافة معلومات أكثر.'
        );
        setItems([]);
        return;
      }
      setItems(
        generated.map((draft, idx) => ({
          key: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          selected: true,
          draft,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توليد الأسئلة تلقائياً.');
      setItems([]);
    }
  };

  useEffect(() => {
    if (!open || !lesson) return;
    runGeneration(lesson, maxCount, selectedTypes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lesson?.id]);

  if (!open || !lesson) return null;

  const toggleType = (typeId: CoreQuestionTypeId) => {
    setSelectedTypes((prev) =>
      prev.includes(typeId) ? prev.filter((t) => t !== typeId) : [...prev, typeId]
    );
  };

  const updateItemDraft = (key: string, patch: Partial<GeneratedQuestionDraft>) => {
    setItems((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, draft: { ...item.draft, ...patch } } : item
      )
    );
  };

  const selectedCount = items.filter((i) => i.selected && i.draft.prompt.trim().length > 0).length;

  const handleConfirmSave = async () => {
    const chosen = items
      .filter((i) => i.selected && i.draft.prompt.trim().length > 0)
      .map((i) => i.draft);
    if (chosen.length === 0) {
      setError('حدد سؤالاً واحداً على الأقل لإضافته إلى الدرس.');
      return;
    }
    setSaving(true);
    try {
      await onSaveQuestions(chosen);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الأسئلة المولّدة.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="mx-auto my-4 sm:my-6 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                توليد الأسئلة تلقائياً من الدرس
              </h2>
              <p className="text-xs text-slate-500">
                الدرس: {lesson.title} · ({lesson.learningCards.length} بطاقات شرح)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Generation Controls */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-700">عدد الأسئلة المطلوبة:</label>
              <select
                value={maxCount}
                onChange={(e) => setMaxCount(Number(e.target.value))}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800"
              >
                <option value={3}>3 أسئلة</option>
                <option value={6}>6 أسئلة</option>
                <option value={8}>8 أسئلة</option>
                <option value={10}>10 أسئلة</option>
                <option value={12}>12 سؤالاً</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => runGeneration(lesson, maxCount, selectedTypes)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#102D4B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#193F66]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              تحديث وتوليد المسودة
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {GENERATOR_TYPES.map((t) => {
              const checked = selectedTypes.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#3287B8] bg-[#3287B8]/10 text-[#102D4B]'
                      : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleType(t.id)}
                    className="h-3.5 w-3.5 accent-[#3287B8]"
                  />
                  <span>{t.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
            {error}
          </div>
        )}

        {/* Editable Draft List */}
        {items.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                راجع الأسئلة المولّدة أدناه وعدّل صيغتها أو نقاطها إذا رغبت، وبعد الإضافة يمكنك أيضاً تعديل خيارات أي سؤال من بنك الأسئلة.
              </span>
            </div>

            <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
              {items.map((item, idx) => {
                const spec = getQuestionTypeSpec(item.draft.type);
                const answerSummary = spec
                  ? spec.formatCorrectAnswer({
                      ...item.draft,
                      id: 'preview',
                      order: idx,
                      createdAt: 0,
                      updatedAt: 0,
                    })
                  : '';

                return (
                  <div
                    key={item.key}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      item.selected
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-200 bg-slate-50/70 opacity-60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.key === item.key ? { ...x, selected: e.target.checked } : x
                              )
                            )
                          }
                          className="h-4 w-4 accent-[#3287B8]"
                        />
                        <span className="text-xs font-bold text-[#3287B8]">
                          #{idx + 1} · {spec?.labelAr ?? item.draft.type}
                        </span>
                      </label>

                      <div className="flex items-center gap-2">
                        <select
                          value={item.draft.difficulty}
                          onChange={(e) =>
                            updateItemDraft(item.key, {
                              difficulty: e.target.value as DifficultyLevel,
                            })
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700"
                        >
                          <option value="easy">سهل</option>
                          <option value="medium">متوسط</option>
                          <option value="hard">متقدم</option>
                        </select>

                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={item.draft.points}
                          onChange={(e) =>
                            updateItemDraft(item.key, {
                              points: Math.max(1, Number(e.target.value) || 10),
                            })
                          }
                          title="النقاط"
                          className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center text-xs font-bold text-slate-700 tabular-nums"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((x) => x.key !== item.key))
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="إزالة من المسودة"
                          aria-label="إزالة السؤال"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        صيغة السؤال (قابلة للتعديل):
                      </label>
                      <textarea
                        rows={2}
                        value={item.draft.prompt}
                        onChange={(e) => updateItemDraft(item.key, { prompt: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#3287B8] focus:bg-white focus:outline-none"
                      />
                    </div>

                    {answerSummary && (
                      <p className="rounded-lg bg-[#F6F5F0] px-3 py-2 text-xs text-slate-700">
                        <span className="font-bold text-[#102D4B]">الإجابة المعتمدة: </span>
                        {answerSummary}
                      </p>
                    )}

                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        التوضيح بعد الإجابة:
                      </label>
                      <input
                        type="text"
                        value={item.draft.explanation}
                        onChange={(e) =>
                          updateItemDraft(item.key, { explanation: e.target.value })
                        }
                        className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={saving || selectedCount === 0}
            onClick={handleConfirmSave}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#3287B8] px-5 py-2 text-sm font-bold text-white hover:bg-[#276E98] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>
              {saving ? 'جاري الحفظ...' : `اعتماد وإضافة للدرس (${selectedCount})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
