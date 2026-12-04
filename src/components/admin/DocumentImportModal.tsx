/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FileText,
  FileUp,
  HelpCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  extractParagraphsFromDocumentFile,
  parseParagraphsToLessonDraft,
  parseParagraphsToQuestionDrafts,
  type ParsedParagraph,
} from '../../core/documentParser';
import type { GeneratedQuestionDraft } from '../../core/questionGenerator';
import { getQuestionTypeSpec } from '../../core/questionRegistry';
import { createEntityId } from '../../core/storage';
import type { DifficultyLevel, LearningCard, Lesson } from '../../core/types';

interface DocumentImportModalProps {
  open: boolean;
  initialMode: 'lesson' | 'questions';
  unitId: string;
  currentLesson: Lesson | null;
  onSaveNewLesson: (
    lesson: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt' | 'order'> & {
      id?: string;
      order?: number;
    }
  ) => Promise<Lesson>;
  onUpdateLessonCards: (lesson: Lesson, mergedCards: LearningCard[]) => Promise<void>;
  onSaveQuestions: (lessonId: string, drafts: GeneratedQuestionDraft[]) => Promise<void>;
  onClose: () => void;
}

interface EditableQuestionItem {
  key: string;
  selected: boolean;
  draft: GeneratedQuestionDraft;
}

export const DocumentImportModal: React.FC<DocumentImportModalProps> = ({
  open,
  initialMode,
  unitId,
  currentLesson,
  onSaveNewLesson,
  onUpdateLessonCards,
  onSaveQuestions,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<'lesson' | 'questions'>(initialMode);
  const [fileName, setFileName] = useState<string>('');
  const [paragraphs, setParagraphs] = useState<ParsedParagraph[] | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lesson draft state
  const [lessonTarget, setLessonTarget] = useState<'new_lesson' | 'append_current'>('new_lesson');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [cards, setCards] = useState<LearningCard[]>([]);

  // Questions draft state
  const [questionItems, setQuestionItems] = useState<EditableQuestionItem[]>([]);
  const [usedAutoFallback, setUsedAutoFallback] = useState(false);

  useEffect(() => {
    if (!open) return;
    setImportMode(initialMode);
    setFileName('');
    setParagraphs(null);
    setExtracting(false);
    setSaving(false);
    setError(null);
    setLessonTarget('new_lesson');
    setLessonTitle('');
    setLessonSummary('');
    setCards([]);
    setQuestionItems([]);
    setUsedAutoFallback(false);
  }, [initialMode, open]);

  if (!open) return null;

  const hydrateModeDrafts = (
    extracted: ParsedParagraph[],
    name: string,
    mode: 'lesson' | 'questions'
  ) => {
    setError(null);
    try {
      if (mode === 'lesson') {
        const draft = parseParagraphsToLessonDraft(extracted, name);
        setLessonTitle(draft.title);
        setLessonSummary(draft.summary);
        setCards(draft.cards);
      } else {
        if (!currentLesson) {
          setError('لا يوجد درس محدد لاستيراد الأسئلة إليه. يمكنك استيراد الملف كدرس جديد أولاً.');
          setQuestionItems([]);
          return;
        }
        const parsed = parseParagraphsToQuestionDrafts(extracted, currentLesson.id, name);
        setUsedAutoFallback(parsed.usedAutoFallback);
        setQuestionItems(
          parsed.drafts.map((d, idx) => ({
            key: `imp_${Date.now()}_${idx}`,
            selected: true,
            draft: d,
          }))
        );
        if (parsed.drafts.length === 0) {
          setError('لم يتمكن المحلل من استخراج أسئلة كافية من هذا الملف.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحليل محتوى الملف.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setError(null);
    setFileName(file.name);
    try {
      const extracted = await extractParagraphsFromDocumentFile(file);
      setParagraphs(extracted);
      hydrateModeDrafts(extracted, file.name, importMode);
    } catch (err) {
      setParagraphs(null);
      setCards([]);
      setQuestionItems([]);
      setError(err instanceof Error ? err.message : 'تعذر قراءة الملف.');
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSwitchMode = (nextMode: 'lesson' | 'questions') => {
    setImportMode(nextMode);
    if (paragraphs) {
      hydrateModeDrafts(paragraphs, fileName || 'درس مستورد', nextMode);
    } else {
      setError(null);
    }
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      if (importMode === 'lesson') {
        const cleanedCards = cards.filter((c) => c.title.trim() || c.body.trim());
        if (cleanedCards.length === 0) {
          throw new Error('يرجى الإبقاء على بطاقة شرح واحدة على الأقل قبل الحفظ.');
        }
        if (lessonTarget === 'append_current' && currentLesson) {
          await onUpdateLessonCards(currentLesson, [
            ...currentLesson.learningCards,
            ...cleanedCards,
          ]);
        } else {
          if (!lessonTitle.trim()) {
            throw new Error('يرجى كتابة عنوان الدرس.');
          }
          await onSaveNewLesson({
            unitId,
            title: lessonTitle.trim(),
            summary: lessonSummary.trim() || cleanedCards[0].body.slice(0, 120),
            estimatedMinutes: Math.max(3, Math.min(20, cleanedCards.length * 2)),
            learningCards: cleanedCards,
          });
        }
        onClose();
      } else {
        if (!currentLesson) {
          throw new Error('اختر درساً أولاً لإضافة الأسئلة إليه.');
        }
        const chosen = questionItems
          .filter((q) => q.selected && q.draft.prompt.trim().length > 0)
          .map((q) => ({ ...q.draft, lessonId: currentLesson.id }));
        if (chosen.length === 0) {
          throw new Error('حدد سؤالاً واحداً على الأقل لإضافته.');
        }
        await onSaveQuestions(currentLesson.id, chosen);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ المحتوى المستورد.');
    } finally {
      setSaving(false);
    }
  };

  const selectedQuestionsCount = questionItems.filter(
    (q) => q.selected && q.draft.prompt.trim().length > 0
  ).length;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="mx-auto my-4 sm:my-6 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#102D4B] text-[#E8D9BB]">
              <FileUp className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                استيراد محتوى من ملف PDF أو Word
              </h2>
              <p className="text-xs text-slate-500">
                يدعم ملفات Word (.docx) وملفات PDF النصية (.pdf) والملفات النصية (.txt) مباشرة دون إنترنت.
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

        {/* Mode Selector */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleSwitchMode('lesson')}
            className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              importMode === 'lesson'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>استيراد كدرس وبطاقات شرح</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('questions')}
            className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              importMode === 'questions'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>استيراد كأسئلة مباشرة للدرس</span>
          </button>
        </div>

        {/* File Drop/Choose Box */}
        <div className="rounded-xl border border-dashed border-slate-300 bg-[#F6F5F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#102D4B] flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#3287B8]" />
              <span>{fileName ? `الملف المختار: ${fileName}` : 'اختر ملف الدرس أو ورقة الأسئلة'}</span>
            </p>
            <p className="text-xs text-slate-600">
              ملاحظة: يجب أن يكون ملف PDF نصياً (قابل للنسخ)، وملف Word بصيغة .docx الحديثة.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={extracting}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#3287B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#276E98] disabled:opacity-60"
          >
            <FileUp className="h-4 w-4" />
            <span>{extracting ? 'جاري قراءة الملف...' : fileName ? 'اختيار ملف آخر' : 'اختيار ملف PDF / Word'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        {/* LESSON IMPORT PREVIEW */}
        {paragraphs && importMode === 'lesson' && (
          <div className="space-y-4">
            {currentLesson && (
              <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="lesson_import_target"
                    checked={lessonTarget === 'new_lesson'}
                    onChange={() => setLessonTarget('new_lesson')}
                    className="h-4 w-4 accent-[#3287B8]"
                  />
                  <span>إنشاء درس جديد في الوحدة الحالية</span>
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="lesson_import_target"
                    checked={lessonTarget === 'append_current'}
                    onChange={() => setLessonTarget('append_current')}
                    className="h-4 w-4 accent-[#3287B8]"
                  />
                  <span>إلحاق البطاقات بالدرس الحالي ({currentLesson.title})</span>
                </label>
              </div>
            )}

            {lessonTarget === 'new_lesson' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الدرس</label>
                  <input
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ملخص مختصر</label>
                  <input
                    type="text"
                    value={lessonSummary}
                    onChange={(e) => setLessonSummary(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 tabular-nums">
                البطاقات المستخرجة ({cards.length}) — يمكنك التعديل قبل الحفظ:
              </span>
              <button
                type="button"
                onClick={() =>
                  setCards((prev) => [
                    ...prev,
                    { id: createEntityId('card'), title: '', body: '', keyTakeaway: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                بطاقة إضافية
              </button>
            </div>

            <div className="space-y-3 max-h-[42vh] overflow-y-auto pr-1">
              {cards.map((card, idx) => (
                <div
                  key={card.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#3287B8]">بطاقة {idx + 1}</span>
                    {cards.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setCards((prev) => prev.filter((c) => c.id !== card.id))}
                        className="text-xs font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        حذف
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={card.title}
                    onChange={(e) =>
                      setCards((prev) =>
                        prev.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c))
                      )
                    }
                    placeholder="عنوان البطاقة"
                    className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold"
                  />
                  <textarea
                    rows={3}
                    value={card.body}
                    onChange={(e) =>
                      setCards((prev) =>
                        prev.map((c) => (c.id === card.id ? { ...c, body: e.target.value } : c))
                      )
                    }
                    placeholder="محتوى الشرح..."
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={card.keyTakeaway ?? ''}
                    onChange={(e) =>
                      setCards((prev) =>
                        prev.map((c) =>
                          c.id === card.id ? { ...c, keyTakeaway: e.target.value } : c
                        )
                      )
                    }
                    placeholder="فكرة مهمة للتذكّر (اختياري)"
                    className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* QUESTIONS IMPORT PREVIEW */}
        {paragraphs && importMode === 'questions' && questionItems.length > 0 && (
          <div className="space-y-3">
            {usedAutoFallback && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-900">
                الملف لا يتبع تنسيق أسئلة مرقّمة جاهزاً، لذا جرى تحليل محتواه وتوليد مسودة أسئلة منه تلقائياً — راجعها وعدّلها قبل الاعتماد.
              </div>
            )}

            <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
              {questionItems.map((item, idx) => {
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
                    className={`rounded-xl border p-3.5 space-y-2.5 ${
                      item.selected ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) =>
                            setQuestionItems((prev) =>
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
                            setQuestionItems((prev) =>
                              prev.map((x) =>
                                x.key === item.key
                                  ? {
                                      ...x,
                                      draft: {
                                        ...x.draft,
                                        difficulty: e.target.value as DifficultyLevel,
                                      },
                                    }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold"
                        >
                          <option value="easy">سهل</option>
                          <option value="medium">متوسط</option>
                          <option value="hard">متقدم</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setQuestionItems((prev) => prev.filter((x) => x.key !== item.key))
                          }
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={item.draft.prompt}
                      onChange={(e) =>
                        setQuestionItems((prev) =>
                          prev.map((x) =>
                            x.key === item.key
                              ? { ...x, draft: { ...x.draft, prompt: e.target.value } }
                              : x
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-[#3287B8] focus:bg-white focus:outline-none"
                    />

                    {answerSummary && (
                      <p className="rounded-lg bg-[#F6F5F0] px-3 py-2 text-xs text-slate-700">
                        <span className="font-bold text-[#102D4B]">الإجابة المعتمدة: </span>
                        {answerSummary}
                      </p>
                    )}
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
            disabled={
              saving ||
              !paragraphs ||
              (importMode === 'lesson' ? cards.length === 0 : selectedQuestionsCount === 0)
            }
            onClick={handleSave}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#3287B8] px-5 py-2 text-sm font-bold text-white hover:bg-[#276E98] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>
              {saving
                ? 'جاري الحفظ...'
                : importMode === 'lesson'
                ? lessonTarget === 'append_current'
                  ? `إلحاق البطاقات بالدرس (${cards.length})`
                  : `حفظ كدرس جديد (${cards.length} بطاقات)`
                : `إضافة الأسئلة للدرس (${selectedQuestionsCount})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
