/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { createEntityId } from '../../core/storage';
import type { LearningCard, Lesson } from '../../core/types';
import { MediaPicker } from '../common/MediaPicker';

interface LessonEditorModalProps {
  open: boolean;
  unitId: string;
  initialLesson?: Lesson | null;
  onSave: (lesson: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }) => Promise<void>;
  onClose: () => void;
}

export const LessonEditorModal: React.FC<LessonEditorModalProps> = ({
  open,
  unitId,
  initialLesson,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(5);
  const [learningCards, setLearningCards] = useState<LearningCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialLesson) {
      setTitle(initialLesson.title);
      setSummary(initialLesson.summary);
      setEstimatedMinutes(initialLesson.estimatedMinutes);
      setLearningCards(structuredClone(initialLesson.learningCards));
    } else {
      setTitle('');
      setSummary('');
      setEstimatedMinutes(5);
      setLearningCards([
        {
          id: createEntityId('card'),
          title: '',
          body: '',
          keyTakeaway: '',
        },
      ]);
    }
    setError(null);
  }, [initialLesson, open]);

  if (!open) return null;

  const moveCard = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= learningCards.length) return;
    const copy = [...learningCards];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setLearningCards(copy);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('يرجى إدخال عنوان الدرس.');
      return;
    }

    const cleanedCards = learningCards.filter((c) => c.title.trim() || c.body.trim());
    setSaving(true);
    try {
      await onSave({
        id: initialLesson?.id,
        unitId,
        title: title.trim(),
        summary: summary.trim(),
        estimatedMinutes: Math.max(1, estimatedMinutes),
        learningCards: cleanedCards,
        order: initialLesson?.order,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الدرس.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="mx-auto my-4 sm:my-6 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            {initialLesson ? 'تعديل بيانات الدرس ومحتواه' : 'إضافة درس جديد'}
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
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">عنوان الدرس</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: مصادر دراسة التاريخ"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">المدة (دقائق)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ملخص قصير للدرس</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="وصف موجز لما سيتعلمه الطالب في هذا الدرس..."
              className="w-full rounded-xl border border-slate-300 p-3 text-base sm:text-sm"
            />
          </div>

          {/* Learning Cards Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700">
                بطاقات الشرح التفاعلية ({learningCards.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setLearningCards((prev) => [
                    ...prev,
                    { id: createEntityId('card'), title: '', body: '', keyTakeaway: '' },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                إضافة بطاقة شرح
              </button>
            </div>

            {learningCards.map((card, idx) => (
              <div
                key={card.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600 tabular-nums">
                    بطاقة {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveCard(idx, -1)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                      aria-label="تحريك للأعلى"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === learningCards.length - 1}
                      onClick={() => moveCard(idx, 1)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                      aria-label="تحريك للأسفل"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLearningCards((prev) => prev.filter((c) => c.id !== card.id))
                      }
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="حذف البطاقة"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={card.title}
                  onChange={(e) =>
                    setLearningCards((prev) =>
                      prev.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c))
                    )
                  }
                  placeholder="عنوان الفقرة أو الفكرة"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                />

                <textarea
                  rows={2}
                  value={card.body}
                  onChange={(e) =>
                    setLearningCards((prev) =>
                      prev.map((c) => (c.id === card.id ? { ...c, body: e.target.value } : c))
                    )
                  }
                  placeholder="نص الشرح المبسط للطالب..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-base sm:text-sm"
                />

                <input
                  type="text"
                  value={card.keyTakeaway ?? ''}
                  onChange={(e) =>
                    setLearningCards((prev) =>
                      prev.map((c) =>
                        c.id === card.id ? { ...c, keyTakeaway: e.target.value } : c
                      )
                    )
                  }
                  placeholder="فكرة للتذكّر (اختياري)"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                />

                <MediaPicker
                  value={card.mediaUrl}
                  onChange={(url) =>
                    setLearningCards((prev) =>
                      prev.map((c) => (c.id === card.id ? { ...c, mediaUrl: url } : c))
                    )
                  }
                />
              </div>
            ))}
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
              {saving ? 'جاري الحفظ...' : 'حفظ الدرس'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
