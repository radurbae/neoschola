import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../src/store/auth";
import { useI18n } from "../src/i18n";
import { getHomeRouteForRole } from "../src/config/appVariant";
import { FadeSlideView } from "../src/components/ui";
import { NeoScholaLogo } from "../src/components/NeoScholaLogo";
import { bento, colors, radius, shadcn, spacing, typography } from "../src/theme/tokens";

export default function IndexScreen() {
  const { user, isReady } = useAuth();
  const { t } = useI18n();

  if (!isReady) {
    return (
      <View style={styles.container}>
        <FadeSlideView offsetY={12} style={styles.card}>
          <NeoScholaLogo size={60} variant="dark" />
          <Text style={styles.brandTitle}>NeoSchola</Text>
          <ActivityIndicator size="small" color={bento.obsidian} />
          <Text style={styles.text}>{t("app.loading")}</Text>
        </FadeSlideView>
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return <Redirect href={getHomeRouteForRole(user.role)} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
    padding: spacing.xl,
  },
  card: {
    alignItems: "center",
    gap: spacing.md,
  },

  brandTitle: {
    fontSize: typography.size.xxl,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  text: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: colors.textSecondary,
    fontWeight: typography.weight.medium,
  },
});
