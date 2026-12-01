'use client';
import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CourseStop, OrderedStop } from '@/lib/courseRoute';
import { PLACE_TYPE_COLORS } from '@/lib/placeTypes';

/** Fits the map to all stops whenever they change. */
function FitAll({ stops }: { stops: CourseStop[] }) {
  const map = useMap();
  useEffect(() => {
    if (stops.length === 0) return;
    const bounds = L.latLngBounds(stops.map((s) => [s.lat, s.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 16 });
  }, [map, stops]);
  return null;
}

const pinIcon = (order: number, kind: CourseStop['kind']) =>
  L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;border-radius:50%;background:${PLACE_TYPE_COLORS[kind === 'event' ? 'event' : 'workshop'].solid};color:#fff;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font:700 14px Inter,sans-serif;">${order}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

/** Small map with numbered pins for the course. Loaded only when a visitor opens it (see CourseView). */
export default function CourseMap({ stops, height = 240 }: { stops: OrderedStop[]; height?: number }) {
  const icons = useMemo(() => stops.map((s) => pinIcon(s.order, s.kind)), [stops]);
  // Dragging a small map with a finger would trap page scrolling, so it stays still on touch screens
  const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  if (stops.length === 0) return null;

  return (
    <div style={{ height, borderRadius: 'var(--radius-md, 8px)', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
      <MapContainer
        center={[stops[0].lat, stops[0].lng]}
        zoom={14}
        style={{ width: '100%', height: '100%' }}
        scrollWheelZoom={false}
        dragging={!isTouch}
        touchZoom={!isTouch}
        doubleClickZoom={!isTouch}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <FitAll stops={stops} />
        {stops.map((s, i) => (
          <Marker key={s.id} position={[s.lat, s.lng]} icon={icons[i]} />
        ))}
      </MapContainer>
    </div>
  );
}
