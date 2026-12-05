import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { formatTanggalId, Role } from "@neoschola/shared";
import type { Notification, NotificationType } from "@neoschola/shared";
import {
  Screen,
  TopUtilityBar,
  DarkIconRow,
  Separator,
  StateView,
  Button,
  Badge,
  Sheet,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
} from "../src/components/ui";
import { useAuth } from "../src/store/auth";
import {
  getHomeRouteForRole,
  getProfileRouteForRole,
} from "../src/config/appVariant";
import * as api from "../src/lib/api";
import { enablePush, disablePush, supportsPush } from "../src/lib/push";
import {
  bento,
  shadcn,
  breakpoints,
  layout,
  spacing,
  radius,
  touchTarget,
  typography,
} from "../src/theme/tokens";

export default function NotificationsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const { user, refreshUnreadNotifications } = useAuth();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState<boolean>(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [selectedNotification, setSelectedNotification] =
    useState<Notification | null>(null);
  const [sheetVisible, setSheetVisible] = useState<boolean>(false);

  const fetchNotifications = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const res = await api.getNotifications();
        setNotifications(res.notifications || []);
        setUnreadCount(res.unread_count || 0);
        await refreshUnreadNotifications();
      } catch (err: any) {
        setErrorMessage(
          err?.message || "Gagal memuat notifikasi. Periksa koneksi internet Anda."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshUnreadNotifications]
  );

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(getHomeRouteForRole(user?.role) as any);
    }
  };

  const handleOpenNotification = async (notification: Notification) => {
    const alreadyRead = notification.is_read;
    const openedItem = alreadyRead
      ? notification
      : { ...notification, is_read: true };

    setSelectedNotification(openedItem);
    setSheetVisible(true);

    if (alreadyRead) return;

    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notification.id ? { ...item, is_read: true } : item
      )
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await api.markNotificationRead(notification.id);
      await refreshUnreadNotifications();
    } catch {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, is_read: false } : item
        )
      );
      setSelectedNotification((prev) =>
        prev && prev.id === notification.id ? { ...prev, is_read: false } : prev
      );
      setUnreadCount((prev) => prev + 1);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);

    setNotifications((prev) =>
      prev.map((item) => ({ ...item, is_read: true }))
    );
    setUnreadCount(0);

    try {
      await api.markAllNotificationsRead();
      await refreshUnreadNotifications();
    } catch {
      fetchNotifications();
    } finally {
      setMarkingAll(false);
    }
  };

  const getNotificationIcon = (
    type: NotificationType
  ): keyof typeof Ionicons.glyphMap => {
    switch (type) {
      case "PRESENSI":
        return "calendar-outline";
      case "IZIN":
        return "medkit-outline";
      case "PENGUMUMAN":
        return "megaphone-outline";
      case "PESAN":
        return "chatbubbles-outline";
      case "TAGIHAN":
        return "wallet-outline";
      case "AKADEMIK":
        return "book-outline";
      default:
        return "notifications-outline";
    }
  };

  const getNotificationTypeMeta = (type: NotificationType) => {
    switch (type) {
      case "PRESENSI":
        return { label: "Presensi", variant: "secondary" as const };
      case "IZIN":
        return { label: "Izin", variant: "warning" as const };
      case "PENGUMUMAN":
        return { label: "Pengumuman", variant: "info" as const };
      case "PESAN":
        return { label: "Pesan", variant: "default" as const };
      case "TAGIHAN":
        return { label: "Tagihan", variant: "outline" as const };
      case "AKADEMIK":
        return { label: "Akademik", variant: "secondary" as const };
      default:
        return { label: type, variant: "neutral" as const };
    }
  };

  const formatNotificationFullTime = (dateStr: string) => {
    const normalized =
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(dateStr.trim())
        ? `${dateStr.trim().replace(" ", "T")}Z`
        : dateStr;
    const formattedDate = formatTanggalId(normalized, { includeDay: true });
    const date = new Date(normalized);
    if (isNaN(date.getTime())) return formattedDate;

    const wibTime = date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    });
    return `${formattedDate}, ${wibTime} WIB`;
  };

  const getNotificationAction = (notification: Notification) => {
    const isAdmin = user?.role === Role.ADMIN;
    const isTeacher = user?.role === Role.TEACHER;
    const isStaff = isAdmin || isTeacher;

    switch (notification.type) {
      case "PESAN":
        return {
          label: "Buka Pesan",
          route: notification.reference_id
            ? isStaff
              ? `/(staff)/chat/${notification.reference_id}`
              : `/(tabs)/chat/${notification.reference_id}`
            : isStaff
              ? "/(staff)/pesan"
              : "/(tabs)/pesan",
        };
      case "PENGUMUMAN":
        return {
          label: "Lihat Pengumuman",
          route: isStaff ? "/(staff)/pengumuman" : "/(tabs)/pengumuman",
        };
      case "PRESENSI":
        return {
          label: "Buka Presensi",
          route: isStaff ? "/(staff)/presensi" : "/(tabs)/presensi",
        };
      case "IZIN":
        return {
          label: "Buka Layanan Izin",
          route: isStaff ? "/(staff)/izin" : "/(tabs)/presensi",
        };
      case "TAGIHAN":
        if (isTeacher) return null;
        return {
          label: "Lihat Tagihan",
          route: isAdmin ? "/(staff)/keuangan" : "/(tabs)/keuangan",
        };
      case "AKADEMIK":
        if (isAdmin) return null;
        return {
          label: "Buka Akademik",
          route: isTeacher ? "/(staff)/keuangan" : "/(tabs)/akademik",
        };
      default:
        return null;
    }
  };

  const handleActionNavigation = (route: string) => {
    setSheetVisible(false);
    router.push(route as any);
  };

  const selectedAction = selectedNotification
    ? getNotificationAction(selectedNotification)
    : null;
  const selectedTypeMeta = selectedNotification
    ? getNotificationTypeMeta(selectedNotification.type)
    : null;

  return (
    <Screen scroll={false} headerShown={false} style={styles.screen}>
      <ScrollView
        style={styles.listContainer}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingHorizontal: isTablet
              ? layout.tabletPaddingX
              : layout.mobilePaddingX,
            paddingTop: isTablet ? 8 : 4,
            paddingBottom: layout.scrollBottomPad,
          },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchNotifications(true)}
            tintColor={shadcn.primary}
          />
        }
      >
        {/* Top Utility Bar dengan Tombol Kembali 44x44 menyatu di aliran scroll */}
        <TopUtilityBar
          noHorizontalPadding
          title="Notifikasi"
          subtitle={
            unreadCount > 0
              ? `${unreadCount} kabar belum dibaca`
              : "Semua kabar sudah dibaca"
          }
          leftAction={
            <SpringPressable
              style={styles.backButton}
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel="Kembali ke layar sebelumnya"
            >
              <Ionicons name="arrow-back" size={22} color={shadcn.foreground} />
            </SpringPressable>
          }
        />

        {Platform.OS === "web" && !supportsPush() && (
          <Text>Notifikasi push belum tersedia di browser ini. Di iPhone, tambahkan NeoSchola ke Layar Utama dan buka dari sana.</Text>
        )}
        {supportsPush() && (
          <View style={styles.actionToolbar}>
            <Button title="Aktifkan notifikasi perangkat" size="sm" onPress={async () => {
              try { await enablePush(); setPushMessage("Notifikasi perangkat aktif."); }
              catch (error: any) { setPushMessage(error?.message || "Gagal mengaktifkan notifikasi."); }
            }} />
            <Button title="Nonaktifkan notifikasi perangkat" variant="ghost" size="sm" onPress={async () => {
              try { await disablePush(); setPushMessage("Notifikasi perangkat nonaktif."); }
              catch (error: any) { setPushMessage(error?.message || "Gagal menonaktifkan notifikasi."); }
            }} />
            {pushMessage && <Text accessibilityRole="alert">{pushMessage}</Text>}
          </View>
        )}

        {/* Baris Tombol Tandai Semua jika ada notifikasi belum dibaca */}
        {unreadCount > 0 && (
          <FadeSlideView offsetY={6} style={styles.actionToolbar}>
            <Button
              title="Tandai Semua Sudah Dibaca"
              onPress={handleMarkAllRead}
              variant="ghost"
              size="sm"
              loading={markingAll}
              accessibilityLabel="Tandai semua notifikasi sudah dibaca"
            />
          </FadeSlideView>
        )}

        {/* Main Content Body */}
        {loading ? (
          <StateView
            type="loading"
            message="Memuat daftar notifikasi sekolah..."
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Notifikasi"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchNotifications()}
          />
        ) : notifications.length === 0 ? (
          <StateView
            type="empty"
            title="Belum Ada Notifikasi"
            message="Semua kabar penting, presensi harian, dan pengumuman sekolah akan muncul di sini."
            actionLabel="Muat Ulang"
            onAction={() => fetchNotifications()}
          />
        ) : (
          <StaggerItem index={0}>
            <View style={styles.notificationsCard}>
              {notifications.map((item, index) => {
                const formattedTime = formatTanggalId(item.created_at, {
                  includeDay: true,
                  shortMonth: true,
                });

                return (
                  <React.Fragment key={item.id}>
                    {index > 0 && <Separator />}
                    <DarkIconRow
                      icon={getNotificationIcon(item.type)}
                      title={item.title}
                      subtitle={`${item.body} • ${formattedTime}`}
                      rightPrimary={getNotificationTypeMeta(item.type).label}
                      rightSecondary={item.is_read ? "Dibaca" : "Baru"}
                      rightSecondaryTone={item.is_read ? "neutral" : "info"}
                      onPress={() => handleOpenNotification(item)}
                      accessibilityLabel={`${item.title}. ${item.body}. ${
                        item.is_read ? "Sudah dibaca." : "Belum dibaca."
                      }`}
                    />
                  </React.Fragment>
                );
              })}
            </View>
          </StaggerItem>
        )}
      </ScrollView>

      {/* Sheet Rincian Notifikasi */}
      <Sheet
        visible={sheetVisible && Boolean(selectedNotification)}
        onClose={() => setSheetVisible(false)}
        title="Rincian Notifikasi"
      >
        {selectedNotification && selectedTypeMeta && (
          <View style={styles.sheetBody}>
            {/* Meta bar atas: Badge Kategori + Badge Status Dibaca */}
            <View style={styles.sheetMetaBar}>
              <Badge
                label={selectedTypeMeta.label}
                variant={selectedTypeMeta.variant}
              />
              <Badge
                label={selectedNotification.is_read ? "Sudah Dibaca" : "Baru"}
                variant={selectedNotification.is_read ? "success" : "outline"}
              />
            </View>

            {/* Judul Lengkap */}
            <Text style={styles.sheetTitle}>{selectedNotification.title}</Text>

            <Separator style={styles.sheetSeparator} />

            {/* Info Waktu Lengkap */}
            <View style={styles.sheetInfoRow}>
              <Ionicons
                name="time-outline"
                size={16}
                color={shadcn.mutedForeground}
              />
              <Text style={styles.sheetInfoText}>
                {formatNotificationFullTime(selectedNotification.created_at)}
              </Text>
            </View>

            <Separator style={styles.sheetSeparator} />

            {/* Isi Lengkap Notifikasi */}
            <View style={styles.sheetContentBox}>
              <Text style={styles.sheetContentText}>
                {selectedNotification.body}
              </Text>
            </View>

            <Separator style={styles.sheetSeparator} />

            {/* Tombol Aksi Kontekstual & Tutup */}
            <View style={styles.sheetActionContainer}>
              {Boolean(selectedAction) && (
                <Button
                  title={selectedAction!.label}
                  variant="default"
                  onPress={() => handleActionNavigation(selectedAction!.route)}
                  accessibilityLabel={selectedAction!.label}
                />
              )}
              <Button
                title="Tutup"
                variant="outline"
                onPress={() => setSheetVisible(false)}
                style={styles.closeSheetButton}
                accessibilityLabel="Tutup rincian notifikasi"
              />
            </View>
          </View>
        )}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: bento.surface,
  },
  backButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  actionToolbar: {
    paddingVertical: spacing.xs,
    alignItems: "flex-end",
  },
  listContainer: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    gap: layout.sectionGap,
  },
  notificationsCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: 20,
    paddingVertical: spacing.sm,
    overflow: "hidden",
  },
  sheetBody: {
    paddingBottom: spacing.xxl,
  },
  sheetMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  sheetTitle: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    lineHeight: typography.lineHeight.xl,
    letterSpacing: typography.tracking.tight,
  },
  sheetSeparator: {
    marginVertical: spacing.md,
  },
  sheetInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sheetInfoText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  sheetContentBox: {
    paddingVertical: spacing.xs,
  },
  sheetContentText: {
    fontSize: typography.size.base,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
    lineHeight: typography.lineHeight.base + 2,
  },
  sheetActionContainer: {
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  closeSheetButton: {
    minHeight: touchTarget.minHeight,
  },
});
