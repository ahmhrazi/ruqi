/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Pause, Play, Sparkles } from 'lucide-react';
import type { ArcadeChoiceItem } from '../../core/arcadeGames';
import { soundEffects } from '../../core/sound';
import type { QuestionAttemptDetail, SoundPackId } from '../../core/types';

interface BalloonPopGameProps {
  items: ArcadeChoiceItem[];
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onScoreChange?: (score: number) => void;
  onFinish: (details: QuestionAttemptDetail[]) => void;
}

interface BalloonSprite {
  optionId: string;
  text: string;
  isCorrect: boolean;
  lanePercent: number;
  yPercent: number;
  speedPerSec: number;
  phase: number;
  colorHex: string;
  popped: boolean;
}

const BALLOON_COLORS = ['#3287B8', '#0F766E', '#D97706', '#102D4B'];

function buildSpritesForItem(item: ArcadeChoiceItem): BalloonSprite[] {
  const count = item.options.length;
  const lanes =
    count === 2
      ? [32, 68]
      : count === 3
      ? [22, 50, 78]
      : [15, 38, 62, 85];

  const startYs = [72, 46, 86, 58];
  return item.options.map((opt, idx) => ({
    optionId: opt.id,
    text: opt.text,
    isCorrect: opt.isCorrect,
    lanePercent: lanes[idx] ?? 50,
    yPercent: startYs[idx % startYs.length],
    speedPerSec: 12 + (idx % 3) * 2.5,
    phase: idx * 1.4,
    colorHex: BALLOON_COLORS[idx % BALLOON_COLORS.length],
    popped: false,
  }));
}

export const BalloonPopGame: React.FC<BalloonPopGameProps> = ({
  items,
  soundEnabled,
  soundPack = 'classic_chime',
  onScoreChange,
  onFinish,
}) => {
  const [roundIndex, setRoundIndex] = useState(0);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  const currentItem = items[roundIndex];
  const [balloons, setBalloons] = useState<BalloonSprite[]>(() =>
    currentItem ? buildSpritesForItem(currentItem) : []
  );
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'miss'; text: string } | null>(null);
  const [roundStartedAt, setRoundStartedAt] = useState<number>(Date.now());
  const [roundLocked, setRoundLocked] = useState(false);

  const detailsRef = useRef<QuestionAttemptDetail[]>([]);
  const rafRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!currentItem) return;
    setBalloons(buildSpritesForItem(currentItem));
    setFeedback(null);
    setRoundLocked(false);
    setRoundStartedAt(Date.now());
  }, [currentItem, roundIndex]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // Gentle vertical drift loop (disabled seamlessly when calm/static mode is active)
  useEffect(() => {
    if (reduceMotion || roundLocked || !currentItem) {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      return;
    }

    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      setBalloons((prev) =>
        prev.map((b) => {
          if (b.popped) return b;
          let nextY = b.yPercent - b.speedPerSec * dt;
          if (nextY < -18) {
            nextY = 104;
          }
          return { ...b, yPercent: nextY };
        })
      );

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [currentItem, reduceMotion, roundIndex, roundLocked]);

  const finishOrAdvance = useCallback(
    (nextLives: number) => {
      advanceTimerRef.current = window.setTimeout(() => {
        if (nextLives <= 0 || roundIndex + 1 >= items.length) {
          onFinish(detailsRef.current);
        } else {
          setRoundIndex((i) => i + 1);
        }
      }, 900);
    },
    [items.length, onFinish, roundIndex]
  );

  const handlePopBalloon = useCallback(
    (optionId: string) => {
      if (!currentItem || roundLocked) return;
      const target = balloons.find((b) => b.optionId === optionId);
      if (!target || target.popped) return;

      const timeSpentSeconds = Math.max(1, Math.round((Date.now() - roundStartedAt) / 1000));

      if (target.isCorrect) {
        setRoundLocked(true);
        setBalloons((prev) =>
          prev.map((b) => (b.optionId === optionId ? { ...b, popped: true } : b))
        );
        const speedBonus = timeSpentSeconds <= 5 ? 5 : 0;
        const earned = currentItem.points + speedBonus;
        const nextScore = score + earned;
        setScore(nextScore);
        onScoreChange?.(nextScore);
        soundEffects.playBalloonPop(soundEnabled, soundPack);

        setFeedback({
          kind: 'ok',
          text:
            speedBonus > 0
              ? `إصابة سريعة! +${earned} نقطة (شاملة +${speedBonus} سرعة)`
              : `أحسنت! +${earned} نقطة`,
        });

        detailsRef.current.push({
          questionId: currentItem.sourceQuestionId ?? currentItem.id,
          questionPrompt: currentItem.prompt,
          questionType: currentItem.questionType,
          isCorrect: true,
          earnedPoints: earned,
          timeSpentSeconds,
        });

        finishOrAdvance(lives);
      } else {
        // Wrong balloon: lose 1 heart, pop wrong balloon
        const nextLives = Math.max(0, lives - 1);
        setLives(nextLives);
        setBalloons((prev) =>
          prev.map((b) => (b.optionId === optionId ? { ...b, popped: true } : b))
        );
        soundEffects.playWrong(soundEnabled, soundPack);

        if (nextLives <= 0) {
          setRoundLocked(true);
          const correctOpt = currentItem.options.find((o) => o.isCorrect);
          setFeedback({
            kind: 'miss',
            text: `انتهت المحاولات! الإجابة الصحيحة: ${correctOpt?.text ?? ''}`,
          });
          detailsRef.current.push({
            questionId: currentItem.sourceQuestionId ?? currentItem.id,
            questionPrompt: currentItem.prompt,
            questionType: currentItem.questionType,
            isCorrect: false,
            earnedPoints: 0,
            timeSpentSeconds,
          });
          finishOrAdvance(0);
        } else {
          setFeedback({
            kind: 'miss',
            text: 'بالون غير مطابق! جرّب بالوناً آخر بسرعة.',
          });
        }
      }
    },
    [
      balloons,
      currentItem,
      finishOrAdvance,
      lives,
      onScoreChange,
      roundLocked,
      roundStartedAt,
      score,
      soundEnabled,
      soundPack,
    ]
  );

  // Number keys 1..4 shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (roundLocked || !currentItem) return;
      const num = Number(e.key);
      if (num >= 1 && num <= balloons.length) {
        const target = balloons[num - 1];
        if (target && !target.popped) {
          e.preventDefault();
          handlePopBalloon(target.optionId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [balloons, currentItem, handlePopBalloon, roundLocked]);

  const staticLayoutPositions = useMemo(() => {
    return balloons.map((_, idx) => ({
      x: balloons.length <= 2 ? (idx === 0 ? 28 : 72) : idx % 2 === 0 ? 28 : 72,
      y: idx < 2 ? 30 : 72,
    }));
  }, [balloons]);

  if (!currentItem) return null;

  return (
    <div className="space-y-4">
      {/* Top Question & Lives HUD */}
      <div className="rounded-3xl border border-[#E3DFD3] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs sm:text-sm font-bold text-[#102D4B]">
            <span className="tabular-nums text-[#3287B8]">
              الجولة {roundIndex + 1} / {items.length}
            </span>
            <span className="inline-flex items-center gap-1" aria-label={`المحاولات المتبقية ${lives}`}>
              {[1, 2, 3].map((h) => (
                <Heart
                  key={h}
                  className={`h-4 w-4 ${
                    h <= lives ? 'fill-rose-500 text-rose-500' : 'text-slate-300'
                  }`}
                />
              ))}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setReduceMotion((r) => !r)}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-[#F6F5F0] px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              {reduceMotion ? <Play className="h-3.5 w-3.5 text-[#3287B8]" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{reduceMotion ? 'تحريك البالونات' : 'تثبيت الحركة'}</span>
            </button>
            <span className="font-display text-sm font-extrabold text-[#102D4B] tabular-nums">
              النقاط: {score}
            </span>
          </div>
        </div>

        <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#102D4B] leading-relaxed">
          {currentItem.prompt}
        </h3>
      </div>

      {/* Playfield Arena */}
      <div className="relative h-[410px] sm:h-[440px] w-full overflow-hidden rounded-3xl border border-[#CFE3EE] bg-gradient-to-b from-[#E8F5FA] via-[#F4FAFC] to-[#FAF8F2] select-none">
        {feedback && (
          <div
            className={`absolute top-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 rounded-2xl border px-4 py-2 text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap ${
              feedback.kind === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-amber-300 bg-amber-50 text-amber-950'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {balloons.map((b, idx) => {
          const xPct = reduceMotion ? staticLayoutPositions[idx]?.x ?? b.lanePercent : b.lanePercent;
          const yPct = reduceMotion ? staticLayoutPositions[idx]?.y ?? 50 : b.yPercent;

          return (
            <button
              key={b.optionId}
              type="button"
              disabled={b.popped || roundLocked}
              onClick={() => handlePopBalloon(b.optionId)}
              style={{
                left: `${xPct}%`,
                top: `${yPct}%`,
                transform: `translate(-50%, -50%) scale(${b.popped ? 0.4 : 1})`,
                opacity: b.popped ? 0 : 1,
                transition: 'opacity 180ms ease-out, transform 180ms ease-out',
              }}
              className="absolute z-10 flex flex-col items-center focus:outline-none group"
            >
              {/* Balloon Body */}
              <div
                style={{ backgroundColor: b.colorHex }}
                className="relative min-w-[126px] max-w-[175px] sm:min-w-[146px] sm:max-w-[200px] min-h-[104px] rounded-[50%_50%_46%_46%] px-3.5 py-3 text-white shadow-md border-2 border-white/50 flex flex-col items-center justify-center text-center group-hover:scale-105 transition-transform"
              >
                <span className="mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-[11px] font-extrabold tabular-nums">
                  {idx + 1}
                </span>
                <span className="text-xs sm:text-sm font-bold leading-snug line-clamp-3">
                  {b.text}
                </span>
              </div>
              {/* Balloon Knot & String */}
              <div
                aria-hidden="true"
                className="h-2.5 w-2.5 -mt-1 rotate-45 rounded-xs"
                style={{ backgroundColor: b.colorHex }}
              />
              <div aria-hidden="true" className="h-9 w-px bg-slate-400/70" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
