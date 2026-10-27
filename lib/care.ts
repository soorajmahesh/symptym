import * as Notifications from 'expo-notifications';
import { doctors, priceFor } from './mockData';
import type { Consult, Doctor, Order, OrderStatus, Prescription } from './types';
import { uid } from './util';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export function pickDoctor(specialty: string): Doctor {
  return doctors.find(d => d.specialty === specialty) ?? doctors[0];
}

const DOSE_TIMES: Record<number, string[]> = {
  1: ['08:00'],
  2: ['08:00', '20:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['08:00', '12:00', '16:00', '20:00'],
};

/**
 * Stands in for the doctor's prescribing tool: the doctor starts from the AI's
 * suggestions and signs off. In production this comes from the doctor portal.
 */
export function prescriptionFromConsult(consult: Consult, doctor: Doctor): Prescription | null {
  const meds = consult.report?.suggestedMedications ?? [];
  if (!meds.length) return null;
  return {
    id: uid('rx'),
    consultId: consult.id,
    doctorName: doctor.name,
    createdAt: Date.now(),
    items: meds.map(m => ({
      id: uid('item'),
      name: m.name,
      dose: m.dose,
      times: DOSE_TIMES[Math.min(4, Math.max(1, m.timesPerDay))],
      durationDays: m.durationDays,
      instructions: m.instructions,
      price: priceFor(m.name),
    })),
  };
}

export function bookInPerson(specialty: string) {
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(10, 30, 0, 0);
  return { specialty, doctorName: pickDoctor(specialty).name, at: at.getTime(), location: 'Symptym Partner Clinic, 450 Mission St' };
}

export async function scheduleMedReminders(rx: Prescription) {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;
    for (const item of rx.items) {
      for (const time of item.times) {
        const [hour, minute] = time.split(':').map(Number);
        await Notifications.scheduleNotificationAsync({
          content: { title: `Time for ${item.name}`, body: `${item.dose}. ${item.instructions}` },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
        });
      }
    }
  } catch {
    // Reminders are best-effort; the in-app schedule still works.
  }
}

// Demo delivery timeline, compressed so you can watch it move.
const STAGES: { status: OrderStatus; afterMin: number }[] = [
  { status: 'placed', afterMin: 0 },
  { status: 'packed', afterMin: 1 },
  { status: 'out_for_delivery', afterMin: 3 },
  { status: 'delivered', afterMin: 8 },
];

export function orderStatus(order: Order, now = Date.now()): OrderStatus {
  const mins = (now - order.placedAt) / 60_000;
  return [...STAGES].reverse().find(s => mins >= s.afterMin)!.status;
}

export const orderStageLabels: Record<OrderStatus, string> = {
  placed: 'Order placed',
  packed: 'Pharmacist packed your order',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

export const ORDER_STAGES = STAGES.map(s => s.status);
