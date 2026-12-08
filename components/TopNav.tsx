'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function TopNav() {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 bg-[#F6F5F0]/90 dark:bg-[#0D1510]/90 backdrop-blur-md border-b border-[#E3E2DA] dark:border-[#223228]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#1A241E] dark:text-[#EDF2EE] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3D2B] rounded-lg px-1"
        >
          <span className="w-8 h-8 rounded-full bg-[#1F3D2B] text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </span>
          <span>TripSplit</span>
        </Link>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5A50] dark:text-[#A3B5AA]"
        >
          <a
            href="#my-trips"
            className="hover:text-[#1A241E] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            My Trips
          </a>
          <a
            href="#featured-circuits"
            className="hover:text-[#1A241E] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Destinations
          </a>
          <a
            href="#how-it-works"
            className="hover:text-[#1A241E] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Fairness Math
          </a>
          <Link
            href="/join"
            className="hover:text-[#1A241E] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Join Trip
          </Link>
        </nav>

        {/* Zone 3: Primary CTA + subtle theme icon */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            suppressHydrationWarning
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2.5 min-w-[44px] min-h-[44px] rounded-full text-[#4A5A50] dark:text-[#A3B5AA] hover:bg-[#E8E6DD] dark:hover:bg-[#1B2B22] transition-colors flex items-center justify-center cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link
            href="/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] dark:hover:bg-[#255438] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 shadow-sm"
          >
            <span>Plan Your Trip</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </header>
  );
}
