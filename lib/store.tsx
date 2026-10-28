import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { defaultLabs, defaultProfile, defaultWearable } from './mockData';
import type { Consult, LabReport, Order, Prescription, Profile, Wearable } from './types';

interface State {
  profile: Profile;
  consults: Consult[];
  prescriptions: Prescription[];
  orders: Order[];
  labs: LabReport[];
  wearable: Wearable;
  doseLog: Record<string, 'taken' | 'skipped'>; // key: date|rxItemId|time
  autoRefill: Record<string, boolean>; // key: prescriptionId
}

const initialState: State = {
  profile: defaultProfile,
  consults: [],
  prescriptions: [],
  orders: [],
  labs: defaultLabs,
  wearable: defaultWearable,
  doseLog: {},
  autoRefill: {},
};

const STORAGE_KEY = 'symptym:v1';

function useStoreValue() {
  const [state, setState] = useState<State>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        // Profiles saved before onboarding existed lack the new fields; start them over.
        if (saved.profile && !('onboarded' in saved.profile)) saved.profile = initialState.profile;
        setState({ ...initialState, ...saved });
      })
      .catch(() => {})
      .finally(() => {
        hydratedRef.current = true;
        setHydrated(true);
      });
  }, []);

  useEffect(() => {
    if (hydratedRef.current) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const upsertConsult = useCallback((c: Consult) => {
    setState(s => ({ ...s, consults: [c, ...s.consults.filter(x => x.id !== c.id)] }));
  }, []);
  const addPrescription = useCallback((rx: Prescription) => {
    setState(s => ({ ...s, prescriptions: [rx, ...s.prescriptions] }));
  }, []);
  const placeOrder = useCallback((o: Order) => {
    setState(s => ({ ...s, orders: [o, ...s.orders] }));
  }, []);
  const setDose = useCallback((key: string, status: 'taken' | 'skipped' | null) => {
    setState(s => {
      const doseLog = { ...s.doseLog };
      if (status) doseLog[key] = status;
      else delete doseLog[key];
      return { ...s, doseLog };
    });
  }, []);
  const addLab = useCallback((lab: LabReport) => setState(s => ({ ...s, labs: [lab, ...s.labs] })), []);
  const setWearable = useCallback((wearable: Wearable) => setState(s => ({ ...s, wearable })), []);
  const updateProfile = useCallback((p: Partial<Profile>) => setState(s => ({ ...s, profile: { ...s.profile, ...p } })), []);
  const setAutoRefill = useCallback((rxId: string, on: boolean) => {
    setState(s => ({ ...s, autoRefill: { ...s.autoRefill, [rxId]: on } }));
  }, []);
  const reset = useCallback(() => setState(initialState), []);

  return useMemo(
    () => ({ state, hydrated, upsertConsult, addPrescription, placeOrder, setDose, addLab, setWearable, updateProfile, setAutoRefill, reset }),
    [state, hydrated, upsertConsult, addPrescription, placeOrder, setDose, addLab, setWearable, updateProfile, setAutoRefill, reset],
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
