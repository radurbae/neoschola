/**
 * NeoSchola Design System Tokens
 * NeoSchola Classroom Paper + Playful Sticker UI (Classroom Teal + Warm Tangerine + Deep Navy).
 * Memenuhi rasio kontras WCAG 2.1 AA (minimal 4.5:1 teks, 3:1 kontrol) dan tap target minimal 44pt.
 */

import { Platform } from "react-native";

export const breakpoints = {
  tablet: 768,
} as const;

export const layout = {
  mobilePaddingX: 20,
  tabletPaddingX: 32,
  tabletPaddingY: 24,
  sectionGap: 24,
  bentoGap: 18,
  cardPadding: 20,
  heroPadding: 24,
  scrollBottomPad: 48,
  mobileDockClearance: 108,
} as const;

export const palette = {
  // Primary Classroom Teal
  teal: "#0B7864",
  tealDisplay: "#0F8B74",
  tealDeep: "#096857",
  tealWash: "#D8F5EE",
  tealBorder: "#6EC8B5",
  tealBar: "#2B9A84",

  // Companion Warm Tangerine
  tangerineInk: "#B94812",
  tangerineBright: "#D95D24",
  tangerineWash: "#FFF0E8",
  tangerineBorder: "#F4B696",

  // Deep Navy (Surface Level 3 & Info)
  navy: "#12263A",
  navyHover: "#1D3752",
  navyBorder: "#264566",
  navyMuted: "#B9D2E3",
  navyWash: "#EBF2FA",
  navyWashBorder: "#9FB8D6",

  // Neutrals
  surface: "#FFFFFF",
  tray: "#F6F9F8",
  trayBorder: "#D6DFDC",
  pillSurface: "#F3F6F5",
  lavenderBorder: "#B9D4CE",
  foreground: "#2B2E34",
  mutedForeground: "#6F6F6F",
  pastelMutedText: "#4B4B4B",
  border: "#D6DFDC",
  input: "#858E8B",

  // Semantic Danger
  destructive: "#C82828",
  destructivePressed: "#A31D1D",
  dangerWash: "#FEECEC",
  dangerBorder: "#F6B0B0",
} as const;

export const bento = {
  obsidian: palette.navy,
  obsidianHover: palette.navyHover,
  obsidianBorder: palette.navyBorder,
  obsidianActiveBorder: palette.tealDisplay,
  obsidianMuted: palette.navyMuted,
  obsidianForeground: palette.surface,
  creamBadge: palette.teal,
  surface: palette.surface,
  warmCanvas: palette.surface,
  warmTray: palette.tray,
  warmTrayBorder: palette.trayBorder,
  pillSurface: palette.pillSurface,
  iceBlue: palette.navyWash,
  iceBlueText: palette.navy,
  iceBlueCta: palette.tealWash,
  iceBlueBar: palette.tealBar,
  iceBlueActive: palette.teal,
  iceBlueBorder: palette.navyWashBorder,
  lavender: palette.pillSurface,
  lavenderText: palette.tealDeep,
  lavenderBorder: palette.lavenderBorder,
  mint: palette.tealWash,
  mintText: palette.tealDeep,
  mintBorder: palette.tealBorder,
  butter: palette.tangerineWash,
  butterText: palette.tangerineInk,
  butterBorder: palette.tangerineBorder,
  pastelMutedText: palette.pastelMutedText,
} as const;

export const shadcn = {
  background: palette.surface,
  canvas: palette.surface,
  foreground: palette.foreground,
  card: palette.surface,
  cardForeground: palette.foreground,
  popover: palette.surface,
  popoverForeground: palette.foreground,
  primary: palette.teal,
  primaryPressed: palette.tealDeep,
  primaryForeground: palette.surface,
  secondary: palette.pillSurface,
  secondaryPressed: "#E5ECE9",
  secondaryForeground: palette.foreground,
  muted: palette.pillSurface,
  mutedForeground: palette.mutedForeground,
  accent: palette.tealWash,
  accentForeground: palette.tealDeep,
  destructive: palette.destructive,
  destructivePressed: palette.destructivePressed,
  destructiveForeground: palette.surface,
  border: palette.border,
  input: palette.input,
  ring: palette.teal,
  status: {
    success: {
      bg: palette.tealWash,
      text: palette.tealDeep,
      border: palette.tealBorder,
    },
    warning: {
      bg: palette.tangerineWash,
      text: palette.tangerineInk,
      border: palette.tangerineBorder,
    },
    info: {
      bg: palette.navyWash,
      text: palette.navy,
      border: palette.navyWashBorder,
    },
    danger: {
      bg: palette.dangerWash,
      text: palette.destructivePressed,
      border: palette.dangerBorder,
    },
    neutral: {
      bg: palette.pillSurface,
      text: "#3C4442",
      border: "#CFDAD6",
    },
  },
} as const;

const flatShadow = {
  shadowColor: "transparent",
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
} as const;

export const shadows = {
  none: flatShadow,
  xs: flatShadow,
  sm: flatShadow,
  card: flatShadow,
} as const;

export const colors = {
  // Kanvas dan Permukaan
  canvas: shadcn.canvas,
  card: shadcn.card,
  cardSecondary: shadcn.secondary,
  border: shadcn.border,
  borderFocus: shadcn.ring,
  modalHandle: palette.border,

  // Identitas Classroom Teal
  primary: shadcn.primary,
  primaryPressed: shadcn.primaryPressed,
  primarySoft: shadcn.accent,

  // Teks dan Hierarki
  textPrimary: shadcn.foreground,
  textSecondary: shadcn.mutedForeground,
  textMuted: shadcn.mutedForeground,
  textInverse: shadcn.primaryForeground,
  textInverseMuted: palette.navyMuted,

  // Status Badges dan Semantic Chips (Teks ke background >= 4.5:1)
  badge: {
    success: shadcn.status.success,
    warning: shadcn.status.warning,
    info: shadcn.status.info,
    danger: shadcn.status.danger,
    neutral: shadcn.status.neutral,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  max: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 12,
  xl: 16,
  xxl: 20,
  full: 9999,
} as const;

export const typography = {
  family: {
    regular: Platform.select({
      web: "'Nunito Sans', 'PlusJakartaSans_400Regular', -apple-system, BlinkMacSystemFont, sans-serif",
      default: "PlusJakartaSans_400Regular",
    }),
    medium: Platform.select({
      web: "'Nunito Sans', 'PlusJakartaSans_500Medium', -apple-system, BlinkMacSystemFont, sans-serif",
      default: "PlusJakartaSans_500Medium",
    }),
    semibold: Platform.select({
      web: "'Nunito Sans', 'PlusJakartaSans_600SemiBold', -apple-system, BlinkMacSystemFont, sans-serif",
      default: "PlusJakartaSans_600SemiBold",
    }),
    bold: Platform.select({
      web: "'Nunito Sans', 'PlusJakartaSans_700Bold', -apple-system, BlinkMacSystemFont, sans-serif",
      default: "PlusJakartaSans_700Bold",
    }),
    display: Platform.select({
      web: "'Nunito', 'PlusJakartaSans_700Bold', -apple-system, BlinkMacSystemFont, sans-serif",
      default: "PlusJakartaSans_700Bold",
    }),
  },
  size: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
    xxxl: 30,
  },
  lineHeight: {
    xs: 18,
    sm: 21,
    base: 24,
    lg: 27,
    xl: 29,
    xxl: 33,
    xxxl: 40,
  },
  weight: {
    regular: "400" as const,
    medium: "500" as const,
    semibold: "600" as const,
    bold: "700" as const,
    heavy: "800" as const,
  },
  tracking: {
    tight: -0.4,
    snug: -0.2,
    normal: 0,
  },
} as const;

export const touchTarget = {
  minHeight: 44,
  minWidth: 44,
} as const;
