/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Award,
  Box,
  CircleDot,
  Gamepad2,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARCADE_TEMPLATES,
  buildArcadeChoiceDeck,
  buildMemoryMatchPairs,
  buildOpenBoxBoard,
  type ArcadeGameId,
} from '../../core/arcadeGames';
import { ACHIEVEMENT_CATALOG } from '../../core/engine';
import { soundEffects } from '../../core/sound';
import type {
  GameModeId,
  Lesson,
  Question,
  QuestionAttemptDetail,
  SoundPackId,
  UnlockedAchievement,
} from '../../core/types';
import { BalloonPopGame } from './BalloonPopGame';
import { GameshowQuizGame } from './GameshowQuizGame';
import { MemoryMatchGame } from './MemoryMatchGame';
import { OpenBoxGame } from './OpenBoxGame';
import { SpinWheelGame } from './SpinWheelGame';

interface WordwallGamesModalProps {
  open: boolean;
  gameId: ArcadeGameId;
  scopeTitle: string;
  questions: Question[];
  lessons: Lesson[];
  lessonId?: string;
  unitId?: string;
  subjectId?: string;
  soundEnabled: boolean;
  soundPack?: SoundPackId;
  onToggleSound?: (enabled: boolean) => Promise<void>;
  onComplete: (params: {
    mode: GameModeId;
    lessonId?: string;
    unitId?: string;
    subjectId?: string;
    details: QuestionAttemptDetail[];
  }) => Promise<{ newlyUnlocked: UnlockedAchievement[]; accuracyPercent: number; earnedPoints: number }>;
  onClose: () => void;
}

type ModalStage = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

const GAME_ICON_MAP: Record<ArcadeGameId, React.ComponentType<{ className?: string }>> = {
  spin_wheel: CircleDot,
  memory_match: Layers,
  gameshow_quiz: Tv,
  open_box: Box,
  balloon_pop: Gamepad2,
};

export const WordwallGamesModal: React.FC<WordwallGamesModalProps> = ({
  open,
  gameId,
  scopeTitle,
  questions,
  lessons,
  lessonId,
  unitId,
  subjectId,
  soundEnabled,
  soundPack = 'classic_chime',
  onToggleSound,
  onComplete,
  onClose,
}) => {
  const [stage, setStage] = useState<ModalStage>('TITLE_MENU');
  const [runSeed, setRunSeed] = useState(1);
  const [savingSummary, setSavingSummary] = useState(false);
  const [summary, setSummary] = useState<{
    correctCount: number;
    totalCount: number;
    accuracyPercent: number;
    earnedPoints: number;
    newlyUnlocked: UnlockedAchievement[];
  } | null>(null);

  const template = useMemo(
    () => ARCADE_TEMPLATES.find((t) => t.id === gameId) ?? ARCADE_TEMPLATES[0],
    [gameId]
  );

  const choiceDeck = useMemo(
    () => buildArcadeChoiceDeck({ questions, lessons, gameId, maxItems: 8, allowCardFallback: true }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions, lessons, runSeed, gameId]
  );

  const memoryPairs = useMemo(
    () => buildMemoryMatchPairs({ questions, lessons, maxPairs: 6 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions, lessons, runSeed, gameId]
  );

  const boxSlots = useMemo(
    () => buildOpenBoxBoard({ choiceItems: choiceDeck, totalBoxes: 8 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [choiceDeck, runSeed]
  );

  if (!open) return null;

  const hasEnoughContent =
    gameId === 'memory_match' ? memoryPairs.length >= 2 : choiceDeck.length >= 1;

  const Icon = GAME_ICON_MAP[gameId];

  const handleStartGame = () => {
    soundEffects.playTap(soundEnabled, soundPack);
    setSummary(null);
    setStage('PLAYING');
  };

  const handleRestart = () => {
    soundEffects.playTap(soundEnabled, soundPack);
    setSummary(null);
    setRunSeed((s) => s + 1);
    setStage('PLAYING');
  };

  const handleFinishGame = async (details: QuestionAttemptDetail[]) => {
    setSavingSummary(true);
    try {
      const outcome = await onComplete({
        mode: gameId,
        lessonId,
        unitId,
        subjectId,
        details,
      });
      const correctCount = details.filter((d) => d.isCorrect).length;
      soundEffects.playCelebration(soundEnabled, soundPack);
      setSummary({
        correctCount,
        totalCount: details.length,
        accuracyPercent: outcome.accuracyPercent,
        earnedPoints: outcome.earnedPoints,
        newlyUnlocked: outcome.newlyUnlocked,
      });
      setStage('GAME_OVER');
    } finally {
      setSavingSummary(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#F6F5F0]"
      role="dialog"
      aria-modal="true"
      aria-label={template.title}
    >
      {/* Top Arena Header */}
      <header className="sticky top-0 z-20 border-b border-[#E3DFD3] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-3 sm:px-5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${template.accentBg} ${template.accentText}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#102D4B] truncate">
                {template.title}
              </h2>
              <p className="text-xs text-slate-500 truncate">{scopeTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {stage === 'PLAYING' && (
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3DFD3] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">إعادة التوزيع</span>
              </button>
            )}

            {onToggleSound && (
              <button
                type="button"
                onClick={() => onToggleSound(!soundEnabled)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E3DFD3] bg-white text-slate-600 hover:bg-slate-50"
                aria-label={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4 text-[#3287B8]" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E3DFD3] bg-white text-slate-600 hover:bg-slate-50"
              aria-label="إغلاق النشاط"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 sm:px-5 py-6 sm:py-8 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
        {/* Empty Fallback */}
        {!hasEnoughContent && (
          <div className="rounded-3xl border border-[#E3DFD3] bg-white p-8 sm:p-12 text-center space-y-4">
            <Layers className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="font-display text-xl font-bold text-[#102D4B]">
              المحتوى غير كافٍ لتشغيل هذا النشاط في النطاق المحدد
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              أضف سؤالين أو بطاقتين تعليميتين على الأقل في هذا الدرس أو اختر «جميع الوحدات المتاحة».
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl bg-[#102D4B] px-6 py-2.5 text-sm font-bold text-white"
            >
              العودة
            </button>
          </div>
        )}

        {/* TITLE MENU BRIEFING */}
        {hasEnoughContent && stage === 'TITLE_MENU' && (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E3DFD3] bg-white p-6 sm:p-10 text-center space-y-6 shadow-xs">
            <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${template.accentBg} ${template.accentText}`}>
              <Icon className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#3287B8]">{scopeTitle}</p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
                {template.title}
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                {template.rulesSummary}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl border border-[#ECEAE2] bg-[#F6F5F0] p-3.5">
                <p className="text-xs text-slate-500">حجم الجولة</p>
                <p className="mt-1 font-display text-lg font-extrabold text-[#102D4B] tabular-nums">
                  {gameId === 'memory_match'
                    ? `${memoryPairs.length} أزواج (${memoryPairs.length * 2} بطاقة)`
                    : gameId === 'open_box'
                    ? `${boxSlots.length} صناديق`
                    : `${choiceDeck.length} جولات`}
                </p>
              </div>
              <div className="rounded-2xl border border-[#ECEAE2] bg-[#F6F5F0] p-3.5">
                <p className="text-xs text-slate-500">حفظ النقاط</p>
                <p className="mt-1 font-display text-lg font-extrabold text-[#3287B8]">
                  تلقائي في رصيدك
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartGame}
              className="min-h-[52px] w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#102D4B] px-8 py-3 font-display text-base font-bold text-white hover:bg-[#193F66] transition-colors"
            >
              <Play className="h-5 w-5 text-[#E8D9BB]" />
              ابدأ اللعب الآن
            </button>
          </div>
        )}

        {/* PLAYING STAGE */}
        {hasEnoughContent && stage === 'PLAYING' && (
          <div key={`${gameId}_${runSeed}`}>
            {savingSummary && (
              <div className="mb-4 rounded-2xl border border-[#3287B8]/30 bg-white p-4 text-center text-sm font-bold text-[#102D4B]">
                جاري حفظ نقاطك والنتيجة...
              </div>
            )}

            {gameId === 'spin_wheel' && (
              <SpinWheelGame
                items={choiceDeck}
                soundEnabled={soundEnabled}
                soundPack={soundPack}
                onFinish={handleFinishGame}
              />
            )}

            {gameId === 'memory_match' && (
              <MemoryMatchGame
                pairs={memoryPairs}
                soundEnabled={soundEnabled}
                soundPack={soundPack}
                onFinish={handleFinishGame}
              />
            )}

            {gameId === 'gameshow_quiz' && (
              <GameshowQuizGame
                items={choiceDeck}
                soundEnabled={soundEnabled}
                soundPack={soundPack}
                onFinish={handleFinishGame}
              />
            )}

            {gameId === 'open_box' && (
              <OpenBoxGame
                slots={boxSlots}
                soundEnabled={soundEnabled}
                soundPack={soundPack}
                onFinish={handleFinishGame}
              />
            )}

            {gameId === 'balloon_pop' && (
              <BalloonPopGame
                items={choiceDeck}
                soundEnabled={soundEnabled}
                soundPack={soundPack}
                onFinish={handleFinishGame}
              />
            )}
          </div>
        )}

        {/* GAME OVER VICTORY SUMMARY */}
        {stage === 'GAME_OVER' && summary && (
          <div className="mx-auto max-w-2xl rounded-3xl border border-[#E3DFD3] bg-white p-6 sm:p-10 text-center shadow-xs">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
              <Trophy className="h-10 w-10" />
            </div>

            <h2 className="mt-5 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
              {summary.accuracyPercent >= 80
                ? 'بطل الجولة بلا منازع!'
                : summary.accuracyPercent >= 50
                ? 'أداء ممتع ومتقدم!'
                : 'جولة موفقة وتدريب مفيد!'}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              أنهيت نشاط «{template.title}» وتمت إضافة النقاط تلقائياً إلى ملفك التعليمي.
            </p>

            <div className="mt-7 grid grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-4">
                <p className="text-xs font-medium text-slate-500">الدقة</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#3287B8] tabular-nums">
                  {summary.accuracyPercent}%
                </p>
              </div>
              <div className="rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-4">
                <p className="text-xs font-medium text-slate-500">الإنجاز</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#102D4B] tabular-nums">
                  {summary.correctCount} / {summary.totalCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] p-4">
                <p className="text-xs font-medium text-slate-500">النقاط المكتسبة</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-amber-600 tabular-nums">
                  +{summary.earnedPoints}
                </p>
              </div>
            </div>

            {summary.newlyUnlocked.length > 0 && (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-right">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-900">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  <span>شارات جديدة فتحتها الآن:</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {summary.newlyUnlocked.map((item) => {
                    const def = ACHIEVEMENT_CATALOG.find((a) => a.id === item.achievementId);
                    return (
                      <div
                        key={item.achievementId}
                        className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        <Award className="h-4 w-4 text-amber-600" />
                        <span>{def?.title ?? item.achievementId}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
                العب مرة أخرى
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3287B8] px-8 py-3 text-sm font-bold text-white hover:bg-[#276E98]"
              >
                العودة إلى الدروس والتحديات
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
