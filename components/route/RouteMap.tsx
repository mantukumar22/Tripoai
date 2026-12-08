'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation } from 'lucide-react';
import type { TripStop } from '@/lib/types';

// Built-in coordinates for common Indian & travel hubs so the map renders instantaneously
const KNOWN_COORDS: Record<string, [number, number]> = {
  delhi: [28.6139, 77.209],
  'new delhi': [28.6139, 77.209],
  jaipur: [26.9124, 75.7873],
  ajmer: [26.4499, 74.6399],
  pushkar: [26.4897, 74.5511],
  udaipur: [24.5854, 73.7125],
  jodhpur: [26.2389, 73.0243],
  jaisalmer: [26.9157, 70.9083],
  agra: [27.1767, 78.0081],
  mumbai: [19.076, 72.8777],
  pune: [18.5204, 73.8567],
  goa: [15.2993, 74.124],
  bengaluru: [12.9716, 77.5946],
  bangalore: [12.9716, 77.5946],
  manali: [32.2432, 77.1892],
  shimla: [31.1048, 77.1734],
  leh: [34.1526, 77.5771],
  rishikesh: [30.0869, 78.2676],
  varanasi: [25.3176, 82.9739],
  kochi: [9.9312, 76.2673],
  munnar: [10.0889, 77.0595],
  chennai: [13.0827, 80.2707],
  hyderabad: [17.385, 78.4867],
  kolkata: [22.5726, 88.3639],
  spiti: [32.2461, 78.0349],
  darjeeling: [27.041, 88.2663],
  gangtok: [27.3314, 88.6138],
};

const geocodeCache = new Map<string, [number, number] | null>();

async function resolveStopCoords(
  stop: TripStop
): Promise<[number, number] | null> {
  if (typeof stop.lat === 'number' && typeof stop.lng === 'number') {
    return [stop.lat, stop.lng];
  }
  const key = stop.name.trim().toLowerCase();
  if (!key) return null;

  for (const [city, coords] of Object.entries(KNOWN_COORDS)) {
    if (key === city || key.includes(city)) {
      return coords;
    }
  }

  if (geocodeCache.has(key)) {
    return geocodeCache.get(key) ?? null;
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        stop.name
      )}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) {
      geocodeCache.set(key, null);
      return null;
    }
    const results = (await res.json()) as { lat?: string; lon?: string }[];
    if (results.length > 0 && results[0].lat && results[0].lon) {
      const coords: [number, number] = [
        parseFloat(results[0].lat),
        parseFloat(results[0].lon),
      ];
      geocodeCache.set(key, coords);
      return coords;
    }
  } catch {
    // Graceful fallback
  }
  geocodeCache.set(key, null);
  return null;
}

export default function RouteMap({ stops }: { stops: TripStop[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const [points, setPoints] = useState<
    { stop: TripStop; coords: [number, number]; index: number }[]
  >([]);
  const [mapFailed, setMapFailed] = useState(false);

  const stopsSignature = useMemo(
    () => stops.map((s) => `${s.id}:${s.name}:${s.lat ?? ''}:${s.lng ?? ''}`).join('|'),
    [stops]
  );

  useEffect(() => {
    let cancelled = false;
    async function resolveAll() {
      const resolved: { stop: TripStop; coords: [number, number]; index: number }[] = [];
      for (let i = 0; i < stops.length; i++) {
        const coords = await resolveStopCoords(stops[i]);
        if (coords) {
          resolved.push({ stop: stops[i], coords, index: i + 1 });
        }
      }
      if (!cancelled) {
        setPoints(resolved);
      }
    }
    void resolveAll();
    return () => {
      cancelled = true;
    };
  }, [stopsSignature, stops]);

  useEffect(() => {
    let active = true;
    async function renderMap() {
      if (!containerRef.current || points.length === 0) return;
      try {
        const L = (await import('leaflet')).default;
        if (!active || !containerRef.current) return;

        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }

        const map = L.map(containerRef.current, {
          scrollWheelZoom: false,
          attributionControl: true,
        });
        mapInstanceRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        }).addTo(map);

        const latLngs: [number, number][] = [];
        for (const p of points) {
          latLngs.push(p.coords);
          const icon = L.divIcon({
            className: 'tripsplit-marker',
            html: `<div style="width:28px;height:28px;border-radius:9999px;background:#1F3D2B;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3)">${p.index}</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          });

          L.marker(p.coords, { icon })
            .bindPopup(
              `<strong>${p.index}. ${p.stop.name}</strong>${
                p.stop.notes ? `<br/><span style="font-size:11px">${p.stop.notes}</span>` : ''
              }`
            )
            .addTo(map);
        }

        if (latLngs.length >= 2) {
          L.polyline(latLngs, {
            color: '#1F3D2B',
            weight: 3.5,
            opacity: 0.85,
            dashArray: '6 6',
          }).addTo(map);
        }

        const bounds = L.latLngBounds(latLngs);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
      } catch {
        if (active) setMapFailed(true);
      }
    }

    void renderMap();
    return () => {
      active = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [points]);

  if (mapFailed || points.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
          <Navigation className="w-4 h-4 text-[#1F3D2B] dark:text-[#86C79F]" />
          <span>Route Overview</span>
        </div>
        {stops.length === 0 ? (
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
            Add stops to plot your group route on the map.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#34453B] dark:text-[#B8C7BE]">
            {stops.map((s, idx) => (
              <React.Fragment key={s.id}>
                <span className="inline-flex items-center gap-1 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-[#1F3D2B] dark:text-[#86C79F]" />
                  {s.name}
                </span>
                {idx < stops.length - 1 && <span aria-hidden="true">→</span>}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] overflow-hidden">
      <div className="px-4 py-3 border-b border-[#ECEAE2] dark:border-[#203027] flex items-center justify-between">
        <span className="text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] inline-flex items-center gap-1.5">
          <Navigation className="w-3.5 h-3.5 text-[#1F3D2B] dark:text-[#86C79F]" />
          Live OpenStreetMap Route ({points.length} pinned)
        </span>
        <span className="text-[11px] text-[#5C665E] dark:text-[#9AA89F]">
          Click markers for notes
        </span>
      </div>
      <div ref={containerRef} className="w-full h-64 md:h-72 z-0" />
    </div>
  );
}
