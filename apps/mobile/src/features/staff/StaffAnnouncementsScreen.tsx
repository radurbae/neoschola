import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Switch,
  ActivityIndicator,
  Linking,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Announcement,
  AnnouncementCategory,
  AnnouncementReadsResponse,
  Role,
} from "@neoschola/shared";
import { useRouter } from "expo-router";
import {
  Card,
  Chip,
  Badge,
  Button,
  Input,
  Label,
  StateView,
  Sheet,
  Alert,
  Separator,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import { useI18n, type Language } from "../../i18n";
import type { MessageKey } from "../../i18n/messages/id";
import * as api from "../../lib/api";
import { announcementShareUrl } from "../../lib/announcementShare";
import {
  bento,
  breakpoints,
  layout,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
} from "../../theme/tokens";

type TargetRoleOption = "ALL" | "GUARDIAN" | "TEACHER";

const TARGET_ROLE_OPTIONS: { value: TargetRoleOption; labelKey: MessageKey }[] =
  [
    { value: "ALL", labelKey: "staffAnn.audience.all" },
    { value: "GUARDIAN", labelKey: "staffAnn.audience.guardian" },
    { value: "TEACHER", labelKey: "staffAnn.audience.teacher" },
  ];

function parseWibDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function formatWibPublishDate(
  raw: string | null | undefined,
  language: Language,
  opts?: { includeDay?: boolean }
): string {
  const date = parseWibDate(raw);
  if (!date) return raw || "-";
  const locale = language === "id" ? "id-ID" : "en-GB";
  const datePart = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    ...(opts?.includeDay ? { weekday: "long" } : {}),
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const timePart = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${datePart}, ${timePart} WIB`;
}

export function StaffAnnouncementsScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;
  const { user, classes } = useAuth();
  const isAdmin = user?.role === Role.ADMIN;

  const getAudienceLabel = (item: Announcement): string => {
    if (item.class_name)
      return t("staffAnn.audience.class", { name: item.class_name });
    if (item.target_role === "GUARDIAN") return t("staffAnn.audience.guardian");
    if (item.target_role === "TEACHER") return t("staffAnn.audience.teacher");
    return t("staffAnn.audience.all");
  };

  const categoryLabel = (cat: AnnouncementCategory): string => {
    switch (cat) {
      case AnnouncementCategory.KELAS:
        return t("staffAnn.category.class");
      case AnnouncementCategory.KEGIATAN:
        return t("staffAnn.category.activity");
      case AnnouncementCategory.DARURAT:
        return t("staffAnn.category.urgent");
      default:
        return t("staffAnn.category.school");
    }
  };

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);
  const [readsData, setReadsData] = useState<AnnouncementReadsResponse | null>(null);
  const [readsLoading, setReadsLoading] = useState<boolean>(false);
  const [readsError, setReadsError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [title, setTitle] = useState<string>("");
  const [content, setContent] = useState<string>("");
  const [category, setCategory] = useState<AnnouncementCategory>(AnnouncementCategory.SEKOLAH);
  const [targetRole, setTargetRole] = useState<TargetRoleOption>("ALL");
  const [targetClassId, setTargetClassId] = useState<string | null>(null);
  const [isPinned, setIsPinned] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    variant: "info" | "destructive" | "warning";
    title: string;
    description: string;
  } | null>(null);

  useEffect(() => {
    if (!feedbackBanner || feedbackBanner.variant !== "info") return;
    const timer = setTimeout(() => setFeedbackBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [feedbackBanner]);

  const availableCategories: AnnouncementCategory[] = isAdmin
    ? [
        AnnouncementCategory.SEKOLAH,
        AnnouncementCategory.KELAS,
        AnnouncementCategory.KEGIATAN,
        AnnouncementCategory.DARURAT,
      ]
    : [
        AnnouncementCategory.SEKOLAH,
        AnnouncementCategory.KELAS,
        AnnouncementCategory.KEGIATAN,
      ];

  const availableClasses =
    classes && classes.length > 0
      ? classes
      : isAdmin
      ? [
          { id: "cls_4a", name: "Kelas 4A" },
          { id: "cls_2b", name: "Kelas 2B" },
        ]
      : [{ id: "cls_4a", name: "Kelas 4A" }];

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
      setErrorMessage(err?.message || t("staffAnn.error.load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchAnnouncements();
  }, [user, fetchAnnouncements]);

  useEffect(() => {
    if (!selectedAnnouncement) {
      setReadsData(null);
      setReadsError(null);
      setReadsLoading(false);
      return;
    }

    let cancelled = false;
    setReadsLoading(true);
    setReadsError(null);
    setReadsData(null);

    api
      .getAnnouncementReads(selectedAnnouncement.id)
      .then((res) => {
        if (!cancelled) {
          setReadsData(res);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setReadsError(err?.message || t("staffAnn.reads.error"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setReadsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedAnnouncement]);

  const handleOpenCreateModal = () => {
    setTitle("");
    setContent("");
    setCategory(AnnouncementCategory.SEKOLAH);
    setTargetRole("ALL");
    setTargetClassId(null);
    setIsPinned(false);
    setFormError(null);
    setModalVisible(true);
  };

  const handleCloseCreateModal = () => {
    setModalVisible(false);
    setFormError(null);
  };

  const handleCreateAnnouncement = async () => {
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (trimmedTitle.length < 3) {
      setFormError(t("staffAnn.form.error.title"));
      return;
    }
    if (trimmedContent.length < 5) {
      setFormError(t("staffAnn.form.error.content"));
      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      await api.createAnnouncement({
        title: trimmedTitle,
        content: trimmedContent,
        category,
        target_role: targetRole,
        class_id: category === AnnouncementCategory.KELAS ? targetClassId || null : null,
        is_pinned: isPinned,
      });

      setFeedbackBanner({
        variant: "info",
        title: t("staffAnn.success.title"),
        description: t("staffAnn.success.body"),
      });
      handleCloseCreateModal();
      await fetchAnnouncements(true);
    } catch (err: any) {
      setFormError(err?.message || t("staffAnn.error.create"));
    } finally {
      setSubmitting(false);
    }
  };

  const filteredAnnouncements = announcements.filter((item) => {
    if (selectedCategory === "ALL") return true;
    return item.category === selectedCategory;
  });

  const pinnedCount = announcements.filter((a) => a.is_pinned).length;
  const urgentCount = announcements.filter(
    (a) => a.category === AnnouncementCategory.DARURAT
  ).length;

  const getCategoryBadgeVariant = (
    cat: AnnouncementCategory
  ): "danger" | "warning" | "info" | "neutral" => {
    switch (cat) {
      case AnnouncementCategory.DARURAT:
        return "danger";
      case AnnouncementCategory.KEGIATAN:
        return "warning";
      case AnnouncementCategory.KELAS:
        return "info";
      case AnnouncementCategory.SEKOLAH:
      default:
        return "neutral";
    }
  };

  return (
    <View style={[styles.container, isTablet && styles.containerDesktop]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: responsiveHorizontalPadding,
            paddingTop: isTablet ? 16 : 8,
            gap: layout.bentoGap,
            paddingBottom: isTablet
              ? layout.scrollBottomPad
              : layout.mobileDockClearance,
          },
          isTablet && styles.scrollContentDesktop,
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchAnnouncements(true)}
            colors={[shadcn.primary]}
            tintColor={shadcn.primary}
          />
        }
      >
        {/* Header Responsif + Tombol Primer Buat Pengumuman */}
        {isTablet ? (
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t("staffAnn.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {t("staffAnn.subtitle")}
              </Text>
            </View>

            <View style={styles.headerUtilityGroup}>
              <SpringPressable
                onPress={handleOpenCreateModal}
                style={styles.quickCreatePill}
                accessibilityRole="button"
                accessibilityLabel={t("staffAnn.createA11y")}
              >
                <Ionicons name="add" size={16} color={bento.obsidianForeground} />
                <Text style={styles.quickCreateText}>
                  {t("staffAnn.create")}
                </Text>
              </SpringPressable>
            </View>
          </View>
        ) : (
          <View style={styles.headerMobileStack}>
            <View style={styles.headerMobileUtilityBar}>
              <SpringPressable
                onPress={handleOpenCreateModal}
                style={styles.quickCreatePill}
                accessibilityRole="button"
                accessibilityLabel={t("staffAnn.createA11y")}
              >
                <Ionicons name="add" size={16} color={bento.obsidianForeground} />
                <Text style={styles.quickCreateText}>
                  {t("staffAnn.create")}
                </Text>
              </SpringPressable>
            </View>

            <View style={styles.headerMobileTitleBlock}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t("staffAnn.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {t("staffAnn.subtitle")}
              </Text>
            </View>
          </View>
        )}

        {Boolean(feedbackBanner) && (
          <View accessibilityLiveRegion="polite" style={styles.feedbackBannerWrap}>
            <Alert
              variant={feedbackBanner!.variant}
              title={feedbackBanner!.title}
              description={feedbackBanner!.description}
              style={styles.feedbackAlert}
            />
            <SpringPressable
              onPress={() => setFeedbackBanner(null)}
              style={styles.feedbackCloseBtn}
              accessibilityRole="button"
              accessibilityLabel={t("staffAnn.feedbackClose")}
            >
              <Ionicons name="close" size={18} color={shadcn.mutedForeground} />
            </SpringPressable>
          </View>
        )}

        {/* Ringkasan Hitungan */}
        <StaggerItem index={0}>
          <View style={[styles.summaryStrip, isTablet && styles.summaryStripTablet]}>
            <View
              style={[
                styles.summaryCell,
                isTablet && styles.summaryCellTablet,
                styles.summaryCellIce,
              ]}
            >
              <Text style={styles.summaryValue}>{announcements.length}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {t("staffAnn.summary.published")}
              </Text>
            </View>
            <View
              style={[
                styles.summaryCell,
                isTablet && styles.summaryCellTablet,
                styles.summaryCellButter,
              ]}
            >
              <Text style={styles.summaryValue}>{pinnedCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {t("staffAnn.summary.pinned")}
              </Text>
            </View>
            <View
              style={[
                styles.summaryCell,
                isTablet && styles.summaryCellTablet,
                styles.summaryCellNeutral,
              ]}
            >
              <Text style={styles.summaryValue}>{urgentCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {t("staffAnn.summary.urgent")}
              </Text>
            </View>
          </View>
        </StaggerItem>

        {/* Filter Chip Kategori */}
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
              label={t("staffAnn.filter.all")}
              selected={selectedCategory === "ALL"}
              onPress={() => setSelectedCategory("ALL")}
              count={announcements.length}
              style={styles.filterChip}
              accessibilityLabel={t("staffAnn.filter.allA11y", {
                count: String(announcements.length),
              })}
            />
            <Chip
              label={t("staffAnn.category.school")}
              selected={selectedCategory === AnnouncementCategory.SEKOLAH}
              onPress={() => setSelectedCategory(AnnouncementCategory.SEKOLAH)}
              count={
                announcements.filter(
                  (a) => a.category === AnnouncementCategory.SEKOLAH
                ).length
              }
              style={styles.filterChip}
              accessibilityLabel={t("staffAnn.filter.schoolA11y")}
            />
            <Chip
              label={t("staffAnn.category.class")}
              selected={selectedCategory === AnnouncementCategory.KELAS}
              onPress={() => setSelectedCategory(AnnouncementCategory.KELAS)}
              count={
                announcements.filter(
                  (a) => a.category === AnnouncementCategory.KELAS
                ).length
              }
              style={styles.filterChip}
              accessibilityLabel={t("staffAnn.filter.classA11y")}
            />
            <Chip
              label={t("staffAnn.category.activity")}
              selected={selectedCategory === AnnouncementCategory.KEGIATAN}
              onPress={() => setSelectedCategory(AnnouncementCategory.KEGIATAN)}
              count={
                announcements.filter(
                  (a) => a.category === AnnouncementCategory.KEGIATAN
                ).length
              }
              style={styles.filterChip}
              accessibilityLabel={t("staffAnn.filter.activityA11y")}
            />
            {isAdmin && (
              <Chip
                label={t("staffAnn.category.urgent")}
                selected={selectedCategory === AnnouncementCategory.DARURAT}
                onPress={() => setSelectedCategory(AnnouncementCategory.DARURAT)}
                count={urgentCount}
                style={styles.filterChip}
                accessibilityLabel={t("staffAnn.filter.urgentA11y")}
              />
            )}
          </ScrollView>
        </View>

        {loading && !refreshing ? (
          <StateView type="loading" message={t("staffAnn.loading")} />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("staffAnn.error.title")}
            message={errorMessage}
            actionLabel={t("staffAnn.retry")}
            onAction={() => fetchAnnouncements()}
          />
        ) : filteredAnnouncements.length === 0 ? (
          <StateView
            type="empty"
            title={t("staffAnn.empty.title")}
            message={t("staffAnn.empty.body")}
            actionLabel={t("staffAnn.create")}
            onAction={handleOpenCreateModal}
          />
        ) : (
          <StaggerItem index={1}>
            <FadeSlideView
              transitionKey={selectedCategory}
              offsetY={8}
              style={isTablet ? styles.gridTwoCol : styles.stackList}
            >
              {filteredAnnouncements.map((item) => {
                const formattedDate = formatWibPublishDate(
                  item.created_at,
                  language
                );
                const audienceLabel = getAudienceLabel(item);
                const readCount = item.read_count ?? 0;
                const targetCount = item.target_count ?? 0;
                const allRead = targetCount > 0 && readCount >= targetCount;

                return (
                  <Card
                    key={item.id}
                    onPress={() => setSelectedAnnouncement(item)}
                    accessibilityLabel={t("staffAnn.card.readA11y", {
                      title: item.title,
                    })}
                    style={[
                      styles.announcementCard,
                      item.category === AnnouncementCategory.DARURAT &&
                        styles.announcementCardUrgent,
                      isTablet && styles.cardHalfWidth,
                    ]}
                  >
                    <View style={styles.cardMetaTop}>
                      <View style={styles.badgePairRow}>
                        <Badge
                          label={categoryLabel(item.category)}
                          variant={getCategoryBadgeVariant(item.category)}
                        />
                        <Badge label={audienceLabel} variant="outline" />
                      </View>
                      {item.is_pinned && (
                        <View style={styles.pinBadge}>
                          <Ionicons
                            name="pin"
                            size={12}
                            color={bento.butterText}
                          />
                          <Text style={styles.pinBadgeText}>
                            {t("staffAnn.pinned")}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.announcementTitle} numberOfLines={2}>
                      {item.title}
                    </Text>

                    <Text style={styles.announcementExcerpt} numberOfLines={3}>
                      {item.content}
                    </Text>

                    <View style={styles.cardFooterWrap}>
                      <View style={styles.cardFooterRow}>
                        <Text style={styles.footerMetaText} numberOfLines={1}>
                          {item.created_by_name || t("staffAnn.authorFallback")}
                        </Text>
                        <Text style={styles.footerDateText} numberOfLines={1}>
                          {formattedDate}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.readStatusPill,
                          {
                            backgroundColor: allRead
                              ? bento.mint
                              : bento.pillSurface,
                          },
                        ]}
                      >
                        <Ionicons
                          name="eye-outline"
                          size={13}
                          color={
                            allRead ? bento.mintText : shadcn.mutedForeground
                          }
                        />
                        <Text
                          style={[
                            styles.readStatusPillText,
                            {
                              color: allRead
                                ? bento.mintText
                                : shadcn.mutedForeground,
                            },
                          ]}
                        >
                          {t("staffAnn.readCount", {
                            read: String(readCount),
                            target: String(targetCount),
                          })}
                        </Text>
                      </View>
                    </View>
                  </Card>
                );
              })}
            </FadeSlideView>
          </StaggerItem>
        )}

        {/* Sheet Detail Pengumuman */}
        <Sheet
          visible={Boolean(selectedAnnouncement)}
          onClose={() => setSelectedAnnouncement(null)}
          title={t("staffAnn.detail.title")}
        >
          {selectedAnnouncement && (
            <View style={styles.sheetDetailBody}>
              <View style={styles.badgePairRow}>
                <Badge
                  label={categoryLabel(selectedAnnouncement.category)}
                  variant={getCategoryBadgeVariant(selectedAnnouncement.category)}
                />
                <Badge
                  label={getAudienceLabel(selectedAnnouncement)}
                  variant="outline"
                />
              </View>

              <Text style={styles.sheetDetailTitle}>
                {selectedAnnouncement.title}
              </Text>

              <Text style={styles.sheetDetailDate}>
                {formatWibPublishDate(selectedAnnouncement.created_at, language, {
                  includeDay: true,
                })}
              </Text>

              <Separator style={styles.sheetDivider} />

              <Text style={styles.sheetDetailContent}>
                {selectedAnnouncement.content}
              </Text>

              <View style={styles.sheetDetailFooter}>
                <Ionicons
                  name="person-circle-outline"
                  size={16}
                  color={shadcn.mutedForeground}
                />
                <Text style={styles.sheetDetailAuthor}>
                  {t("staffAnn.detail.author", {
                    name:
                      selectedAnnouncement.created_by_name ||
                      t("staffAnn.authorFallback"),
                  })}
                </Text>
              </View>

              <Separator style={styles.sheetDivider} />

              <View style={styles.readsSection}>
                <View style={styles.readsSectionHeader}>
                  <Ionicons
                    name="eye-outline"
                    size={16}
                    color={shadcn.foreground}
                  />
                  <Text style={styles.readsSectionTitle}>
                    {t("staffAnn.reads.title", {
                      read: String(
                        readsData?.read_count ??
                          selectedAnnouncement.read_count ??
                          0
                      ),
                      target: String(
                        readsData?.target_count ??
                          selectedAnnouncement.target_count ??
                          0
                      ),
                    })}
                  </Text>
                </View>

                {readsLoading ? (
                  <View style={styles.readsStateRow}>
                    <ActivityIndicator size="small" color={shadcn.primary} />
                    <Text style={styles.readsMutedText}>
                      {t("staffAnn.reads.loading")}
                    </Text>
                  </View>
                ) : readsError ? (
                  <Text style={styles.readsErrorText}>{readsError}</Text>
                ) : !readsData || readsData.readers.length === 0 ? (
                  <Text style={styles.readsMutedText}>
                    {t("staffAnn.reads.empty")}
                  </Text>
                ) : (
                  <View style={styles.readersList}>
                    {readsData.readers.map((reader) => {
                      const roleLabel =
                        reader.role === Role.GUARDIAN
                          ? t("staffAnn.role.guardian")
                          : reader.role === Role.TEACHER
                          ? t("staffAnn.role.teacher")
                          : t("staffAnn.role.staff");
                      const roleVariant =
                        reader.role === Role.GUARDIAN ? "info" : "neutral";
                      return (
                        <View key={reader.user_id} style={styles.readerRow}>
                          <View style={styles.readerInfoCol}>
                            <Text style={styles.readerName} numberOfLines={1}>
                              {reader.user_name}
                            </Text>
                            <Text style={styles.readerTime} numberOfLines={1}>
                              {formatWibPublishDate(reader.read_at, language)}
                            </Text>
                          </View>
                          <Badge label={roleLabel} variant={roleVariant} />
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {shareError && <Text accessibilityRole="alert" style={styles.readsErrorText}>{shareError}</Text>}
              <Button
                title={t("staffAnn.share")}
                onPress={() => {
                  const url = announcementShareUrl(
                    selectedAnnouncement.category,
                    formatWibPublishDate(
                      selectedAnnouncement.created_at,
                      language
                    ),
                  );
                  setShareError(null);
                  Linking.openURL(url).catch(() =>
                    setShareError(t("staffAnn.shareError"))
                  );
                }}
                variant="outline"
                accessibilityLabel={t("staffAnn.shareA11y")}
              />
              <Button
                title={t("staffAnn.close")}
                onPress={() => setSelectedAnnouncement(null)}
                variant="outline"
                accessibilityLabel={t("staffAnn.closeA11y")}
                style={styles.sheetCloseBtn}
              />
            </View>
          )}
        </Sheet>

        {/* Sheet Form Buat Pengumuman */}
        <Sheet
          visible={modalVisible}
          onClose={handleCloseCreateModal}
          title={t("staffAnn.form.title")}
          variant="floating"
        >
          <View style={styles.sheetBody}>
            {Boolean(formError) && (
              <Alert
                variant="destructive"
                title={t("staffAnn.form.errorTitle")}
                description={formError!}
                style={styles.sheetErrorAlert}
              />
            )}

            <Label required>{t("staffAnn.form.titleLabel")}</Label>
            <Input
              placeholder={t("staffAnn.form.titlePlaceholder")}
              value={title}
              onChangeText={setTitle}
              accessibilityLabel={t("staffAnn.form.titleA11y")}
            />

            <Label required>{t("staffAnn.form.contentLabel")}</Label>
            <Input
              placeholder={t("staffAnn.form.contentPlaceholder")}
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={4}
              accessibilityLabel={t("staffAnn.form.contentA11y")}
            />

            {/* Pilihan Kategori */}
            <Label>{t("staffAnn.form.categoryLabel")}</Label>
            <View style={styles.optionsWrap}>
              {availableCategories.map((cat) => {
                const isSelected = category === cat;
                return (
                  <SpringPressable
                    key={cat}
                    style={[
                      styles.choiceChip,
                      isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                    ]}
                    onPress={() => setCategory(cat)}
                    accessibilityRole="button"
                    accessibilityLabel={t("staffAnn.form.categoryA11y", {
                      category: categoryLabel(cat),
                    })}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.choiceChipText,
                        isSelected
                          ? styles.choiceChipTextSelected
                          : styles.choiceChipTextUnselected,
                      ]}
                    >
                      {categoryLabel(cat)}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>

            {/* Target Audiens */}
            <Label>{t("staffAnn.form.targetLabel")}</Label>
            <View style={styles.optionsWrap}>
              {TARGET_ROLE_OPTIONS.map((opt) => {
                const isSelected = targetRole === opt.value;
                return (
                  <SpringPressable
                    key={opt.value}
                    style={[
                      styles.choiceChip,
                      isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                    ]}
                    onPress={() => setTargetRole(opt.value)}
                    accessibilityRole="button"
                    accessibilityLabel={t("staffAnn.form.targetA11y", {
                      label: t(opt.labelKey),
                    })}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.choiceChipText,
                        isSelected
                          ? styles.choiceChipTextSelected
                          : styles.choiceChipTextUnselected,
                      ]}
                    >
                      {t(opt.labelKey)}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>

            {/* Target Kelas Khusus Kategori KELAS */}
            {category === AnnouncementCategory.KELAS && (
              <View style={styles.classTargetSection}>
                <Label>{t("staffAnn.form.classLabel")}</Label>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.filterScrollView}
                  contentContainerStyle={styles.classChipsScroll}
                >
                  {availableClasses.map((cls) => {
                    const isSelected = targetClassId === cls.id;
                    return (
                      <SpringPressable
                        key={cls.id}
                        style={[
                          styles.choiceChip,
                          isSelected
                            ? styles.choiceChipSelected
                            : styles.choiceChipUnselected,
                        ]}
                        onPress={() => setTargetClassId(isSelected ? null : cls.id)}
                        accessibilityRole="button"
                        accessibilityLabel={t("staffAnn.form.classA11y", {
                          name: cls.name,
                        })}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.choiceChipText,
                            isSelected
                              ? styles.choiceChipTextSelected
                              : styles.choiceChipTextUnselected,
                          ]}
                        >
                          {cls.name}
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Opsi Sematkan / Pin Pengumuman */}
            <View style={styles.switchRow}>
              <View style={styles.switchTextCol}>
                <Text style={styles.switchTitle}>
                  {t("staffAnn.form.pinTitle")}
                </Text>
                <Text style={styles.switchDescription}>
                  {t("staffAnn.form.pinDesc")}
                </Text>
              </View>
              <Switch
                value={isPinned}
                onValueChange={setIsPinned}
                trackColor={{ false: shadcn.secondary, true: shadcn.primary }}
                thumbColor={shadcn.primaryForeground}
                accessibilityLabel={t("staffAnn.form.pinA11y")}
              />
            </View>

            <Button
              title={
                submitting ? t("staffAnn.form.submitting") : t("staffAnn.form.submit")
              }
              onPress={handleCreateAnnouncement}
              variant="default"
              loading={submitting}
              accessibilityLabel={t("staffAnn.form.submitA11y")}
              style={styles.sheetSubmitButton}
            />
          </View>
        </Sheet>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: shadcn.background,
  },
  containerDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollContentDesktop: {
    width: "100%",
    maxWidth: 920,
    alignSelf: "center",
  },
  feedbackBannerWrap: {
    position: "relative",
  },
  feedbackAlert: {
    marginBottom: 0,
    paddingRight: touchTarget.minWidth + 4,
  },
  feedbackCloseBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: 4,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.bold,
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
  headerUtilityGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: spacing.sm,
  },
  headerMobileStack: {
    gap: 10,
    paddingVertical: 4,
  },
  headerMobileUtilityBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  headerMobileTitleBlock: {
    gap: 2,
  },
  quickCreatePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  quickCreateText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  summaryStrip: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  summaryStripTablet: {
    gap: 14,
  },
  summaryCell: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  summaryCellTablet: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  summaryCellIce: {
    backgroundColor: bento.iceBlue,
  },
  summaryCellButter: {
    backgroundColor: bento.butter,
  },
  summaryCellNeutral: {
    backgroundColor: bento.pillSurface,
  },
  summaryValue: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  summaryLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  filterSection: {
    alignSelf: "stretch",
  },
  filterScrollView: {
    flexGrow: 0,
  },
  filterScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  filterChip: {
    minWidth: 104,
  },
  stackList: {
    gap: spacing.md,
  },
  gridTwoCol: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: layout.bentoGap,
  },
  cardHalfWidth: {
    flexBasis: "46%",
    flexGrow: 1,
    minWidth: 260,
  },
  announcementCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: layout.cardPadding,
    minWidth: 0,
    overflow: "hidden",
    gap: spacing.sm,
  },
  announcementCardUrgent: {
    borderColor: shadcn.status.danger.border,
  },
  cardMetaTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  badgePairRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    minWidth: 0,
    gap: spacing.xs,
  },
  pinBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: bento.butter,
  },
  pinBadgeText: {
    fontFamily: typography.family.semibold,
    fontSize: 12,
    color: bento.butterText,
  },
  announcementTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
    lineHeight: 22,
  },
  announcementExcerpt: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.sm,
    color: bento.pastelMutedText,
    lineHeight: 20,
  },
  cardFooterWrap: {
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: shadcn.border,
    gap: spacing.xs,
  },
  cardFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  readStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  readStatusPillText: {
    fontFamily: typography.family.semibold,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  footerMetaText: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  footerDateText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    fontVariant: ["tabular-nums"],
    color: shadcn.mutedForeground,
  },
  sheetDetailBody: {
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  sheetDetailTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.lg,
    color: shadcn.foreground,
  },
  sheetDetailDate: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    fontVariant: ["tabular-nums"],
    color: shadcn.mutedForeground,
  },
  sheetDivider: {
    marginVertical: spacing.xs,
  },
  sheetDetailContent: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
    lineHeight: 22,
  },
  sheetDetailFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  sheetDetailAuthor: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  readsSection: {
    gap: spacing.sm,
  },
  readsSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  readsSectionTitle: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  readsStateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  readsMutedText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  readsErrorText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.destructive,
  },
  readersList: {
    gap: spacing.xs,
  },
  readerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: bento.pillSurface,
  },
  readerInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  readerName: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
  },
  readerTime: {
    fontFamily: typography.family.regular,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    color: shadcn.mutedForeground,
  },
  sheetCloseBtn: {
    marginTop: spacing.md,
    minHeight: touchTarget.minHeight,
  },
  sheetBody: {
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  sheetErrorAlert: {
    marginBottom: spacing.xs,
  },
  optionsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  choiceChip: {
    height: touchTarget.minHeight,
    minHeight: touchTarget.minHeight,
    minWidth: 92,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceChipSelected: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  choiceChipUnselected: {
    backgroundColor: shadcn.background,
    borderColor: shadcn.border,
  },
  choiceChipText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
  },
  choiceChipTextSelected: {
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  choiceChipTextUnselected: {
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
  classTargetSection: {
    marginTop: spacing.xs,
  },
  classChipsScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  switchTextCol: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.md,
  },
  switchTitle: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  switchDescription: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  sheetSubmitButton: {
    marginTop: spacing.md,
    minHeight: touchTarget.minHeight,
  },
});
