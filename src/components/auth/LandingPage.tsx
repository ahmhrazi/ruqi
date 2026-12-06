/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Compass,
  Feather,
  Gamepad2,
  Lock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { resolvePublicAsset } from '../../core/media';
import type { FullAppState } from '../../core/storage';
import { RuqiLogo } from '../common/RuqiLogo';

interface LandingPageProps {
  state: FullAppState;
  onStartAdventure: () => void;
  onEnterAdmin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  state,
  onStartAdventure,
  onEnterAdmin,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [storyImgFailed, setStoryImgFailed] = useState(false);
  const [gamesImgFailed, setGamesImgFailed] = useState(false);
  const [campusImgFailed, setCampusImgFailed] = useState(false);

  const hasSavedProfiles = state.profiles.length > 0;
  const subjectsCount = state.subjects.length;
  const lessonsCount = state.lessons.length;

  return (
    <div className="min-h-dvh bg-[#F6F5F0] text-[#102D4B] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E3DFD3] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 sm:gap-8 px-3 sm:px-4 py-2.5 sm:py-3">
          {/* Zone 1: RUQI ACADEMY Brand Lockup */}
          <a href="#top" className="min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0">
            <RuqiLogo variant="light" compact />
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#102D4B]/75">
            <a
              href="#story"
              className="hover:text-[#3287B8] transition-colors whitespace-nowrap shrink-0"
            >
              قصة رُقي
            </a>
            <a
              href="#adventure"
              className="hover:text-[#3287B8] transition-colors whitespace-nowrap shrink-0"
            >
              أسلوب التعلّم
            </a>
            <a
              href="#teachers"
              className="hover:text-[#3287B8] transition-colors whitespace-nowrap shrink-0"
            >
              للمعلمين
            </a>
          </nav>

          {/* Zone 3: Quick Teacher Entry */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onEnterAdmin}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#102D4B] px-3.5 sm:px-4 py-2 text-xs font-bold text-[#F6F5F0] hover:bg-[#193F66] transition-colors whitespace-nowrap shrink-0"
            >
              {state.settings.adminPinEnabled && <Lock className="h-3.5 w-3.5 text-[#E8D9BB]" />}
              <span>دخول المعلم</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* 1. Hero Showcase (Midnight Navy + Knowledge Blue + Calm Gold CTA) */}
        <section className="mx-auto max-w-6xl px-3 sm:px-4 pt-5 pb-10 sm:pt-10 sm:pb-14 space-y-6">
          <div className="rounded-3xl bg-gradient-to-bl from-[#102D4B] via-[#153E66] to-[#266E9C] text-[#F6F5F0] p-5 sm:p-10 lg:p-12 shadow-sm overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-4 sm:space-y-5 py-1 sm:py-2">
                <p className="text-xs font-semibold text-[#83D0D8] leading-relaxed">
                  أكاديمية رُقي التعليمية · تعمل دون اتصال بالإنترنت
                  {subjectsCount > 0 && ` · ${subjectsCount} مادة و${lessonsCount} دروس`}
                </p>

                <h1
                  className="font-display font-extrabold text-white leading-[1.18] text-balance"
                  style={{ fontSize: 'clamp(1.95rem, 4.2vw, 3.6rem)' }}
                >
                  ارتقِ بعلمك.
                </h1>

                <p className="font-display text-base sm:text-xl font-bold text-[#E8D9BB]">
                  منصة تعليمية متكاملة.. لمستقبل أرقى.
                </p>

                <p className="text-sm sm:text-base leading-relaxed text-[#F6F5F0]/85 max-w-xl">
                  تجربة تعلّم عربية تفاعلية تجمع بين بطاقات الفهم المبسّطة والألعاب والاختبارات الذكية، وتحفظ نقاطك وتقارير تقدمك محلياً على جهازك خطوة بخطوة.
                </p>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onStartAdventure}
                    className="min-h-[52px] w-full sm:w-auto inline-flex items-center justify-center gap-3 rounded-2xl bg-[#E8D9BB] px-7 py-3.5 font-display text-base font-extrabold text-[#102D4B] hover:bg-[#DFCA9F] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>ابدأ المغامرة</span>
                    <ArrowLeft className="h-5 w-5" />
                  </button>

                  {hasSavedProfiles && (
                    <button
                      type="button"
                      onClick={onStartAdventure}
                      className="min-h-[48px] w-full sm:w-auto max-w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#83D0D8]/40 bg-white/10 px-5 py-3 text-sm font-bold text-[#F6F5F0] hover:bg-white/15 transition-colors"
                    >
                      <span className="truncate">متابعة باسم {state.profile.name}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-56 sm:h-96 lg:h-full min-h-[220px] sm:min-h-[320px] w-full overflow-hidden rounded-2xl border border-[#83D0D8]/25 bg-[#0D243C]">
                  {heroImgFailed ? (
                    <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#102D4B] to-[#3287B8] p-8 text-center">
                      <Feather className="h-12 w-12 text-[#E8D9BB]" />
                      <p className="font-display text-xl font-bold text-white">
                        أكاديمية رُقي · ارتقِ بعلمك.
                      </p>
                    </div>
                  ) : (
                    <img
                      src={resolvePublicAsset('/src/assets/images/landing_hero_midad_quill_1796072002094.jpg')}
                      alt="مشهد تعليمي يعبر عن رحلة البحث والمعرفة في أكاديمية رُقي"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Capability Strip matching Brand Showcase */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[#E3DFD3] rounded-2xl border border-[#E3DFD3] bg-white">
            {[
              { title: 'تعليم تفاعلي', desc: 'بطاقات شرح واضحة ومصوّرة', icon: BookOpen },
              { title: 'اختبارات ذكية', desc: 'ستة أنماط تحدٍ وألعاب ممتعة', icon: Gamepad2 },
              { title: 'تقارير مفصلة', desc: 'متابعة الإتقان وبنك الأخطاء', icon: TrendingUp },
              { title: 'شارات وإنجازات', desc: 'نقاط ومكافآت تشجّع الاستمرار', icon: Award },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-center gap-3.5 p-4 sm:p-5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F6F5F0] border border-[#E3DFD3] text-[#3287B8]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#102D4B]">{item.title}</p>
                    <p className="text-xs text-[#102D4B]/65 truncate">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. Short Story Section: قصة أكاديمية رُقي */}
        <section id="story" className="border-t border-[#E3DFD3] bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-5">
                <div className="h-72 sm:h-80 lg:h-full min-h-[320px] w-full overflow-hidden rounded-3xl border border-[#E3DFD3] bg-[#F6F5F0]">
                  {storyImgFailed ? (
                    <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#102D4B]/5 to-[#83D0D8]/20 p-8 text-center">
                      <BookOpen className="h-12 w-12 text-[#3287B8]" />
                      <p className="font-display text-lg font-bold text-[#102D4B]">قصة أكاديمية رُقي</p>
                    </div>
                  ) : (
                    <img
                      src={resolvePublicAsset('/src/assets/images/landing_story_ink_journey_1796072004307.jpg')}
                      alt="طالبان يقرآن كتاباً مضيئاً تنطلق منه الخرائط والنجوم في قصة أكاديمية رُقي"
                      referrerPolicy="no-referrer"
                      onError={() => setStoryImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col justify-between space-y-6 py-2">
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#3287B8]">
                    حكاية الهوية والرسالة
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B] text-balance">
                    لماذا «رُقي»؟ لأن كلّ سؤالٍ هو خطوةٌ للأعلى
                  </h2>
                  <p className="text-base leading-relaxed text-[#102D4B]/75">
                    وُلدت «أكاديمية رُقي» من فكرةٍ بسيطة: التعلّم الحقيقي لا يكون بالحفظ السريع، بل بصعودٍ هادئ وممتع نحو الفهم. المسار الصاعد في شعارنا يربط بين عمق المعرفة وصفاء الاكتشاف، ليمنح كل طالب بيئةً عربيةً دافئة تحفظ إنجازاته وترافقه في كل درس.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4 border-t border-[#ECEAE2]">
                  <div className="space-y-1.5">
                    <p className="font-display text-sm font-bold text-[#3287B8]">
                      01. تعلّم بالبطاقات
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#102D4B]/70">
                      دروس مقسّمة إلى بطاقات قصيرة مرفقة بالصور وخلاصة الفكرة في كل خطوة.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-display text-sm font-bold text-[#3287B8]">
                      02. العب وتحدَّ نفسك
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#102D4B]/70">
                      ستة أنماط أسئلة تفاعلية من الترتيب والتوصيل إلى الصور، مع شرح فوري لكل إجابة.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-display text-sm font-bold text-[#3287B8]">
                      03. تقدّم يحفظه جهازك
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#102D4B]/70">
                      نقاط وشارات وبنك أخطاء مستقل لكل طالب دون الحاجة لأي اتصال بالإنترنت.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3DFD3] bg-[#F6F5F0] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#102D4B] text-[#E8D9BB]">
                      <Feather className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-[#102D4B]">
                        إعداد وتصميم: المعلمة راقية العبدي
                      </p>
                      <p className="text-[11px] text-[#102D4B]/65">
                        تجربة تعليمية عربية مصممة بعناية لدعم الطالب والمعلم
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#102D4B]/60 tabular-nums">
                    أكاديمية رُقي · © 2026
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Asymmetric Feature Showcase */}
        <section id="adventure" className="mx-auto max-w-6xl px-4 py-12 sm:py-16 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#3287B8]">تجربة التعلّم اليومية</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#102D4B]">
                أكثر من مجرد أسئلة تقليدية
              </h2>
            </div>
            <button
              type="button"
              onClick={onStartAdventure}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#3287B8] px-5 py-2.5 font-display text-sm font-bold text-white hover:bg-[#276E98] transition-colors whitespace-nowrap shrink-0"
            >
              <span>ابدأ المغامرة الآن</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <article className="lg:col-span-7 rounded-3xl border border-[#E3DFD3] bg-white overflow-hidden flex flex-col">
              <div className="h-56 sm:h-64 w-full overflow-hidden bg-[#ECEAE2]">
                {gamesImgFailed ? (
                  <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F6F5F0] to-[#83D0D8]/25 p-6">
                    <Gamepad2 className="h-10 w-10 text-[#3287B8]" />
                    <span className="font-display text-sm font-bold text-[#102D4B]">
                      أنماط الألعاب والتحديات التعليمية
                    </span>
                  </div>
                ) : (
                  <img
                    src={resolvePublicAsset('/src/assets/images/landing_adventure_games_1796072003451.jpg')}
                    alt="قطع ألعاب تعليمية وبطاقات مطابقة وساعة شمسية ووسام تميز"
                    referrerPolicy="no-referrer"
                    onError={() => setGamesImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-6 space-y-2 flex-1 flex flex-col justify-center">
                <p className="text-xs font-semibold text-[#3287B8]">تفاعل بصري وسمعي</p>
                <h3 className="font-display text-xl font-bold text-[#102D4B]">
                  تحديات متنوّعة تناسب إيقاع كل طالب
                </h3>
                <p className="text-sm leading-relaxed text-[#102D4B]/70">
                  رتّب الأحداث، صِل المفاهيم بما يناسبها، أكمل الفراغات، أو حدد الإجابة الصحيحة من الصور مع أصوات تشجيعية هادئة وتحديات موقوتة أو مفتوحة.
                </p>
              </div>
            </article>

            <article className="lg:col-span-5 rounded-3xl border border-[#E3DFD3] bg-white overflow-hidden flex flex-col">
              <div className="h-56 sm:h-64 w-full overflow-hidden bg-[#ECEAE2]">
                {campusImgFailed ? (
                  <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#E8D9BB]/40 to-[#F6F5F0] p-6">
                    <Compass className="h-10 w-10 text-[#102D4B]" />
                    <span className="font-display text-sm font-bold text-[#102D4B]">
                      مناهج مرنة قابلة للتوسع
                    </span>
                  </div>
                ) : (
                  <img
                    src={resolvePublicAsset('/src/assets/images/hero_learning_adventure_1796069849306.jpg')}
                    alt="مشهد تعليمي تفاعلي لمغامرة استكشاف المواد الدراسية"
                    referrerPolicy="no-referrer"
                    onError={() => setCampusImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-6 space-y-2 flex-1 flex flex-col justify-center">
                <p className="text-xs font-semibold text-[#3287B8]">محتوى قابل للتوسع</p>
                <h3 className="font-display text-xl font-bold text-[#102D4B]">
                  منهج جاهز يتسع لكل مادة
                </h3>
                <p className="text-sm leading-relaxed text-[#102D4B]/70">
                  تبدأ الأكاديمية بمنهج مادة الجغرافيا للصف الخامس (الجغرافية الإقتصادية في اليمن)، ويمكن للمعلم إضافة أي مادة وصف ووحدة جديدة خلال دقائق من لوحة الإدارة.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* 4. Teacher Quick Entry & Final CTA */}
        <section id="teachers" className="mx-auto max-w-6xl px-4 pb-12 sm:pb-16">
          <div className="rounded-3xl border border-[#E3DFD3] bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-bold text-[#3287B8]">
                <ShieldCheck className="h-4 w-4" />
                <span>جاهز للطلاب والمعلمين في الفصل والمنزل</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#102D4B]">
                اختر مسارك وارتقِ بعلمك اليوم
              </h2>
              <p className="text-sm leading-relaxed text-[#102D4B]/70">
                يمكن للطلاب إعداد ملفاتهم الشخصية والانطلاق في الدروس والاختبارات، كما يمكن للمعلم الدخول مباشرةً لتخصيص المناهج والأسئلة والنسخ الاحتياطي.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onStartAdventure}
                className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E8D9BB] px-6 py-3 font-display text-sm font-extrabold text-[#102D4B] hover:bg-[#DFCA9F] transition-colors whitespace-nowrap shrink-0"
              >
                <span>ابدأ المغامرة</span>
                <ArrowLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onEnterAdmin}
                className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#102D4B] px-5 py-3 font-display text-sm font-bold text-[#F6F5F0] hover:bg-[#193F66] transition-colors whitespace-nowrap shrink-0"
              >
                {state.settings.adminPinEnabled && <Lock className="h-4 w-4 text-[#E8D9BB]" />}
                <span>دخول سريع للمعلم</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E3DFD3] bg-white/80 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] px-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-[#102D4B]/65">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <RuqiLogo variant="light" compact />
            <span>
              جميع الحقوق محفوظة © 2026 أكاديمية رُقي · إعداد وتصميم: المعلمة راقية العبدي
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onStartAdventure}
              className="min-h-[44px] inline-flex items-center font-bold text-[#3287B8] hover:underline whitespace-nowrap"
            >
              إعداد الملف الشخصي
            </button>
            <button
              type="button"
              onClick={onEnterAdmin}
              className="min-h-[44px] inline-flex items-center font-bold text-[#102D4B] hover:underline whitespace-nowrap"
            >
              لوحة المعلم
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
