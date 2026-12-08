'use client';

import React from 'react';

const AVATAR_PALETTE = [
  'bg-[#1F3D2B] text-white',
  'bg-[#3A6B4C] text-white',
  'bg-[#8A5A32] text-white',
  'bg-[#2C5E6B] text-white',
  'bg-[#5D4B7A] text-white',
  'bg-[#8F3F49] text-white',
  'bg-[#4A5D3B] text-white',
  'bg-[#2E4F73] text-white',
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({
  name,
  id,
  size = 'md',
  muted = false,
}: {
  name: string;
  id?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  muted?: boolean;
}) {
  const colorClass = muted
    ? 'bg-[#D6D4CA] text-[#5C665E] dark:bg-[#24362C] dark:text-[#8A9A8F]'
    : AVATAR_PALETTE[hashString(id || name) % AVATAR_PALETTE.length];

  const sizeClass =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
      ? 'w-11 h-11 text-sm'
      : 'w-9 h-9 text-xs';

  return (
    <span
      title={name}
      className={`inline-flex items-center justify-center rounded-full font-semibold shrink-0 select-none ${colorClass} ${sizeClass}`}
    >
      {getInitials(name)}
    </span>
  );
}
