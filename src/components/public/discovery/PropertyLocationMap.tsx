import React, { useState } from 'react';
import { ExternalLink, MapPin, MapPinOff, Minus, Plus, RotateCcw } from 'lucide-react';
import { PropertyLocation } from '../../../types/discovery';
import { Badge, IconButton } from '../../ui';

export interface MapMarkerItem {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

interface PropertyLocationMapProps {
  title: string;
  location: PropertyLocation;
  markers?: MapMarkerItem[];
}

export function PropertyLocationMap({
  title,
  location,
  markers = [],
}: PropertyLocationMapProps) {
  const [zoom, setZoom] = useState(14);
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(markers[0]?.id ?? null);

  const coords = location.coordinates;

  // Honest unavailable-map state when verified coordinates are not provided
  if (!coords) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#101318] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
              Location &amp; Connectivity
            </p>
            <h3 className="mt-1 font-display text-2xl text-[#F4F1EA]">{location.locationLabel}</h3>
            <p className="mt-0.5 text-xs text-[#A9A69E]">
              {location.district}, {location.state}
            </p>
          </div>
          <Badge tone="warning">Coordinates Pending Verification</Badge>
        </div>

        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/15 bg-[#0D1015] px-5 py-8 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#101318] text-[#A9A69E]">
            <MapPinOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-medium text-[#F4F1EA]">Interactive Map Unavailable</p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#A9A69E]">
            Verified GPS coordinates have not yet been published for {title}. We do not fabricate pin locations or expose private addresses.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-md border border-white/8 bg-[#090B0E] p-3">
            <span className="text-[#8C929C]">Road Access</span>
            <p className="mt-1 text-[#F4F1EA]">{location.roadAccessLabel}</p>
            <p className="mt-1 text-[10px] text-[#8C929C]">
              Status: {location.roadAccessStatus.replace(/_/g, ' ')}
            </p>
          </div>
          <div className="rounded-md border border-white/8 bg-[#090B0E] p-3">
            <span className="text-[#8C929C]">Nearby Landmarks</span>
            {location.landmarks.length > 0 ? (
              <ul className="mt-1 space-y-1 text-[#D6D2C9]">
                {location.landmarks.map((lm) => (
                  <li key={lm.name}>
                    {lm.name} — {lm.distanceLabel} ({lm.verificationStatus.replace(/_/g, ' ')})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[#A9A69E]">Not provided — pending field verification</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Verified coordinates mode (renders clean zoomable spatial preview + attributed OpenStreetMap link)
  const osmUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(String(coords.lat))}&mlon=${encodeURIComponent(String(coords.lng))}#map=${zoom}/${encodeURIComponent(String(coords.lat))}/${encodeURIComponent(String(coords.lng))}`;
  const activeMarker = markers.find((m) => m.id === activeMarkerId) ?? null;

  return (
    <div className="rounded-xl border border-white/10 bg-[#101318] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
            Verified Map Coordinates
          </p>
          <h3 className="mt-1 font-display text-2xl text-[#F4F1EA]">{location.locationLabel}</h3>
          <p className="mt-0.5 font-mono text-[11px] text-[#A9A69E] tabular-nums">
            {coords.lat.toFixed(5)}° N, {coords.lng.toFixed(5)}° E · Source: {coords.sourceLabel}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <IconButton label="Zoom out map" onClick={() => setZoom((z) => Math.max(10, z - 1))}>
            <Minus className="h-3.5 w-3.5" />
          </IconButton>
          <span className="px-1.5 font-mono text-xs text-[#A9A69E] tabular-nums">z{zoom}</span>
          <IconButton label="Zoom in map" onClick={() => setZoom((z) => Math.min(18, z + 1))}>
            <Plus className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="Reset zoom" onClick={() => setZoom(14)}>
            <RotateCcw className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#0B0F14] p-6">
        <div className="flex flex-col items-center justify-center gap-3 py-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#C9A45C]/15 text-[#C9A45C]">
            <MapPin className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-[#F4F1EA]">
            {activeMarker ? activeMarker.label : title}
          </p>
          <a
            href={osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#C9A45C]/60 px-3.5 py-2 text-xs font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E]"
          >
            Open in OpenStreetMap
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {markers.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-1.5 border-t border-white/8 pt-3">
            {markers.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveMarkerId(m.id)}
                className={`rounded border px-2 py-1 text-[11px] ${
                  m.id === activeMarkerId
                    ? 'border-[#C9A45C] bg-[#C9A45C]/20 text-[#C9A45C]'
                    : 'border-white/10 text-[#A9A69E] hover:text-[#F4F1EA]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[#8C929C]">
        External map view provided via © OpenStreetMap contributors. Exact private residential addresses are never shown.
      </p>
    </div>
  );
}
