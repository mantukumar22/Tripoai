'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { JoinTripView } from '@/components/JoinTripView';

export default function JoinByCodePage() {
  const params = useParams<{ code: string }>();
  const code = typeof params?.code === 'string' ? params.code : '';
  return <JoinTripView initialCode={code} />;
}
