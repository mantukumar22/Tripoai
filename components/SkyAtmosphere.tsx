'use client';

import React, { useId } from 'react';

interface SkyAtmosphereProps {
  variant?: 'hero' | 'login' | 'banner';
}

/**
 * Renders gently drifting soft clouds and soaring bird silhouettes in the sky area
 * of hero and login scenic backdrops using compositor-only transform/opacity animations.
 */
export function SkyAtmosphere({ variant = 'hero' }: SkyAtmosphereProps) {
  const uid = useId();
  const grad1Id = `cloudGrad1-${uid}`;
  const grad2Id = `cloudGrad2-${uid}`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[55%] overflow-hidden select-none z-[2]"
    >
      {/* Drifting soft clouds */}
      <div className="animate-cloud-slow absolute top-[6%] left-[4%] w-64 md:w-96 opacity-45 dark:opacity-20">
        <svg viewBox="0 0 320 90" fill="none" className="w-full h-auto">
          <path
            d="M45 72C25 72 12 60 12 46C12 34 22 24 36 24C41 11 56 3 74 5C91 7 104 18 109 31C118 26 130 26 139 32C149 18 168 12 187 18C204 23 215 37 215 53C228 53 238 61 238 71H45Z"
            fill={`url(#${grad1Id})`}
          />
          <defs>
            <linearGradient id={grad1Id} x1="12" y1="5" x2="238" y2="72" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity="0.85" />
              <stop offset="1" stopColor="#F6F5F0" stopOpacity="0.1" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="animate-cloud-reverse absolute top-[12%] right-[6%] w-72 md:w-[440px] opacity-40 dark:opacity-15">
        <svg viewBox="0 0 360 100" fill="none" className="w-full h-auto">
          <path
            d="M65 82C40 82 22 69 22 53C22 39 34 28 50 28C57 12 76 4 98 7C117 10 131 23 136 37C148 30 163 30 174 37C186 20 209 12 232 19C253 26 266 43 266 60C283 60 296 70 296 82H65Z"
            fill={`url(#${grad2Id})`}
          />
          <defs>
            <linearGradient id={grad2Id} x1="22" y1="7" x2="296" y2="82" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity="0.8" />
              <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Soaring birds in the sky */}
      <div
        className={`animate-bird-one absolute ${
          variant === 'login' ? 'top-[18%]' : 'top-[15%]'
        } left-0`}
      >
        <div className="flex items-center gap-5">
          <svg
            viewBox="0 0 36 16"
            className="w-6 h-3 text-[#1A241E]/75 dark:text-white/75 animate-wing"
            fill="none"
          >
            <path
              d="M2 10C7 4 13 4 18 10C23 4 29 4 34 10"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <svg
            viewBox="0 0 36 16"
            className="w-4 h-2.5 text-[#1A241E]/60 dark:text-white/60 -mt-4 animate-wing"
            fill="none"
          >
            <path
              d="M2 10C7 4 13 4 18 10C23 4 29 4 34 10"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <div
        className={`animate-bird-two absolute ${
          variant === 'login' ? 'top-[26%]' : 'top-[24%]'
        } left-0`}
      >
        <div className="flex items-center gap-4">
          <svg
            viewBox="0 0 36 16"
            className="w-5 h-2.5 text-[#1A241E]/65 dark:text-white/65 animate-wing"
            fill="none"
          >
            <path
              d="M2 10C7 4 13 4 18 10C23 4 29 4 34 10"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <svg
            viewBox="0 0 36 16"
            className="w-3.5 h-2 text-[#1A241E]/55 dark:text-white/55 mt-3 animate-wing"
            fill="none"
          >
            <path
              d="M2 10C7 4 13 4 18 10C23 4 29 4 34 10"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <div className="animate-bird-three absolute top-[11%] left-0">
        <svg
          viewBox="0 0 36 16"
          className="w-4 h-2 text-[#1A241E]/55 dark:text-white/55 animate-wing"
          fill="none"
        >
          <path
            d="M2 10C7 4 13 4 18 10C23 4 29 4 34 10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
