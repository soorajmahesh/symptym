import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchMe, loadSession, pushConsult, pushLab, pushOrder, pushPrescription, pushProfile, pushWearable, signOut, type CloudProfile } from './cloud';
import { scheduleMedReminders } from './care';
import { defaultProfile } from './mockData';
import type { Consult, LabReport, Order, Prescription, Profile, Wearable } from './types';
import { formatPhone } from './util';

interface State {
  role: 'patient' | 'doctor'; // which side of the app this sign-in uses
  profile: Profile;
  consults: Consult[];
  prescriptions: Prescription[];
  orders: Order[];
  labs: LabReport[];
  wearable: Wearable | null;
  doseLog: Record<string, 'taken' | 'skipped'>; // key: date|rxItemId|time
  autoRefill: Record<string, boolean>; // key: prescriptionId
}

const initialState: State = {
  role: 'patient',
  profile: defaultProfile,
  consults: [],
  prescriptions: [],
  orders: [],
  labs: [],
  wearable: null,
  doseLog: {},
  autoRefill: {},
};

const STORAGE_KEY = 'symptym:v1';

/** The server's profile wins; fields it hasn't stored yet keep the local value. */
function mergeProfile(local: Profile, cloud: CloudProfile): Profile {
  const digits = cloud.phone.replace(/^\+?1/, '');
  return {
    ...local,
    ...cloud,
    phone: formatPhone(digits),
    age: cloud.age ?? local.age,
    heightCm: cloud.heightCm ?? local.heightCm,
    weightKg: cloud.weightKg ?? local.weightKg,
  };
}

function useStoreValue() {
  const [state, setState] = useState<State>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          // Profiles saved before onboarding existed lack the new fields; start them over.
          if (saved.profile && !('onboarded' in saved.profile)) saved.profile = initialState.profile;
          setState({ ...initialState, ...saved, profile: { ...initialState.profile, ...saved.profile } });
          stateRef.current = { ...initialState, ...saved };
        } else {
          // Nothing saved means a fresh install or wiped data, but iOS keeps the
          // keychain (and the login in it) across reinstalls. Start signed out.
          await signOut('local');
        }
        // Signed in: refresh from the server, which is the source of truth.
        // Doctors load their own data on their screens; this store holds the patient side.
        if (stateRef.current.role === 'patient' && (await loadSession())) await pullFromCloud().catch(() => {});
      } catch {}
      hydratedRef.current = true;
      setHydrated(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Coming back to the app picks up changes made elsewhere (another device, or
  // edits in the Supabase dashboard).
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && hydratedRef.current && stateRef.current.role === 'patient') loadSession().then(on => {
        if (on) pullFromCloud().catch(() => {});
      });
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (hydratedRef.current) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const upsertConsult = useCallback((c: Consult) => {
    setState(s => ({ ...s, consults: [c, ...s.consults.filter(x => x.id !== c.id)] }));
    pushConsult(c);
  }, []);
  const addPrescription = useCallback((rx: Prescription) => {
    setState(s => ({ ...s, prescriptions: [rx, ...s.prescriptions] }));
    pushPrescription(rx);
  }, []);
  const placeOrder = useCallback((o: Order) => {
    setState(s => ({ ...s, orders: [o, ...s.orders] }));
    pushOrder(o);
  }, []);
  const setDose = useCallback((key: string, status: 'taken' | 'skipped' | null) => {
    setState(s => {
      const doseLog = { ...s.doseLog };
      if (status) doseLog[key] = status;
      else delete doseLog[key];
      return { ...s, doseLog };
    });
  }, []);
  const addLab = useCallback((lab: LabReport) => {
    setState(s => ({ ...s, labs: [lab, ...s.labs] }));
    pushLab(lab);
  }, []);
  const setWearable = useCallback((wearable: Wearable) => {
    setState(s => ({ ...s, wearable }));
    pushWearable(wearable);
  }, []);
  const updateProfile = useCallback((p: Partial<Profile>) => {
    setState(s => ({ ...s, profile: { ...s.profile, ...p } }));
    pushProfile(p);
  }, []);
  /** Loads the signed-in user's records. Returns the server profile, or null when signed out. */
  const pullFromCloud = useCallback(async () => {
    const me = await fetchMe();
    if (!me) return null;
    // A blank server record but a finished profile on the phone (the rows were
    // recreated, or saving failed earlier): the phone's copy wins and is uploaded.
    const local = stateRef.current;
    if (!me.profile.onboarded && local.profile.onboarded) {
      const { phone: _phone, ...profile } = local.profile;
      pushProfile(profile);
      if (local.wearable) pushWearable(local.wearable);
      local.labs.forEach(pushLab);
      local.consults.forEach(pushConsult);
      local.prescriptions.forEach(pushPrescription);
      local.orders.forEach(pushOrder);
      return local.profile;
    }
    // A doctor's new prescription: set up its dose reminders on this phone.
    const known = new Set(local.prescriptions.map(p => p.id));
    me.prescriptions.filter(p => !known.has(p.id)).forEach(scheduleMedReminders);
    setState(s => ({
      ...s,
      profile: mergeProfile(s.profile, me.profile),
      labs: me.labs,
      wearable: me.wearable,
      consults: me.consults,
      prescriptions: me.prescriptions,
      orders: me.orders,
    }));
    return me.profile;
  }, []);
  const setAutoRefill = useCallback((rxId: string, on: boolean) => {
    setState(s => ({ ...s, autoRefill: { ...s.autoRefill, [rxId]: on } }));
  }, []);
  const setRole = useCallback((role: State['role']) => setState(s => ({ ...s, role })), []);
  const reset = useCallback(() => {
    signOut();
    setState(initialState);
  }, []);

  return useMemo(
    () => ({ state, hydrated, upsertConsult, addPrescription, placeOrder, setDose, addLab, setWearable, updateProfile, pullFromCloud, setAutoRefill, setRole, reset }),
    [state, hydrated, upsertConsult, addPrescription, placeOrder, setDose, addLab, setWearable, updateProfile, pullFromCloud, setAutoRefill, setRole, reset],
  );
}

type Store = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue();
  if (!value.hydrated) return null;
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

/** Prescriptions whose course hasn't ended yet. */
export function activePrescriptions(prescriptions: Prescription[], now = Date.now()) {
  return prescriptions.filter(rx => rx.items.some(i => rx.createdAt + i.durationDays * 86_400_000 > now));
}
