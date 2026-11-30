import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { Announcement, AnnouncementCategory } from "@neoschola/shared";
import {
  Screen,
  Badge,
  Chip,
  Button,
  Sheet,
  Alert,
  Separator,
  StateView,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  headingAria,
} from "../../components/ui";
import type { BadgeVariant } from "../../components/ui";
import { useAuth } from "../../store/auth";
import { getHomeRouteForRole } from "../../config/appVariant";
import * as api from "../../lib/api";
import {
  bento,
  breakpoints,
  layout,
  shadcn,
  spacing,
  radius,
  typography,
  touchTarget,
} from "../../theme/tokens";

type CategoryFilter = "SEMUA" | AnnouncementCategory;

const CATEGORIES: { key: CategoryFilter; label: string }[] = [
  { key: "SEMUA", label: "Semua" },
  { key: "DARURAT", label: "Darurat" },
  { key: "SEKOLAH", label: "Sekolah" },
  { key: "KELAS", label: "Kelas" },
  { key: "KEGIATAN", label: "Kegiatan" },
];

const HARI_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
const BULAN_PENDEK_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const BULAN_LENGKAP_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function normalizeTimestamp(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return `${trimmed.replace(" ", "T")}Z`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00+07:00`;
  }
  return trimmed;
}

function formatWibDateTime(
  dateStr: string,
  opts?: { includeDay?: boolean; shortMonth?: boolean; includeTime?: boolean }
): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;

  const wib = new Date(parsed.getTime() + 7 * 3600000);
  const d = wib.getUTCDate();
  const m = opts?.shortMonth
    ? BULAN_PENDEK_ID[wib.getUTCMonth()]
    : BULAN_LENGKAP_ID[wib.getUTCMonth()];
  const y = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");

  const datePart = opts?.includeDay
    ? `${HARI_ID[wib.getUTCDay()]}, ${d} ${m} ${y}`
    : `${d} ${m} ${y}`;
  return opts?.includeTime ? `${datePart}, ${hh}:${mm} WIB` : datePart;
}

export function AnnouncementsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(getHomeRouteForRole(user?.role) as any);
    }
  };

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("SEMUA");
  const [unreadOnly, setUnreadOnly] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Detail Sheet state
  const [activeAnnouncement, setActiveAnnouncement] =
    useState<Announcement | null>(null);
  const [acknowledging, setAcknowledging] = useState<boolean>(false);
  const [ackError, setAckError] = useState<boolean>(false);

  const fetchAnnouncements = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      const res = await api.getAnnouncements();
      setAnnouncements(res.announcements || []);
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Gagal memuat pengumuman. Periksa koneksi internet Anda."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const unreadCount = useMemo(
    () => announcements.filter((item) => !item.is_read).length,
    [announcements]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      SEMUA: announcements.length,
      DARURAT: 0,
      SEKOLAH: 0,
      KELAS: 0,
      KEGIATAN: 0,
    };
    for (const item of announcements) {
      if (counts[item.category] !== undefined) {
        counts[item.category]++;
      }
    }
    return counts;
  }, [announcements]);

  const filteredAnnouncements = useMemo(() => {
    return announcements
      .filter((item) => {
        if (unreadOnly && item.is_read) return false;
        if (selectedCategory !== "SEMUA" && item.category !== selectedCategory) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioritas baca: Darurat/Pinned belum dibaca di atas
        const rank = (ann: Announcement) => {
          if (ann.category === "DARURAT" && ann.is_pinned) return 0;
          if (!ann.is_read && ann.is_pinned) return 1;
          if (!ann.is_read) return 2;
          if (ann.is_pinned) return 3;
          return 4;
        };
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [announcements, selectedCategory, unreadOnly]);

  const emergencyPinnedAnnouncements = useMemo(
    () =>
      filteredAnnouncements.filter(
        (item) => item.category === "DARURAT" && item.is_pinned
      ),
    [filteredAnnouncements]
  );

  const regularAnnouncements = useMemo(
    () =>
      filteredAnnouncements.filter(
        (item) => !(item.category === "DARURAT" && item.is_pinned)
      ),
    [filteredAnnouncements]
  );

  // Auto-mark-read konsisten dengan notifications.tsx saat membuka Sheet
  const handleOpenAnnouncement = async (item: Announcement) => {
    const alreadyRead = Boolean(item.is_read);
    const openedItem: Announcement = alreadyRead
      ? item
      : { ...item, is_read: true };

    setAckError(false);
    setActiveAnnouncement(openedItem);

    if (alreadyRead) return;

    setAnnouncements((prev) =>
      prev.map((ann) => (ann.id === item.id ? { ...ann, is_read: true } : ann))
    );

    setAcknowledging(true);
    try {
      await api.ackAnnouncement(item.id);
    } catch {
      setAckError(true);
      setAnnouncements((prev) =>
        prev.map((ann) =>
          ann.id === item.id ? { ...ann, is_read: false } : ann
        )
      );
      setActiveAnnouncement((prev) =>
        prev && prev.id === item.id ? { ...prev, is_read: false } : prev
      );
    } finally {
      setAcknowledging(false);
    }
  };

  const handleRetryAcknowledge = async (item: Announcement) => {
    if (acknowledging) return;
    setAckError(false);
    setAcknowledging(true);
    try {
      await api.ackAnnouncement(item.id);
      setAnnouncements((prev) =>
        prev.map((ann) => (ann.id === item.id ? { ...ann, is_read: true } : ann))
      );
      setActiveAnnouncement((prev) =>
        prev && prev.id === item.id ? { ...prev, is_read: true } : prev
      );
    } catch {
      setAckError(true);
    } finally {
      setAcknowledging(false);
    }
  };

  const getCategoryBadge = (
    category: AnnouncementCategory
  ): { label: string; variant: BadgeVariant } => {
    switch (category) {
      case "DARURAT":
        return { label: "Darurat", variant: "destructive" };
      case "SEKOLAH":
        return { label: "Sekolah", variant: "secondary" };
      case "KELAS":
        return { label: "Kelas", variant: "outline" };
      case "KEGIATAN":
        return { label: "Kegiatan", variant: "secondary" };
      default:
        return { label: category, variant: "neutral" };
    }
  };

  const getCategoryIcon = (
    category: AnnouncementCategory
  ): keyof typeof Ionicons.glyphMap => {
    switch (category) {
      case "DARURAT":
        return "warning-outline";
      case "SEKOLAH":
        return "megaphone-outline";
      case "KELAS":
        return "school-outline";
      case "KEGIATAN":
        return "calendar-outline";
      default:
        return "information-circle-outline";
    }
  };

  const renderAnnouncementCard = (item: Announcement) => {
    const catBadge = getCategoryBadge(item.category);
    const icon = getCategoryIcon(item.category);
    const isUnread = !item.is_read;
    const dateLabel = formatWibDateTime(item.created_at, {
      shortMonth: true,
      includeTime: true,
    });

    return (
      <SpringPressable
        key={item.id}
        onPress={() => handleOpenAnnouncement(item)}
        style={[
          styles.announcementCard,
          isUnread && styles.announcementCardUnread,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Pengumuman ${item.title}. Kategori ${catBadge.label}. ${
          isUnread ? "Belum dibaca" : "Sudah dibaca"
        }`}
      >
        <View style={styles.cardTopRow}>
          <View style={styles.cardLeftBadges}>
            <View
              style={[
                styles.cardIconBox,
                item.category === "DARURAT" && styles.cardIconBoxDanger,
              ]}
            >
              <Ionicons
                name={icon}
                size={16}
                color={
                  item.category === "DARURAT"
                    ? shadcn.status.danger.text
                    : bento.obsidian
                }
              />
            </View>
            <Badge label={catBadge.label} variant={catBadge.variant} />
            {item.is_pinned && <Badge label="Disematkan" variant="outline" />}
          </View>

          <View
            style={[
              styles.readStatusPill,
              isUnread ? styles.readStatusPillNew : styles.readStatusPillDone,
            ]}
          >
            <Text
              style={[
                styles.readStatusText,
                isUnread
                  ? styles.readStatusTextNew
                  : styles.readStatusTextDone,
              ]}
            >
              {isUnread ? "Baru" : "Dibaca"}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title}
        </Text>

        <Text style={styles.cardExcerpt} numberOfLines={2}>
          {item.content}
        </Text>

        <View style={styles.cardFooterRow}>
          <Text style={styles.cardMetaText} numberOfLines={1}>
            {dateLabel}
            {item.created_by_name ? ` · ${item.created_by_name}` : ""}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={shadcn.mutedForeground}
          />
        </View>
      </SpringPressable>
    );
  };

  // Pasangkan kartu reguler per 2 kolom pada tablet agar seimbang
  const pairedRegularRows = useMemo(() => {
    const rows: Announcement[][] = [];
    for (let i = 0; i < regularAnnouncements.length; i += isTablet ? 2 : 1) {
      rows.push(regularAnnouncements.slice(i, i + (isTablet ? 2 : 1)));
    }
    return rows;
  }, [regularAnnouncements, isTablet]);

  return (
    <Screen
      scroll={false}
      headerShown={false}
      style={[styles.screen, isTablet && styles.screenDesktop]}
    >
      <ScrollView
        style={[styles.listScrollView, isTablet && styles.listScrollViewDesktop]}
        contentContainerStyle={[
          styles.listScrollContent,
          {
            paddingHorizontal: responsiveHorizontalPadding,
            paddingTop: isTablet ? 16 : 8,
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
            onRefresh={() => fetchAnnouncements(true)}
            tintColor={shadcn.primary}
            colors={[shadcn.primary]}
          />
        }
      >
        <View style={[styles.scrollInner, isTablet && styles.desktopInner]}>
        {/* Header Tenang + Jumlah Belum Dibaca */}
        <View style={styles.headerBlock}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerLeftGroup}>
              {!isTablet && (
                <SpringPressable
                  style={styles.backButton}
                  onPress={handleBack}
                  accessibilityRole="button"
                  accessibilityLabel="Kembali ke layar sebelumnya"
                >
                  <Ionicons
                    name="arrow-back"
                    size={20}
                    color={shadcn.foreground}
                  />
                </SpringPressable>
              )}
              <View style={styles.headerTitleCol}>
                <Text
                  {...headingAria(1)}
                  style={styles.headerTitle}
                  numberOfLines={1}
                >
                  Pengumuman
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {unreadCount > 0
                    ? `${unreadCount} pengumuman belum dibaca`
                    : "Semua pengumuman sudah dibaca"}
                </Text>
              </View>
            </View>

            {unreadCount > 0 && (
              <View style={styles.unreadHeaderPill}>
                <Text style={styles.unreadHeaderPillText}>
                  {unreadCount} Baru
                </Text>
              </View>
            )}
          </View>

          {/* Filter Status & Kategori Chips (Tap Target >= 44pt) */}
          <View
            style={[
              styles.filterSection,
              !isTablet && { marginHorizontal: -responsiveHorizontalPadding },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              decelerationRate="normal"
              bounces={true}
              style={styles.filterScrollView}
              contentContainerStyle={[
                styles.filterScroll,
                !isTablet && { paddingHorizontal: responsiveHorizontalPadding },
              ]}
            >
              <Chip
                label="Belum Dibaca"
                selected={unreadOnly}
                count={unreadCount}
                onPress={() => {
                  setUnreadOnly((prev) => {
                    const next = !prev;
                    if (next) setSelectedCategory("SEMUA");
                    return next;
                  });
                }}
                accessibilityLabel={`Filter belum dibaca, ${unreadCount} pengumuman`}
              />
              {CATEGORIES.map((cat) => {
                const count = categoryCounts[cat.key];
                return (
                  <Chip
                    key={cat.key}
                    label={cat.label}
                    selected={!unreadOnly && selectedCategory === cat.key}
                    count={count}
                    onPress={() => {
                      setUnreadOnly(false);
                      setSelectedCategory(cat.key);
                    }}
                    accessibilityLabel={`Kategori ${cat.label}, ${count} pengumuman`}
                  />
                );
              })}
            </ScrollView>
          </View>
        </View>

        {/* Konten Utama */}
        {loading ? (
          <StateView
            type="loading"
            message="Memuat daftar pengumuman sekolah..."
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Pengumuman"
            message={errorMessage}
            actionLabel="Muat Ulang"
            onAction={() => fetchAnnouncements(false)}
          />
        ) : filteredAnnouncements.length === 0 ? (
          <StateView
            type="empty"
            title="Tidak Ada Pengumuman"
            message={
              unreadOnly
                ? "Semua pengumuman sudah Anda baca."
                : selectedCategory === "SEMUA"
                ? "Belum ada pengumuman yang diterbitkan oleh pihak sekolah."
                : `Belum ada pengumuman untuk kategori ${selectedCategory.toLowerCase()}.`
            }
            actionLabel={unreadOnly ? "Lihat Semua" : "Segarkan Data"}
            onAction={() => {
              if (unreadOnly) {
                setUnreadOnly(false);
              } else {
                fetchAnnouncements(false);
              }
            }}
          />
        ) : (
          <FadeSlideView
            transitionKey={`${selectedCategory}-${unreadOnly ? "u" : "a"}`}
            offsetY={8}
            style={styles.contentStack}
          >
            {/* Pengumuman DARURAT yang disematkan disorot dengan Obsidian #141416 */}
            {emergencyPinnedAnnouncements.map((item, idx) => (
              <StaggerItem key={item.id} index={idx}>
                <SpringPressable
                  onPress={() => handleOpenAnnouncement(item)}
                  style={styles.emergencyObsidianCard}
                  accessibilityRole="button"
                  accessibilityLabel={`Pengumuman darurat ${item.title}. ${
                    !item.is_read ? "Belum dibaca" : "Sudah dibaca"
                  }`}
                >
                  <View style={styles.emergencyTopRow}>
                    <View style={styles.emergencyCreamBadge}>
                      <Ionicons
                        name="alert-circle"
                        size={14}
                        color={bento.obsidian}
                      />
                      <Text style={styles.emergencyCreamBadgeText}>
                        Darurat · Disematkan
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.readStatusPill,
                        !item.is_read
                          ? styles.emergencyNewPill
                          : styles.emergencyDonePill,
                      ]}
                    >
                      <Text
                        style={[
                          styles.readStatusText,
                          !item.is_read
                            ? { color: bento.obsidian }
                            : { color: bento.obsidianMuted },
                        ]}
                      >
                        {!item.is_read ? "Baru" : "Dibaca"}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.emergencyTitle}>{item.title}</Text>
                  <Text style={styles.emergencyBody} numberOfLines={3}>
                    {item.content}
                  </Text>

                  <View style={styles.emergencyFooterRow}>
                    <Text style={styles.emergencyDateText}>
                      {formatWibDateTime(item.created_at, {
                        shortMonth: true,
                        includeTime: true,
                      })}
                    </Text>
                    <View style={styles.emergencyCtaPill}>
                      <Text style={styles.emergencyCtaText}>Baca Detail</Text>
                    </View>
                  </View>
                </SpringPressable>
              </StaggerItem>
            ))}

            {/* Daftar Pengumuman Reguler (Tablet 2 Kolom Seimbang, Mobile 1 Kolom) */}
            {pairedRegularRows.map((row, rowIdx) => (
              <StaggerItem
                key={row.map((r) => r.id).join("-")}
                index={rowIdx + (emergencyPinnedAnnouncements.length > 0 ? 1 : 0)}
              >
                <View style={isTablet ? styles.gridRowTablet : styles.gridRowMobile}>
                  {row.map((item) => (
                    <View
                      key={item.id}
                      style={isTablet ? styles.gridColTablet : styles.gridColMobile}
                    >
                      {renderAnnouncementCard(item)}
                    </View>
                  ))}
                  {isTablet && row.length === 1 && (
                    <View style={styles.gridColTablet} />
                  )}
                </View>
              </StaggerItem>
            ))}
          </FadeSlideView>
        )}
        </View>
      </ScrollView>

      {/* Sheet Rincian Pengumuman */}
      <Sheet
        visible={Boolean(activeAnnouncement)}
        onClose={() => setActiveAnnouncement(null)}
        title="Rincian Pengumuman"
      >
        {activeAnnouncement && (
          <View style={styles.sheetBody}>
            <View style={styles.sheetMetaBar}>
              <View style={styles.badgeGroup}>
                <Badge
                  label={getCategoryBadge(activeAnnouncement.category).label}
                  variant={getCategoryBadge(activeAnnouncement.category).variant}
                />
                {activeAnnouncement.is_pinned && (
                  <Badge label="Disematkan" variant="secondary" />
                )}
              </View>

              <Badge
                label={activeAnnouncement.is_read ? "Dibaca" : "Baru"}
                variant={activeAnnouncement.is_read ? "success" : "outline"}
              />
            </View>

            <Text style={styles.sheetTitle}>{activeAnnouncement.title}</Text>

            <Separator style={styles.sheetSeparator} />

            <View style={styles.sheetInfoBox}>
              <View style={styles.sheetInfoRow}>
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={shadcn.mutedForeground}
                />
                <Text style={styles.sheetInfoText}>
                  {formatWibDateTime(activeAnnouncement.created_at, {
                    includeDay: true,
                    includeTime: true,
                  })}
                </Text>
              </View>
              {Boolean(activeAnnouncement.created_by_name) && (
                <View style={styles.sheetInfoRow}>
                  <Ionicons
                    name="person-outline"
                    size={16}
                    color={shadcn.mutedForeground}
                  />
                  <Text style={styles.sheetInfoText}>
                    Diterbitkan oleh: {activeAnnouncement.created_by_name}
                  </Text>
                </View>
              )}
              {Boolean(activeAnnouncement.class_name) && (
                <View style={styles.sheetInfoRow}>
                  <Ionicons
                    name="school-outline"
                    size={16}
                    color={shadcn.mutedForeground}
                  />
                  <Text style={styles.sheetInfoText}>
                    Kelas: {activeAnnouncement.class_name}
                  </Text>
                </View>
              )}
            </View>

            <Separator style={styles.sheetSeparator} />

            <View style={styles.sheetContentBox}>
              <Text style={styles.sheetContentText}>
                {activeAnnouncement.content}
              </Text>
            </View>

            <Separator style={styles.sheetSeparator} />

            <View style={styles.sheetActionContainer}>
              {ackError && !activeAnnouncement.is_read && (
                <Button
                  title="Tandai Sudah Dibaca"
                  variant="default"
                  loading={acknowledging}
                  onPress={() => handleRetryAcknowledge(activeAnnouncement)}
                  leftIcon={
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={20}
                      color={shadcn.primaryForeground}
                    />
                  }
                  accessibilityLabel="Tandai pengumuman sudah dibaca"
                />
              )}

              <Button
                title="Tutup"
                variant="outline"
                onPress={() => setActiveAnnouncement(null)}
                style={styles.closeSheetButton}
                accessibilityLabel="Tutup dialog detail pengumuman"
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
  screenDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  listScrollView: {
    flex: 1,
    backgroundColor: bento.surface,
  },
  listScrollViewDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  listScrollContent: {
    flexGrow: 1,
  },
  scrollInner: {
    gap: layout.bentoGap,
  },
  desktopInner: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
  },
  headerBlock: {
    gap: 10,
    paddingVertical: 4,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  headerLeftGroup: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  backButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: typography.size.xxl,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  unreadHeaderPill: {
    backgroundColor: bento.obsidian,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  unreadHeaderPillText: {
    fontSize: 11,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    fontVariant: ["tabular-nums"],
  },
  filterSection: {
    width: "100%",
    paddingVertical: spacing.xs,
  },
  filterScrollView: {
    flexGrow: 0,
  },
  filterScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  contentStack: {
    gap: layout.bentoGap,
  },
  emergencyObsidianCard: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    gap: spacing.sm,
    overflow: "hidden",
  },
  emergencyTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  emergencyCreamBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: bento.creamBadge,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  emergencyCreamBadgeText: {
    fontSize: 11,
    fontFamily: typography.family.semibold,
    color: bento.obsidian,
  },
  emergencyNewPill: {
    backgroundColor: bento.iceBlueCta,
  },
  emergencyDonePill: {
    backgroundColor: bento.obsidianHover,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
  },
  emergencyTitle: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    letterSpacing: typography.tracking.snug,
  },
  emergencyBody: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
  },
  emergencyFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: 4,
  },
  emergencyDateText: {
    fontSize: 11,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
    fontVariant: ["tabular-nums"],
  },
  emergencyCtaPill: {
    minHeight: touchTarget.minHeight - 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  emergencyCtaText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
  },
  gridRowTablet: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 16,
  },
  gridRowMobile: {
    flexDirection: "column",
    gap: spacing.md,
  },
  gridColTablet: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
  },
  gridColMobile: {
    width: "100%",
    minWidth: 0,
    overflow: "hidden",
  },
  announcementCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: layout.cardPadding,
    gap: spacing.sm,
    minHeight: touchTarget.minHeight,
    minWidth: 0,
    overflow: "hidden",
    flex: 1,
    justifyContent: "space-between",
  },
  announcementCardUnread: {
    borderColor: bento.obsidian,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardLeftBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    flex: 1,
    minWidth: 0,
  },
  cardIconBox: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  cardIconBoxDanger: {
    backgroundColor: shadcn.status.danger.bg,
  },
  readStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  readStatusPillNew: {
    backgroundColor: bento.obsidian,
  },
  readStatusPillDone: {
    backgroundColor: bento.pillSurface,
  },
  readStatusText: {
    fontSize: 11,
    fontFamily: typography.family.bold,
  },
  readStatusTextNew: {
    color: bento.obsidianForeground,
  },
  readStatusTextDone: {
    color: bento.pastelMutedText,
  },
  cardTitle: {
    fontSize: typography.size.base,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    lineHeight: typography.lineHeight.base,
  },
  cardExcerpt: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    lineHeight: typography.lineHeight.xs,
  },
  cardFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: 2,
  },
  cardMetaText: {
    flex: 1,
    minWidth: 0,
    fontSize: 11,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    fontVariant: ["tabular-nums"],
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
  badgeGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  sheetTitle: {
    fontSize: typography.size.xl,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    lineHeight: typography.lineHeight.xl,
    letterSpacing: typography.tracking.tight,
  },
  sheetSeparator: {
    marginVertical: spacing.md,
  },
  sheetInfoBox: {
    gap: spacing.xs,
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

export default AnnouncementsScreen;
