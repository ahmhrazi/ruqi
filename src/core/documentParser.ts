/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import JSZip from 'jszip';
import {
  generateQuestionsFromLesson,
  type GeneratedQuestionDraft,
} from './questionGenerator';
import { getQuestionTypeSpec } from './questionRegistry';
import type {
  FillBlankPayload,
  LearningCard,
  Lesson,
  MultipleChoicePayload,
  TrueFalsePayload,
} from './types';

export interface ParsedParagraph {
  text: string;
  isHeading?: boolean;
}

export interface ParsedLessonDraft {
  title: string;
  summary: string;
  cards: LearningCard[];
}

export interface ParsedQuestionsResult {
  drafts: GeneratedQuestionDraft[];
  usedAutoFallback: boolean;
}

const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024; // 20 MB safety guard

function makeDocId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

export function extractParagraphsFromDocxXml(xmlString: string): ParsedParagraph[] {
  const paragraphs: ParsedParagraph[] = [];

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'application/xml');
    const pNodes = Array.from(doc.getElementsByTagNameNS('*', 'p'));
    for (const pNode of pNodes) {
      const styleNode = pNode.getElementsByTagNameNS('*', 'pStyle')[0];
      const styleVal = (
        styleNode?.getAttribute('w:val') ??
        styleNode?.getAttribute('val') ??
        ''
      ).toLowerCase();
      const isHeading =
        /^(heading|title|subtitle|toc|1|2|3|العنوان)/i.test(styleVal) ||
        styleVal.includes('heading') ||
        styleVal.includes('title');

      const buffer: string[] = [];
      const walk = (node: Node) => {
        if (node.nodeType === 1) {
          const el = node as Element;
          const local = el.localName;
          if (local === 'br' || local === 'cr') {
            buffer.push('\n');
            return;
          }
          if (local === 'tab') {
            buffer.push(' ');
            return;
          }
          if (local === 't' || local === 'delText') {
            buffer.push(el.textContent ?? '');
            return;
          }
        }
        for (const child of Array.from(node.childNodes)) {
          walk(child);
        }
      };
      walk(pNode);

      const joined = buffer
        .join('')
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      for (const line of joined) {
        paragraphs.push({ text: line, isHeading });
      }
    }
    return paragraphs;
  }

  // Lightweight XML fallback for Node/Vitest environments without DOMParser
  const pMatches = xmlString.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  for (const pXml of pMatches) {
    const styleMatch = pXml.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/i);
    const styleVal = (styleMatch?.[1] ?? '').toLowerCase();
    const isHeading =
      /^(heading|title|subtitle|1|2|3)/i.test(styleVal) ||
      styleVal.includes('heading') ||
      styleVal.includes('title');

    const withBreaks = pXml
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
      .replace(/<w:tab\b[^>]*\/>/g, ' ');
    const textPieces = Array.from(withBreaks.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)).map(
      (m) => decodeXmlEntities(m[1])
    );
    const lines = textPieces
      .join('')
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    for (const line of lines) {
      paragraphs.push({ text: line, isHeading });
    }
  }
  return paragraphs;
}

export async function extractParagraphsFromDocxBytes(
  buffer: ArrayBuffer
): Promise<ParsedParagraph[]> {
  const bytes = new Uint8Array(buffer);
  // Check OLE2 Compound Binary header (legacy .doc)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    throw new Error(
      'صيغة Word القديمة (.doc) غير مدعومة مباشرة في المتصفح؛ يرجى حفظ الملف بصيغة (.docx) من برنامج Word ثم إعادة المحاولة.'
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('تعذر قراءة ملف Word؛ تأكد من أنه ملف .docx سليم وغير محمي بكلمة مرور.');
  }

  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('ملف .docx لا يحتوي على نص المستند المتوقع (word/document.xml).');
  }

  const xml = await docEntry.async('string');
  const paragraphs = extractParagraphsFromDocxXml(xml);
  if (paragraphs.length === 0) {
    throw new Error('لم يتم العثور على نص مقروء داخل ملف Word.');
  }
  return paragraphs;
}

export async function extractParagraphsFromPdfBytes(
  buffer: ArrayBuffer
): Promise<ParsedParagraph[]> {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 40);
  const paragraphs: ParsedParagraph[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    interface TextChunk {
      str: string;
      x: number;
      y: number;
      height: number;
    }

    const chunks: TextChunk[] = [];
    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const text = item.str;
      if (!text || !text.trim()) continue;
      const transform = item.transform ?? [1, 0, 0, 1, 0, 0];
      chunks.push({
        str: text,
        x: Number(transform[4] ?? 0),
        y: Number(transform[5] ?? 0),
        height: Math.abs(Number(item.height ?? transform[3] ?? 12)),
      });
    }

    // Group chunks into horizontal lines by Y coordinate (top-to-bottom)
    chunks.sort((a, b) => b.y - a.y);
    const lines: Array<{ y: number; height: number; items: TextChunk[] }> = [];
    for (const chunk of chunks) {
      const lineMatch = lines.find((l) => Math.abs(l.y - chunk.y) <= Math.max(3, chunk.height * 0.45));
      if (lineMatch) {
        lineMatch.items.push(chunk);
        lineMatch.height = Math.max(lineMatch.height, chunk.height);
      } else {
        lines.push({ y: chunk.y, height: chunk.height, items: [chunk] });
      }
    }

    // Reconstruct reading order per line
    const avgHeight =
      lines.length > 0
        ? lines.reduce((sum, l) => sum + l.height, 0) / lines.length
        : 12;

    for (const line of lines) {
      const rawJoined = line.items
        .slice()
        .sort((a, b) => a.x - b.x)
        .map((c) => c.str)
        .join(' ');
      const hasArabic = /[\u0600-\u06FF]/.test(rawJoined);
      const orderedItems = hasArabic
        ? line.items.slice().sort((a, b) => b.x - a.x)
        : line.items.slice().sort((a, b) => a.x - b.x);
      const text = orderedItems
        .map((c) => c.str.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (text) {
        paragraphs.push({
          text,
          isHeading: line.height >= avgHeight * 1.2 && text.length <= 80,
        });
      }
    }
  }

  const totalChars = paragraphs.reduce((acc, p) => acc + p.text.length, 0);
  if (totalChars < 15) {
    throw new Error(
      'لم يُعثر على نص قابل للاستخراج في ملف PDF (قد يكون الملف صوراً ممسوحة ضوئياً). جرّب ملف PDF نصياً أو ملف Word (.docx).'
    );
  }

  return paragraphs;
}

export function extractParagraphsFromPlainText(rawText: string): ParsedParagraph[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const mdMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (mdMatch) {
        return { text: mdMatch[1].trim(), isHeading: true };
      }
      return { text: line, isHeading: false };
    });
}

export async function extractParagraphsFromDocumentFile(
  file: File
): Promise<ParsedParagraph[]> {
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error('حجم الملف كبير جداً (الحد الأقصى 20 ميجابايت).');
  }

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.doc') && !lowerName.endsWith('.docx')) {
    throw new Error(
      'صيغة Word القديمة (.doc) غير مدعومة مباشرة؛ افتح الملف في Word واحفظه بصيغة (.docx) ثم أعد المحاولة.'
    );
  }

  if (lowerName.endsWith('.docx')) {
    const buf = await file.arrayBuffer();
    return extractParagraphsFromDocxBytes(buf);
  }

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const buf = await file.arrayBuffer();
    return extractParagraphsFromPdfBytes(buf);
  }

  if (
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    file.type.startsWith('text/')
  ) {
    const text = await file.text();
    const paragraphs = extractParagraphsFromPlainText(text);
    if (paragraphs.length === 0) {
      throw new Error('الملف النصي فارغ.');
    }
    return paragraphs;
  }

  throw new Error('نوع الملف غير مدعوم. الصيغ المدعومة هي: PDF (.pdf) و Word (.docx) والملفات النصية (.txt).');
}

function isLikelySectionHeading(p: ParsedParagraph, index: number): boolean {
  if (p.isHeading) return true;
  const text = p.text.trim();
  if (text.length === 0 || text.length > 70) return false;
  if (/^(?:أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|المحور|الدرس|الفصل|الوحدة|القسم)\b/.test(text)) {
    return true;
  }
  if (/^[0-9٠-٩]+[.)\-:]\s+/.test(text) && !/[؟?]$/.test(text)) {
    return true;
  }
  if (index === 0 && !/[.!؟]$/.test(text) && text.split(/\s+/).length <= 10) {
    return true;
  }
  if (text.endsWith(':') && text.split(/\s+/).length <= 8) {
    return true;
  }
  return false;
}

function extractTakeawayPrefix(line: string): string | null {
  const m = line.match(
    /^(?:فكرة\s+مهمة(?:\s+للتذكر|\s+للتذكّر)?|الخلاصة|خلاصة|ملاحظة(?:\s+مهمة)?|فائدة|تذكر(?:\s+أن)?)\s*[:\-–]\s*(.+)$/i
  );
  return m ? m[1].trim() : null;
}

export function parseParagraphsToLessonDraft(
  paragraphs: ParsedParagraph[],
  fallbackTitle = 'درس مستورد'
): ParsedLessonDraft {
  const cleanList = paragraphs
    .map((p) => ({ ...p, text: p.text.replace(/\s+/g, ' ').trim() }))
    .filter((p) => p.text.length > 0);

  if (cleanList.length === 0) {
    throw new Error('لا يوجد نص كافٍ لإنشاء بطاقات الدرس.');
  }

  let lessonTitle = stripFileExtension(fallbackTitle) || 'درس مستورد';
  let startIdx = 0;

  if (isLikelySectionHeading(cleanList[0], 0) && cleanList.length > 1) {
    lessonTitle = cleanList[0].text.replace(/:$/, '').trim();
    startIdx = 1;
  }

  const remaining = cleanList.slice(startIdx);
  const cards: LearningCard[] = [];
  let currentTitle = '';
  let currentBodyLines: string[] = [];
  let currentTakeaway = '';

  const flushCard = () => {
    const body = currentBodyLines.join('\n').trim();
    if (!currentTitle && !body && !currentTakeaway) return;
    const cardTitle =
      currentTitle ||
      body.split(/\s+/).slice(0, 5).join(' ').replace(/[.:،؛]+$/, '') ||
      `البطاقة ${cards.length + 1}`;
    cards.push({
      id: makeDocId('card'),
      title: cardTitle.replace(/:$/, '').trim(),
      body: body || currentTakeaway || cardTitle,
      keyTakeaway: currentTakeaway || undefined,
    });
    currentTitle = '';
    currentBodyLines = [];
    currentTakeaway = '';
  };

  for (let i = 0; i < remaining.length; i++) {
    const item = remaining[i];
    const takeaway = extractTakeawayPrefix(item.text);
    if (takeaway) {
      currentTakeaway = currentTakeaway ? `${currentTakeaway} · ${takeaway}` : takeaway;
      continue;
    }

    if (isLikelySectionHeading(item, i + 1) && (currentBodyLines.length > 0 || currentTitle)) {
      flushCard();
      currentTitle = item.text.replace(/^[0-9٠-٩]+[.)\-]\s*/, '').replace(/:$/, '').trim();
      continue;
    }

    if (!currentTitle && isLikelySectionHeading(item, i + 1)) {
      currentTitle = item.text.replace(/^[0-9٠-٩]+[.)\-]\s*/, '').replace(/:$/, '').trim();
      continue;
    }

    currentBodyLines.push(item.text);

    // If document has no headings at all, chunk every ~2 paragraphs (or >320 chars) cleanly into cards
    const charTotal = currentBodyLines.join(' ').length;
    if (!currentTitle && (currentBodyLines.length >= 2 || charTotal >= 320)) {
      flushCard();
    }
  }
  flushCard();

  const limitedCards = cards.slice(0, 20);
  const firstBody = limitedCards[0]?.body ?? lessonTitle;
  const firstSentence = firstBody.split(/[.!؟\n]/)[0]?.trim() ?? firstBody;
  const summary =
    firstSentence.length > 140 ? `${firstSentence.slice(0, 137).trim()}...` : firstSentence;

  return {
    title: lessonTitle,
    summary,
    cards: limitedCards,
  };
}

interface RawQuestionBlock {
  promptLines: string[];
  optionLines: Array<{ label: string; text: string; markedCorrect: boolean }>;
  explicitAnswer?: string;
}

const QUESTION_START_RE =
  /^(?:(?:س(?:ؤال)?\s*[0-9٠-٩]*\s*[:\-.)])|(?:السؤال\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|[0-9٠-٩]+)\s*[:\-.)]?)|(?:[0-9٠-٩]{1,2}\s*[.)\-–]\s+))/i;

const OPTION_LINE_RE =
  /^(?:([أابجدهـ]|[a-dA-D])\s*[.)\-–/]|[•\-*]\s+)\s*(.+)$/;

const ANSWER_LINE_RE =
  /^(?:الإجابة(?:\s+الصحيحة)?|الجواب(?:\s+الصحيح)?|الحل|الصحيح|المفتاح)\s*[:\-–]\s*(.+)$/i;

function splitQuestionBlocks(paragraphs: ParsedParagraph[]): RawQuestionBlock[] {
  const blocks: RawQuestionBlock[] = [];
  let current: RawQuestionBlock | null = null;

  for (const p of paragraphs) {
    const line = p.text.trim();
    if (!line) continue;

    const ansMatch = line.match(ANSWER_LINE_RE);
    if (ansMatch && current) {
      current.explicitAnswer = ansMatch[1].trim();
      continue;
    }

    const qStart = line.match(QUESTION_START_RE);
    if (qStart) {
      if (current) blocks.push(current);
      const cleanedPrompt = line.replace(QUESTION_START_RE, '').trim();
      current = {
        promptLines: cleanedPrompt ? [cleanedPrompt] : [],
        optionLines: [],
      };
      continue;
    }

    const optMatch = line.match(OPTION_LINE_RE);
    if (optMatch && current) {
      let optText = optMatch[2].trim();
      let markedCorrect = false;
      if (/(?:\*|✓|✔|\((?:صح|صحيح|صحيحة)\))\s*$/.test(optText)) {
        markedCorrect = true;
        optText = optText.replace(/(?:\*|✓|✔|\((?:صح|صحيح|صحيحة)\))\s*$/, '').trim();
      }
      current.optionLines.push({
        label: normalizeDigits((optMatch[1] ?? '').trim().toLowerCase()),
        text: optText,
        markedCorrect,
      });
      continue;
    }

    if (current) {
      // Inline Q&A format: "ج: ..."
      const shortAns = line.match(/^ج\s*[:\-–]\s*(.+)$/);
      if (shortAns) {
        current.explicitAnswer = shortAns[1].trim();
      } else if (current.optionLines.length === 0) {
        current.promptLines.push(line);
      }
    }
  }

  if (current) blocks.push(current);
  return blocks;
}

function interpretTrueFalseText(raw: string): boolean | null {
  const clean = raw.trim().replace(/[().]/g, '');
  if (/^(?:صح|صحيح|صحيحة|نعم|true|✓|✔)$/i.test(clean)) return true;
  if (/^(?:خطأ|خطا|غير\s+صحيح|لا|false|✗|✘)$/i.test(clean)) return false;
  return null;
}

export function parseParagraphsToQuestionDrafts(
  paragraphs: ParsedParagraph[],
  lessonId: string,
  fallbackTitle = 'درس مستورد'
): ParsedQuestionsResult {
  const blocks = splitQuestionBlocks(paragraphs);
  const parsedDrafts: GeneratedQuestionDraft[] = [];

  for (const block of blocks) {
    let prompt = block.promptLines.join(' ').replace(/\s+/g, ' ').trim();
    if (!prompt) continue;

    // 1. Multiple Choice block (>= 2 options)
    if (block.optionLines.length >= 2) {
      const options = block.optionLines.map((o) => ({
        id: makeDocId('opt'),
        text: o.text,
        label: o.label,
        markedCorrect: o.markedCorrect,
      }));

      let correctIndex = options.findIndex((o) => o.markedCorrect);
      if (correctIndex === -1 && block.explicitAnswer) {
        const ansClean = block.explicitAnswer.trim().toLowerCase();
        const letterOnly = ansClean.replace(/[().\-\s]/g, '');
        const byLabel = options.findIndex(
          (o) => o.label && (o.label === letterOnly || (letterOnly === 'ا' && o.label === 'أ') || (letterOnly === 'أ' && o.label === 'ا'))
        );
        if (byLabel !== -1) {
          correctIndex = byLabel;
        } else {
          const byText = options.findIndex(
            (o) => o.text.toLowerCase() === ansClean || o.text.toLowerCase().includes(ansClean)
          );
          if (byText !== -1) correctIndex = byText;
        }
      }
      if (correctIndex === -1) correctIndex = 0;

      const payload: MultipleChoicePayload = {
        options: options.map((o) => ({ id: o.id, text: o.text })),
        correctOptionId: options[correctIndex].id,
      };
      const spec = getQuestionTypeSpec('multiple_choice');
      if (!spec || spec.validatePayload(payload as unknown as Record<string, unknown>) === null) {
        parsedDrafts.push({
          lessonId,
          type: 'multiple_choice',
          prompt,
          explanation: `الإجابة الصحيحة: ${options[correctIndex].text}`,
          difficulty: 'medium',
          points: 10,
          payload,
        });
      }
      continue;
    }

    // 2. True / False block
    let tfAnswer: boolean | null = block.explicitAnswer
      ? interpretTrueFalseText(block.explicitAnswer)
      : null;

    if (tfAnswer === null) {
      const trailingTf = prompt.match(/\((صح|خطأ|خطا|صحيح|صحيحة)\)\s*$/);
      if (trailingTf) {
        tfAnswer = interpretTrueFalseText(trailingTf[1]);
        prompt = prompt.replace(/\((صح|خطأ|خطا|صحيح|صحيحة)\)\s*$/, '').trim();
      }
    }

    if (tfAnswer !== null && prompt.length >= 5) {
      const payload: TrueFalsePayload = { correctAnswer: tfAnswer };
      parsedDrafts.push({
        lessonId,
        type: 'true_false',
        prompt,
        explanation: tfAnswer ? 'العبارة صحيحة.' : 'العبارة خاطئة.',
        difficulty: 'easy',
        points: 10,
        payload,
      });
      continue;
    }

    // 3. Fill in the blank / Direct Q&A with explicit answer
    if (block.explicitAnswer && block.explicitAnswer.trim().length > 0) {
      const ans = block.explicitAnswer.trim();
      const normalizedPrompt = /_{2,}|\.{3,}|\[؟\]/.test(prompt)
        ? prompt.replace(/_{2,}|\.{3,}|\[؟\]/, '______')
        : `${prompt} (______ )`;
      const payload: FillBlankPayload = {
        acceptedAnswers: [ans],
        wordBank: [],
        caseSensitive: false,
      };
      const spec = getQuestionTypeSpec('fill_blank');
      if (!spec || spec.validatePayload(payload as unknown as Record<string, unknown>) === null) {
        parsedDrafts.push({
          lessonId,
          type: 'fill_blank',
          prompt: normalizedPrompt,
          explanation: `الإجابة: ${ans}`,
          difficulty: 'medium',
          points: 10,
          payload,
        });
      }
    }
  }

  if (parsedDrafts.length > 0) {
    return { drafts: parsedDrafts, usedAutoFallback: false };
  }

  // Fallback: Document contains lesson text rather than formatted quiz items -> generate questions from parsed cards
  const lessonDraft = parseParagraphsToLessonDraft(paragraphs, fallbackTitle);
  const virtualLesson: Lesson = {
    id: lessonId,
    unitId: 'virtual_unit',
    title: lessonDraft.title,
    summary: lessonDraft.summary,
    order: 0,
    estimatedMinutes: 5,
    learningCards: lessonDraft.cards,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const generated = generateQuestionsFromLesson({
    lesson: virtualLesson,
    maxCount: 8,
  });

  return {
    drafts: generated,
    usedAutoFallback: true,
  };
}
