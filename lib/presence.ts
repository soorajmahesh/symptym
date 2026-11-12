import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase, supabaseOn } from './supabase';

// Which doctors are online right now, via Supabase Realtime Presence. A doctor
// counts as online while their queue screen is open; patients watch the same
// channel and see doctors appear and leave live. The payload is only what
// patients already see on a doctor's card (name, specialty, years, photo).

export interface OnlineDoctor {
  id: string;
  name: string;
  specialty: string | null;
  years: number | null;
  photoUrl: string | null;
}

const TOPIC = 'doctors-online';

// One shared listener per app, however many screens are watching.
let channel: RealtimeChannel | null = null;
let online: OnlineDoctor[] = [];
const listeners = new Set<(d: OnlineDoctor[]) => void>();

function listen() {
  if (channel) return;
  const ch = supabase.channel(TOPIC, { config: { presence: { enabled: true } } });
  ch.on('presence', { event: 'sync' }, () => {
    const seen = new Map<string, OnlineDoctor>();
    for (const metas of Object.values(ch.presenceState<OnlineDoctor>())) for (const m of metas) seen.set(m.id, m);
    online = [...seen.values()];
    listeners.forEach(l => l(online));
  }).subscribe();
  channel = ch;
}

/** Doctors online now, optionally only one specialty. `null` until the first update arrives. */
export function useOnlineDoctors(specialty?: string | null) {
  const [doctors, setDoctors] = useState<OnlineDoctor[] | null>(channel ? online : null);
  useEffect(() => {
    if (!supabaseOn) return;
    listen();
    listeners.add(setDoctors);
    return () => {
      listeners.delete(setDoctors);
      if (!listeners.size && channel) {
        supabase.removeChannel(channel);
        channel = null;
        online = [];
      }
    };
  }, []);
  return specialty && doctors ? doctors.filter(d => d.specialty === specialty) : doctors;
}

/** Shows this doctor as online while the calling screen is mounted. */
export function useAnnounceDoctor(doctor: OnlineDoctor | null) {
  const key = doctor ? JSON.stringify(doctor) : null;
  useEffect(() => {
    if (!supabaseOn || !key) return;
    const me = JSON.parse(key) as OnlineDoctor;
    const ch = supabase.channel(TOPIC, { config: { presence: { key: me.id } } });
    ch.subscribe(status => {
      if (status === 'SUBSCRIBED') ch.track(me);
    });
    return () => {
      ch.untrack().finally(() => supabase.removeChannel(ch));
    };
  }, [key]);
}
