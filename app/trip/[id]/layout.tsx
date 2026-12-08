import React from 'react';
import { TripProvider } from '@/components/trip/TripContext';
import { TripShell } from '@/components/trip/TripShell';

export default async function TripLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <TripProvider tripId={id}>
      <TripShell>{children}</TripShell>
    </TripProvider>
  );
}
