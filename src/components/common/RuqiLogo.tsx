/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId } from 'react';

interface RuqiMarkProps {
  className?: string;
  variant?: 'light' | 'dark';
}

/**
 * الشعار الهندسي لأكاديمية رُقي (RUQI ACADEMY):
 * حرف R مع مسار صاعد بالذهبي الهادئ والأزرق المعرفي ينتهي بنجمة التميّز.
 */
export const RuqiMark: React.FC<RuqiMarkProps> = ({
  className = 'h-9 w-9',
  variant = 'light',
}) => {
  const uid = useId().replace(/:/g, '');
  const blueGradId = `ruqi_blue_${uid}`;
  const goldGradId = `ruqi_gold_${uid}`;
  const stemFill = variant === 'dark' ? '#F6F5F0' : '#102D4B';

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={blueGradId} x1="20" y1="104" x2="96" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#102D4B" />
          <stop offset="55%" stopColor="#3287B8" />
          <stop offset="100%" stopColor="#83D0D8" />
        </linearGradient>
        <linearGradient id={goldGradId} x1="16" y1="106" x2="92" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C49A45" />
          <stop offset="55%" stopColor="#E8D9BB" />
          <stop offset="100%" stopColor="#F6F5F0" />
        </linearGradient>
      </defs>

      {/* الهيكل الأساسي لحرف R */}
      <path
        d="M24 22H60C77.5 22 90 32.5 90 48C90 60 82 69 70 72.5L92 104H71L52.5 75H42V104H24V22ZM42 37V60H58C67.5 60 72.5 55.2 72.5 48.5C72.5 41.8 67.5 37 58 37H42Z"
        fill={stemFill}
      />

      {/* المسار المعرفي الصاعد بالأزرق السماوي */}
      <path
        d="M14 104C31 74 56 49 91 25C74 48 56 75 44 104H14Z"
        fill={`url(#${blueGradId})`}
        opacity="0.92"
      />

      {/* القوس الذهبي الصاعد نحو النجمة */}
      <path
        d="M18 104C36 72 60 46 92 22C66 47 45 73 31 104H18Z"
        fill={`url(#${goldGradId})`}
      />

      {/* نجمة الرُقي الرباعية */}
      <path
        d="M95 8L98.4 17.6L108 21L98.4 24.4L95 34L91.6 24.4L82 21L91.6 17.6L95 8Z"
        fill="#E8D9BB"
      />
      <path
        d="M95 11.5L97.2 18.8L104.5 21L97.2 23.2L95 30.5L92.8 23.2L85.5 21L92.8 18.8L95 11.5Z"
        fill="#D6B265"
      />
    </svg>
  );
};

interface RuqiLogoProps {
  variant?: 'light' | 'dark';
  showSlogan?: boolean;
  compact?: boolean;
}

export const RuqiLogo: React.FC<RuqiLogoProps> = ({
  variant = 'light',
  showSlogan = false,
  compact = false,
}) => {
  const titleColor = variant === 'dark' ? 'text-[#F6F5F0]' : 'text-[#102D4B]';
  const subColor = variant === 'dark' ? 'text-[#83D0D8]' : 'text-[#3287B8]';
  const sloganColor = variant === 'dark' ? 'text-[#E8D9BB]' : 'text-[#102D4B]';

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0" dir="ltr">
      <RuqiMark className={compact ? 'h-8 w-8 shrink-0' : 'h-10 w-10 shrink-0'} variant={variant} />
      <span className="flex flex-col leading-none text-left">
        <span className={`font-display font-extrabold tracking-tight ${compact ? 'text-base' : 'text-lg'} ${titleColor}`}>
          RUQI
        </span>
        <span className={`text-[9px] font-bold tracking-[0.26em] ${subColor}`}>
          ACADEMY
        </span>
        {showSlogan && (
          <span dir="rtl" className={`mt-1 text-[11px] font-bold ${sloganColor}`}>
            ارتقِ بعلمك.
          </span>
        )}
      </span>
    </span>
  );
};
