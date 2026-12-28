import type { Breakpoint } from './types';

/**
 * Responsive breakpoint helpers tuned for:
 * - 320px (small mobile)
 * - 365px (standard compact mobile)
 * - 420px (large mobile)
 * - 768px (tablet)
 * - 1024px+ (desktop)
 */
export function getBreakpoint(width: number): Breakpoint {
  const isTinyMobile = width <= 340;
  const isCompactMobile = width <= 380;
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1024;
  const isDesktop = width >= 1024;

  const horizontalPadding = isTinyMobile
    ? 10
    : isCompactMobile
    ? 12
    : isMobile
    ? 14
    : isTablet
    ? 20
    : 28;
  const kpiColumns = isMobile ? 2 : isTablet ? 2 : 4;
  const cardPadding = isTinyMobile ? 12 : isMobile ? 14 : 18;
  const titleSize = isTinyMobile
    ? 18
    : isCompactMobile
    ? 20
    : isMobile
    ? 22
    : isTablet
    ? 24
    : 26;

  return {
    width,
    isTinyMobile,
    isCompactMobile,
    isMobile,
    isTablet,
    isDesktop,
    horizontalPadding,
    kpiColumns,
    cardPadding,
    titleSize,
  };
}

export const COLORS = {
  bg: '#F4F6FA',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#475569',
  textLight: '#64748B',
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  primarySoft: '#EFF6FF',
  safe: '#059669',
  safeSoft: '#ECFDF5',
  safeBorder: '#A7F3D0',
  warn: '#D97706',
  warnSoft: '#FFFBEB',
  warnBorder: '#FDE68A',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  approved: '#0F766E',
  approvedSoft: '#F0FDFA',
  sidebar: '#0F172A',
  sidebarText: '#CBD5E1',
} as const;
