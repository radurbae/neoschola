import React, { useEffect, useRef, useState } from "react";
import { Tabs, usePathname, useRouter } from "expo-router";
import { LeaveStatus, Role } from "@neoschola/shared";
import { useAuth } from "../../src/store/auth";
import { useI18n } from "../../src/i18n";
import * as api from "../../src/lib/api";
import { ResponsiveShell, ShellNavItem } from "../../src/components/ui";

export default function StaffTabsLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === Role.ADMIN;
  const financeOrAcademicTitle = isAdmin ? t("nav.finance") : t("nav.academics");
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState<number>(0);
  const lastNonChatHrefRef = useRef<string>("/(staff)");

  useEffect(() => {
    if (!pathname.includes("/pesan") && !pathname.includes("/chat/")) {
      if (pathname.includes("/presensi")) {
        lastNonChatHrefRef.current = "/(staff)/presensi";
      } else if (pathname.includes("/izin")) {
        lastNonChatHrefRef.current = "/(staff)/izin";
      } else if (pathname.includes("/pengumuman")) {
        lastNonChatHrefRef.current = "/(staff)/pengumuman";
      } else if (pathname.includes("/keuangan")) {
        lastNonChatHrefRef.current = "/(staff)/keuangan";
      } else if (pathname.includes("/profil")) {
        lastNonChatHrefRef.current = "/(staff)/profil";
      } else {
        lastNonChatHrefRef.current = "/(staff)";
      }
    }
  }, [pathname]);

  const isInsideChatRoom = pathname.includes("/chat/");
  const isChatMenu = pathname.includes("/pesan");

  useEffect(() => {
    if (!user || user.role === Role.GUARDIAN) {
      setPendingLeaveCount(0);
      setUnreadMessagesCount(0);
      return;
    }
    let mounted = true;
    Promise.all([
      api
        .getLeaveRequests()
        .then((res) => {
          if (!mounted) return;
          const count = (res.items || []).filter(
            (item) => item.status === LeaveStatus.PENDING
          ).length;
          setPendingLeaveCount(count);
        })
        .catch(() => {}),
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
        .catch(() => {}),
    ]);
    return () => {
      mounted = false;
    };
  }, [user, pathname]);

  const getActiveKey = () => {
    if (pathname.includes("/pesan") || pathname.includes("/chat/")) return "pesan";
    if (pathname.includes("/presensi")) return "presensi";
    if (pathname.includes("/izin")) return "izin";
    if (pathname.includes("/pengumuman")) return "pengumuman";
    if (pathname.includes("/keuangan")) return "keuangan";
    if (pathname.includes("/profil")) return "profil";
    return "index";
  };

  const navItems: ShellNavItem[] = [
    {
      key: "index",
      label: t("staffNav.overview"),
      accessibilityLabel: t("staffNav.a11y.overview"),
      icon: "grid-outline",
      activeIcon: "grid",
      href: "/(staff)",
    },
    {
      key: "presensi",
      label: t("nav.attendance"),
      accessibilityLabel: t("staffNav.a11y.attendance"),
      icon: "calendar-outline",
      activeIcon: "calendar",
      href: "/(staff)/presensi",
    },
    {
      key: "izin",
      label: t("staffNav.leave"),
      accessibilityLabel: t("staffNav.a11y.leave"),
      icon: "document-text-outline",
      activeIcon: "document-text",
      href: "/(staff)/izin",
      badgeCount: pendingLeaveCount > 0 ? pendingLeaveCount : undefined,
    },
    {
      key: "keuangan",
      label: financeOrAcademicTitle,
      accessibilityLabel: t("nav.a11y.tab", { label: financeOrAcademicTitle }),
      icon: isAdmin ? "wallet-outline" : "school-outline",
      activeIcon: isAdmin ? "wallet" : "school",
      href: "/(staff)/keuangan",
    },
    {
      key: "profil",
      label: t("nav.profile"),
      accessibilityLabel: t("staffNav.a11y.profile"),
      icon: "person-outline",
      activeIcon: "person",
      href: "/(staff)/profil",
    },
  ];

  const secondaryNavItems: ShellNavItem[] = [
    {
      key: "pesan",
      label: t("staffNav.messagesGuardians"),
      accessibilityLabel: t("staffNav.a11y.messages"),
      icon: "chatbubbles-outline",
      activeIcon: "chatbubbles",
      href: "/(staff)/pesan",
      badgeCount: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    {
      key: "pengumuman",
      label: t("nav.announcements"),
      accessibilityLabel: t("nav.a11y.announcements"),
      icon: "megaphone-outline",
      activeIcon: "megaphone",
      href: "/(staff)/pengumuman",
    },
  ];

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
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
                : t("staffNav.a11y.floatingOpen"),
              onPress: () => {
                if (isChatMenu) {
                  router.replace(lastNonChatHrefRef.current as any);
                } else {
                  router.push("/(staff)/pesan" as any);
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
        <Tabs.Screen name="index" options={{ title: t("staffNav.overview") }} />
        <Tabs.Screen name="presensi" options={{ title: t("nav.attendance") }} />
        <Tabs.Screen name="izin" options={{ title: t("staffNav.leave") }} />
        <Tabs.Screen
          name="pengumuman"
          options={{
            href: null,
            title: t("nav.announcements"),
            tabBarItemStyle: { display: "none" },
          }}
        />
        <Tabs.Screen
          name="keuangan"
          options={{ title: financeOrAcademicTitle }}
        />
        <Tabs.Screen
          name="pesan"
          options={{
            href: null,
            title: t("staffNav.messagesGuardians"),
            tabBarItemStyle: { display: "none" },
          }}
        />
        <Tabs.Screen
          name="chat/[id]"
          options={{
            href: null,
            title: t("staffNav.chatRoom"),
            tabBarItemStyle: { display: "none" },
          }}
        />
        <Tabs.Screen name="profil" options={{ title: t("nav.profile") }} />
      </Tabs>
    </ResponsiveShell>
  );
}
