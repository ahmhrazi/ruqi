/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { getAllQuestionTypeSpecs, getQuestionTypeSpec } from '../../core/questionRegistry';
import { createEntityId } from '../../core/storage';
import type {
  DifficultyLevel,
  FillBlankPayload,
  ImageChoicePayload,
  MatchingPayload,
  MultipleChoicePayload,
  OrderEventsPayload,
  Question,
  QuestionTypeId,
  TrueFalsePayload,
} from '../../core/types';
import { MediaPicker } from '../common/MediaPicker';

interface QuestionEditorModalProps {
  open: boolean;
  lessonId: string;
  initialQuestion?: Question | null;
  onSave: (question: Omit<Question, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<void>;
  onClose: () => void;
}

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  open,
  lessonId,
  initialQuestion,
  onSave,
  onClose,
}) => {
  const allSpecs = getAllQuestionTypeSpecs();

  const [type, setType] = useState<QuestionTypeId>('multiple_choice');
  const [prompt, setPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | undefined>(undefined);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('easy');
  const [points, setPoints] = useState<number>(10);
  const [payload, setPayload] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialQuestion) {
      setType(initialQuestion.type);
      setPrompt(initialQuestion.prompt);
      setExplanation(initialQuestion.explanation);
      setMediaUrl(initialQuestion.mediaUrl);
      setDifficulty(initialQuestion.difficulty);
      setPoints(initialQuestion.points);
      setPayload(structuredClone(initialQuestion.payload) as Record<string, unknown>);
    } else {
      const defaultSpec = getQuestionTypeSpec('multiple_choice');
      setType('multiple_choice');
      setPrompt('');
      setExplanation('');
      setMediaUrl(undefined);
      setDifficulty('easy');
      setPoints(10);
      setPayload(defaultSpec ? defaultSpec.createDefaultPayload() : {});
    }
    setError(null);
  }, [initialQuestion, open]);

  if (!open) return null;

  const handleTypeChange = (nextType: QuestionTypeId) => {
    setType(nextType);
    const spec = getQuestionTypeSpec(nextType);
    setPayload(spec ? spec.createDefaultPayload() : {});
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('يرجى كتابة نص السؤال.');
      return;
    }

    const spec = getQuestionTypeSpec(type);
    if (spec) {
      const validationMsg = spec.validatePayload(payload);
      if (validationMsg) {
        setError(validationMsg);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave({
        id: initialQuestion?.id,
        lessonId,
        type,
        prompt: prompt.trim(),
        explanation: explanation.trim(),
        mediaUrl,
        difficulty,
        points: Math.max(1, points),
        order: initialQuestion?.order,
        payload: payload as Question['payload'],
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ السؤال.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="mx-auto my-4 sm:my-6 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            {initialQuestion ? 'تعديل السؤال' : 'إضافة سؤال جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Question Type + Difficulty + Points */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">نوع السؤال</label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as QuestionTypeId)}
                disabled={!!initialQuestion}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm font-medium text-slate-800 disabled:bg-slate-100"
              >
                {allSpecs.map((spec) => (
                  <option key={spec.id} value={spec.id}>
                    {spec.labelAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">الصعوبة</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm font-medium text-slate-800"
              >
                <option value="easy">سهل</option>
                <option value="medium">متوسط</option>
                <option value="hard">متقدم</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">النقاط</label>
              <input
                type="number"
                min={1}
                max={100}
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm font-medium text-slate-800 tabular-nums"
              />
            </div>
          </div>

          {/* Prompt */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">نص السؤال</label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="اكتب صيغة السؤال بوضوح للطالب..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base sm:text-sm text-slate-900 focus:border-slate-700 focus:outline-none"
            />
          </div>

          {/* Optional Media */}
          <MediaPicker
            value={mediaUrl}
            onChange={setMediaUrl}
            label="صورة توضيحية للسؤال (اختياري)"
          />

          {/* Type-specific Payload Editor */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-700">إعدادات الإجابة لهذا النوع</h3>

            {/* 1. Multiple Choice */}
            {type === 'multiple_choice' && (() => {
              const p = payload as unknown as MultipleChoicePayload;
              const options = p.options ?? [];
              return (
                <div className="space-y-2.5">
                  {options.map((opt, idx) => (
                    <div key={opt.id} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="mc_correct"
                        checked={p.correctOptionId === opt.id}
                        onChange={() => setPayload({ ...p, correctOptionId: opt.id })}
                        title="تحديد كإجابة صحيحة"
                        className="h-4 w-4 accent-[#3287B8]"
                      />
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => {
                          const nextOpts = options.map((o) =>
                            o.id === opt.id ? { ...o, text: e.target.value } : o
                          );
                          setPayload({ ...p, options: nextOpts });
                        }}
                        placeholder={`الخيار ${idx + 1}`}
                        className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                      />
                      {options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextOpts = options.filter((o) => o.id !== opt.id);
                            setPayload({
                              ...p,
                              options: nextOpts,
                              correctOptionId:
                                p.correctOptionId === opt.id ? nextOpts[0]?.id ?? '' : p.correctOptionId,
                            });
                          }}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="حذف الخيار"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setPayload({
                        ...p,
                        options: [...options, { id: createEntityId('opt'), text: '' }],
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة خيار
                  </button>
                </div>
              );
            })()}

            {/* 2. True / False */}
            {type === 'true_false' && (() => {
              const p = payload as unknown as TrueFalsePayload;
              return (
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      checked={p.correctAnswer === true}
                      onChange={() => setPayload({ correctAnswer: true })}
                      className="h-4 w-4 accent-[#3287B8]"
                    />
                    العبارة صحيحة (صح)
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      checked={p.correctAnswer === false}
                      onChange={() => setPayload({ correctAnswer: false })}
                      className="h-4 w-4 accent-[#3287B8]"
                    />
                    العبارة خاطئة (خطأ)
                  </label>
                </div>
              );
            })()}

            {/* 3. Order Events */}
            {type === 'order_events' && (() => {
              const p = payload as unknown as OrderEventsPayload;
              const items = p.items ?? [];
              return (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500">
                    أدخل الأحداث بالترتيب الصحيح من الأقدم/الأول (1) إلى الأحدث/الأخير:
                  </p>
                  {items.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <span className="w-6 text-center text-xs font-bold text-slate-600 tabular-nums">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) => {
                          const next = items.map((it) =>
                            it.id === item.id ? { ...it, text: e.target.value } : it
                          );
                          setPayload({ ...p, items: next });
                        }}
                        placeholder={`الحدث رقم ${idx + 1}`}
                        className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                      />
                      {items.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPayload({ ...p, items: items.filter((it) => it.id !== item.id) })
                          }
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="حذف الحدث"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setPayload({
                        ...p,
                        items: [...items, { id: createEntityId('ev'), text: '' }],
                      })
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة حدث
                  </button>
                </div>
              );
            })()}

            {/* 4. Matching */}
            {type === 'matching' && (() => {
              const p = payload as unknown as MatchingPayload;
              const pairs = p.pairs ?? [];
              return (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    أدخل كل عنصر مع ما يقابله الصحيح (سيقوم التطبيق بخلطها تلقائياً للطالب):
                  </p>
                  {pairs.map((pair, idx) => (
                    <div key={pair.id} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center rounded-xl border border-slate-200/80 sm:border-0 bg-white sm:bg-transparent p-2.5 sm:p-0">
                      <input
                        type="text"
                        value={pair.left}
                        onChange={(e) => {
                          const next = pairs.map((pr) =>
                            pr.id === pair.id ? { ...pr, left: e.target.value } : pr
                          );
                          setPayload({ ...p, pairs: next });
                        }}
                        placeholder={`العنصر ${idx + 1}`}
                        className="sm:col-span-5 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                      />
                      <input
                        type="text"
                        value={pair.right}
                        onChange={(e) => {
                          const next = pairs.map((pr) =>
                            pr.id === pair.id ? { ...pr, right: e.target.value } : pr
                          );
                          setPayload({ ...p, pairs: next });
                        }}
                        placeholder={`المطابق له`}
                        className="sm:col-span-5 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                      />
                      <div className="sm:col-span-1 flex justify-end sm:justify-center">
                        {pairs.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayload({ ...p, pairs: pairs.filter((pr) => pr.id !== pair.id) })
                            }
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="حذف الزوج"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setPayload({
                        ...p,
                        pairs: [...pairs, { id: createEntityId('pair'), left: '', right: '' }],
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة زوج توصيل
                  </button>
                </div>
              );
            })()}

            {/* 5. Fill in the blank */}
            {type === 'fill_blank' && (() => {
              const p = payload as unknown as FillBlankPayload;
              return (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      الإجابات المقبولة (افصل بين أكثر من صيغة بفاصلة عربية أو إنجليزية ،)
                    </label>
                    <input
                      type="text"
                      value={(p.acceptedAnswers ?? []).join('، ')}
                      onChange={(e) =>
                        setPayload({
                          ...p,
                          acceptedAnswers: e.target.value
                            .split(/[،,]/)
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="مثال: الأولية، الاولية"
                      className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      بنك كلمات مساعد للطالب (اختياري، افصل بفاصلة)
                    </label>
                    <input
                      type="text"
                      value={(p.wordBank ?? []).join('، ')}
                      onChange={(e) =>
                        setPayload({
                          ...p,
                          wordBank: e.target.value
                            .split(/[،,]/)
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="مثال: الأولية، الثانوية، الخيالية"
                      className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                    />
                  </div>
                </div>
              );
            })()}

            {/* 6. Image Choice */}
            {type === 'image_choice' && (() => {
              const p = payload as unknown as ImageChoicePayload;
              const options = p.options ?? [];
              return (
                <div className="space-y-3">
                  {options.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="img_correct"
                            checked={p.correctOptionId === opt.id}
                            onChange={() => setPayload({ ...p, correctOptionId: opt.id })}
                            className="h-4 w-4 accent-[#3287B8]"
                          />
                          الخيار الصوري {idx + 1} (الإجابة الصحيحة)
                        </label>
                        {options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = options.filter((o) => o.id !== opt.id);
                              setPayload({
                                ...p,
                                options: next,
                                correctOptionId:
                                  p.correctOptionId === opt.id ? next[0]?.id ?? '' : p.correctOptionId,
                              });
                            }}
                            className="min-h-[36px] px-2 text-xs text-rose-600 hover:underline"
                          >
                            حذف
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) => {
                          const next = options.map((o) =>
                            o.id === opt.id ? { ...o, label: e.target.value } : o
                          );
                          setPayload({ ...p, options: next });
                        }}
                        placeholder="وصف مختصر للصورة"
                        className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm"
                      />

                      <MediaPicker
                        value={opt.imageUrl || undefined}
                        onChange={(nextUrl) => {
                          const next = options.map((o) =>
                            o.id === opt.id ? { ...o, imageUrl: nextUrl ?? '' } : o
                          );
                          setPayload({ ...p, options: next });
                        }}
                        label="صورة الخيار"
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setPayload({
                        ...p,
                        options: [
                          ...options,
                          { id: createEntityId('img'), label: '', imageUrl: '' },
                        ],
                      })
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة خيار صوري
                  </button>
                </div>
              );
            })()}
          </div>

          {/* Pedagogical Explanation */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              شرح الإجابة الصحيحة (يظهر للطالب بعد الحل)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="اكتب تفسيراً تربوياً مبسطاً يساعد الطالب على الفهم..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base sm:text-sm text-slate-900 focus:border-slate-700 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-300 px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-slate-900 px-6 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ السؤال'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
