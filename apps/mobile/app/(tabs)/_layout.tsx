import React, { useEffect, useRef, useState } from "react";
import { Tabs, usePathname, useRouter } from "expo-router";
import { ResponsiveShell, type ShellNavItem } from "../../src/components/ui";
import { useAuth } from "../../src/store/auth";
import { useI18n } from "../../src/i18n";
import * as api from "../../src/lib/api";

export default function TabsLayout() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const [unreadMessagesCount, setUnreadMessagesCount] = useState<number>(0);
  const lastNonChatHrefRef = useRef<string>("/(tabs)");

  useEffect(() => {
    if (!pathname.includes("/pesan") && !pathname.includes("/chat/")) {
      if (pathname.includes("/presensi")) {
        lastNonChatHrefRef.current = "/(tabs)/presensi";
      } else if (pathname.includes("/akademik")) {
        lastNonChatHrefRef.current = "/(tabs)/akademik";
      } else if (pathname.includes("/keuangan")) {
        lastNonChatHrefRef.current = "/(tabs)/keuangan";
      } else if (pathname.includes("/pengumuman")) {
        lastNonChatHrefRef.current = "/(tabs)/pengumuman";
      } else if (pathname.includes("/profil")) {
        lastNonChatHrefRef.current = "/(tabs)/profil";
      } else {
        lastNonChatHrefRef.current = "/(tabs)";
      }
    }
  }, [pathname]);

  const isInsideChatRoom = pathname.includes("/chat/");
  const isChatMenu = pathname.includes("/pesan");

  useEffect(() => {
    if (!user) {
      setUnreadMessagesCount(0);
      return;
    }
    let mounted = true;
    api
      .getThreads()
      .then((res) => {
        if (!mounted) return;
        const total = (res.threads || []).reduce(
          (sum, t) => sum + (t.unread_count || 0),
          0
        );
        setUnreadMessagesCount(total);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [user, pathname]);

  const getActiveKey = (): string => {
    if (pathname.includes("/presensi")) return "presensi";
    if (pathname.includes("/akademik")) return "akademik";
    if (pathname.includes("/pesan") || pathname.includes("/chat/")) return "pesan";
    if (pathname.includes("/keuangan")) return "keuangan";
    if (pathname.includes("/profil")) return "profil";
    if (pathname.includes("/pengumuman")) return "pengumuman";
    return "index";
  };

  const navItems: ShellNavItem[] = [
    {
      key: "index",
      label: t("nav.home"),
      accessibilityLabel: t("nav.a11y.tab", { label: t("nav.home") }),
      icon: "home-outline",
      activeIcon: "home",
      href: "/(tabs)",
    },
    {
      key: "presensi",
      label: t("nav.attendance"),
      accessibilityLabel: t("nav.a11y.tab", { label: t("nav.attendance") }),
      icon: "calendar-outline",
      activeIcon: "calendar",
      href: "/(tabs)/presensi",
    },
    {
      key: "akademik",
      label: t("nav.academics"),
      accessibilityLabel: t("nav.a11y.tab", { label: t("nav.academics") }),
      icon: "book-outline",
      activeIcon: "book",
      href: "/(tabs)/akademik",
    },
    {
      key: "keuangan",
      label: t("nav.finance"),
      accessibilityLabel: t("nav.a11y.tab", { label: t("nav.finance") }),
      icon: "wallet-outline",
      activeIcon: "wallet",
      href: "/(tabs)/keuangan",
    },
    {
      key: "profil",
      label: t("nav.profile"),
      accessibilityLabel: t("nav.a11y.tab", { label: t("nav.profile") }),
      icon: "person-outline",
      activeIcon: "person",
      href: "/(tabs)/profil",
    },
  ];

  const secondaryNavItems: ShellNavItem[] = [
    {
      key: "pesan",
      label: t("nav.messages"),
      accessibilityLabel: t("nav.a11y.messagesGuardian"),
      icon: "chatbubbles-outline",
      activeIcon: "chatbubbles",
      href: "/(tabs)/pesan",
      badgeCount: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    {
      key: "pengumuman",
      label: t("nav.announcements"),
      accessibilityLabel: t("nav.a11y.announcements"),
      icon: "megaphone-outline",
      activeIcon: "megaphone",
      href: "/(tabs)/pengumuman",
    },
  ];

  const handleLogout = async () => {
    try {
      await logout();
      router.replace("/login");
    } catch {
      router.replace("/login");
    }
  };

  return (
    <ResponsiveShell
      navItems={navItems}
      secondaryNavItems={secondaryNavItems}
      activeKey={getActiveKey()}
      hideNav={isInsideChatRoom}
      floatingAction={
        isInsideChatRoom
          ? undefined
          : {
              icon: "chatbubbles-outline",
              activeIcon: "close",
              isActive: isChatMenu,
              badgeCount:
                !isChatMenu && unreadMessagesCount > 0
                  ? unreadMessagesCount
                  : undefined,
              accessibilityLabel: isChatMenu
                ? t("nav.a11y.floatingCloseMessages")
                : t("nav.a11y.floatingOpenMessages"),
              onPress: () => {
                if (isChatMenu) {
                  router.replace(lastNonChatHrefRef.current as any);
                } else {
                  router.push("/(tabs)/pesan" as any);
                }
              },
            }
      }
      onSelect={(href) => router.push(href as any)}
      onLogout={handleLogout}
    >
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: { display: "none" },
          animation: "fade",
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="presensi" />
        <Tabs.Screen name="akademik" />
        <Tabs.Screen
          name="pesan"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="chat/[id]"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen name="keuangan" />
        <Tabs.Screen
          name="pengumuman"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen name="profil" />
      </Tabs>
    </ResponsiveShell>
  );
}
