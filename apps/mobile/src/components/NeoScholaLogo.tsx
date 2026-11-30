import React from "react";
import { StyleSheet, View } from "react-native";

export interface NeoScholaLogoProps {
  size?: number;
  variant?: "dark" | "light";
}

export function NeoScholaLogo({ size = 36, variant = "dark" }: NeoScholaLogoProps) {
  const s = size / 128;
  const bg = variant === "dark" ? "#141416" : "#FAF3DF";
  const fg = variant === "dark" ? "#FAF3DF" : "#141416";
  const dotColor = "#3B82F6";

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: 30 * s,
          backgroundColor: bg,
        },
      ]}
      accessibilityRole="image"
      accessibilityLabel="NeoSchola Logo"
    >
      {/* Pilar kiri */}
      <View
        style={[
          styles.element,
          {
            left: 30 * s,
            top: 30 * s,
            width: 16 * s,
            height: 68 * s,
            borderRadius: 8 * s,
            backgroundColor: fg,
          },
        ]}
      />
      {/* Pilar kanan */}
      <View
        style={[
          styles.element,
          {
            left: 82 * s,
            top: 48 * s,
            width: 16 * s,
            height: 50 * s,
            borderRadius: 8 * s,
            backgroundColor: fg,
          },
        ]}
      />
      {/* Garis diagonal N */}
      <View
        style={[
          styles.element,
          {
            left: 19.645 * s,
            top: 55 * s,
            width: 86.71 * s,
            height: 16 * s,
            borderRadius: 8 * s,
            backgroundColor: fg,
            transform: [{ rotate: "45deg" }],
          },
        ]}
      />
      {/* Dot penanda biru */}
      <View
        style={[
          styles.element,
          {
            left: 82 * s,
            top: 26 * s,
            width: 16 * s,
            height: 16 * s,
            borderRadius: 8 * s,
            backgroundColor: dotColor,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    overflow: "hidden",
  },
  element: {
    position: "absolute",
  },
});
