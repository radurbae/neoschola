import { Role } from "@neoschola/shared";

export type AppVariant = "all" | "guardian" | "teacher" | "admin" | "staff";

export interface AppVariantConfig {
  id: AppVariant;
  appName: string;
  allowedRoles: readonly Role[];
}

function parseAppVariant(raw?: string): AppVariant {
  const normalized = (raw || "").trim().toLowerCase();
  if (
    normalized === "guardian" ||
    normalized === "teacher" ||
    normalized === "admin" ||
    normalized === "staff"
  ) {
    return normalized;
  }
  return "all";
}

export const ACTIVE_APP_VARIANT: AppVariant = parseAppVariant(
  typeof process !== "undefined"
    ? process.env?.EXPO_PUBLIC_APP_VARIANT
    : undefined
);

export const APP_VARIANT_CONFIG: Record<AppVariant, AppVariantConfig> = {
  all: {
    id: "all",
    appName: "NeoSchola",
    allowedRoles: [Role.GUARDIAN, Role.TEACHER, Role.ADMIN],
  },
  guardian: {
    id: "guardian",
    appName: "NeoSchola Wali",
    allowedRoles: [Role.GUARDIAN],
  },
  teacher: {
    id: "teacher",
    appName: "NeoSchola Guru",
    allowedRoles: [Role.TEACHER],
  },
  admin: {
    id: "admin",
    appName: "NeoSchola Admin",
    allowedRoles: [Role.ADMIN],
  },
  staff: {
    id: "staff",
    appName: "NeoSchola Staf",
    allowedRoles: [Role.TEACHER, Role.ADMIN],
  },
};

export function getActiveVariantConfig(): AppVariantConfig {
  return APP_VARIANT_CONFIG[ACTIVE_APP_VARIANT];
}

export function isRoleAllowedInCurrentVariant(role: Role): boolean {
  return APP_VARIANT_CONFIG[ACTIVE_APP_VARIANT].allowedRoles.includes(role);
}

export function getHomeRouteForRole(role?: Role): "/(tabs)" | "/(staff)" {
  return role === Role.GUARDIAN ? "/(tabs)" : "/(staff)";
}

export function getProfileRouteForRole(
  role?: Role
): "/(tabs)/profil" | "/(staff)/profil" {
  return role === Role.GUARDIAN ? "/(tabs)/profil" : "/(staff)/profil";
}

export function getAnnouncementsRouteForRole(
  role?: Role
): "/(tabs)/pengumuman" | "/(staff)/pengumuman" {
  return role === Role.GUARDIAN ? "/(tabs)/pengumuman" : "/(staff)/pengumuman";
}
