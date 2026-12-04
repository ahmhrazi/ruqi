/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { shuffleArray } from './engine';
import type {
  FillBlankPayload,
  ImageChoicePayload,
  Lesson,
  MatchingPayload,
  MultipleChoicePayload,
  OrderEventsPayload,
  Question,
  QuestionTypeId,
  TrueFalsePayload,
} from './types';

export type ArcadeGameId =
  | 'spin_wheel'
  | 'memory_match'
  | 'gameshow_quiz'
  | 'open_box'
  | 'balloon_pop';

export interface ArcadeGameTemplate {
  id: ArcadeGameId;
  title: string;
  shortDesc: string;
  rulesSummary: string;
  accentBg: string;
  accentText: string;
  minRecommendedItems: number;
}

export const ARCADE_TEMPLATES: ArcadeGameTemplate[] = [
  {
    id: 'spin_wheel',
    title: 'عجلة الحظ العشوائية',
    shortDesc: 'أدر العجلة واكسب نقاط التحدي الذي تقف عنده',
    rulesSummary:
      'اضغط على «أدر العجلة» لاختيار سؤال عشوائي، أجب بدقة لتحصد النقاط وتتجاوز كل الشرائح.',
    accentBg: 'bg-sky-50',
    accentText: 'text-[#3287B8]',
    minRecommendedItems: 2,
  },
  {
    id: 'memory_match',
    title: 'مطابقة البطاقات والذاكرة',
    shortDesc: 'اقلب البطاقات وطابق المفهوم مع إجابته بأقل عدد محاولات',
    rulesSummary:
      'اقلب بطاقتين في كل مرة لتطابق كل مفهوم مع الإجابة الصحيحة له بأسرع وقت وأقل محاولات.',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    minRecommendedItems: 2,
  },
  {
    id: 'gameshow_quiz',
    title: 'مسابقة العرض التلفزيوني',
    shortDesc: 'أجواء استوديو حماسية مع مضاعف السلسلة و3 وسائل مساعدة',
    rulesSummary:
      'أجب قبل انتهاء المؤقت لتضاعف نقاطك حتى ×3، واستخدم حذف إجابتين أو التلميح أو الوقت الإضافي بذكاء.',
    accentBg: 'bg-[#102D4B]/8',
    accentText: 'text-[#102D4B]',
    minRecommendedItems: 2,
  },
  {
    id: 'open_box',
    title: 'افتح الصندوق',
    shortDesc: 'اختر صندوقاً غامضاً لتكشف سؤالاً أو مكافأة مضاعفة النقاط',
    rulesSummary:
      'اضغط على أي صندوق مرقّم لفتحه؛ قد يحمل سؤالاً أو بطاقة مضاعف نقاط أو تلميحاً مجانياً!',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-800',
    minRecommendedItems: 2,
  },
  {
    id: 'balloon_pop',
    title: 'صيد البالونات السريع',
    shortDesc: 'فرقع البالون الذي يحمل الإجابة الصحيحة قبل نفاد المحاولات',
    rulesSummary:
      'اقرأ السؤال في الأعلى ثم المس أو اضغط رقم البالون المطابق للإجابة الصحيحة بسرعة ودقة.',
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-700',
    minRecommendedItems: 2,
  },
];

export interface ArcadeChoiceOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface ArcadeChoiceItem {
  id: string;
  sourceQuestionId?: string;
  lessonId: string;
  questionType: QuestionTypeId;
  shortLabel: string;
  prompt: string;
  hint?: string;
  explanation: string;
  points: number;
  options: ArcadeChoiceOption[];
}

export interface ArcadeMemoryPair {
  id: string;
  sourceQuestionId?: string;
  lessonId: string;
  leftText: string;
  rightText: string;
  hint?: string;
}

export type OpenBoxBonusKind = 'bonus_points' | 'multiplier_2x' | 'free_hint';

export type OpenBoxSlot =
  | {
      boxNumber: number;
      kind: 'question';
      item: ArcadeChoiceItem;
    }
  | {
      boxNumber: number;
      kind: 'bonus';
      bonusKind: OpenBoxBonusKind;
      title: string;
      description: string;
      bonusPoints: number;
    };

function truncateLabel(text: string, maxLen = 58): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function firstSentence(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const split = clean.split(/[.!؟\n]/).map((s) => s.trim()).filter(Boolean);
  return split[0] ?? clean;
}

function collectDistractorPool(questions: Question[], lessons: Lesson[]): string[] {
  const pool = new Set<string>();

  for (const q of questions) {
    if (q.type === 'multiple_choice') {
      const p = q.payload as MultipleChoicePayload;
      for (const opt of p.options ?? []) {
        if (opt.text.trim()) pool.add(opt.text.trim());
      }
    } else if (q.type === 'fill_blank') {
      const p = q.payload as FillBlankPayload;
      for (const word of [...(p.acceptedAnswers ?? []), ...(p.wordBank ?? [])]) {
        if (word.trim()) pool.add(word.trim());
      }
    } else if (q.type === 'matching') {
      const p = q.payload as MatchingPayload;
      for (const pair of p.pairs ?? []) {
        if (pair.right.trim()) pool.add(pair.right.trim());
      }
    } else if (q.type === 'order_events') {
      const p = q.payload as OrderEventsPayload;
      for (const item of p.items ?? []) {
        if (item.text.trim()) pool.add(item.text.trim());
      }
    } else if (q.type === 'image_choice') {
      const p = q.payload as ImageChoicePayload;
      for (const opt of p.options ?? []) {
        if (opt.label.trim()) pool.add(opt.label.trim());
      }
    }
  }

  for (const l of lessons) {
    for (const card of l.learningCards) {
      if (card.title.trim()) pool.add(card.title.trim());
      if (card.keyTakeaway?.trim()) pool.add(truncateLabel(card.keyTakeaway, 48));
    }
  }

  return Array.from(pool);
}

function pickUniqueDistractors(
  correctTexts: string[],
  localCandidates: string[],
  globalPool: string[],
  needed: number
): string[] {
  const excluded = new Set(correctTexts.map(normalizeText));
  const picked: string[] = [];

  for (const candidate of [...localCandidates, ...shuffleArray(globalPool)]) {
    const clean = candidate.trim();
    if (!clean) continue;
    const norm = normalizeText(clean);
    if (excluded.has(norm)) continue;
    excluded.add(norm);
    picked.push(clean);
    if (picked.length >= needed) break;
  }

  return picked;
}

export function adaptQuestionToChoiceItem(
  q: Question,
  distractorPool: string[]
): ArcadeChoiceItem | null {
  const basePoints = Math.max(5, q.points || 10);

  if (q.type === 'multiple_choice') {
    const payload = q.payload as MultipleChoicePayload;
    const validOptions = (payload.options ?? []).filter((o) => o.text.trim().length > 0);
    if (validOptions.length < 2) return null;
    const mapped: ArcadeChoiceOption[] = validOptions.slice(0, 4).map((o) => ({
      id: o.id,
      text: o.text.trim(),
      isCorrect: o.id === payload.correctOptionId,
    }));
    if (!mapped.some((m) => m.isCorrect)) {
      const correctOpt = validOptions.find((o) => o.id === payload.correctOptionId);
      if (!correctOpt) return null;
      mapped[mapped.length - 1] = {
        id: correctOpt.id,
        text: correctOpt.text.trim(),
        isCorrect: true,
      };
    }
    return {
      id: `arcade_${q.id}`,
      sourceQuestionId: q.id,
      lessonId: q.lessonId,
      questionType: q.type,
      shortLabel: truncateLabel(q.prompt, 24),
      prompt: q.prompt,
      explanation: q.explanation || 'أحسنت! واصل التقدم.',
      points: basePoints,
      options: shuffleArray(mapped),
    };
  }

  if (q.type === 'true_false') {
    const payload = q.payload as TrueFalsePayload;
    return {
      id: `arcade_${q.id}`,
      sourceQuestionId: q.id,
      lessonId: q.lessonId,
      questionType: q.type,
      shortLabel: truncateLabel(q.prompt, 24),
      prompt: q.prompt,
      explanation: q.explanation || (payload.correctAnswer ? 'العبارة صحيحة.' : 'العبارة غير صحيحة.'),
      points: basePoints,
      options: [
        { id: 'true', text: 'عبارة صحيحة ✓', isCorrect: Boolean(payload.correctAnswer) },
        { id: 'false', text: 'عبارة خاطئة ✗', isCorrect: !payload.correctAnswer },
      ],
    };
  }

  if (q.type === 'image_choice') {
    const payload = q.payload as ImageChoicePayload;
    const valid = (payload.options ?? []).filter((o) => o.label.trim().length > 0);
    if (valid.length < 2) return null;
    const mapped = valid.slice(0, 4).map((o) => ({
      id: o.id,
      text: o.label.trim(),
      isCorrect: o.id === payload.correctOptionId,
    }));
    if (!mapped.some((m) => m.isCorrect)) return null;
    return {
      id: `arcade_${q.id}`,
      sourceQuestionId: q.id,
      lessonId: q.lessonId,
      questionType: q.type,
      shortLabel: truncateLabel(q.prompt, 24),
      prompt: q.prompt,
      explanation: q.explanation || 'إجابة دقيقة!',
      points: basePoints,
      options: shuffleArray(mapped),
    };
  }

  if (q.type === 'fill_blank') {
    const payload = q.payload as FillBlankPayload;
    const correctAnswer = payload.acceptedAnswers?.[0]?.trim();
    if (!correctAnswer) return null;
    const distractors = pickUniqueDistractors(
      payload.acceptedAnswers ?? [correctAnswer],
      payload.wordBank ?? [],
      distractorPool,
      3
    );
    if (distractors.length === 0) return null;
    const options: ArcadeChoiceOption[] = [
      { id: 'ans_correct', text: correctAnswer, isCorrect: true },
      ...distractors.map((d, idx) => ({ id: `ans_dist_${idx}`, text: d, isCorrect: false })),
    ];
    return {
      id: `arcade_${q.id}`,
      sourceQuestionId: q.id,
      lessonId: q.lessonId,
      questionType: q.type,
      shortLabel: truncateLabel(q.prompt, 24),
      prompt: q.prompt,
      hint: `تبدأ الإجابة بحرف «${correctAnswer[0]}»`,
      explanation: q.explanation || `الإجابة الصحيحة هي: ${correctAnswer}`,
      points: basePoints,
      options: shuffleArray(options),
    };
  }

  if (q.type === 'matching') {
    const payload = q.payload as MatchingPayload;
    const pairs = (payload.pairs ?? []).filter((p) => p.left.trim() && p.right.trim());
    if (pairs.length < 2) return null;
    const target = pairs[Math.floor(Math.random() * pairs.length)];
    const distractors = pickUniqueDistractors(
      [target.right],
      pairs.filter((p) => p.id !== target.id).map((p) => p.right),
      distractorPool,
      3
    );
    if (distractors.length === 0) return null;
    return {
      id: `arcade_${q.id}`,
      sourceQuestionId: q.id,
      lessonId: q.lessonId,
      questionType: q.type,
      shortLabel: truncateLabel(target.left, 24),
      prompt: `ما العبارة التي ترتبط بـ «${target.left.trim()}»؟`,
      explanation: q.explanation || `يرتبط «${target.left}» بـ «${target.right}».`,
      points: basePoints,
      options: shuffleArray([
        { id: 'match_ok', text: target.right.trim(), isCorrect: true },
        ...distractors.map((d, idx) => ({ id: `match_d_${idx}`, text: d, isCorrect: false })),
      ]),
    };
  }

  if (q.type === 'order_events') {
    const payload = q.payload as OrderEventsPayload;
    const items = (payload.items ?? []).filter((item) => item.text.trim());
    if (items.length < 2) return null;
    const firstItem = items[0];
    const distractors = pickUniqueDistractors(
      [firstItem.text],
      items.slice(1).map((i) => i.text),
      distractorPool,
      3
    );
    if (distractors.length === 0) return null;
    return {
      id: `arcade_${q.id}`,
      sourceQuestionId: q.id,
      lessonId: q.lessonId,
      questionType: q.type,
      shortLabel: truncateLabel(q.prompt, 24),
      prompt: `${q.prompt} — أي الخطوات أو العناصر التالية يأتي أولاً؟`,
      hint: firstItem.hint,
      explanation: q.explanation || `البداية الصحيحة هي: ${firstItem.text}`,
      points: basePoints,
      options: shuffleArray([
        { id: 'ord_first', text: firstItem.text.trim(), isCorrect: true },
        ...distractors.map((d, idx) => ({ id: `ord_d_${idx}`, text: d, isCorrect: false })),
      ]),
    };
  }

  return null;
}

export function buildArcadeChoiceDeck(params: {
  questions: Question[];
  lessons: Lesson[];
  gameId?: ArcadeGameId;
  maxItems?: number;
  allowCardFallback?: boolean;
}): ArcadeChoiceItem[] {
  const maxItems = Math.max(1, params.maxItems ?? 8);
  const distractorPool = collectDistractorPool(params.questions, params.lessons);

  // 1. Collect teacher-customized game questions first (filtered by gameId if targetGames is specified)
  const fromCustom: ArcadeChoiceItem[] = [];
  const customOnlyLessonIds = new Set<string>();

  for (const lesson of params.lessons) {
    const customCfg = lesson.customArcade;
    if (!customCfg) continue;

    const matchingCustom: ArcadeChoiceItem[] = [];
    for (const c of customCfg.customChoiceItems ?? []) {
      const targetGames = c.targetGames;
      if (
        targetGames &&
        targetGames.length > 0 &&
        params.gameId &&
        params.gameId !== 'memory_match' &&
        !targetGames.includes(params.gameId)
      ) {
        continue;
      }

      const validOpts = (c.options ?? []).filter((o) => o.text.trim().length > 0);
      if (!c.prompt.trim() || validOpts.length < 2) continue;
      if (!validOpts.some((o) => o.id === c.correctOptionId)) continue;

      matchingCustom.push({
        id: `custom_arc_${lesson.id}_${c.id}`,
        lessonId: lesson.id,
        questionType: 'multiple_choice',
        shortLabel: truncateLabel(c.prompt, 24),
        prompt: c.prompt.trim(),
        hint: c.hint?.trim() || undefined,
        explanation: c.explanation?.trim() || 'إجابة ممتازة!',
        points: Math.max(5, c.points || 10),
        options: shuffleArray(
          validOpts.slice(0, 4).map((o) => ({
            id: o.id,
            text: o.text.trim(),
            isCorrect: o.id === c.correctOptionId,
          }))
        ),
      });
    }

    if (customCfg.choiceSourceMode === 'custom_only' && matchingCustom.length > 0) {
      customOnlyLessonIds.add(lesson.id);
    }
    fromCustom.push(...matchingCustom);
  }

  const orderedCustom = shuffleArray(fromCustom).slice(0, maxItems);
  if (orderedCustom.length >= maxItems) {
    return orderedCustom;
  }

  // 2. Pull lesson question bank for lessons NOT locked to custom_only
  const usedPrompts = new Set(orderedCustom.map((item) => normalizeText(item.prompt)));
  const fromQuestions: ArcadeChoiceItem[] = [];

  for (const q of shuffleArray(params.questions)) {
    if (customOnlyLessonIds.has(q.lessonId)) continue;
    const adapted = adaptQuestionToChoiceItem(q, distractorPool);
    if (adapted && !usedPrompts.has(normalizeText(adapted.prompt))) {
      usedPrompts.add(normalizeText(adapted.prompt));
      fromQuestions.push(adapted);
    }
    if (orderedCustom.length + fromQuestions.length >= maxItems) {
      return [...orderedCustom, ...fromQuestions];
    }
  }

  if (params.allowCardFallback === false) {
    return [...orderedCustom, ...fromQuestions];
  }

  // 3. Fallback to learning cards for remaining slots (excluding custom_only lessons)
  const fromCards: ArcadeChoiceItem[] = [];
  for (const lesson of shuffleArray(params.lessons)) {
    if (customOnlyLessonIds.has(lesson.id)) continue;
    for (const card of shuffleArray(lesson.learningCards)) {
      const answerText = truncateLabel(card.keyTakeaway?.trim() || firstSentence(card.body), 64);
      const titleText = card.title.trim();
      if (!titleText || !answerText || answerText.length < 6) continue;

      const prompt = `ما الفكرة المرتبطة بـ «${titleText}»؟`;
      if (usedPrompts.has(normalizeText(prompt))) continue;

      const distractors = pickUniqueDistractors([answerText, titleText], [], distractorPool, 3);
      if (distractors.length === 0) continue;

      usedPrompts.add(normalizeText(prompt));
      fromCards.push({
        id: `arcade_card_${lesson.id}_${card.id}`,
        lessonId: lesson.id,
        questionType: 'multiple_choice',
        shortLabel: truncateLabel(titleText, 24),
        prompt,
        hint: `من درس: ${lesson.title}`,
        explanation: card.keyTakeaway?.trim() || firstSentence(card.body),
        points: 10,
        options: shuffleArray([
          { id: 'card_ok', text: answerText, isCorrect: true },
          ...distractors.map((d, idx) => ({ id: `card_d_${idx}`, text: d, isCorrect: false })),
        ]),
      });

      if (orderedCustom.length + fromQuestions.length + fromCards.length >= maxItems) {
        return [...orderedCustom, ...fromQuestions, ...fromCards];
      }
    }
  }

  return [...orderedCustom, ...fromQuestions, ...fromCards];
}

export function buildMemoryMatchPairs(params: {
  questions: Question[];
  lessons: Lesson[];
  maxPairs?: number;
}): ArcadeMemoryPair[] {
  const maxPairs = Math.max(2, params.maxPairs ?? 6);
  const pairs: ArcadeMemoryPair[] = [];
  const usedLeft = new Set<string>();
  const usedRight = new Set<string>();

  const tryPush = (pair: ArcadeMemoryPair) => {
    const left = truncateLabel(pair.leftText, 64);
    const right = truncateLabel(pair.rightText, 56);
    if (!left || !right) return;
    const normL = normalizeText(left);
    const normR = normalizeText(right);
    if (normL === normR || usedLeft.has(normL) || usedRight.has(normR)) return;
    usedLeft.add(normL);
    usedRight.add(normR);
    pairs.push({
      ...pair,
      leftText: left,
      rightText: right,
    });
  };

  // 0. Teacher-customized Memory Match pairs take top priority
  const customOnlyLessonIds = new Set<string>();
  for (const lesson of shuffleArray(params.lessons)) {
    const cfg = lesson.customArcade;
    if (!cfg) continue;
    const customList = (cfg.customMemoryPairs ?? []).filter(
      (p) => p.leftText.trim() && p.rightText.trim()
    );
    if (cfg.memorySourceMode === 'custom_only' && customList.length >= 2) {
      customOnlyLessonIds.add(lesson.id);
    }
    for (const p of shuffleArray(customList)) {
      tryPush({
        id: `custom_mem_${lesson.id}_${p.id}`,
        lessonId: lesson.id,
        leftText: p.leftText,
        rightText: p.rightText,
        hint: p.hint,
      });
      if (pairs.length >= maxPairs) return pairs;
    }
  }

  // 1. Native matching questions produce crisp conceptual pairs
  for (const q of shuffleArray(params.questions)) {
    if (customOnlyLessonIds.has(q.lessonId)) continue;
    if (q.type === 'matching') {
      const payload = q.payload as MatchingPayload;
      for (const p of payload.pairs ?? []) {
        tryPush({
          id: `mem_${q.id}_${p.id}`,
          sourceQuestionId: q.id,
          lessonId: q.lessonId,
          leftText: p.left,
          rightText: p.right,
          hint: q.explanation,
        });
        if (pairs.length >= maxPairs) return pairs;
      }
    }
  }

  // 2. Lesson learning cards (concept title <-> key takeaway)
  for (const lesson of shuffleArray(params.lessons)) {
    if (customOnlyLessonIds.has(lesson.id)) continue;
    for (const card of shuffleArray(lesson.learningCards)) {
      const right = card.keyTakeaway?.trim() || firstSentence(card.body);
      if (card.title.trim() && right.trim()) {
        tryPush({
          id: `mem_card_${lesson.id}_${card.id}`,
          lessonId: lesson.id,
          leftText: card.title,
          rightText: right,
          hint: lesson.title,
        });
        if (pairs.length >= maxPairs) return pairs;
      }
    }
  }

  // 3. Multiple choice, image choice, and fill-in-the-blank Q <-> Answer pairs
  for (const q of shuffleArray(params.questions)) {
    if (customOnlyLessonIds.has(q.lessonId)) continue;
    if (q.type === 'multiple_choice') {
      const payload = q.payload as MultipleChoicePayload;
      const correct = (payload.options ?? []).find((o) => o.id === payload.correctOptionId);
      if (correct) {
        tryPush({
          id: `mem_${q.id}`,
          sourceQuestionId: q.id,
          lessonId: q.lessonId,
          leftText: q.prompt,
          rightText: correct.text,
          hint: q.explanation,
        });
      }
    } else if (q.type === 'fill_blank') {
      const payload = q.payload as FillBlankPayload;
      const ans = payload.acceptedAnswers?.[0];
      if (ans) {
        tryPush({
          id: `mem_${q.id}`,
          sourceQuestionId: q.id,
          lessonId: q.lessonId,
          leftText: q.prompt,
          rightText: ans,
          hint: q.explanation,
        });
      }
    } else if (q.type === 'image_choice') {
      const payload = q.payload as ImageChoicePayload;
      const correct = (payload.options ?? []).find((o) => o.id === payload.correctOptionId);
      if (correct) {
        tryPush({
          id: `mem_${q.id}`,
          sourceQuestionId: q.id,
          lessonId: q.lessonId,
          leftText: q.prompt,
          rightText: correct.label,
          hint: q.explanation,
        });
      }
    }
    if (pairs.length >= maxPairs) return pairs;
  }

  return pairs;
}

export function buildOpenBoxBoard(params: {
  choiceItems: ArcadeChoiceItem[];
  totalBoxes?: number;
}): OpenBoxSlot[] {
  const maxBoxes = Math.min(10, Math.max(2, params.totalBoxes ?? 8));
  const questionPool = shuffleArray(params.choiceItems);
  if (questionPool.length === 0) return [];

  const desiredTotal = Math.min(maxBoxes, Math.max(questionPool.length, Math.min(8, questionPool.length + 2)));
  type OpenBoxSlotSeed =
    | { kind: 'question'; item: ArcadeChoiceItem }
    | {
        kind: 'bonus';
        bonusKind: OpenBoxBonusKind;
        title: string;
        description: string;
        bonusPoints: number;
      };

  const bonusCatalog: Array<Extract<OpenBoxSlotSeed, { kind: 'bonus' }>> = [
    {
      kind: 'bonus',
      bonusKind: 'multiplier_2x',
      title: 'صندوق المضاعفة الذهبية ×2',
      description: 'مبروك! إجابتك الصحيحة القادمة ستُحتسب بنقاط مضاعفة تلقائياً.',
      bonusPoints: 5,
    },
    {
      kind: 'bonus',
      bonusKind: 'bonus_points',
      title: 'هدية التميز الفورية (+15 نقطة)',
      description: 'حصلت على صندوق مكافأة محمل بـ 15 نقطة تشجيعية تضاف لرصيدك!',
      bonusPoints: 15,
    },
    {
      kind: 'bonus',
      bonusKind: 'free_hint',
      title: 'مصباح التلميح الذهبي',
      description: 'فُتح لك تلميح مجاني تلقائي للسؤال التالي مع +5 نقاط حماسية.',
      bonusPoints: 5,
    },
  ];

  const rawSlots: OpenBoxSlotSeed[] = questionPool
    .slice(0, desiredTotal)
    .map((item) => ({ kind: 'question', item }));

  let bonusIdx = 0;
  while (rawSlots.length < desiredTotal && bonusIdx < bonusCatalog.length) {
    rawSlots.push(bonusCatalog[bonusIdx]);
    bonusIdx += 1;
  }

  // If we have >= 6 questions, still mix at least 1 bonus box to preserve mystery box delight
  if (rawSlots.length >= 6 && bonusIdx === 0) {
    rawSlots[rawSlots.length - 1] = bonusCatalog[0];
  }

  return shuffleArray(rawSlots).map((slot, index) => ({
    ...slot,
    boxNumber: index + 1,
  }));
}

export function convertLessonToEditableCustomArcade(params: {
  lesson: Lesson;
  lessonQuestions: Question[];
}): {
  choiceItems: Array<{
    id: string;
    prompt: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
    hint?: string;
    explanation?: string;
    points: number;
  }>;
  memoryPairs: Array<{
    id: string;
    leftText: string;
    rightText: string;
    hint?: string;
  }>;
} {
  const baseLesson: Lesson = { ...params.lesson, customArcade: undefined };
  const distractorPool = collectDistractorPool(params.lessonQuestions, [baseLesson]);
  const choiceItems = [];
  for (const q of params.lessonQuestions) {
    const adapted = adaptQuestionToChoiceItem(q, distractorPool);
    if (!adapted) continue;
    const correctOpt = adapted.options.find((o) => o.isCorrect) ?? adapted.options[0];
    choiceItems.push({
      id: `cg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      prompt: adapted.prompt,
      options: adapted.options.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: correctOpt.id,
      hint: adapted.hint,
      explanation: adapted.explanation,
      points: adapted.points,
    });
  }

  const rawPairs = buildMemoryMatchPairs({
    questions: params.lessonQuestions,
    lessons: [baseLesson],
    maxPairs: 12,
  });
  const memoryPairs = rawPairs.map((p) => ({
    id: `mp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    leftText: p.leftText,
    rightText: p.rightText,
    hint: p.hint,
  }));

  return { choiceItems, memoryPairs };
}
