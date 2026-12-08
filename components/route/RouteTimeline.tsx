'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Edit3,
  Footprints,
  GripVertical,
  MapPin,
  Plane,
  Plus,
  Sparkles,
  Train,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useTrip } from '@/components/trip/TripContext';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import {
  computeStayMinutes,
  formatDateTimeLabel,
  formatStayDuration,
} from '@/lib/dates';
import type { StopSuggestion, TravelMode, TripStop } from '@/lib/types';

const RouteMap = dynamic(() => import('@/components/route/RouteMap'), {
  ssr: false,
  loading: () => (
    <div className="h-64 rounded-2xl bg-[#E8E6DD] dark:bg-[#192820] animate-pulse" />
  ),
});

const TRAVEL_MODES: {
  mode: TravelMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { mode: 'car', label: 'Car / Cab', icon: Car },
  { mode: 'train', label: 'Train', icon: Train },
  { mode: 'bus', label: 'Bus', icon: Bus },
  { mode: 'flight', label: 'Flight', icon: Plane },
  { mode: 'bike', label: 'Bike', icon: Bike },
  { mode: 'walk', label: 'Walk', icon: Footprints },
];

export function RouteTimeline() {
  const { tripId, trip, stops, currentMember } = useTrip();
  const { user } = useFirebase();
  const { showToast } = useToast();

  // Add / Insert / Edit Stop Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<TripStop | null>(null);
  const [insertAfterIndex, setInsertAfterIndex] = useState<number | null>(null);
  const [stopName, setStopName] = useState('');
  const [arrival, setArrival] = useState('');
  const [departure, setDeparture] = useState('');
  const [stayMinutesInput, setStayMinutesInput] = useState('');
  const [notes, setNotes] = useState('');
  const [modeToNext, setModeToNext] = useState<TravelMode>('car');
  const [savingStop, setSavingStop] = useState(false);

  // Drag-and-drop state
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Delete confirmation
  const [deletingStop, setDeletingStop] = useState<TripStop | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Gemini AI Stop Suggestions state
  const [aiLoadingStopId, setAiLoadingStopId] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<
    Record<string, { available: boolean; message?: string; suggestion?: StopSuggestion }>
  >({});

  const openAddStopModal = (afterIdx: number | null) => {
    setEditingStop(null);
    setInsertAfterIndex(afterIdx);
    setStopName('');
    setArrival('');
    setDeparture('');
    setStayMinutesInput('');
    setNotes('');
    setModeToNext('car');
    setModalOpen(true);
  };

  const openEditStopModal = (stop: TripStop) => {
    setEditingStop(stop);
    setInsertAfterIndex(null);
    setStopName(stop.name);
    setArrival(stop.arrival);
    setDeparture(stop.departure);
    setStayMinutesInput(stop.stayMinutes ? String(stop.stayMinutes) : '');
    setNotes(stop.notes);
    setModeToNext(stop.modeToNext || 'car');
    setModalOpen(true);
  };

  /**
   * Computes a float order between prevStop and nextStop.
   * If the gap becomes < 1e-4, re-normalizes all stops to 1, 2, 3, ... first.
   */
  const computeInsertedOrder = async (
    prevStop: TripStop | undefined,
    nextStop: TripStop | undefined
  ): Promise<number> => {
    if (!prevStop && !nextStop) return 1;
    if (!prevStop && nextStop) return nextStop.order - 1;
    if (prevStop && !nextStop) return prevStop.order + 1;

    const a = prevStop!.order;
    const b = nextStop!.order;
    if (Math.abs(b - a) >= 1e-4) {
      return (a + b) / 2;
    }

    // Re-normalize orders cleanly in a batch when gap is too small
    const batch = writeBatch(db);
    stops.forEach((s, idx) => {
      batch.update(doc(db, 'trips', tripId, 'stops', s.id), { order: idx + 1 });
    });
    await batch.commit();
    const prevIdx = stops.findIndex((s) => s.id === prevStop!.id);
    const nextIdx = stops.findIndex((s) => s.id === nextStop!.id);
    return (prevIdx + 1 + (nextIdx + 1)) / 2;
  };

  const handleSaveStop = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = stopName.trim();
    if (!trimmed) {
      showToast('Stop name is required.', 'error');
      return;
    }
    if (!user) return;

    setSavingStop(true);
    try {
      const computedStay =
        arrival && departure
          ? computeStayMinutes(arrival, departure)
          : Math.max(0, parseInt(stayMinutesInput || '0', 10) || 0);

      if (editingStop) {
        const stopPath = `trips/${tripId}/stops/${editingStop.id}`;
        try {
          await updateDoc(doc(db, 'trips', tripId, 'stops', editingStop.id), {
            name: trimmed.slice(0, 120),
            arrival,
            departure,
            stayMinutes: computedStay,
            notes: notes.trim().slice(0, 1000),
            modeToNext: editingStop.order === stops[stops.length - 1]?.order && !editingStop.modeToNext
              ? null
              : modeToNext,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, stopPath);
        }
        showToast(`Updated stop "${trimmed}".`, 'success');
      } else {
        let newOrder = 1;
        if (insertAfterIndex !== null && insertAfterIndex >= 0 && insertAfterIndex < stops.length) {
          newOrder = await computeInsertedOrder(
            stops[insertAfterIndex],
            stops[insertAfterIndex + 1]
          );
        } else {
          const lastStop = stops[stops.length - 1];
          newOrder = lastStop ? lastStop.order + 1 : 1;
          // Ensure previous last stop has a default modeToNext
          if (lastStop && !lastStop.modeToNext) {
            await updateDoc(doc(db, 'trips', tripId, 'stops', lastStop.id), {
              modeToNext: 'car',
            });
          }
        }

        const newId = `stop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const isLast = insertAfterIndex === null || insertAfterIndex === stops.length - 1;
        const stopPath = `trips/${tripId}/stops/${newId}`;

        try {
          await setDoc(doc(db, 'trips', tripId, 'stops', newId), {
            name: trimmed.slice(0, 120),
            order: newOrder,
            arrival,
            departure,
            stayMinutes: computedStay,
            notes: notes.trim().slice(0, 1000),
            modeToNext: isLast ? null : modeToNext,
          });

          await setDoc(doc(db, 'trips', tripId, 'activity', `act_${Date.now()}`), {
            actorName: (currentMember?.name || 'Member').slice(0, 80),
            action: `${insertAfterIndex !== null ? 'inserted' : 'added'} stop ${trimmed.slice(0, 60)}`,
            type: 'route',
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, stopPath);
        }

        showToast(
          `${insertAfterIndex !== null ? 'Inserted' : 'Added'} stop "${trimmed}".`,
          'success'
        );
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save stop.', 'error');
    } finally {
      setSavingStop(false);
    }
  };

  const handleModeChange = async (stop: TripStop, mode: TravelMode) => {
    const path = `trips/${tripId}/stops/${stop.id}`;
    try {
      await updateDoc(doc(db, 'trips', tripId, 'stops', stop.id), {
        modeToNext: mode,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const moveStopToIndex = async (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= stops.length) return;
    const movingStop = stops[fromIdx];
    const remaining = stops.filter((_, idx) => idx !== fromIdx);
    const prevStop = toIdx > 0 ? remaining[toIdx - 1] : undefined;
    const nextStop = toIdx < remaining.length ? remaining[toIdx] : undefined;

    try {
      const newOrder = await computeInsertedOrder(prevStop, nextStop);
      await updateDoc(doc(db, 'trips', tripId, 'stops', movingStop.id), {
        order: newOrder,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `trips/${tripId}/stops/${movingStop.id}`
      );
    }
  };

  const confirmDeleteStop = async () => {
    if (!deletingStop) return;
    setDeleting(true);
    const path = `trips/${tripId}/stops/${deletingStop.id}`;
    try {
      await deleteDoc(doc(db, 'trips', tripId, 'stops', deletingStop.id));
      showToast(`Removed stop "${deletingStop.name}".`, 'info');
      setDeletingStop(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeleting(false);
    }
  };

  const handleSuggestForStop = async (stop: TripStop, nextStop?: TripStop) => {
    setAiLoadingStopId(stop.id);
    try {
      const res = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stopName: stop.name,
          nextStopName: nextStop?.name ?? null,
          modeToNext: stop.modeToNext,
          notes: stop.notes,
        }),
      });
      const data = await res.json();
      setAiResults((prev) => ({
        ...prev,
        [stop.id]: data,
      }));
    } catch {
      setAiResults((prev) => ({
        ...prev,
        [stop.id]: {
          available: false,
          message:
            'Could not fetch AI suggestions right now. Your itinerary continues working normally.',
        },
      }));
    } finally {
      setAiLoadingStopId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
            Multi-Stop Route Timeline
          </h2>
          <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] mt-0.5">
            {trip?.origin} → {trip?.destination} · {stops.length}{' '}
            {stops.length === 1 ? 'stop' : 'stops'} · Reorder, insert mid-route stops, and set leg travel modes
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddStopModal(null)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] text-white text-sm font-semibold transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Stop</span>
        </button>
      </div>

      {/* Interactive OpenStreetMap / Leaflet Map */}
      <RouteMap stops={stops} />

      {/* Vertical Timeline */}
      {stops.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-10 text-center space-y-3">
          <MapPin className="w-8 h-8 text-[#1F3D2B] dark:text-[#86C79F] mx-auto" />
          <h3 className="text-base font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
            No route stops yet
          </h3>
          <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] max-w-md mx-auto">
            Add your origin, intermediate towns, and final destination to coordinate travel legs.
          </p>
          <button
            type="button"
            onClick={() => openAddStopModal(null)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Stop
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {stops.map((stop, idx) => {
            const nextStop = stops[idx + 1];
            const aiData = aiResults[stop.id];
            const currentMode = stop.modeToNext || 'car';

            return (
              <div key={stop.id} className="space-y-3">
                {/* Stop Card */}
                <div
                  draggable
                  onDragStart={() => setDraggedId(stop.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggedId || draggedId === stop.id) return;
                    const fromIdx = stops.findIndex((s) => s.id === draggedId);
                    if (fromIdx !== -1) {
                      void moveStopToIndex(fromIdx, idx);
                    }
                    setDraggedId(null);
                  }}
                  className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-4 sm:p-5 transition-colors hover:border-[#B6C4B9] dark:hover:border-[#3A5A46]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                        <span className="w-8 h-8 rounded-full bg-[#1F3D2B] dark:bg-[#2F6846] text-white text-xs font-bold font-tabular flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span
                          title="Drag to reorder"
                          className="text-[#9BA69E] cursor-grab active:cursor-grabbing hidden sm:block"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="text-base sm:text-lg font-bold text-[#1A241E] dark:text-[#F4F7F5]">
                            {stop.name}
                          </h3>
                          <span className="text-xs font-medium text-[#5C665E] dark:text-[#9AA89F]">
                            {idx === 0
                              ? 'Origin'
                              : idx === stops.length - 1
                              ? 'Destination'
                              : `Stop ${idx + 1}`}
                          </span>
                          <span className="text-xs font-tabular text-[#7A867E] dark:text-[#7D8E83]">
                            #{stop.order}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A5A50] dark:text-[#A3B5AA]">
                          {stop.arrival && (
                            <span>Arrive: {formatDateTimeLabel(stop.arrival)}</span>
                          )}
                          {stop.departure && (
                            <span>Depart: {formatDateTimeLabel(stop.departure)}</span>
                          )}
                          {stop.stayMinutes > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium text-[#2A523A] dark:text-[#86C79F]">
                              <Clock className="w-3.5 h-3.5" />
                              Stay {formatStayDuration(stop.stayMinutes)}
                            </span>
                          )}
                        </div>

                        {stop.notes && (
                          <p className="text-sm text-[#3D4C43] dark:text-[#B8C7BE] leading-relaxed">
                            {stop.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Stop Controls */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveStopToIndex(idx, idx - 1)}
                        aria-label={`Move ${stop.name} up`}
                        className="p-2 min-w-[38px] min-h-[38px] rounded-lg text-[#5C665E] hover:bg-[#F3F2EC] dark:text-[#A3B5AA] dark:hover:bg-[#1E2E25] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === stops.length - 1}
                        onClick={() => moveStopToIndex(idx, idx + 1)}
                        aria-label={`Move ${stop.name} down`}
                        className="p-2 min-w-[38px] min-h-[38px] rounded-lg text-[#5C665E] hover:bg-[#F3F2EC] dark:text-[#A3B5AA] dark:hover:bg-[#1E2E25] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditStopModal(stop)}
                        aria-label={`Edit ${stop.name}`}
                        className="p-2 min-w-[38px] min-h-[38px] rounded-lg text-[#5C665E] hover:bg-[#F3F2EC] dark:text-[#A3B5AA] dark:hover:bg-[#1E2E25] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingStop(stop)}
                        aria-label={`Delete ${stop.name}`}
                        className="p-2 min-w-[38px] min-h-[38px] rounded-lg text-[#5C665E] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:text-[#A3B5AA] dark:hover:bg-[#2A1215] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Optional AI Stop Suggestion Trigger */}
                  <div className="mt-3 pt-3 border-t border-[#F0EFE9] dark:border-[#203027] flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={aiLoadingStopId === stop.id}
                      onClick={() => handleSuggestForStop(stop, nextStop)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F3D2B] dark:text-[#86C79F] hover:underline cursor-pointer disabled:opacity-60 py-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {aiLoadingStopId === stop.id
                          ? `Discovering highlights in ${stop.name}...`
                          : `AI Travel Guide for ${stop.name}`}
                      </span>
                    </button>
                  </div>

                  {/* AI Suggestion Output or Graceful Fallback */}
                  {aiData && (
                    <div className="mt-3 rounded-xl bg-[#F6F5F0] dark:bg-[#0E1712] border border-[#E3E2DA] dark:border-[#24362C] p-3.5 space-y-2.5 text-xs">
                      {!aiData.available || !aiData.suggestion ? (
                        <p className="text-[#4A5A50] dark:text-[#A3B5AA]">
                          {aiData.message}
                        </p>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <p className="font-semibold text-[#1A241E] dark:text-[#EDF2EE] mb-1">
                                Places to Visit
                              </p>
                              <ul className="space-y-1 text-[#4A5A50] dark:text-[#A3B5AA]">
                                {aiData.suggestion.placesToVisit.map((p, i) => (
                                  <li key={i}>
                                    <span className="font-medium text-[#1A241E] dark:text-white">
                                      {p.name}:
                                    </span>{' '}
                                    {p.why}
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <p className="font-semibold text-[#1A241E] dark:text-[#EDF2EE] mb-1 inline-flex items-center gap-1">
                                <Utensils className="w-3.5 h-3.5" />
                                Local Food
                              </p>
                              <ul className="space-y-1 text-[#4A5A50] dark:text-[#A3B5AA]">
                                {aiData.suggestion.localFood.map((f, i) => (
                                  <li key={i}>
                                    <span className="font-medium text-[#1A241E] dark:text-white">
                                      {f.dish}:
                                    </span>{' '}
                                    {f.note}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                          <p className="text-[#34453B] dark:text-[#B8C7BE] pt-1 border-t border-[#E3E2DA] dark:border-[#24362C]">
                            <span className="font-semibold">Transit &amp; Tips:</span>{' '}
                            {aiData.suggestion.estimatedTransitNote} ·{' '}
                            {aiData.suggestion.travelTips}
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Leg Connector + Travel Mode Selector + Insert Stop in Middle */}
                {nextStop && (
                  <div className="pl-5 sm:pl-7 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-1.5 border-l-2 border-dashed border-[#C7CEC9] dark:border-[#2E4237] ml-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#5C665E] dark:text-[#9AA89F] mr-1">
                        Leg to {nextStop.name}:
                      </span>
                      {TRAVEL_MODES.map(({ mode, label, icon: Icon }) => {
                        const active = currentMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => handleModeChange(stop, mode)}
                            aria-label={`Set leg to ${nextStop.name} via ${label}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#1F3D2B] text-white dark:bg-[#2F6846]'
                                : 'bg-white dark:bg-[#15221B] text-[#4A5A50] dark:text-[#A3B5AA] border border-[#E3E2DA] dark:border-[#24362C] hover:border-[#1F3D2B]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => openAddStopModal(idx)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg border border-dashed border-[#A6B3AA] dark:border-[#395042] text-xs font-semibold text-[#2A523A] dark:text-[#86C79F] hover:bg-white dark:hover:bg-[#15221B] transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Insert stop here</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Insert / Edit Stop Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stop-modal-title"
          className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px]"
        >
          <div className="w-full md:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] shadow-2xl">
            <div className="px-5 py-4 border-b border-[#ECEAE2] dark:border-[#203027] flex items-center justify-between">
              <h3
                id="stop-modal-title"
                className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]"
              >
                {editingStop
                  ? `Edit ${editingStop.name}`
                  : insertAfterIndex !== null
                  ? `Insert Stop After ${stops[insertAfterIndex]?.name}`
                  : 'Add New Route Stop'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close stop modal"
                className="p-2 min-w-[44px] min-h-[44px] rounded-xl text-[#5C665E] hover:bg-[#F3F2EC] dark:text-[#A3B5AA] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStop} className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="stop-name"
                  className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                >
                  Stop / City Name
                </label>
                <input
                  id="stop-name"
                  type="text"
                  required
                  maxLength={120}
                  value={stopName}
                  onChange={(e) => setStopName(e.target.value)}
                  placeholder="e.g. Ajmer"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="stop-arrival"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Planned Arrival
                  </label>
                  <input
                    id="stop-arrival"
                    type="datetime-local"
                    value={arrival}
                    onChange={(e) => setArrival(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="stop-departure"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Planned Departure
                  </label>
                  <input
                    id="stop-departure"
                    type="datetime-local"
                    value={departure}
                    onChange={(e) => setDeparture(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  />
                </div>
              </div>

              {(!arrival || !departure) && (
                <div>
                  <label
                    htmlFor="stop-stay-minutes"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Stay Duration (minutes, optional)
                  </label>
                  <input
                    id="stop-stay-minutes"
                    type="number"
                    min="0"
                    value={stayMinutesInput}
                    onChange={(e) => setStayMinutesInput(e.target.value)}
                    placeholder="e.g. 180"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="stop-mode"
                  className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                >
                  Travel Mode to Next Stop
                </label>
                <select
                  id="stop-mode"
                  value={modeToNext}
                  onChange={(e) => setModeToNext(e.target.value as TravelMode)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                >
                  {TRAVEL_MODES.map((m) => (
                    <option key={m.mode} value={m.mode}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="stop-notes"
                  className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                >
                  Notes
                </label>
                <textarea
                  id="stop-notes"
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Meeting points, hotels, or must-see stops..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStop}
                  className="px-6 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingStop ? 'Saving...' : editingStop ? 'Save Stop' : 'Add Stop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingStop)}
        title={`Remove "${deletingStop?.name}"?`}
        description="This stop will be removed from the shared route timeline for everyone in the trip."
        confirmLabel="Remove Stop"
        destructive
        loading={deleting}
        onConfirm={confirmDeleteStop}
        onCancel={() => setDeletingStop(null)}
      />
    </div>
  );
}
