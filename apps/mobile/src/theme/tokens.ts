/**
 * NeoSchola Design System Tokens
 * Berbasis ui.shadcn.com (Zinc Base / New York Style) dan NeoSchola Pastel Bento + Obsidian Frame.
 * Memenuhi rasio kontras WCAG 2.1 AA (minimal 4.5:1) dan tap target minimal 44pt.
 */

export const breakpoints = {
  tablet: 768,
} as const;

export const layout = {
  mobilePaddingX: 20,
  tabletPaddingX: 32,
  tabletPaddingY: 24,
  sectionGap: 24,
  bentoGap: 18,
  cardGap: 16,
  cardPadding: 20,
  heroPadding: 24,
  scrollBottomPad: 48,
  mobileDockClearance: 108,
} as const;

export const bento = {
  obsidian: "#141416",
  obsidianHover: "#27272A",
  obsidianBorder: "#2E2E32",
  obsidianActiveBorder: "#63636B",
  obsidianMuted: "#A1A1AA",
  obsidianForeground: "#FAFAFA",
  creamBadge: "#FAF3DF",
  surface: "#FFFFFF",
  warmCanvas: "#F7F7F5",
  warmTray: "#EFEFEB",
  warmTrayBorder: "#E5E5E0",
  pillSurface: "#F4F4F5",
  iceBlue: "#EAF3FE",
  iceBlueText: "#1D4ED8",
  iceBlueCta: "#D6E8FF",
  iceBlueBar: "#3B82F6",
  iceBlueActive: "#1D4ED8",
  lavender: "#EDE7FA",
  lavenderText: "#5B21B6",
  mint: "#E2F5E9",
  mintText: "#166534",
  butter: "#FCF4DC",
  butterText: "#92400E",
  pastelMutedText: "#3F3F46",
} as const;

export const shadcn = {
  background: "#FFFFFF",
  canvas: "#FFFFFF",
  foreground: "#09090B",
  card: "#FFFFFF",
  cardForeground: "#09090B",
  popover: "#FFFFFF",
  popoverForeground: "#09090B",
  primary: "#18181B",
  primaryPressed: "#27272A",
  primaryForeground: "#FAFAFA",
  secondary: "#F4F4F5",
  secondaryPressed: "#E4E4E7",
  secondaryForeground: "#18181B",
  muted: "#F4F4F5",
  mutedForeground: "#52525B",
  accent: "#F4F4F5",
  accentForeground: "#18181B",
  destructive: "#DC2626",
  destructivePressed: "#B91C1C",
  destructiveForeground: "#FAFAFA",
  border: "#E4E4E7",
  input: "#76767E",
  ring: "#18181B",
  status: {
    success: {
      bg: "#F0FDF4",
      text: "#15803D",
      border: "#BBF7D0",
    },
    warning: {
      bg: "#FFFBEB",
      text: "#92400E",
      border: "#FDE68A",
    },
    info: {
      bg: "#EFF6FF",
      text: "#1D4ED8",
      border: "#BFDBFE",
    },
    danger: {
      bg: "#FEF2F2",
      text: "#B91C1C",
      border: "#FECACA",
    },
    neutral: {
      bg: "#F4F4F5",
      text: "#3F3F46",
      border: "#E4E4E7",
    },
  },
} as const;

export const shadows = {
  none: {
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  xs: {
    shadowColor: "#09090B",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: "#09090B",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  card: {
    shadowColor: "#14141E",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  popup: {
    shadowColor: "#09090B",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
  },
} as const;

export const colors = {
  // Kanvas dan Permukaan
  canvas: shadcn.canvas,
  card: shadcn.card,
  cardSecondary: shadcn.secondary,
  border: shadcn.border,
  borderFocus: shadcn.primary,
  modalHandle: "#D4D4D8",

  // Identitas Monokrom Zinc
  primary: shadcn.primary,
  primaryPressed: shadcn.primaryPressed,
  primarySoft: shadcn.secondary,

  // Teks dan Hierarki
  textPrimary: shadcn.foreground,
  textSecondary: shadcn.mutedForeground,
  textMuted: "#52525B",
  textInverse: shadcn.primaryForeground,
  textInverseMuted: "#A1A1AA",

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
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 20,
  xxl: 24,
  full: 9999,
} as const;

/**
 * Semantic Concentric Shape Hierarchy (Outer = Inner + Padding)
 * Menjamin konsistensi rounded rectangle lintas menu, kartu, dan pop-up card.
 */
export const shapes = {
  popup: radius.xxl,          // 24pt — ModalSheet floating, bottom sheet, side drawer, floating dock
  bentoHero: radius.xxl,      // 24pt — MiniTrendChart, DarkActionCard, hero bento besar
  card: radius.xl,            // 20pt — Kartu konten standar, PastelStatCard, list item card
  menuContainer: radius.lg,   // 12pt — Segmented Tabs rail, dropdown/popover menu container
  menuItem: radius.md,        // 8pt  — Item aktif konsentris di dalam menuContainer (12 - 4)
  inset: radius.lg,           // 12pt — Sub-kartu, kotak ikon 40x40, alert/banner di dalam kartu
  input: radius.lg,           // 12pt — Field formulir, textarea, select trigger
  control: radius.full,       // 9999pt — Tombol aksi pill, chip filter, ChildSwitcher, close button
  badge: radius.sm,           // 6pt  — Tag kecil, batang sparkline, status chip kotak
  micro: radius.xs,           // 4pt  — Indikator bar tipis, progress track, dot kotak
} as const;

/**
 * Reusable Surface Presets untuk kartu, tray menu, dan pop-up card.
 */
export const surfaces = {
  contentCard: {
    backgroundColor: bento.surface,
    borderRadius: shapes.card,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
  insetBox: {
    backgroundColor: bento.pillSurface,
    borderRadius: shapes.inset,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
  menuTray: {
    backgroundColor: bento.warmTray,
    borderRadius: shapes.menuContainer,
    padding: 4,
  },
  popupCard: {
    backgroundColor: bento.surface,
    borderRadius: shapes.popup,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
} as const;

export const typography = {
  family: {
    regular: "PlusJakartaSans_400Regular",
    medium: "PlusJakartaSans_500Medium",
    semibold: "PlusJakartaSans_600SemiBold",
    bold: "PlusJakartaSans_700Bold",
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
