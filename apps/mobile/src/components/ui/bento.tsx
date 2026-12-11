import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
  StyleProp,
  ViewStyle,
} from "react-native";
import {
  SafeAreaView,
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { NeoScholaLogo } from "../NeoScholaLogo";
import {
  bento,
  breakpoints,
  layout,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
  shapes,
} from "../../theme/tokens";
import { Avatar } from "./shadcn";
import {
  FadeSlideView,
  MOTION,
  RollingNumber,
  SpringPressable,
  useReducedMotion,
} from "./motion";
import { useI18n } from "../../i18n";

export interface ShellNavItem {
  key: string;
  label: string;
  accessibilityLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  href: string;
  badgeCount?: number;
}

/**
 * Helper heading semantik cross-platform (RN Web render <h1-h6> + ARIA, Native header).
 */
export const headingAria = (level: 1 | 2 | 3 | 4 | 5 | 6 = 1) =>
  Platform.OS === "web"
    ? ({ role: "heading", "aria-level": level } as any)
    : ({ accessibilityRole: "header" as const });

export interface ShellFloatingAction {
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon?: keyof typeof Ionicons.glyphMap;
  isActive?: boolean;
  badgeCount?: number;
  accessibilityLabel: string;
  onPress: () => void;
}

export interface ResponsiveShellProps {
  navItems: ShellNavItem[];
  secondaryNavItems?: ShellNavItem[];
  activeKey: string;
  hideNav?: boolean;
  floatingAction?: ShellFloatingAction;
  onSelect: (href: string) => void;
  onLogout?: () => void;
  children: React.ReactNode;
}

export function ResponsiveShell({
  navItems,
  secondaryNavItems,
  activeKey,
  hideNav,
  floatingAction,
  onSelect,
  onLogout,
  children,
}: ResponsiveShellProps) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isTablet = width >= breakpoints.tablet;
  const reducedMotion = useReducedMotion();

  const [railExpanded, setRailExpanded] = useState(() => width >= 1040);
  const hasManualRailToggle = useRef(false);
  const railWidthAnim = useRef(
    new Animated.Value(width >= 1040 ? 232 : 72)
  ).current;

  const [dockItemLayouts, setDockItemLayouts] = useState<
    Record<string, { x: number; width: number }>
  >({});
  const dockPillX = useRef(new Animated.Value(0)).current;
  const dockPillW = useRef(new Animated.Value(44)).current;
  const dockPillInitialized = useRef(false);

  useEffect(() => {
    if (hasManualRailToggle.current) return;
    setRailExpanded(width >= 1040);
  }, [width]);

  useEffect(() => {
    const targetWidth = railExpanded ? 232 : 72;
    if (reducedMotion) {
      railWidthAnim.setValue(targetWidth);
      return;
    }
    Animated.timing(railWidthAnim, {
      toValue: targetWidth,
      duration: MOTION.duration.normal,
      easing: MOTION.easeSmooth,
      useNativeDriver: false,
    }).start();
  }, [railExpanded, railWidthAnim, reducedMotion]);

  useEffect(() => {
    if (Platform.OS !== "web" || !isTablet) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      hasManualRailToggle.current = true;
      setRailExpanded((prev) => !prev);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isTablet]);

  const allRailItems = secondaryNavItems
    ? [...navItems, ...secondaryNavItems]
    : navItems;
  const hasPesanInRail = allRailItems.some(
    (item) => item.key === "pesan" || item.href.includes("pesan")
  );

  const mobileNavItems = navItems.slice(0, 5);
  const activeDockIndex = mobileNavItems.findIndex((item) => item.key === activeKey);
  const measuredDockActive = activeDockIndex >= 0 ? dockItemLayouts[activeKey] : undefined;

  useEffect(() => {
    if (isTablet || !measuredDockActive) return;
    if (!dockPillInitialized.current || reducedMotion) {
      dockPillX.setValue(measuredDockActive.x);
      dockPillW.setValue(measuredDockActive.width);
      dockPillInitialized.current = true;
      return;
    }
    Animated.parallel([
      Animated.timing(dockPillX, {
        toValue: measuredDockActive.x,
        duration: MOTION.duration.normal,
        easing: MOTION.easeSmooth,
        useNativeDriver: false,
      }),
      Animated.timing(dockPillW, {
        toValue: measuredDockActive.width,
        duration: MOTION.duration.normal,
        easing: MOTION.easeSmooth,
        useNativeDriver: false,
      }),
    ]).start();
  }, [
    dockPillW,
    dockPillX,
    isTablet,
    measuredDockActive,
    reducedMotion,
  ]);

  if (isTablet) {
    const renderRailItem = (item: ShellNavItem) => {
      const isActive = item.key === activeKey;
      const hasBadge =
        typeof item.badgeCount === "number" && item.badgeCount > 0;
      return (
        <SpringPressable
          key={item.key}
          onPress={() => onSelect(item.href)}
          style={[
            styles.tabletNavButton,
            railExpanded && styles.tabletNavButtonExpanded,
            isActive && styles.tabletNavButtonActive,
          ]}
          accessibilityRole="button"
          accessibilityState={{ selected: isActive }}
          ariaCurrent={isActive ? "page" : undefined}
          accessibilityLabel={item.accessibilityLabel || item.label}
          tooltip={!railExpanded ? item.label : undefined}
          webDataAttrs={{ "data-ns-nav-item": "true" }}
        >
          {isActive && (
            <View pointerEvents="none" style={styles.tabletRailActiveAccent} />
          )}
          <View style={styles.tabletNavIconWrap}>
            <Ionicons
              name={isActive ? item.activeIcon : item.icon}
              size={22}
              color={
                isActive ? bento.obsidianForeground : bento.obsidianMuted
              }
            />
            {!railExpanded && hasBadge && (
              <View style={styles.tabletNavBadgeCollapsed}>
                <Text style={styles.tabletNavBadgeText}>
                  {item.badgeCount! > 99 ? "99+" : item.badgeCount}
                </Text>
              </View>
            )}
          </View>
          {railExpanded && (
            <Text
              style={[
                styles.tabletNavLabel,
                isActive && styles.tabletNavLabelActive,
              ]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          )}
          {railExpanded && hasBadge && (
            <View style={styles.tabletNavBadgeExpanded}>
              <Text style={styles.tabletNavBadgeText}>
                {item.badgeCount! > 99 ? "99+" : item.badgeCount}
              </Text>
            </View>
          )}
        </SpringPressable>
      );
    };

    return (
      <View style={styles.tabletOuterFrame}>
        {Platform.OS === "web" &&
          React.createElement(
            "a",
            { href: "#main-content", className: "ns-skip-link" },
            t("shell.skipToMain")
          )}
        <Animated.View
          role="navigation"
          aria-label={t("shell.mainNavA11y")}
          style={[
            styles.tabletRail,
            { width: railWidthAnim },
            railExpanded && styles.tabletRailExpanded,
          ]}
        >
          <View
            style={[
              styles.tabletBrandRow,
              railExpanded && styles.tabletBrandRowExpanded,
            ]}
          >
            <NeoScholaLogo size={44} variant="light" />
            {railExpanded && (
              <Text style={styles.tabletBrandTitle} numberOfLines={1}>
                NeoSchola
              </Text>
            )}
          </View>

          <ScrollView
            style={styles.tabletNavScroll}
            contentContainerStyle={[
              styles.tabletNavList,
              railExpanded && styles.tabletNavListExpanded,
            ]}
            showsVerticalScrollIndicator={false}
          >
            {railExpanded && (
              <Text style={styles.tabletNavGroupLabel}>
                {t("shell.groupMain")}
              </Text>
            )}
            {navItems.map(renderRailItem)}

            {Boolean(secondaryNavItems && secondaryNavItems.length > 0) && (
              <>
                <View
                  style={[
                    styles.tabletNavDivider,
                    railExpanded && styles.tabletNavDividerExpanded,
                  ]}
                />
                {railExpanded && (
                  <Text style={styles.tabletNavGroupLabel}>
                    {t("shell.groupMore")}
                  </Text>
                )}
                {secondaryNavItems!.map(renderRailItem)}
              </>
            )}
          </ScrollView>

          <View
            style={[
              styles.tabletRailFooter,
              railExpanded && styles.tabletRailFooterExpanded,
            ]}
          >
            <SpringPressable
              onPress={() => {
                hasManualRailToggle.current = true;
                setRailExpanded((prev) => !prev);
              }}
              style={[
                styles.tabletNavButton,
                railExpanded && styles.tabletNavButtonExpanded,
              ]}
              accessibilityRole="button"
              accessibilityState={{ expanded: railExpanded }}
              accessibilityLabel={
                railExpanded
                  ? t("shell.collapseNavA11y")
                  : t("shell.expandNavA11y")
              }
              tooltip={!railExpanded ? t("shell.expandNavA11y") : undefined}
              webDataAttrs={{ "data-ns-nav-item": "true" }}
            >
              <Ionicons
                name={railExpanded ? "chevron-back" : "chevron-forward"}
                size={20}
                color={bento.obsidianMuted}
              />
              {railExpanded && (
                <>
                  <Text style={styles.tabletNavLabel} numberOfLines={1}>
                    {t("shell.collapse")}
                  </Text>
                  {Platform.OS === "web" && (
                    <View style={styles.tabletKbdBadge}>
                      <Text style={styles.tabletKbdText}>[</Text>
                    </View>
                  )}
                </>
              )}
            </SpringPressable>

            <SpringPressable
              onPress={onLogout}
              style={[
                styles.tabletLogoutButton,
                railExpanded && styles.tabletNavButtonExpanded,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t("shell.logoutA11y")}
              tooltip={!railExpanded ? t("shell.logout") : undefined}
              webDataAttrs={{ "data-ns-nav-item": "true" }}
            >
              <Ionicons
                name="log-out-outline"
                size={22}
                color={bento.obsidianMuted}
              />
              {railExpanded && (
                <Text style={styles.tabletNavLabel} numberOfLines={1}>
                  {t("shell.logout")}
                </Text>
              )}
            </SpringPressable>
          </View>
        </Animated.View>

        <View
          role="main"
          nativeID="main-content"
          {...(Platform.OS === "web" ? ({ tabIndex: -1 } as any) : {})}
          style={styles.tabletContentArea}
        >
          <FadeSlideView transitionKey={activeKey} style={styles.fillArea}>
            {children}
          </FadeSlideView>
          {Boolean(floatingAction) && !hasPesanInRail && (
            <SpringPressable
              onPress={floatingAction!.onPress}
              style={[
                styles.floatingActionButton,
                styles.floatingActionTablet,
                floatingAction!.isActive && styles.floatingActionButtonActive,
              ]}
              accessibilityRole="button"
              accessibilityLabel={floatingAction!.accessibilityLabel}
              accessibilityState={{ selected: floatingAction!.isActive }}
            >
              <Ionicons
                name={
                  floatingAction!.isActive && floatingAction!.activeIcon
                    ? floatingAction!.activeIcon
                    : floatingAction!.icon
                }
                size={24}
                color={
                  floatingAction!.isActive
                    ? bento.creamBadge
                    : bento.obsidianForeground
                }
              />
              {!floatingAction!.isActive &&
                typeof floatingAction!.badgeCount === "number" &&
                floatingAction!.badgeCount > 0 && (
                  <View style={styles.floatingActionBadge}>
                    <Text style={styles.floatingActionBadgeText}>
                      {floatingAction!.badgeCount > 99
                        ? "99+"
                        : floatingAction!.badgeCount}
                    </Text>
                  </View>
                )}
            </SpringPressable>
          )}
        </View>
      </View>
    );
  }

  const dockBottom = Math.max(insets.bottom, 14);
  const contentInsets = { ...insets, top: 0 };

  return (
    <SafeAreaView edges={["top"]} style={styles.mobileContainer}>
      <SafeAreaInsetsContext.Provider value={contentInsets}>
        <View role="main" style={styles.mobileContentArea}>
          <FadeSlideView transitionKey={activeKey} style={styles.fillArea}>
            {children}
          </FadeSlideView>
        </View>
      </SafeAreaInsetsContext.Provider>

      {Boolean(floatingAction) && (
        <SpringPressable
          onPress={floatingAction!.onPress}
          style={[
            styles.floatingActionButton,
            styles.floatingActionMobile,
            { bottom: hideNav ? dockBottom : dockBottom + 76 },
            floatingAction!.isActive && styles.floatingActionButtonActive,
          ]}
          accessibilityRole="button"
          accessibilityLabel={floatingAction!.accessibilityLabel}
          accessibilityState={{ selected: floatingAction!.isActive }}
        >
          <Ionicons
            name={
              floatingAction!.isActive && floatingAction!.activeIcon
                ? floatingAction!.activeIcon
                : floatingAction!.icon
            }
            size={24}
            color={
              floatingAction!.isActive
                ? bento.creamBadge
                : bento.obsidianForeground
            }
          />
          {!floatingAction!.isActive &&
            typeof floatingAction!.badgeCount === "number" &&
            floatingAction!.badgeCount > 0 && (
              <View style={styles.floatingActionBadge}>
                <Text style={styles.floatingActionBadgeText}>
                  {floatingAction!.badgeCount > 99
                    ? "99+"
                    : floatingAction!.badgeCount}
                </Text>
              </View>
            )}
        </SpringPressable>
      )}

      {!hideNav && (
        <View
          role="navigation"
          aria-label={t("shell.mainNavA11y")}
          style={[styles.mobileDock, { bottom: dockBottom }]}
        >
          {Boolean(measuredDockActive) && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.mobileDockPill,
                {
                  width: dockPillW,
                  transform: [{ translateX: dockPillX }],
                },
              ]}
            />
          )}
          {mobileNavItems.map((item) => {
            const isActive = item.key === activeKey;
            const hasBadge =
              typeof item.badgeCount === "number" && item.badgeCount > 0;
            return (
              <SpringPressable
                key={item.key}
                onPress={() => onSelect(item.href)}
                onLayout={(e) => {
                  const { x, width: btnWidth } = e.nativeEvent.layout;
                  setDockItemLayouts((prev) =>
                    prev[item.key]?.x === x && prev[item.key]?.width === btnWidth
                      ? prev
                      : { ...prev, [item.key]: { x, width: btnWidth } }
                  );
                }}
                style={styles.mobileDockButton}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={item.accessibilityLabel || item.label}
              >
                <View style={styles.tabletNavIconWrap}>
                  <Ionicons
                    name={isActive ? item.activeIcon : item.icon}
                    size={22}
                    color={
                      isActive
                        ? bento.obsidianForeground
                        : bento.obsidianMuted
                    }
                  />
                  {hasBadge && (
                    <View style={styles.mobileDockBadge}>
                      <Text style={styles.tabletNavBadgeText}>
                        {item.badgeCount! > 99 ? "99+" : item.badgeCount}
                      </Text>
                    </View>
                  )}
                </View>
                <View
                  style={[
                    styles.mobileActiveDot,
                    isActive && styles.mobileActiveDotVisible,
                  ]}
                />
              </SpringPressable>
            );
          })}
        </View>
      )}
    </SafeAreaView>
  );
}

export interface TopUtilityBarProps {
  title: string;
  subtitle?: string;
  leftAction?: React.ReactNode;
  rightAction?: React.ReactNode;
  noHorizontalPadding?: boolean;
  onPressNotifications?: () => void;
  unreadCount?: number;
  onPressAnnouncements?: () => void;
  profileName?: string;
  onPressProfile?: () => void;
}

export function TopUtilityBar({
  title,
  subtitle,
  leftAction,
  rightAction,
  noHorizontalPadding = false,
  onPressNotifications,
  unreadCount = 0,
  onPressAnnouncements,
  profileName,
  onPressProfile,
}: TopUtilityBarProps) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const reducedMotion = useReducedMotion();
  const firstName = profileName
    ? profileName.trim().split(/\s+/)[0]
    : t("topBar.profileFallback");
  const bellSwing = useRef(new Animated.Value(0)).current;
  const prevUnreadRef = useRef(0);

  useEffect(() => {
    if (unreadCount > prevUnreadRef.current && !reducedMotion) {
      bellSwing.setValue(0);
      Animated.sequence([
        Animated.timing(bellSwing, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(bellSwing, { toValue: -0.8, duration: 100, useNativeDriver: true }),
        Animated.timing(bellSwing, { toValue: 0.45, duration: 90, useNativeDriver: true }),
        Animated.timing(bellSwing, { toValue: 0, duration: 90, useNativeDriver: true }),
      ]).start();
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount, reducedMotion, bellSwing]);

  const bellRotate = bellSwing.interpolate({
    inputRange: [-1, 1],
    outputRange: ["-14deg", "14deg"],
  });

  const dynamicBarPadding = {
    paddingHorizontal: noHorizontalPadding
      ? 0
      : isTablet
      ? layout.tabletPaddingX
      : layout.mobilePaddingX,
    paddingTop: isTablet ? 20 : 10,
    paddingBottom: 6,
    gap: 12,
  };

  const hasRightActions = Boolean(
    rightAction ||
      onPressAnnouncements ||
      onPressNotifications ||
      profileName ||
      onPressProfile
  );

  return (
    <View role="banner" style={[styles.topUtilityBar, dynamicBarPadding]}>
      <View
        style={[
          styles.topUtilityLeft,
          !hasRightActions && styles.topUtilityLeftFull,
        ]}
      >
        {Boolean(leftAction) && (
          <View style={styles.topUtilityLeftAction}>{leftAction}</View>
        )}
        <View style={styles.topUtilityTextGroup}>
          <Text
            {...headingAria(1)}
            style={styles.topUtilityTitle}
            numberOfLines={1}
          >
            {title}
          </Text>
          {Boolean(subtitle) && (
            <Text style={styles.topUtilitySubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>

      {hasRightActions && (
        <View style={styles.topUtilityRight}>
          {rightAction}

          {Boolean(onPressAnnouncements) && (
            <SpringPressable
              onPress={onPressAnnouncements}
              style={styles.utilityIconButton}
              accessibilityRole="button"
              accessibilityLabel={t("topBar.announcementsA11y")}
            >
              <Ionicons
                name="megaphone-outline"
                size={20}
                color={shadcn.foreground}
              />
            </SpringPressable>
          )}

          {Boolean(onPressNotifications) && (
            <SpringPressable
              onPress={onPressNotifications}
              style={styles.utilityIconButton}
              accessibilityRole="button"
              accessibilityLabel={
                unreadCount > 0
                  ? t("topBar.notificationsUnreadA11y", { count: unreadCount })
                  : t("topBar.notificationsA11y")
              }
            >
              <Animated.View style={{ transform: [{ rotate: bellRotate }] }}>
                <Ionicons
                  name="notifications-outline"
                  size={20}
                  color={shadcn.foreground}
                />
              </Animated.View>
              {unreadCount > 0 && <View style={styles.notificationDot} />}
            </SpringPressable>
          )}

          {(Boolean(profileName) || Boolean(onPressProfile)) &&
            (isTablet ? (
              <SpringPressable
                onPress={onPressProfile}
                style={styles.profilePill}
                accessibilityRole="button"
                accessibilityLabel={t("topBar.profileA11y")}
                disabled={!onPressProfile}
              >
                <Avatar name={profileName || t("topBar.userFallback")} size="sm" />
                <Text style={styles.profilePillName} numberOfLines={1}>
                  {firstName}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={16}
                  color={bento.pastelMutedText}
                />
              </SpringPressable>
            ) : (
              <SpringPressable
                onPress={onPressProfile}
                style={styles.utilityIconButton}
                accessibilityRole="button"
                accessibilityLabel={t("topBar.profileA11y")}
                disabled={!onPressProfile}
              >
                <Avatar name={profileName || t("topBar.userFallback")} size="sm" />
              </SpringPressable>
            ))}
        </View>
      )}
    </View>
  );
}

export interface PastelStatCardProps {
  tone: "iceBlue" | "lavender" | "mint" | "butter";
  value: string;
  label: string;
  trendText?: string;
  icon: keyof typeof Ionicons.glyphMap;
  compact?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function PastelStatCard({
  tone,
  value,
  label,
  trendText,
  icon,
  compact = false,
  onPress,
  accessibilityLabel,
  style,
}: PastelStatCardProps) {
  const getToneBackground = () => {
    switch (tone) {
      case "iceBlue":
        return bento.iceBlue;
      case "lavender":
        return bento.lavender;
      case "mint":
        return bento.mint;
      case "butter":
        return bento.butter;
    }
  };

  const getTrendTextColor = () => {
    switch (tone) {
      case "iceBlue":
        return bento.iceBlueText;
      case "lavender":
        return bento.lavenderText;
      case "mint":
        return bento.mintText;
      case "butter":
        return bento.butterText;
    }
  };

  if (onPress) {
    return (
      <SpringPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        style={[styles.statCardTouchWrapper, style]}
      >
        <View
          style={[
            styles.statCardContainer,
            compact && styles.statCardContainerCompact,
            styles.statCardFillInner,
            { backgroundColor: getToneBackground() },
          ]}
        >
          <View style={styles.statCardTextBlock}>
            <RollingNumber value={value} style={styles.statCardValue} numberOfLines={1} />
            <Text style={styles.statCardLabel} numberOfLines={1}>
              {label}
            </Text>
          </View>

          <View
            style={[
              styles.statCardBottomRow,
              compact && styles.statCardBottomRowCompact,
            ]}
          >
            <View
              style={[
                styles.statCardIconBox,
                compact && styles.statCardIconBoxCompact,
              ]}
            >
              <Ionicons
                name={icon}
                size={compact ? 15 : 18}
                color={shadcn.foreground}
              />
            </View>
            {Boolean(trendText) && (
              <Text
                numberOfLines={2}
                style={[
                  styles.statCardTrendText,
                  compact && styles.statCardTrendTextCompact,
                  { color: getTrendTextColor() },
                ]}
              >
                {trendText}
              </Text>
            )}
          </View>
        </View>
      </SpringPressable>
    );
  }

  return (
    <View
      style={[
        styles.statCardContainer,
        compact && styles.statCardContainerCompact,
        { backgroundColor: getToneBackground() },
        style,
      ]}
    >
      <View style={styles.statCardTextBlock}>
        <RollingNumber value={value} style={styles.statCardValue} numberOfLines={1} />
        <Text style={styles.statCardLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>

      <View
        style={[
          styles.statCardBottomRow,
          compact && styles.statCardBottomRowCompact,
        ]}
      >
        <View
          style={[
            styles.statCardIconBox,
            compact && styles.statCardIconBoxCompact,
          ]}
        >
          <Ionicons
            name={icon}
            size={compact ? 15 : 18}
            color={shadcn.foreground}
          />
        </View>
        {Boolean(trendText) && (
          <Text
            numberOfLines={2}
            style={[
              styles.statCardTrendText,
              compact && styles.statCardTrendTextCompact,
              { color: getTrendTextColor() },
            ]}
          >
            {trendText}
          </Text>
        )}
      </View>
    </View>
  );
}

export interface TrendPoint {
  label: string;
  value: number;
}

export interface PeriodOption {
  key: string;
  label: string;
}

export interface MiniTrendChartProps {
  heroValue: string;
  heroLabel: string;
  calloutText?: string;
  points: TrendPoint[];
  periods?: PeriodOption[];
  activePeriod?: string;
  onPeriodChange?: (key: string) => void;
  style?: StyleProp<ViewStyle>;
}

export function MiniTrendChart({
  heroValue,
  heroLabel,
  calloutText,
  points,
  periods,
  activePeriod,
  onPeriodChange,
  style,
}: MiniTrendChartProps) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const [selectedBarIndex, setSelectedBarIndex] = useState<number | null>(null);
  const [periodLayouts, setPeriodLayouts] = useState<
    Record<string, { x: number; width: number }>
  >({});

  const thumbX = useRef(new Animated.Value(0)).current;
  const thumbW = useRef(new Animated.Value(0)).current;
  const thumbInitialized = useRef(false);

  const barAnimsRef = useRef<Animated.Value[]>([]);
  if (barAnimsRef.current.length !== points.length) {
    barAnimsRef.current = points.map(
      (_, i) => barAnimsRef.current[i] ?? new Animated.Value(4)
    );
  }

  const maxValue =
    points.length > 0 ? Math.max(...points.map((p) => p.value), 1) : 1;

  useEffect(() => {
    setSelectedBarIndex(null);
  }, [activePeriod]);

  useEffect(() => {
    if (points.length === 0) return;
    const animations = points.map((point, index) => {
      const isZero = point.value === 0;
      const targetHeight = isZero
        ? 4
        : Math.max((point.value / maxValue) * 52, 6);
      const anim = barAnimsRef.current[index];
      if (reducedMotion) {
        anim.setValue(targetHeight);
        return null;
      }
      anim.setValue(4);
      return Animated.spring(anim, {
        toValue: targetHeight,
        ...MOTION.springGlide,
        useNativeDriver: false,
      });
    });

    if (reducedMotion) return;
    const validAnims = animations.filter(
      (a): a is Animated.CompositeAnimation => a !== null
    );
    const composite = Animated.stagger(25, validAnims);
    composite.start();
    return () => composite.stop();
  }, [points, activePeriod, maxValue, reducedMotion]);

  const activePeriodLayout = activePeriod
    ? periodLayouts[activePeriod]
    : undefined;

  useEffect(() => {
    if (!activePeriodLayout) return;
    if (!thumbInitialized.current || reducedMotion) {
      thumbX.setValue(activePeriodLayout.x);
      thumbW.setValue(activePeriodLayout.width);
      thumbInitialized.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(thumbX, {
        toValue: activePeriodLayout.x,
        ...MOTION.springGlide,
        useNativeDriver: false,
      }),
      Animated.spring(thumbW, {
        toValue: activePeriodLayout.width,
        ...MOTION.springGlide,
        useNativeDriver: false,
      }),
    ]).start();
  }, [activePeriodLayout, reducedMotion, thumbW, thumbX]);

  const selectedPoint =
    selectedBarIndex !== null && points[selectedBarIndex]
      ? points[selectedBarIndex]
      : null;
  const displayedCallout = selectedPoint
    ? `${selectedPoint.label}: ${selectedPoint.value}${
        heroValue.includes("%") ? "%" : ""
      }`
    : calloutText;

  const sparklineWidthRef = useRef(0);
  const pointsCountRef = useRef(points.length);
  pointsCountRef.current = points.length;

  const selectIndexByX = (localX: number) => {
    const count = pointsCountRef.current;
    const widthVal = sparklineWidthRef.current;
    if (count <= 0 || widthVal <= 0) return;
    const clamped = Math.max(0, Math.min(widthVal - 1, localX));
    const idx = Math.min(count - 1, Math.floor((clamped / widthVal) * count));
    setSelectedBarIndex((prev) => (prev === idx ? prev : idx));
  };

  const scrubPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          pointsCountRef.current > 1 &&
          Math.abs(gesture.dx) > 6 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderGrant: (evt) => {
          selectIndexByX(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => {
          selectIndexByX(evt.nativeEvent.locationX);
        },
      }),
    []
  );

  return (
    <View style={[styles.trendCard, style]}>
      <View style={styles.trendHeader}>
        <View style={styles.trendHeroGroup}>
          <RollingNumber value={heroValue} style={styles.trendHeroValue} />
          <Text style={styles.trendHeroLabel}>{heroLabel}</Text>
        </View>

        {Boolean(displayedCallout) && (
          <View style={styles.trendCalloutPill}>
            <Text style={styles.trendCalloutText}>{displayedCallout}</Text>
          </View>
        )}
      </View>

      <View
        style={styles.sparklineContainer}
        onLayout={(e) => {
          sparklineWidthRef.current = e.nativeEvent.layout.width;
        }}
        {...scrubPanResponder.panHandlers}
      >
        {points.length === 0 ? (
          <View style={styles.sparklineEmptyContainer}>
            <Text style={styles.sparklineEmptyText}>
              {t("trend.empty")}
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.sparklineScroll}
            contentContainerStyle={styles.sparklineScrollContent}
          >
            {points.map((point, index) => {
              const isLast = index === points.length - 1;
              const isZero = point.value === 0;
              const isSelected = selectedBarIndex === index;
              const barAnim = barAnimsRef.current[index];

              return (
                <Pressable
                  key={point.label + index}
                  onPress={() =>
                    setSelectedBarIndex((prev) => (prev === index ? null : index))
                  }
                  style={styles.sparklineBarColumn}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${point.label}: ${point.value}`}
                >
                  <Animated.View
                    style={[
                      styles.sparklineBar,
                      {
                        height: barAnim,
                        backgroundColor: isZero
                          ? "#64748B"
                          : isSelected || (selectedBarIndex === null && isLast)
                          ? bento.iceBlueActive
                          : bento.iceBlueBar,
                      },
                    ]}
                  />
                  <Text style={styles.sparklineBarLabel}>{point.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      {Boolean(periods && periods.length > 0) && (
        <View style={styles.periodSwitcherRow}>
          {Boolean(activePeriodLayout) && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.periodSlidingThumb,
                {
                  width: thumbW,
                  transform: [{ translateX: thumbX }],
                },
              ]}
            />
          )}
          {periods?.map((period) => {
            const isActive = period.key === activePeriod;
            return (
              <SpringPressable
                key={period.key}
                onPress={() => onPeriodChange?.(period.key)}
                onLayout={(e) => {
                  const { x, width: btnWidth } = e.nativeEvent.layout;
                  setPeriodLayouts((prev) =>
                    prev[period.key]?.x === x &&
                    prev[period.key]?.width === btnWidth
                      ? prev
                      : { ...prev, [period.key]: { x, width: btnWidth } }
                  );
                }}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={[
                  styles.periodButton,
                  isActive
                    ? activePeriodLayout
                      ? styles.periodButtonActiveTransparent
                      : styles.periodButtonActive
                    : styles.periodButtonInactive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={period.label}
              >
                <Text
                  style={[
                    styles.periodButtonText,
                    isActive
                      ? styles.periodButtonTextActive
                      : styles.periodButtonTextInactive,
                  ]}
                >
                  {period.label}
                </Text>
              </SpringPressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

export interface DarkActionCardProps {
  eyebrow?: string;
  title: string;
  description: string;
  ctaLabel: string;
  onPress: () => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function DarkActionCard({
  eyebrow,
  title,
  description,
  ctaLabel,
  onPress,
  compact = false,
  style,
}: DarkActionCardProps) {
  return (
    <View
      style={[
        styles.darkActionCard,
        compact && styles.darkActionCardCompact,
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.darkActionAccentOne,
          compact && styles.darkActionAccentOneCompact,
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.darkActionAccentTwo,
          compact && styles.darkActionAccentTwoCompact,
        ]}
      />

      <View>
        {Boolean(eyebrow) && (
          <View
            style={[
              styles.darkActionEyebrowContainer,
              compact && styles.darkActionEyebrowCompact,
            ]}
          >
            <Text style={styles.darkActionEyebrowText}>{eyebrow}</Text>
          </View>
        )}

        <Text
          numberOfLines={compact ? 2 : undefined}
          style={[
            styles.darkActionTitle,
            compact && styles.darkActionTitleCompact,
          ]}
        >
          {title}
        </Text>
        <Text
          numberOfLines={compact ? 2 : undefined}
          style={[
            styles.darkActionDescription,
            compact && styles.darkActionDescriptionCompact,
          ]}
        >
          {description}
        </Text>
      </View>

      <SpringPressable
        onPress={onPress}
        style={[
          styles.darkActionCtaButton,
          compact && styles.darkActionCtaButtonCompact,
        ]}
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
      >
        <Text style={styles.darkActionCtaText}>{ctaLabel}</Text>
      </SpringPressable>
    </View>
  );
}

export interface UrgentAnnouncementBannerProps {
  title: string;
  content: string;
  category: string;
  isUrgent?: boolean;
  dateLabel?: string;
  onPress: () => void;
  onDismiss: () => void;
  style?: StyleProp<ViewStyle>;
}

export function UrgentAnnouncementBanner({
  title,
  content,
  category,
  isUrgent = false,
  dateLabel,
  onPress,
  onDismiss,
  style,
}: UrgentAnnouncementBannerProps) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const entranceOpacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const entranceY = useRef(new Animated.Value(reducedMotion ? 0 : -6)).current;
  const entranceScale = useRef(new Animated.Value(1)).current;
  const isClosingRef = useRef(false);

  useEffect(() => {
    isClosingRef.current = false;
    entranceScale.setValue(1);
    if (reducedMotion) {
      entranceOpacity.setValue(1);
      entranceY.setValue(0);
      return;
    }
    entranceOpacity.setValue(0);
    entranceY.setValue(-6);
    Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 1,
        duration: 240,
        easing: MOTION.easeOutExpo,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(entranceY, {
        toValue: 0,
        duration: 240,
        easing: MOTION.easeOutExpo,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();
  }, [title, content, entranceOpacity, entranceY, entranceScale, reducedMotion]);

  const handleDismiss = () => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    if (reducedMotion) {
      onDismiss();
      return;
    }
    Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 0,
        duration: MOTION.duration.exit,
        easing: MOTION.easeInQuick,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(entranceY, {
        toValue: -8,
        duration: MOTION.duration.exit,
        easing: MOTION.easeInQuick,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(entranceScale, {
        toValue: 0.97,
        duration: MOTION.duration.exit,
        easing: MOTION.easeInQuick,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  const pillLabel = isUrgent
    ? t("banner.urgent")
    : category || t("banner.recent");

  return (
    <Animated.View
      style={[
        styles.urgentBannerContainer,
        isUrgent
          ? styles.urgentBannerDark
          : styles.urgentBannerButter,
        {
          opacity: entranceOpacity,
          transform: [
            { translateY: entranceY },
            { scale: entranceScale },
          ],
        },
        style,
      ]}
    >
      <SpringPressable
        onPress={onPress}
        style={styles.urgentBannerMainPress}
        accessibilityRole="button"
        accessibilityLabel={t("banner.openA11y", { title })}
      >
        <View
          style={[
            styles.urgentBannerIconBox,
            isUrgent
              ? styles.urgentBannerIconBoxDark
              : styles.urgentBannerIconBoxLight,
          ]}
        >
          <Ionicons
            name={isUrgent ? "alert-circle-outline" : "megaphone-outline"}
            size={18}
            color={isUrgent ? bento.iceBlueCta : bento.butterText}
          />
        </View>

        <View style={styles.urgentBannerBody}>
          <View style={styles.urgentBannerTopRow}>
            <View
              style={[
                styles.urgentBannerPill,
                isUrgent
                  ? styles.urgentBannerPillUrgent
                  : styles.urgentBannerPillRecent,
              ]}
            >
              <Text
                style={[
                  styles.urgentBannerPillText,
                  isUrgent
                    ? styles.urgentBannerPillTextUrgent
                    : styles.urgentBannerPillTextRecent,
                ]}
              >
                {pillLabel}
              </Text>
            </View>
            {Boolean(dateLabel) && (
              <Text
                style={[
                  styles.urgentBannerDate,
                  isUrgent
                    ? styles.urgentBannerMutedDark
                    : styles.urgentBannerMutedLight,
                ]}
                numberOfLines={1}
              >
                {dateLabel}
              </Text>
            )}
          </View>

          <Text
            style={[
              styles.urgentBannerTitle,
              isUrgent
                ? styles.urgentBannerTitleDark
                : styles.urgentBannerTitleLight,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>

          <Text
            style={[
              styles.urgentBannerContent,
              isUrgent
                ? styles.urgentBannerMutedDark
                : styles.urgentBannerMutedLight,
            ]}
            numberOfLines={2}
          >
            {content}
          </Text>

          <Text
            style={[
              styles.urgentBannerActionLink,
              isUrgent
                ? styles.urgentBannerActionDark
                : styles.urgentBannerActionLight,
            ]}
          >
            {t("banner.readMore")}
          </Text>
        </View>
      </SpringPressable>

      <SpringPressable
        onPress={handleDismiss}
        style={styles.urgentBannerCloseBtn}
        accessibilityRole="button"
        accessibilityLabel={t("banner.dismissA11y")}
      >
        <Ionicons
          name="close"
          size={18}
          color={isUrgent ? bento.obsidianForeground : shadcn.foreground}
        />
      </SpringPressable>
    </Animated.View>
  );
}

export interface DarkIconRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  rightPrimary?: string;
  rightSecondary?: string;
  rightSecondaryTone?: "success" | "danger" | "warning" | "info" | "neutral";
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function DarkIconRow({
  icon,
  title,
  subtitle,
  rightPrimary,
  rightSecondary,
  rightSecondaryTone = "neutral",
  onPress,
  accessibilityLabel,
}: DarkIconRowProps) {
  const getRightSecondaryColor = () => {
    switch (rightSecondaryTone) {
      case "success":
        return shadcn.status.success.text;
      case "danger":
        return shadcn.status.danger.text;
      case "warning":
        return shadcn.status.warning.text;
      case "info":
        return shadcn.status.info.text;
      case "neutral":
      default:
        return bento.pastelMutedText;
    }
  };

  const rowContent = (
    <View style={styles.iconRowContent}>
      <View style={styles.iconRowBox}>
        <Ionicons name={icon} size={20} color={bento.obsidianForeground} />
      </View>

      <View style={styles.iconRowMiddle}>
        <Text style={styles.iconRowTitle} numberOfLines={1}>
          {title}
        </Text>
        {Boolean(subtitle) && (
          <Text style={styles.iconRowSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>

      {(Boolean(rightPrimary) || Boolean(rightSecondary)) && (
        <View style={styles.iconRowRight}>
          {Boolean(rightPrimary) && (
            <Text style={styles.iconRowRightPrimary}>{rightPrimary}</Text>
          )}
          {Boolean(rightSecondary) && (
            <Text
              style={[
                styles.iconRowRightSecondary,
                { color: getRightSecondaryColor() },
              ]}
            >
              {rightSecondary}
            </Text>
          )}
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <SpringPressable
        onPress={onPress}
        style={styles.iconRowTouchContainer}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
      >
        {rowContent}
      </SpringPressable>
    );
  }

  return <View style={styles.iconRowContainer}>{rowContent}</View>;
}

const styles = StyleSheet.create({
  fillArea: {
    flex: 1,
  },
  tabletOuterFrame: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "#F8F9FA",
  },
  tabletRail: {
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 20,
    overflow: "hidden",
    borderRightWidth: 1,
    borderRightColor: "#232327",
  },
  tabletRailExpanded: {
    alignItems: "flex-start",
    paddingHorizontal: 12,
  },
  tabletNavScroll: {
    flex: 1,
    width: "100%",
    marginTop: 20,
    marginBottom: 12,
  },
  tabletNavGroupLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: bento.obsidianMuted,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 2,
  },
  tabletNavDivider: {
    width: 28,
    height: 1,
    backgroundColor: "#232327",
    marginVertical: 6,
  },
  tabletNavDividerExpanded: {
    width: "100%",
  },
  tabletBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  tabletBrandRowExpanded: {
    width: "100%",
    paddingHorizontal: 2,
  },

  tabletBrandTitle: {
    fontSize: typography.size.base,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    flexShrink: 1,
  },
  tabletNavList: {
    position: "relative",
    alignItems: "center",
    gap: spacing.sm,
  },
  tabletNavListExpanded: {
    width: "100%",
    alignItems: "stretch",
  },
  tabletRailActiveAccent: {
    position: "absolute",
    left: 0,
    top: 11,
    width: 3,
    height: 20,
    borderRadius: radius.full,
    backgroundColor: bento.iceBlueCta,
  },
  tabletNavButton: {
    position: "relative",
    width: 44,
    height: 44,
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  tabletNavButtonExpanded: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "flex-start",
    paddingHorizontal: 12,
    gap: 10,
  },
  tabletNavButtonActive: {
    backgroundColor: bento.obsidianHover,
    borderWidth: 1,
    borderColor: bento.obsidianActiveBorder,
  },
  tabletNavIconWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  tabletNavLabel: {
    flex: 1,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
    color: bento.obsidianMuted,
  },
  tabletNavLabelActive: {
    color: bento.obsidianForeground,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
  },
  tabletNavBadgeCollapsed: {
    position: "absolute",
    top: -6,
    right: -8,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: bento.iceBlueCta,
    alignItems: "center",
    justifyContent: "center",
  },
  tabletNavBadgeExpanded: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.full,
    backgroundColor: bento.iceBlueCta,
    alignItems: "center",
    justifyContent: "center",
  },
  tabletNavBadgeText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: bento.obsidian,
  },
  tabletKbdBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
    backgroundColor: bento.obsidianHover,
    alignItems: "center",
    justifyContent: "center",
  },
  tabletKbdText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: bento.obsidianMuted,
  },
  mobileDockBadge: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: bento.iceBlueCta,
    alignItems: "center",
    justifyContent: "center",
  },
  tabletRailFooter: {
    alignItems: "center",
    gap: spacing.xs,
  },
  tabletRailFooterExpanded: {
    width: "100%",
    alignItems: "stretch",
  },
  tabletLogoutButton: {
    width: 44,
    height: 44,
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  tabletContentArea: {
    flex: 1,
    minWidth: 0,
    position: "relative",
    backgroundColor: bento.warmCanvas,
    borderRadius: 0,
    overflow: "hidden",
  },

  floatingActionButton: {
    width: 54,
    height: 54,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: bento.obsidian,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
    shadowColor: bento.obsidian,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 8,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 8px 24px rgba(20, 20, 22, 0.28)",
        } as any)
      : {}),
  },
  floatingActionButtonActive: {
    borderWidth: 2,
    borderColor: bento.creamBadge,
  },
  floatingActionTablet: {
    position: "absolute",
    right: 24,
    bottom: 24,
    zIndex: 35,
  },
  floatingActionMobile: {
    position: "absolute",
    right: 16,
    zIndex: 35,
  },
  floatingActionBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: shadcn.destructive,
    alignItems: "center",
    justifyContent: "center",
  },
  floatingActionBadgeText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: "#FFFFFF",
  },

  mobileContainer: {
    flex: 1,
    position: "relative",
    backgroundColor: bento.surface,
  },
  mobileContentArea: {
    flex: 1,
  },
  mobileDock: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 30,
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 12,
    shadowColor: bento.obsidian,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 12,
  },
  mobileDockPill: {
    position: "absolute",
    left: 0,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: bento.obsidianHover,
  },
  mobileDockButton: {
    width: 44,
    height: 44,
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileActiveDot: {
    width: 4,
    height: 4,
    borderRadius: shapes.micro,
    backgroundColor: "transparent",
    marginTop: 2,
  },
  mobileActiveDotVisible: {
    backgroundColor: bento.iceBlueCta,
  },

  // TopUtilityBar
  topUtilityBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "transparent",
    minHeight: 56,
  },
  topUtilityLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: spacing.md,
  },
  topUtilityLeftFull: {
    marginRight: 0,
  },
  topUtilityLeftAction: {
    marginRight: spacing.sm,
  },
  topUtilityTextGroup: {
    flex: 1,
  },
  topUtilityTitle: {
    fontSize: typography.size.xxl,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    letterSpacing: -0.5,
    color: shadcn.foreground,
  },
  topUtilitySubtitle: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  topUtilityRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  utilityIconButton: {
    width: 44,
    height: 44,
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  notificationDot: {
    width: 8,
    height: 8,
    borderRadius: shapes.micro,
    backgroundColor: shadcn.destructive,
    position: "absolute",
    top: 10,
    right: 10,
  },
  profilePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: bento.pillSurface,
    borderRadius: radius.full,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  profilePillName: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    marginHorizontal: 6,
    maxWidth: 90,
  },

  // PastelStatCard
  statCardTouchWrapper: {
    minHeight: touchTarget.minHeight,
    minWidth: 0,
  },
  statCardFillInner: {
    flex: 1,
    width: "100%",
    height: "100%",
    minWidth: 0,
  },
  statCardContainer: {
    minHeight: 164,
    minWidth: 0,
    padding: 20,
    justifyContent: "space-between",
    borderRadius: radius.xl,
    borderWidth: 0,
    overflow: "hidden",
  },
  statCardTextBlock: {
    minWidth: 0,
  },
  statCardValue: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  statCardLabel: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 4,
  },
  statCardBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    minWidth: 0,
  },
  statCardIconBox: {
    width: 36,
    height: 36,
    borderRadius: shapes.inset,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  statCardTrendText: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
    marginLeft: spacing.sm,
    textAlign: "right",
  },
  statCardContainerCompact: {
    minHeight: 120,
    padding: 12,
  },
  statCardBottomRowCompact: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "flex-start",
    gap: 6,
    marginTop: 10,
  },
  statCardIconBoxCompact: {
    width: 28,
    height: 28,
    borderRadius: shapes.menuItem,
  },
  statCardTrendTextCompact: {
    marginLeft: 0,
    textAlign: "left",
    lineHeight: 16,
  },

  // MiniTrendChart
  trendCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 232,
    padding: 24,
    justifyContent: "space-between",
    backgroundColor: bento.iceBlue,
    borderRadius: radius.xxl,
    borderWidth: 0,
  },
  trendHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  trendHeroGroup: {
    flex: 1,
  },
  trendHeroValue: {
    fontSize: 28,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  trendHeroLabel: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  trendCalloutPill: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  trendCalloutText: {
    color: bento.obsidianForeground,
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
  },
  sparklineContainer: {
    height: 76,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginVertical: spacing.lg,
  },
  sparklineScroll: {
    flex: 1,
    height: "100%",
  },
  sparklineScrollContent: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  sparklineEmptyContainer: {
    flex: 1,
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  sparklineEmptyText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
    textAlign: "center",
  },
  sparklineBarColumn: {
    alignItems: "center",
    flex: 1,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    height: "100%",
    justifyContent: "flex-end",
  },
  sparklineBar: {
    width: 18,
    borderRadius: shapes.badge,
  },
  sparklineBarLabel: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
    marginTop: 4,
    textAlign: "center",
  },
  periodSwitcherRow: {
    position: "relative",
    flexDirection: "row",
    alignSelf: "flex-start",
    backgroundColor: bento.pillSurface,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
    marginTop: 4,
  },
  periodSlidingThumb: {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  periodButton: {
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  periodButtonActive: {
    backgroundColor: bento.obsidian,
  },
  periodButtonActiveTransparent: {
    backgroundColor: "transparent",
  },
  periodButtonInactive: {
    backgroundColor: "transparent",
  },
  periodButtonText: {
    fontSize: typography.size.xs,
  },
  periodButtonTextActive: {
    color: bento.obsidianForeground,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
  },
  periodButtonTextInactive: {
    color: bento.pastelMutedText,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
  },

  // DarkActionCard
  darkActionCard: {
    minHeight: 176,
    padding: 20,
    justifyContent: "space-between",
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    overflow: "hidden",
    position: "relative",
  },
  darkActionCardCompact: {
    minHeight: undefined,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: radius.xl,
  },
  darkActionAccentOne: {
    position: "absolute",
    right: -30,
    bottom: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
  },
  darkActionAccentOneCompact: {
    right: -24,
    bottom: -24,
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  darkActionAccentTwo: {
    position: "absolute",
    right: -50,
    bottom: -50,
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
  },
  darkActionAccentTwoCompact: {
    right: -38,
    bottom: -38,
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  darkActionEyebrowContainer: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: bento.obsidianForeground,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 10,
  },
  darkActionEyebrowCompact: {
    marginBottom: 6,
  },
  darkActionEyebrowText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  darkActionTitle: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    letterSpacing: -0.3,
  },
  darkActionTitleCompact: {
    fontSize: typography.size.base,
    lineHeight: 22,
  },
  darkActionDescription: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    lineHeight: typography.lineHeight.sm,
    color: bento.obsidianMuted,
    marginTop: 6,
    marginBottom: spacing.lg,
  },
  darkActionDescriptionCompact: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
    marginBottom: 12,
  },
  darkActionCtaButton: {
    backgroundColor: bento.iceBlueCta,
    borderRadius: radius.full,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.xl,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  darkActionCtaButtonCompact: {
    paddingHorizontal: spacing.lg,
  },
  darkActionCtaText: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },

  // UrgentAnnouncementBanner
  urgentBannerContainer: {
    borderRadius: radius.xl,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  urgentBannerDark: {
    backgroundColor: bento.obsidian,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
  },
  urgentBannerButter: {
    backgroundColor: bento.butter,
    borderWidth: 0,
  },
  urgentBannerMainPress: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  urgentBannerIconBox: {
    width: 36,
    height: 36,
    borderRadius: shapes.inset,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  urgentBannerIconBoxDark: {
    backgroundColor: bento.obsidianHover,
  },
  urgentBannerIconBoxLight: {
    backgroundColor: bento.surface,
  },
  urgentBannerBody: {
    flex: 1,
    gap: 3,
  },
  urgentBannerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 1,
  },
  urgentBannerPill: {
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  urgentBannerPillUrgent: {
    backgroundColor: shadcn.destructive,
  },
  urgentBannerPillRecent: {
    backgroundColor: bento.surface,
  },
  urgentBannerPillText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
  },
  urgentBannerPillTextUrgent: {
    color: shadcn.destructiveForeground,
  },
  urgentBannerPillTextRecent: {
    color: bento.butterText,
  },
  urgentBannerDate: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.regular,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  urgentBannerTitle: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
  },
  urgentBannerTitleDark: {
    color: bento.obsidianForeground,
  },
  urgentBannerTitleLight: {
    color: shadcn.foreground,
  },
  urgentBannerContent: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    lineHeight: 18,
  },
  urgentBannerMutedDark: {
    color: bento.obsidianMuted,
  },
  urgentBannerMutedLight: {
    color: bento.pastelMutedText,
  },
  urgentBannerActionLink: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    marginTop: 2,
  },
  urgentBannerActionDark: {
    color: bento.iceBlueCta,
  },
  urgentBannerActionLight: {
    color: bento.butterText,
  },
  urgentBannerCloseBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    marginTop: -6,
    marginRight: -6,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },

  // DarkIconRow
  iconRowTouchContainer: {
    minHeight: 64,
    justifyContent: "center",
  },
  iconRowContainer: {
    minHeight: 64,
    justifyContent: "center",
  },
  iconRowContent: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  iconRowBox: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "center",
  },
  iconRowMiddle: {
    flex: 1,
    flexShrink: 1,
    marginLeft: spacing.md,
  },
  iconRowTitle: {
    fontSize: 15,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  iconRowSubtitle: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  iconRowRight: {
    alignItems: "flex-end",
    marginLeft: spacing.sm,
  },
  iconRowRightPrimary: {
    fontSize: 15,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  iconRowRightSecondary: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
  },
});
