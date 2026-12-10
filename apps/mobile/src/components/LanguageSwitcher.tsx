import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LANGUAGE_OPTIONS, useI18n } from "../i18n";
import type { Language } from "../i18n/types";
import { SpringPressable } from "./ui";
import {
  bento,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
} from "../theme/tokens";

/**
 * Daftar pilihan bahasa bergaya radio. Dipakai di dalam sheet pengaturan
 * profil; setiap baris bisa diaktifkan lewat sentuhan maupun keyboard.
 */
export function LanguageOptions({ onSelected }: { onSelected?: (language: Language) => void }) {
  const { language, setLanguage, t } = useI18n();

  return (
    <View
      style={styles.list}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("language.sheetTitle")}
    >
      {LANGUAGE_OPTIONS.map((option) => {
        const isActive = language === option.language;
        const label = t(option.labelKey);
        return (
          <SpringPressable
            key={option.language}
            onPress={() => {
              setLanguage(option.language);
              onSelected?.(option.language);
            }}
            style={[styles.row, isActive && styles.rowActive]}
            accessibilityRole="radio"
            accessibilityState={{ checked: isActive, selected: isActive }}
            accessibilityLabel={t("language.a11y.option", { language: label })}
          >
            <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
              <Ionicons
                name="language-outline"
                size={18}
                color={isActive ? bento.obsidianForeground : shadcn.foreground}
              />
            </View>

            <View style={styles.textCol}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.hint}>{t(option.hintKey)}</Text>
            </View>

            {isActive ? (
              <View style={styles.activePill}>
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={bento.obsidianForeground}
                />
                <Text style={styles.activePillText}>{t("language.active")}</Text>
              </View>
            ) : (
              <Text style={styles.chooseText}>{t("language.choose")}</Text>
            )}
          </SpringPressable>
        );
      })}
    </View>
  );
}

/**
 * Tombol ringkas "ID / EN" untuk halaman masuk, supaya pembaca berbahasa
 * Inggris bisa mengganti bahasa sebelum punya akun.
 */
export function LanguagePill() {
  const { language, setLanguage, t } = useI18n();

  return (
    <View
      style={styles.pill}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("language.sheetTitle")}
    >
      {LANGUAGE_OPTIONS.map((option) => {
        const isActive = language === option.language;
        const label = t(option.labelKey);
        return (
          <SpringPressable
            key={option.language}
            onPress={() => setLanguage(option.language)}
            style={[styles.pillItem, isActive && styles.pillItemActive]}
            accessibilityRole="radio"
            accessibilityState={{ checked: isActive, selected: isActive }}
            accessibilityLabel={t("language.a11y.option", { language: label })}
          >
            <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
              {option.language.toUpperCase()}
            </Text>
          </SpringPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: touchTarget.minHeight + 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
  },
  rowActive: {
    borderColor: shadcn.foreground,
    backgroundColor: bento.warmTray,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: bento.pillSurface,
  },
  iconBoxActive: {
    backgroundColor: bento.obsidian,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  label: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  hint: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
  },
  activePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  activePillText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: bento.obsidianForeground,
  },
  chooseText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
    backgroundColor: bento.obsidian,
    gap: 2,
  },
  pillItem: {
    minWidth: 40,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  pillItemActive: {
    backgroundColor: bento.obsidianForeground,
  },
  pillText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: bento.obsidianMuted,
  },
  pillTextActive: {
    color: bento.obsidian,
  },
});
