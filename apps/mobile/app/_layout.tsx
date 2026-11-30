import React, { useEffect } from "react";
import { Platform } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { Role } from "@neoschola/shared";
import { AuthProvider, useAuth } from "../src/store/auth";
import { getHomeRouteForRole } from "../src/config/appVariant";
import { colors } from "../src/theme/tokens";

function RootNavigator() {
  const { user, isReady } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    const firstSegment = segments[0];

    if (!user && firstSegment && firstSegment !== "login") {
      router.replace("/login");
      return;
    }

    if (user && firstSegment === "login") {
      router.replace(getHomeRouteForRole(user.role));
      return;
    }

    if (user && user.role === Role.GUARDIAN && firstSegment === "(staff)") {
      router.replace("/(tabs)");
      return;
    }

    if (user && user.role !== Role.GUARDIAN && firstSegment === "(tabs)") {
      router.replace("/(staff)");
    }
  }, [isReady, user, segments, router]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.canvas,
        },
        animation: "fade",
        animationDuration: 220,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(staff)" />
      <Stack.Screen
        name="notifications"
        options={{ animation: "slide_from_right" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  // Muat font Plus Jakarta Sans tanpa menahan layar (fallback sistem jika belum siap)
  useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.lang = "id";
      const fontLinkId = "neoschola-web-fonts";
      if (!document.getElementById(fontLinkId)) {
        const fontLink = document.createElement("link");
        fontLink.id = fontLinkId;
        fontLink.rel = "stylesheet";
        fontLink.href =
          "https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&family=Nunito+Sans:wght@500;600;700;800&display=swap";
        document.head.appendChild(fontLink);
      }
      const styleId = "neoschola-web-polish";
      const existing = document.getElementById(styleId) as HTMLStyleElement | null;
      const style = existing ?? document.createElement("style");
      style.id = styleId;
      style.textContent = `
          html, body {
            font-family: 'Nunito Sans', 'PlusJakartaSans_400Regular', -apple-system, BlinkMacSystemFont, sans-serif;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            scroll-behavior: smooth;
          }
          div {
            scroll-behavior: smooth;
            -webkit-overflow-scrolling: touch;
          }
          ::-webkit-scrollbar {
            width: 6px;
            height: 6px;
          }
          ::-webkit-scrollbar-track {
            background: transparent;
          }
          ::-webkit-scrollbar-thumb {
            background-color: ${colors.modalHandle};
            border-radius: 9999px;
          }
          [role="button"], [role="tab"], button, a[href] {
            cursor: pointer;
            transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease, opacity 180ms ease, filter 180ms ease;
          }
          [aria-disabled="true"], button:disabled {
            cursor: not-allowed;
          }
          .ns-skip-link {
            position: fixed;
            left: -9999px;
            top: 12px;
            z-index: 9999;
            padding: 10px 16px;
            border-radius: 12px;
            background-color: #12263A;
            color: #FFFFFF;
            font-size: 14px;
            font-weight: 700;
            text-decoration: none;
          }
          .ns-skip-link:focus, .ns-skip-link:focus-visible {
            left: 12px;
            top: 12px;
            outline: 2px solid #0B7864;
            outline-offset: 2px;
          }
          @media (hover: hover) {
            [data-ns-nav-item="true"]:not([aria-disabled="true"]):not(:disabled):hover {
              background-color: rgba(11, 120, 100, 0.08);
            }
            [role="button"]:not([aria-disabled="true"]):not(:disabled):not([data-ns-nav-item="true"]):hover,
            [role="tab"]:not([aria-disabled="true"]):not(:disabled):hover,
            button:not([aria-disabled="true"]):not(:disabled):hover {
              filter: brightness(0.97);
            }
          }
          [role="button"]:focus-visible, [role="tab"]:focus-visible, button:focus-visible, a[href]:focus-visible {
            outline: 2px solid #0B7864;
            outline-offset: 2px;
          }
          input:focus:not(:focus-visible), textarea:focus:not(:focus-visible) {
            outline: none;
          }
          input:focus-visible, textarea:focus-visible {
            outline: 2px solid #0B7864;
            outline-offset: 1px;
          }
          @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after {
              transition-duration: 0.01ms !important;
              animation-duration: 0.01ms !important;
            }
          }
        `;
      if (!existing) {
        document.head.appendChild(style);
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
