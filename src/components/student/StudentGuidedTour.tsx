/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  LayoutGrid,
  Sparkles,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { soundEffects } from '../../core/sound';
import type { SoundPackId } from '../../core/types';

export interface GuidedTourStep {
  id: string;
  targetSelector: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOUR_STEPS: GuidedTourStep[] = [
  {
    id: 'hero-cta',
    targetSelector: '[data-tour="hero-cta"]',
    title: 'نقطة انطلاق رحلتك التعليمية',
    description:
      'ابدأ من هنا مباشرة بضغطة واحدة لفتح الدرس المقترح وقراءة بطاقاته المبسطة، أو انتقل فوراً إلى مركز التحديات والألعاب.',
    icon: BookOpen,
  },
  {
    id: 'kpi-strip',
    targetSelector: '[data-tour="kpi-strip"]',
    title: 'لوحة النقاط ومستوى الإتقان',
    description:
      'تابع مجموع نقاطك، أيام مواظبتك المتتالية، عدد الدروس المنجزة، ومتوسط إتقانك في لمحة سريعة تتحدث تلقائياً بعد كل نشاط.',
    icon: TrendingUp,
  },
  {
    id: 'subjects-switcher',
    targetSelector: '[data-tour="subjects-switcher"]',
    title: 'المواد والصفوف المتاحة',
    description:
      'اختر المادة الدراسية والصف المطلوب من هنا للوصول إلى الوحدات والدروس المرتبطة بها في أي وقت.',
    icon: LayoutGrid,
  },
  {
    id: 'student-nav',
    targetSelector: '[data-tour="student-nav"]',
    title: 'التنقل السريع بين الأقسام',
    description:
      'تنقّل بسهولة بين الرئيسية، خريطة الدروس، التحديات والألعاب، تقارير أدائك، وسجل الشارات والإنجازات.',
    icon: Compass,
  },
  {
    id: 'profile-switcher',
    targetSelector: '[data-tour="profile-switcher"]',
    title: 'ملفك الشخصي وتبديل الطالب',
    description:
      'يُحفظ تقدمك بالكامل محلياً على هذا الجهاز؛ ويمكنك من هنا التبديل بين ملفات الطلاب أو إضافة ملف جديد.',
    icon: UserCheck,
  },
];

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
  isFixed: boolean;
}

interface StudentGuidedTourProps {
  open: boolean;
  studentName: string;
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onEnsureHomeTab: () => void;
  onFinish: () => void;
}

function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export const StudentGuidedTour: React.FC<StudentGuidedTourProps> = ({
  open,
  studentName,
  soundEnabled,
  soundPack,
  onEnsureHomeTab,
  onFinish,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [cardSize, setCardSize] = useState({ width: 380, height: 240 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  useEffect(() => {
    if (open) {
      setStepIndex(0);
      onEnsureHomeTab();
    }
  }, [open, onEnsureHomeTab]);

  const measureTarget = useCallback(() => {
    if (!open) return;
    const el = findVisibleTarget(step.targetSelector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const isFixed = window.getComputedStyle(el).position === 'fixed';
    setTargetRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      right: r.right,
      isFixed,
    });
  }, [open, step.targetSelector]);

  // Scroll target gently into view when step changes
  useEffect(() => {
    if (!open) return;
    const el = findVisibleTarget(step.targetSelector);
    if (el) {
      const isFixed = window.getComputedStyle(el).position === 'fixed';
      if (!isFixed) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }
    measureTarget();

    // Re-measure several times during smooth scroll animation
    const t1 = window.setTimeout(measureTarget, 120);
    const t2 = window.setTimeout(measureTarget, 320);
    const t3 = window.setTimeout(measureTarget, 550);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);

    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measureTarget);
      ro.observe(el);
    }

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
      ro?.disconnect();
    };
  }, [measureTarget, open, step.targetSelector]);

  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      setCardSize({ width: r.width, height: r.height });
    }
  }, [open, stepIndex, targetRect]);

  const handleClose = useCallback(() => {
    soundEffects.playTap(soundEnabled, soundPack);
    onFinish();
  }, [onFinish, soundEnabled, soundPack]);

  const handleNext = useCallback(() => {
    if (isLast) {
      soundEffects.playCelebration(soundEnabled, soundPack);
      onFinish();
    } else {
      soundEffects.playTap(soundEnabled, soundPack);
      setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
    }
  }, [isLast, onFinish, soundEnabled, soundPack]);

  const handlePrev = useCallback(() => {
    if (!isFirst) {
      soundEffects.playTap(soundEnabled, soundPack);
      setStepIndex((i) => Math.max(0, i - 1));
    }
  }, [isFirst, soundEnabled, soundPack]);

  // Keyboard support (Escape to close, ArrowLeft = Next in RTL, ArrowRight = Prev in RTL)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, handleNext, handlePrev, open]);

  if (!open) return null;

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768;
  const isMobile = viewportW < 640;

  // Spotlight padding around element
  const pad = targetRect?.isFixed ? 4 : 8;
  const spotlightStyle: React.CSSProperties | null = targetRect
    ? {
        top: Math.max(4, targetRect.top - pad),
        left: Math.max(4, targetRect.left - pad),
        width: Math.min(viewportW - 8, targetRect.width + pad * 2),
        height: Math.min(viewportH - 8, targetRect.height + pad * 2),
        boxShadow: '0 0 0 9999px rgba(16, 45, 75, 0.64)',
      }
    : null;

  // Compute safe popover positioning that never clips outside the viewport
  let popoverStyle: React.CSSProperties;
  if (!targetRect) {
    popoverStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: isMobile ? 'calc(100vw - 1.5rem)' : 'min(410px, calc(100vw - 2rem))',
    };
  } else if (isMobile) {
    const targetMidY = targetRect.top + targetRect.height / 2;
    const placeAbove = targetMidY > viewportH * 0.52 || targetRect.bottom > viewportH - 120;
    if (placeAbove) {
      const bottomOffset = Math.max(16, viewportH - targetRect.top + 14);
      popoverStyle = {
        left: 12,
        right: 12,
        bottom: Math.min(bottomOffset, Math.max(16, viewportH - cardSize.height - 16)),
      };
    } else {
      const topOffset = Math.min(
        Math.max(16, targetRect.bottom + 14),
        Math.max(16, viewportH - cardSize.height - 20)
      );
      popoverStyle = {
        left: 12,
        right: 12,
        top: topOffset,
      };
    }
  } else {
    const gap = 14;
    const margin = 16;
    const width = Math.min(390, viewportW - margin * 2);
    const fitsBelow = targetRect.bottom + gap + cardSize.height <= viewportH - margin;
    const fitsAbove = targetRect.top - gap - cardSize.height >= margin;

    let top: number;
    if (fitsBelow) {
      top = targetRect.bottom + gap;
    } else if (fitsAbove) {
      top = targetRect.top - gap - cardSize.height;
    } else {
      top = Math.max(margin, Math.min(viewportH - cardSize.height - margin, (viewportH - cardSize.height) / 2));
    }

    const centeredLeft = targetRect.left + targetRect.width / 2 - width / 2;
    const left = Math.max(margin, Math.min(viewportW - width - margin, centeredLeft));

    popoverStyle = {
      top,
      left,
      width,
    };
  }

  const StepIcon = step.icon;

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
      aria-describedby="guided-tour-desc"
    >
      {/* Dimmed backdrop fallback when no DOM target is visible */}
      {!spotlightStyle && (
        <div className="fixed inset-0 bg-[#102D4B]/65 backdrop-blur-[1px]" aria-hidden="true" />
      )}

      {/* Spotlight Cutout Ring */}
      {spotlightStyle && (
        <div
          aria-hidden="true"
          style={spotlightStyle}
          className="fixed z-50 pointer-events-none rounded-2xl border-2 border-[#83D0D8] ring-4 ring-[#83D0D8]/25 transition-all duration-300 ease-out"
        />
      )}

      {/* Popover Guidance Card */}
      <div
        ref={cardRef}
        style={popoverStyle}
        className="fixed z-[51] max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-3xl border border-[#E3DFD3] bg-white p-5 sm:p-6 shadow-2xl transition-all duration-200"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#83D0D8]/20 px-3 py-1.5 text-xs font-bold text-[#102D4B]">
            <Sparkles className="h-3.5 w-3.5 text-[#3287B8]" />
            <span className="tabular-nums">
              جولة سريعة · {stepIndex + 1} من {TOUR_STEPS.length}
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-xl text-[#102D4B]/60 hover:bg-[#F6F5F0] hover:text-[#102D4B] transition-colors"
            aria-label="إغلاق الجولة التعريفية"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#102D4B] text-[#E8D9BB]">
            <StepIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="guided-tour-title"
              className="font-display text-base sm:text-lg font-extrabold text-[#102D4B] leading-snug"
            >
              {stepIndex === 0 ? `أهلاً بك يا ${studentName}! ${step.title}` : step.title}
            </h2>
            <p
              id="guided-tour-desc"
              className="mt-1.5 text-sm leading-relaxed text-[#102D4B]/75"
            >
              {step.description}
            </p>
          </div>
        </div>

        {/* Step Indicator Dots */}
        <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
          {TOUR_STEPS.map((item, idx) => (
            <span
              key={item.id}
              className={`h-2 rounded-full transition-all duration-200 ${
                idx === stepIndex
                  ? 'w-6 bg-[#3287B8]'
                  : idx < stepIndex
                  ? 'w-2 bg-[#83D0D8]'
                  : 'w-2 bg-[#E3DFD3]'
              }`}
            />
          ))}
        </div>

        {/* Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#ECEAE2]">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] inline-flex items-center px-2.5 text-xs font-bold text-[#102D4B]/60 hover:text-[#102D4B] transition-colors"
          >
            تخطي الجولة
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={handlePrev}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] px-3.5 py-2 text-xs sm:text-sm font-bold text-[#102D4B] hover:bg-[#ECEAE2] transition-colors"
              >
                <ArrowRight className="h-4 w-4" />
                السابق
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-colors ${
                isLast
                  ? 'bg-[#E8D9BB] text-[#102D4B] hover:bg-[#DFCA9F]'
                  : 'bg-[#3287B8] text-white hover:bg-[#276E98]'
              }`}
            >
              <span>{isLast ? 'ابدأ التعلم الآن' : 'التالي'}</span>
              {!isLast && <ArrowLeft className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
