import type { Urgency } from './types';

// Matches the Symptym MVP (Flutter) clinical palette.
export const colors = {
  primary: '#1E88E5', // clinical blue
  primaryDark: '#1565C0',
  primarySoft: '#E3F2FD',
  accent: '#43A047', // active listening green
  secondary: '#2E7D32', // healing green
  bg: '#F8F9FA',
  card: '#FFFFFF',
  text: 'rgba(0,0,0,0.87)',
  muted: '#616161', // grey.shade700
  subtle: '#757575', // grey.shade600
  border: '#EEEEEE', // grey.shade200
  borderStrong: '#E0E0E0', // grey.shade300
  aiBubble: '#F1F5F9',
  danger: '#C62828',
  emergency: '#B71C1C',
  dangerSoft: '#FFEBEE',
  warn: '#E65100',
  warnSoft: '#FFF3E0',
  ok: '#2E7D32',
  okSoft: '#E8F5E9',
  info: '#1E88E5',
  infoSoft: '#E3F2FD',
  idle: '#757575',
  blueGrey: '#607D8B',
};

export const radius = { sm: 12, md: 16, lg: 24 };

export const urgencyMeta: Record<Urgency, { label: string; color: string; bg: string; icon: string; blurb: string }> = {
  self_care: { label: 'Self-care', color: colors.ok, bg: colors.okSoft, icon: 'eco', blurb: 'Likely manageable at home. A doctor can confirm.' },
  routine: { label: 'See a doctor', color: colors.info, bg: colors.infoSoft, icon: 'medical-services', blurb: 'A video visit is the right next step.' },
  urgent: { label: 'Urgent', color: colors.warn, bg: colors.warnSoft, icon: 'error-outline', blurb: 'Talk to a doctor now. We also booked an in-person visit.' },
  emergency: { label: 'Emergency', color: colors.emergency, bg: colors.dangerSoft, icon: 'warning-amber', blurb: 'Call emergency services now.' },
};
