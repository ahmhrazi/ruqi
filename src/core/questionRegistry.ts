/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  FillBlankPayload,
  GradeResult,
  ImageChoicePayload,
  MatchingPayload,
  MultipleChoicePayload,
  OrderEventsPayload,
  Question,
  QuestionTypeId,
  StudentAnswer,
  TrueFalsePayload,
} from './types';

export interface QuestionTypeSpec<TPayload = Record<string, unknown>> {
  id: QuestionTypeId;
  labelAr: string;
  descriptionAr: string;
  iconName: string;
  createDefaultPayload: () => TPayload;
  validatePayload: (payload: TPayload) => string | null;
  grade: (question: Question, answer: StudentAnswer) => GradeResult;
  formatCorrectAnswer: (question: Question) => string;
}

function normalizeArabicText(input: string, caseSensitive = false): string {
  let normalized = input
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove Arabic diacritics (Tashkeel)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
  if (!caseSensitive) {
    normalized = normalized.toLowerCase();
  }
  return normalized;
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

const registry = new Map<QuestionTypeId, QuestionTypeSpec<any>>();

export function registerQuestionType<TPayload>(spec: QuestionTypeSpec<TPayload>): void {
  registry.set(spec.id, spec);
}

export function getQuestionTypeSpec(typeId: QuestionTypeId): QuestionTypeSpec | undefined {
  return registry.get(typeId);
}

export function getAllQuestionTypeSpecs(): QuestionTypeSpec[] {
  return Array.from(registry.values());
}

// 1. Multiple Choice
registerQuestionType<MultipleChoicePayload>({
  id: 'multiple_choice',
  labelAr: 'اختيار من متعدد',
  descriptionAr: 'يختار الطالب إجابة واحدة صحيحة من عدة خيارات.',
  iconName: 'ListChecks',
  createDefaultPayload: () => {
    const id1 = makeId('opt');
    const id2 = makeId('opt');
    const id3 = makeId('opt');
    return {
      options: [
        { id: id1, text: '' },
        { id: id2, text: '' },
        { id: id3, text: '' },
      ],
      correctOptionId: id1,
    };
  },
  validatePayload: (payload) => {
    if (!payload.options || payload.options.length < 2) {
      return 'يجب إضافة خيارين على الأقل.';
    }
    if (payload.options.some((o) => !o.text.trim())) {
      return 'يرجى تعبئة نص جميع الخيارات.';
    }
    if (!payload.options.some((o) => o.id === payload.correctOptionId)) {
      return 'يرجى تحديد الإجابة الصحيحة.';
    }
    return null;
  },
  grade: (question, answer) => {
    const payload = question.payload as MultipleChoicePayload;
    const selectedId =
      answer.type === 'multiple_choice' ? answer.selectedOptionId : '';
    const isCorrect = selectedId === payload.correctOptionId;
    const correctOption = payload.options.find((o) => o.id === payload.correctOptionId);
    return {
      isCorrect,
      scoreRatio: isCorrect ? 1 : 0,
      earnedPoints: isCorrect ? question.points : 0,
      correctSummary: correctOption?.text ?? '',
    };
  },
  formatCorrectAnswer: (question) => {
    const payload = question.payload as MultipleChoicePayload;
    return payload.options.find((o) => o.id === payload.correctOptionId)?.text ?? '';
  },
});

// 2. True / False
registerQuestionType<TrueFalsePayload>({
  id: 'true_false',
  labelAr: 'صح أو خطأ',
  descriptionAr: 'يحدد الطالب مدى صحة العبارة المعروضة.',
  iconName: 'CheckCircle2',
  createDefaultPayload: () => ({
    correctAnswer: true,
  }),
  validatePayload: (payload) => {
    if (typeof payload.correctAnswer !== 'boolean') {
      return 'يرجى تحديد هل العبارة صحيحة أم خاطئة.';
    }
    return null;
  },
  grade: (question, answer) => {
    const payload = question.payload as TrueFalsePayload;
    const selected = answer.type === 'true_false' ? answer.selectedValue : null;
    const isCorrect = selected === payload.correctAnswer;
    return {
      isCorrect,
      scoreRatio: isCorrect ? 1 : 0,
      earnedPoints: isCorrect ? question.points : 0,
      correctSummary: payload.correctAnswer ? 'صح' : 'خطأ',
    };
  },
  formatCorrectAnswer: (question) => {
    const payload = question.payload as TrueFalsePayload;
    return payload.correctAnswer ? 'صح' : 'خطأ';
  },
});

// 3. Order Events
registerQuestionType<OrderEventsPayload>({
  id: 'order_events',
  labelAr: 'ترتيب أحداث',
  descriptionAr: 'يرتّب الطالب الأحداث أو الخطوات بالتسلسل الزمني أو المنطقي الصحيح.',
  iconName: 'ArrowUpDown',
  createDefaultPayload: () => ({
    items: [
      { id: makeId('ev'), text: '' },
      { id: makeId('ev'), text: '' },
      { id: makeId('ev'), text: '' },
    ],
  }),
  validatePayload: (payload) => {
    if (!payload.items || payload.items.length < 2) {
      return 'يجب إضافة حدثين على الأقل للترتيب.';
    }
    if (payload.items.some((item) => !item.text.trim())) {
      return 'يرجى كتابة نص كل حدث.';
    }
    return null;
  },
  grade: (question, answer) => {
    const payload = question.payload as OrderEventsPayload;
    const submitted = answer.type === 'order_events' ? answer.orderedIds : [];
    const expectedIds = payload.items.map((i) => i.id);
    const isCorrect =
      submitted.length === expectedIds.length &&
      expectedIds.every((id, index) => submitted[index] === id);
    return {
      isCorrect,
      scoreRatio: isCorrect ? 1 : 0,
      earnedPoints: isCorrect ? question.points : 0,
      correctSummary: payload.items.map((i, idx) => `${idx + 1}. ${i.text}`).join(' ← '),
    };
  },
  formatCorrectAnswer: (question) => {
    const payload = question.payload as OrderEventsPayload;
    return payload.items.map((i, idx) => `${idx + 1}. ${i.text}`).join(' ← ');
  },
});

// 4. Matching Pairs
registerQuestionType<MatchingPayload>({
  id: 'matching',
  labelAr: 'توصيل العناصر',
  descriptionAr: 'يصل الطالب كل عنصر في القائمة الأولى بما يناسبه في القائمة الثانية.',
  iconName: 'GitCompareArrows',
  createDefaultPayload: () => ({
    pairs: [
      { id: makeId('pair'), left: '', right: '' },
      { id: makeId('pair'), left: '', right: '' },
      { id: makeId('pair'), left: '', right: '' },
    ],
  }),
  validatePayload: (payload) => {
    if (!payload.pairs || payload.pairs.length < 2) {
      return 'يجب إضافة زوجين على الأقل للتوصيل.';
    }
    if (payload.pairs.some((p) => !p.left.trim() || !p.right.trim())) {
      return 'يرجى تعبئة طرفي التوصيل لجميع العناصر.';
    }
    return null;
  },
  grade: (question, answer) => {
    const payload = question.payload as MatchingPayload;
    const matches = answer.type === 'matching' ? answer.matches : {};
    let correctPairs = 0;
    for (const pair of payload.pairs) {
      if (matches[pair.id] === pair.id) {
        correctPairs += 1;
      }
    }
    const isCorrect = correctPairs === payload.pairs.length;
    const scoreRatio = payload.pairs.length > 0 ? correctPairs / payload.pairs.length : 0;
    return {
      isCorrect,
      scoreRatio,
      earnedPoints: isCorrect ? question.points : Math.round(question.points * scoreRatio * 0.5),
      correctSummary: payload.pairs.map((p) => `${p.left} ⟵ ${p.right}`).join(' | '),
    };
  },
  formatCorrectAnswer: (question) => {
    const payload = question.payload as MatchingPayload;
    return payload.pairs.map((p) => `${p.left} ⟵ ${p.right}`).join(' | ');
  },
});

// 5. Fill in the Blank
registerQuestionType<FillBlankPayload>({
  id: 'fill_blank',
  labelAr: 'إكمال الفراغ',
  descriptionAr: 'يكمل الطالب الكلمة أو المعلومة الناقصة كتابةً أو من بنك الكلمات.',
  iconName: 'TextCursorInput',
  createDefaultPayload: () => ({
    acceptedAnswers: [''],
    wordBank: [],
    caseSensitive: false,
  }),
  validatePayload: (payload) => {
    const validAnswers = (payload.acceptedAnswers ?? []).filter((a) => a.trim().length > 0);
    if (validAnswers.length === 0) {
      return 'يرجى إضافة إجابة مقبولة واحدة على الأقل.';
    }
    return null;
  },
  grade: (question, answer) => {
    const payload = question.payload as FillBlankPayload;
    const raw = answer.type === 'fill_blank' ? answer.text : '';
    const studentClean = normalizeArabicText(raw, payload.caseSensitive);
    const isCorrect = payload.acceptedAnswers.some(
      (candidate) => normalizeArabicText(candidate, payload.caseSensitive) === studentClean && studentClean.length > 0
    );
    return {
      isCorrect,
      scoreRatio: isCorrect ? 1 : 0,
      earnedPoints: isCorrect ? question.points : 0,
      correctSummary: payload.acceptedAnswers[0] ?? '',
    };
  },
  formatCorrectAnswer: (question) => {
    const payload = question.payload as FillBlankPayload;
    return payload.acceptedAnswers[0] ?? '';
  },
});

// 6. Image Choice
registerQuestionType<ImageChoicePayload>({
  id: 'image_choice',
  labelAr: 'تحديد الصورة الصحيحة',
  descriptionAr: 'يختار الطالب الصورة المطابقة للسؤال من بين مجموعة صور.',
  iconName: 'Image',
  createDefaultPayload: () => {
    const id1 = makeId('img');
    const id2 = makeId('img');
    return {
      options: [
        { id: id1, label: '', imageUrl: '' },
        { id: id2, label: '', imageUrl: '' },
      ],
      correctOptionId: id1,
    };
  },
  validatePayload: (payload) => {
    if (!payload.options || payload.options.length < 2) {
      return 'يجب إضافة صورتين على الأقل.';
    }
    if (payload.options.some((o) => !o.label.trim() || !o.imageUrl.trim())) {
      return 'يرجى اختيار صورة وكتابة وصف مختصر لكل خيار.';
    }
    if (!payload.options.some((o) => o.id === payload.correctOptionId)) {
      return 'يرجى تحديد الصورة الصحيحة.';
    }
    return null;
  },
  grade: (question, answer) => {
    const payload = question.payload as ImageChoicePayload;
    const selectedId = answer.type === 'image_choice' ? answer.selectedOptionId : '';
    const isCorrect = selectedId === payload.correctOptionId;
    const correctOption = payload.options.find((o) => o.id === payload.correctOptionId);
    return {
      isCorrect,
      scoreRatio: isCorrect ? 1 : 0,
      earnedPoints: isCorrect ? question.points : 0,
      correctSummary: correctOption?.label ?? '',
    };
  },
  formatCorrectAnswer: (question) => {
    const payload = question.payload as ImageChoicePayload;
    return payload.options.find((o) => o.id === payload.correctOptionId)?.label ?? '';
  },
});
