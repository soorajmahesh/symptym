import { Platform } from 'react-native';
import type { Wearable } from './types';

// Apple Health readings via @kingstinct/react-native-healthkit. Loaded lazily so
// Android and builds without the native module still run; they just report
// Health as unavailable.

type HealthKit = typeof import('@kingstinct/react-native-healthkit');
let HK: HealthKit | null = null;
if (Platform.OS === 'ios') {
  try {
    HK = require('@kingstinct/react-native-healthkit');
  } catch {
    HK = null;
  }
}

export function healthAvailable() {
  try {
    return Boolean(HK?.isHealthDataAvailable());
  } catch {
    return false;
  }
}

const READ = [
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierOxygenSaturation',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKCategoryTypeIdentifierSleepAnalysis',
  'HKQuantityTypeIdentifierHeight',
  'HKQuantityTypeIdentifierBodyMass',
] as const;

/** Shows Apple's permission sheet. iOS never says which types were allowed, so reads simply come back empty for denied ones. */
export async function connectHealth() {
  if (!HK || !healthAvailable()) return false;
  await HK.requestAuthorization({ toRead: READ });
  return true;
}

// A missing or unreadable value is null rather than an error: most people have
// some of these (steps from the phone) but not others (HRV needs a watch).
async function safe<T>(read: () => Promise<T | undefined>): Promise<T | null> {
  try {
    return (await read()) ?? null;
  } catch {
    return null;
  }
}

const round = (n: number | null, digits = 0) => (n == null ? null : Math.round(n * 10 ** digits) / 10 ** digits);

/** Hours asleep in the last 24h. Overlapping samples (phone and watch both logging) are merged first. */
async function sleepHours(hk: HealthKit) {
  const samples = await hk.queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
    limit: 0,
    filter: { date: { startDate: new Date(Date.now() - 86_400_000), endDate: new Date() } },
  });
  // 0 = in bed, 2 = awake; everything else is a sleep stage.
  const spans = samples
    .filter(s => Number(s.value) !== 0 && Number(s.value) !== 2)
    .map(s => [new Date(s.startDate).getTime(), new Date(s.endDate).getTime()])
    .sort((a, b) => a[0] - b[0]);
  if (!spans.length) return undefined;
  let total = 0;
  let [start, end] = spans[0];
  for (const [s, e] of spans.slice(1)) {
    if (s > end) {
      total += end - start;
      [start, end] = [s, e];
    } else end = Math.max(end, e);
  }
  total += end - start;
  return total / 3_600_000;
}

export async function readHealth(): Promise<{ wearable: Wearable; heightCm: number | null; weightKg: number | null } | null> {
  const hk = HK;
  if (!hk || !healthAvailable()) return null;
  const latest = (id: (typeof READ)[number], unit: string) =>
    safe(async () => (await hk.getMostRecentQuantitySample(id as 'HKQuantityTypeIdentifierHeartRate', unit as 'count/min'))?.quantity);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [heartRate, restingHeartRate, spo2, hrv, steps, sleep, heightCm, weightKg] = await Promise.all([
    latest('HKQuantityTypeIdentifierHeartRate', 'count/min'),
    latest('HKQuantityTypeIdentifierRestingHeartRate', 'count/min'),
    latest('HKQuantityTypeIdentifierOxygenSaturation', '%'),
    latest('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', 'ms'),
    safe(async () => {
      const stats = await hk.queryStatisticsForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], {
        filter: { date: { startDate: today, endDate: new Date() } },
        unit: 'count',
      });
      return stats.sumQuantity?.quantity;
    }),
    safe(() => sleepHours(hk)),
    latest('HKQuantityTypeIdentifierHeight', 'cm'),
    latest('HKQuantityTypeIdentifierBodyMass', 'kg'),
  ]);

  return {
    wearable: {
      source: 'Apple Health',
      syncedAt: Date.now(),
      heartRate: round(heartRate),
      restingHeartRate: round(restingHeartRate),
      // HealthKit's percent unit is a fraction (0.98).
      spo2: round(spo2 != null && spo2 <= 1 ? spo2 * 100 : spo2),
      hrv: round(hrv),
      steps: round(steps),
      sleepHours: round(sleep, 1),
    },
    heightCm: round(heightCm),
    weightKg: round(weightKg, 1),
  };
}
