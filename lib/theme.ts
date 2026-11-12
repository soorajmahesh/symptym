import type { TextStyle } from 'react-native';
import type { Urgency } from './types';

// Design tokens from symptym-design/DESIGN.md. Every screen reads from here.
export const colors = {
  navy900: '#13284D',
  ink: '#0E1D38',
  navy700: '#1F4F96',
  slate600: '#4F5F76',
  slate700: '#34445C',
  inactiveTab: '#5F6E84',
  sky500: '#3B7DD8',
  sky300: '#6FA6E8',
  border: '#D9E4F1',
  borderBlue: '#C3D6EE',
  borderBlueLight: '#D0E1F6',
  dashed: '#A9C6EC',
  focusRing: '#D6E6FA',
  track: '#D9E4F1',
  white: '#FFFFFF',
  chipText: '#22385C',
  pending: '#6A7890',
  segmentTrack: '#E3ECF8',
  tabDivider: '#DFE8F3',
  radioIdle: '#767676',
  // Blush accent: used sparingly against navy (glows, progress, selected tints).
  pink400: '#E98AB0',
  pink200: '#F6C6D9',
  blush: '#FBEAF2',
  // Liquid-glass surfaces.
  glassEdge: 'rgba(255,255,255,0.75)',
  glassFill: 'rgba(255,255,255,0.55)',
  glassTint: 'rgba(255,255,255,0.35)',
  // Status colors (not in the onboarding spec; tuned to sit with the navy palette).
  ok: '#1E7A4C',
  okSoft: '#E3F4EA',
  warn: '#B45309',
  warnSoft: '#FDF1E3',
  danger: '#C2282E',
  dangerSoft: '#FCE8E8',
  emergency: '#A3171E',
};

export const radii = { input: 14, button: 16, card: 20, panel: 24, pill: 999, chipAndroid: 8 };

type Stops = { colors: [string, string, ...string[]]; locations?: [number, number, ...number[]] };
type Dir = { start: { x: number; y: number }; end: { x: number; y: number } };

// CSS angle → expo-linear-gradient start/end.
const deg180: Dir = { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } };
const deg135: Dir = { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };
const deg90: Dir = { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } };
const deg160: Dir = { start: { x: 0.33, y: 0 }, end: { x: 0.67, y: 1 } };

export const gradients = {
  screen: { ...deg180, colors: ['#E8F1FC', '#F7FAFE', '#FFFFFF'], locations: [0, 0.4, 1] },
  screenHero: { ...deg180, colors: ['#E4EEFB', '#F4F8FE', '#FFFFFF'], locations: [0, 0.55, 1] },
  welcome: { ...deg180, colors: ['#E4EEFB', '#F4F8FE', '#FFFFFF'], locations: [0, 0.5, 1] },
  primary: { ...deg135, colors: ['#2A528C', colors.navy900] },
  tile: { ...deg135, colors: ['#D7E7FB', '#F7EEF5'] },
  tileSoft: { ...deg135, colors: ['#D7E7FB', '#EEF5FF'] },
  info: { ...deg135, colors: ['#DDEAFB', '#F1F7FF'] },
  chatButton: { ...deg135, colors: ['#DDEAFB', '#F3F8FF'] },
  progress: { ...deg90, colors: [colors.pink200, colors.sky300, colors.navy900], locations: [0, 0.4, 1] },
  otpFilled: { ...deg180, colors: ['#F3F8FF', '#E6F0FC'] },
  inputSoft: { ...deg180, colors: ['#F6FAFF', '#EDF4FD'] },
  upload: { ...deg160, colors: ['#E1EDFC', '#F6FAFF'] },
  ringInner: { ...deg160, colors: ['#FFFFFF', '#EAF2FD'] },
  frostedRing: { ...deg160, colors: ['rgba(255,255,255,0.9)', 'rgba(214,230,250,0.9)'] },
} satisfies Record<string, Stops & Dir>;

export const shadows = {
  primary: { shadowColor: colors.navy900, shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  card: { shadowColor: colors.navy700, shadowOpacity: 0.08, shadowRadius: 15, shadowOffset: { width: 0, height: 12 }, elevation: 3 },
  cardSoft: { shadowColor: colors.navy700, shadowOpacity: 0.06, shadowRadius: 15, shadowOffset: { width: 0, height: 12 }, elevation: 2 },
  orb: { shadowColor: colors.navy900, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 18 }, elevation: 12 },
  uploadIcon: { shadowColor: colors.navy900, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  segment: { shadowColor: colors.navy900, shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  tabBar: { shadowColor: colors.navy900, shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: -8 }, elevation: 8 },
};

// Plus Jakarta Sans is bundled per weight; RN needs a family per weight.
const families = {
  400: 'Jakarta-Regular',
  500: 'Jakarta-Medium',
  600: 'Jakarta-SemiBold',
  700: 'Jakarta-Bold',
  800: 'Jakarta-ExtraBold',
} as const;

export function font(size: number, weight: keyof typeof families, color: string, extra?: { letterSpacing?: number; lineHeight?: number }): TextStyle {
  return {
    fontFamily: families[weight],
    fontSize: size,
    color,
    letterSpacing: extra?.letterSpacing ?? 0,
    lineHeight: extra?.lineHeight ? Math.round(size * extra.lineHeight) : undefined,
  };
}

export const type = {
  screenTitle: font(30, 700, colors.navy900, { letterSpacing: -0.5, lineHeight: 1.2 }),
  homeTitle: font(32, 800, colors.navy900, { letterSpacing: -0.8, lineHeight: 1.15 }),
  wordmark: font(40, 800, colors.navy900, { letterSpacing: -1 }),
  body: font(16, 400, colors.slate600, { lineHeight: 1.5 }),
  label: font(14, 600, colors.slate700),
  caption: font(13, 600, colors.slate600),
  button: font(17, 600, colors.white),
  input: font(17, 500, colors.ink),
};

export const motion = { fast: 180, medium: 320, slow: 520 };

export const urgencyMeta: Record<Urgency, { label: string; color: string; bg: string; icon: string; blurb: string }> = {
  self_care: { label: 'Self-care', color: colors.ok, bg: colors.okSoft, icon: 'leaf', blurb: 'Likely manageable at home. A doctor can confirm.' },
  routine: { label: 'See a doctor', color: colors.navy700, bg: '#E6F0FC', icon: 'stethoscope', blurb: 'A video visit is the right next step.' },
  urgent: { label: 'Urgent', color: colors.warn, bg: colors.warnSoft, icon: 'alert', blurb: 'Talk to a doctor now. We also booked an in-person visit.' },
  emergency: { label: 'Emergency', color: colors.danger, bg: colors.dangerSoft, icon: 'alert', blurb: 'Call emergency services now.' },
};
