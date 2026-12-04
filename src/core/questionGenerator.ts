/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getQuestionTypeSpec } from './questionRegistry';
import type {
  CoreQuestionTypeId,
  DifficultyLevel,
  FillBlankPayload,
  LearningCard,
  Lesson,
  MatchingPayload,
  MultipleChoicePayload,
  OrderEventsPayload,
  Question,
  TrueFalsePayload,
} from './types';

export type GeneratedQuestionDraft = Omit<
  Question,
  'id' | 'createdAt' | 'updatedAt' | 'order'
>;

export interface GenerateQuestionsOptions {
  lesson: Lesson;
  existingQuestions?: Question[];
  extraLessonCards?: LearningCard[];
  maxCount?: number;
  allowedTypes?: CoreQuestionTypeId[];
  pointsPerQuestion?: number;
}

const DEFAULT_ALLOWED_TYPES: CoreQuestionTypeId[] = [
  'multiple_choice',
  'true_false',
  'matching',
  'order_events',
  'fill_blank',
];

const ARABIC_STOPWORDS = new Set([
  'في',
  'من',
  'على',
  'إلى',
  'الى',
  'عن',
  'مع',
  'بين',
  'هذا',
  'هذه',
  'ذلك',
  'تلك',
  'الذي',
  'التي',
  'الذين',
  'اللاتي',
  'حيث',
  'عندما',
  'كما',
  'أن',
  'إن',
  'كان',
  'كانت',
  'يكون',
  'تكون',
  'هو',
  'هي',
  'هم',
  'هن',
  'نحن',
  'أو',
  'ثم',
  'بعد',
  'قبل',
  'خلال',
  'أثناء',
  'حول',
  'دون',
  'بعض',
  'جميع',
  'كل',
  'أكثر',
  'أقل',
  'مثل',
  'أيضاً',
  'ايضا',
  'فقط',
  'عبر',
  'منذ',
  'لأن',
  'حتى',
  'تحت',
  'فوق',
  'أمام',
  'وراء',
  'ضد',
  'نحو',
  'لدي',
  'لدى',
  'يمكن',
  'تعد',
  'يعد',
  'تعتبر',
  'يعتبر',
  'تشمل',
  'يشمل',
]);

function makeDraftId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizePromptKey(text: string): string {
  return text
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function truncateClean(text: string, maxLen = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim()}...`;
}

function extractPrimarySentence(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const parts = clean
    .split(/[.!؟\n]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 12);
  return parts[0] ?? clean;
}

interface ExtractedCardFact {
  title: string;
  fact: string;
  shortFact: string;
  explanation: string;
}

function extractFactsFromLesson(
  lesson: Lesson,
  extraCards: LearningCard[] = []
): { primary: ExtractedCardFact[]; extra: ExtractedCardFact[] } {
  const mapCard = (card: LearningCard): ExtractedCardFact | null => {
    const title = card.title.replace(/\s+/g, ' ').trim();
    const body = card.body.replace(/\s+/g, ' ').trim();
    const takeaway = (card.keyTakeaway ?? '').replace(/\s+/g, ' ').trim();
    const rawFact = takeaway || extractPrimarySentence(body);
    if (!title && !rawFact) return null;

    const effectiveTitle = title || truncateClean(rawFact, 45);
    const effectiveFact = rawFact || effectiveTitle;
    return {
      title: effectiveTitle,
      fact: effectiveFact,
      shortFact: truncateClean(effectiveFact, 110),
      explanation: takeaway
        ? `${effectiveTitle}: ${takeaway}`
        : `${effectiveTitle}: ${truncateClean(body || effectiveFact, 140)}`,
    };
  };

  let primary = lesson.learningCards
    .map(mapCard)
    .filter((f): f is ExtractedCardFact => Boolean(f));

  // Fallback: split lesson summary into factual sentences if no learning cards exist
  if (primary.length === 0 && lesson.summary.trim()) {
    const sentences = lesson.summary
      .split(/[.!؟\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 14);
    primary = sentences.map((sentence, idx) => ({
      title: `نقطة ${idx + 1}: ${truncateClean(sentence, 36)}`,
      fact: sentence,
      shortFact: truncateClean(sentence, 110),
      explanation: sentence,
    }));
  }

  const extra = extraCards
    .map(mapCard)
    .filter((f): f is ExtractedCardFact => Boolean(f));

  return { primary, extra };
}

function pickKeywordForBlank(sentence: string, preferredTitle: string): string | null {
  const cleanTitle = preferredTitle.replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  if (
    cleanTitle &&
    cleanTitle.length >= 3 &&
    cleanTitle.split(/\s+/).length <= 3 &&
    sentence.includes(cleanTitle)
  ) {
    return cleanTitle;
  }

  const words = sentence
    .split(/\s+/)
    .map((w) => w.replace(/^[«»"'(]+|[»"').،؛:!؟]+$/g, ''))
    .filter((w) => w.length >= 4 && !/^\d+$/.test(w));

  const candidates = words.filter((w) => !ARABIC_STOPWORDS.has(w.toLowerCase()));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.length - a.length);
  return candidates[0];
}

function rotateDistractors(pool: string[], correct: string, limit = 3): string[] {
  const seen = new Set<string>([normalizePromptKey(correct)]);
  const out: string[] = [];
  for (const item of pool) {
    const clean = item.trim();
    const key = normalizePromptKey(clean);
    if (!clean || !key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}

function rotateArrayIndex<T>(items: T[], correctIndex: number): { items: T[]; correctIndex: number } {
  if (items.length <= 1) return { items, correctIndex };
  const shift = (correctIndex + 1) % items.length;
  const rotated = items.map((_, i) => items[(i + shift) % items.length]);
  const newCorrectIdx = rotated.findIndex((_, i) => (i + shift) % items.length === correctIndex);
  return { items: rotated, correctIndex: newCorrectIdx };
}

export function generateQuestionsFromLesson(
  options: GenerateQuestionsOptions
): GeneratedQuestionDraft[] {
  const {
    lesson,
    existingQuestions = [],
    extraLessonCards = [],
    maxCount = 6,
    allowedTypes = DEFAULT_ALLOWED_TYPES,
    pointsPerQuestion = 10,
  } = options;

  const allowedSet = new Set<CoreQuestionTypeId>(allowedTypes);
  const { primary, extra } = extractFactsFromLesson(lesson, extraLessonCards);
  if (primary.length === 0) {
    throw new Error(
      'لا يوجد محتوى كافٍ داخل الدرس للتوليد التلقائي. أضف بطاقة شرح واحدة أو ملخصاً واضحاً أولاً.'
    );
  }

  const allPool = [...primary, ...extra];
  const existingKeys = new Set(existingQuestions.map((q) => normalizePromptKey(q.prompt)));
  const candidatesByType: Record<CoreQuestionTypeId, GeneratedQuestionDraft[]> = {
    multiple_choice: [],
    true_false: [],
    matching: [],
    order_events: [],
    fill_blank: [],
    image_choice: [],
  };

  // 1. Multiple choice questions (concept -> fact, and fact -> concept)
  if (allowedSet.has('multiple_choice') && allPool.length >= 2) {
    const factPool = allPool.map((f) => f.shortFact);
    const titlePool = allPool.map((f) => f.title);

    primary.forEach((item, idx) => {
      const distractors = rotateDistractors(factPool, item.shortFact, 3);
      if (distractors.length >= 1) {
        const rawOptions = [item.shortFact, ...distractors];
        const { items: arranged, correctIndex } = rotateArrayIndex(rawOptions, idx % rawOptions.length);
        const optRecords = arranged.map((text) => ({ id: makeDraftId('opt'), text }));
        const payload: MultipleChoicePayload = {
          options: optRecords,
          correctOptionId: optRecords[correctIndex].id,
        };
        candidatesByType.multiple_choice.push({
          lessonId: lesson.id,
          type: 'multiple_choice',
          prompt: `أيٌّ مما يلي يعبّر بدقة عن «${item.title}» في درس ${lesson.title}؟`,
          explanation: item.explanation,
          difficulty: 'easy',
          points: pointsPerQuestion,
          payload,
        });
      }

      const titleDistractors = rotateDistractors(titlePool, item.title, 3);
      if (titleDistractors.length >= 1 && item.shortFact !== item.title) {
        const rawTitles = [item.title, ...titleDistractors];
        const { items: arrangedTitles, correctIndex } = rotateArrayIndex(
          rawTitles,
          (idx + 1) % rawTitles.length
        );
        const optRecords = arrangedTitles.map((text) => ({ id: makeDraftId('opt'), text }));
        const payload: MultipleChoicePayload = {
          options: optRecords,
          correctOptionId: optRecords[correctIndex].id,
        };
        candidatesByType.multiple_choice.push({
          lessonId: lesson.id,
          type: 'multiple_choice',
          prompt: `إلى أي عنوان أو مفهوم في درس «${lesson.title}» تشير العبارة الآتية: «${item.shortFact}»؟`,
          explanation: item.explanation,
          difficulty: 'medium',
          points: pointsPerQuestion,
          payload,
        });
      }
    });
  }

  // 2. Matching pairs (1 matching question per chunk of up to 4 cards)
  if (allowedSet.has('matching') && primary.length >= 2) {
    const distinctPairs = primary.filter(
      (f) => normalizePromptKey(f.title) !== normalizePromptKey(f.shortFact)
    );
    if (distinctPairs.length >= 2) {
      for (let start = 0; start < distinctPairs.length; start += 4) {
        const chunk = distinctPairs.slice(start, start + 4);
        if (chunk.length < 2) continue;
        const payload: MatchingPayload = {
          pairs: chunk.map((f) => ({
            id: makeDraftId('pair'),
            left: f.title,
            right: f.shortFact,
          })),
        };
        candidatesByType.matching.push({
          lessonId: lesson.id,
          type: 'matching',
          prompt:
            start === 0
              ? `صِل كل مفهوم في درس «${lesson.title}» بما يناسبه من وصف:`
              : `صِل المفاهيم التالية من درس «${lesson.title}» بوصفها الصحيح:`,
          explanation: chunk.map((c) => c.explanation).join(' · '),
          difficulty: 'medium',
          points: pointsPerQuestion + 5,
          payload,
        });
      }
    }
  }

  // 3. True / False statements (both true facts & controlled mismatched statements)
  if (allowedSet.has('true_false')) {
    primary.forEach((item, idx) => {
      const truePayload: TrueFalsePayload = { correctAnswer: true };
      candidatesByType.true_false.push({
        lessonId: lesson.id,
        type: 'true_false',
        prompt: `حدّد صحة العبارة التالية وفقاً لدرس «${lesson.title}»: ${item.shortFact}`,
        explanation: `صحيح: ${item.explanation}`,
        difficulty: 'easy',
        points: pointsPerQuestion,
        payload: truePayload,
      });

      if (primary.length >= 2) {
        const other = primary[(idx + 1) % primary.length];
        if (
          normalizePromptKey(item.title) !== normalizePromptKey(other.title) &&
          normalizePromptKey(item.shortFact) !== normalizePromptKey(other.shortFact)
        ) {
          const falsePayload: TrueFalsePayload = { correctAnswer: false };
          candidatesByType.true_false.push({
            lessonId: lesson.id,
            type: 'true_false',
            prompt: `في درس «${lesson.title}»، يرتبط مفهوم «${item.title}» مباشرةً بالعبارة: «${other.shortFact}».`,
            explanation: `خطأ: العبارة المذكورة تخص «${other.title}»، أما «${item.title}» فمعناه: ${item.shortFact}.`,
            difficulty: 'medium',
            points: pointsPerQuestion,
            payload: falsePayload,
          });
        }
      }
    });
  }

  // 4. Fill in the blank (from keyTakeaway or primary sentence + word bank)
  if (allowedSet.has('fill_blank')) {
    const wordPool = allPool
      .map((f) => pickKeywordForBlank(f.fact, f.title))
      .filter((w): w is string => Boolean(w));

    primary.forEach((item) => {
      const keyword = pickKeywordForBlank(item.fact, item.title);
      if (!keyword) return;
      const blanked = item.fact.replace(keyword, '______');
      if (blanked === item.fact) return;

      const distractors = rotateDistractors(wordPool, keyword, 3);
      const wordBank = distractors.length > 0 ? [keyword, ...distractors] : [];
      const payload: FillBlankPayload = {
        acceptedAnswers: [keyword],
        wordBank: wordBank.sort((a, b) => a.localeCompare(b, 'ar')),
        caseSensitive: false,
      };
      candidatesByType.fill_blank.push({
        lessonId: lesson.id,
        type: 'fill_blank',
        prompt: `أكمل الفراغ بالكلمة المناسبة: ${truncateClean(blanked, 130)}`,
        explanation: item.explanation,
        difficulty: 'medium' as DifficultyLevel,
        points: pointsPerQuestion,
        payload,
      });
    });
  }

  // 5. Order Events (when lesson has >= 3 ordered cards)
  if (allowedSet.has('order_events') && primary.length >= 3) {
    const orderedSlice = primary.slice(0, 5);
    const payload: OrderEventsPayload = {
      items: orderedSlice.map((f) => ({
        id: makeDraftId('ev'),
        text: f.title,
        hint: truncateClean(f.shortFact, 55),
      })),
    };
    candidatesByType.order_events.push({
      lessonId: lesson.id,
      type: 'order_events',
      prompt: `رتّب محاور وعناصر درس «${lesson.title}» وفق التسلسل الوارد في الدرس:`,
      explanation: orderedSlice.map((f, i) => `${i + 1}. ${f.title}`).join(' ← '),
      difficulty: 'medium',
      points: pointsPerQuestion + 5,
      payload,
    });
  }

  // Round-robin pick across requested types for balanced variety
  const result: GeneratedQuestionDraft[] = [];
  const cursors: Record<CoreQuestionTypeId, number> = {
    multiple_choice: 0,
    true_false: 0,
    matching: 0,
    order_events: 0,
    fill_blank: 0,
    image_choice: 0,
  };

  const activeTypes = DEFAULT_ALLOWED_TYPES.filter(
    (t) => allowedSet.has(t) && candidatesByType[t].length > 0
  );

  let progressed = true;
  while (result.length < maxCount && progressed) {
    progressed = false;
    for (const qType of activeTypes) {
      if (result.length >= maxCount) break;
      const list = candidatesByType[qType];
      while (cursors[qType] < list.length) {
        const candidate = list[cursors[qType]++];
        const spec = getQuestionTypeSpec(candidate.type);
        if (
          spec &&
          spec.validatePayload(candidate.payload as unknown as Record<string, unknown>) !== null
        ) {
          continue;
        }
        const key = normalizePromptKey(candidate.prompt);
        if (existingKeys.has(key)) {
          continue;
        }
        existingKeys.add(key);
        result.push(candidate);
        progressed = true;
        break;
      }
    }
  }

  return result;
}
