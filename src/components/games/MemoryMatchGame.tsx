/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Layers, Sparkles } from 'lucide-react';
import type { ArcadeMemoryPair } from '../../core/arcadeGames';
import { shuffleArray } from '../../core/engine';
import { soundEffects } from '../../core/sound';
import type { QuestionAttemptDetail, SoundPackId } from '../../core/types';

interface MemoryMatchGameProps {
  pairs: ArcadeMemoryPair[];
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onScoreChange?: (score: number) => void;
  onFinish: (details: QuestionAttemptDetail[]) => void;
}

interface MemoryCardTile {
  uid: string;
  pairId: string;
  side: 'left' | 'right';
  text: string;
}

export const MemoryMatchGame: React.FC<MemoryMatchGameProps> = ({
  pairs,
  soundEnabled,
  soundPack = 'classic_chime',
  onScoreChange,
  onFinish,
}) => {
  const activePairs = useMemo(() => pairs.slice(0, 6), [pairs]);

  const cards = useMemo<MemoryCardTile[]>(() => {
    const raw: MemoryCardTile[] = [];
    for (const pair of activePairs) {
      raw.push({ uid: `${pair.id}_L`, pairId: pair.id, side: 'left', text: pair.leftText });
      raw.push({ uid: `${pair.id}_R`, pairId: pair.id, side: 'right', text: pair.rightText });
    }
    return shuffleArray(raw);
  }, [activePairs]);

  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [mismatchedPairIds, setMismatchedPairIds] = useState<Record<string, number>>({});
  const [moves, setMoves] = useState(0);
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [locked, setLocked] = useState(false);

  const mismatchTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const detailsRef = useRef<QuestionAttemptDetail[]>([]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearInterval(interval);
      if (mismatchTimerRef.current) window.clearTimeout(mismatchTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  const handleCardClick = (tile: MemoryCardTile) => {
    if (locked) return;
    if (matchedPairIds.includes(tile.pairId)) return;
    if (flippedUids.includes(tile.uid)) return;

    soundEffects.playTap(soundEnabled, soundPack);
    const nextFlipped = [...flippedUids, tile.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length < 2) return;

    const firstTile = cards.find((c) => c.uid === nextFlipped[0]);
    const secondTile = tile;
    if (!firstTile) return;

    setMoves((m) => m + 1);

    if (firstTile.pairId === secondTile.pairId && firstTile.side !== secondTile.side) {
      // Matched!
      const pairObj = activePairs.find((p) => p.id === firstTile.pairId);
      const nextMatched = [...matchedPairIds, firstTile.pairId];
      const nextCombo = combo + 1;
      const hadPriorMiss = (mismatchedPairIds[firstTile.pairId] ?? 0) > 0;
      const earned = hadPriorMiss ? 8 : 12 + (nextCombo >= 2 ? 4 : 0);
      const nextScore = score + earned;

      setMatchedPairIds(nextMatched);
      setFlippedUids([]);
      setCombo(nextCombo);
      setScore(nextScore);
      onScoreChange?.(nextScore);

      if (nextCombo >= 2) {
        soundEffects.playStreak(soundEnabled, soundPack);
      } else {
        soundEffects.playCorrect(soundEnabled, soundPack);
      }

      if (pairObj) {
        detailsRef.current.push({
          questionId: pairObj.sourceQuestionId ?? pairObj.id,
          questionPrompt: `${pairObj.leftText} ↔ ${pairObj.rightText}`,
          questionType: 'matching',
          isCorrect: !hadPriorMiss,
          earnedPoints: earned,
          timeSpentSeconds: Math.max(2, Math.round(elapsedSeconds / Math.max(1, nextMatched.length))),
        });
      }

      if (nextMatched.length >= activePairs.length) {
        finishTimerRef.current = window.setTimeout(() => {
          onFinish(detailsRef.current);
        }, 550);
      }
    } else {
      // Mismatch
      setLocked(true);
      setCombo(0);
      setMismatchedPairIds((prev) => ({
        ...prev,
        [firstTile.pairId]: (prev[firstTile.pairId] ?? 0) + 1,
        [secondTile.pairId]: (prev[secondTile.pairId] ?? 0) + 1,
      }));
      soundEffects.playWrong(soundEnabled, soundPack);

      mismatchTimerRef.current = window.setTimeout(() => {
        setFlippedUids([]);
        setLocked(false);
      }, 850);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact Game HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3DFD3] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-bold text-[#102D4B]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Layers className="h-4 w-4 text-[#3287B8]" />
            المطابقات: {matchedPairIds.length} / {activePairs.length}
          </span>
          <span className="tabular-nums text-slate-600">المحاولات: {moves}</span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 text-emerald-700 tabular-nums">
              <Sparkles className="h-4 w-4" />
              سلسلة ×{combo}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-bold tabular-nums">
          <span className="inline-flex items-center gap-1 text-slate-600">
            <Clock className="h-4 w-4" />
            {elapsedSeconds} ث
          </span>
          <span className="text-[#3287B8]">النقاط: {score}</span>
        </div>
      </div>

      {/* 3D Flip Card Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((tile, index) => {
          const isMatched = matchedPairIds.includes(tile.pairId);
          const isFlipped = isMatched || flippedUids.includes(tile.uid);

          return (
            <button
              key={tile.uid}
              type="button"
              disabled={isMatched}
              onClick={() => handleCardClick(tile)}
              aria-label={`بطاقة ${index + 1}`}
              className="group relative h-32 sm:h-36 w-full text-right focus:outline-none"
              style={{ perspective: '1000px' }}
            >
              <div
                className="relative h-full w-full transition-transform duration-300"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                }}
              >
                {/* Card Back */}
                <div
                  className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-2 border-[#193F66] bg-[#102D4B] p-3 text-white shadow-sm group-hover:bg-[#163B61] transition-colors"
                  style={{ backfaceVisibility: 'hidden' }}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 font-display text-lg font-extrabold text-[#E8D9BB] tabular-nums">
                    {index + 1}
                  </span>
                  <span className="mt-2 text-[11px] font-semibold text-white/75">اضغط للقلب</span>
                </div>

                {/* Card Front */}
                <div
                  className={`absolute inset-0 flex flex-col justify-between rounded-2xl border-2 p-3 sm:p-3.5 shadow-sm ${
                    isMatched
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : tile.side === 'left'
                      ? 'border-[#3287B8] bg-white text-[#102D4B]'
                      : 'border-[#E8D9BB] bg-[#FFFDF7] text-[#102D4B]'
                  }`}
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className={isMatched ? 'text-emerald-700' : tile.side === 'left' ? 'text-[#3287B8]' : 'text-amber-700'}>
                      {isMatched ? '✓ متطابق' : tile.side === 'left' ? 'المفهوم' : 'الإجابة'}
                    </span>
                    {isMatched && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                  </div>

                  <p className="my-auto text-xs sm:text-sm font-bold leading-snug line-clamp-4 text-center">
                    {tile.text}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
