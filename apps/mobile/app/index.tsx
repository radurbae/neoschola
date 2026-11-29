import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../src/store/auth";
import { getHomeRouteForRole } from "../src/config/appVariant";
import { FadeSlideView } from "../src/components/ui";
import { bento, colors, radius, shadcn, spacing, typography } from "../src/theme/tokens";

export default function IndexScreen() {
  const { user, isReady } = useAuth();

  if (!isReady) {
    return (
      <View style={styles.container}>
        <FadeSlideView offsetY={12} style={styles.card}>
          <View style={styles.monogramBox}>
            <Text style={styles.monogramText}>NS</Text>
          </View>
          <Text style={styles.brandTitle}>NeoSchola</Text>
          <ActivityIndicator size="small" color={bento.obsidian} />
          <Text style={styles.text}>Memuat ruang sekolah...</Text>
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
  monogramBox: {
    width: 60,
    height: 60,
    borderRadius: radius.xxl,
    backgroundColor: bento.creamBadge,
    alignItems: "center",
    justifyContent: "center",
  },
  monogramText: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
    letterSpacing: typography.tracking.snug,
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
