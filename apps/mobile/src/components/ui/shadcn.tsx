import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  LayoutChangeEvent,
  View,
  Text,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextStyle,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { breakpoints, shadcn, shadows, radius, spacing, typography, touchTarget } from "../../theme/tokens";
import { MOTION, SpringPressable, useReducedMotion } from "./motion";

export interface CardHeaderProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function CardHeader({ children, style }: CardHeaderProps) {
  return <View style={[styles.cardHeader, style]}>{children}</View>;
}

export interface CardTitleProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}

export function CardTitle({ children, style }: CardTitleProps) {
  return <Text style={[styles.cardTitle, style]}>{children}</Text>;
}

export interface CardDescriptionProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}

export function CardDescription({ children, style }: CardDescriptionProps) {
  return <Text style={[styles.cardDescription, style]}>{children}</Text>;
}

export interface CardContentProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function CardContent({ children, style }: CardContentProps) {
  return <View style={[styles.cardContent, style]}>{children}</View>;
}

export interface CardFooterProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function CardFooter({ children, style }: CardFooterProps) {
  return <View style={[styles.cardFooter, style]}>{children}</View>;
}

export interface LabelProps {
  children: React.ReactNode;
  required?: boolean;
  style?: StyleProp<TextStyle>;
}

export function Label({ children, required = false, style }: LabelProps) {
  return (
    <View style={styles.labelContainer}>
      <Text style={[styles.label, style]}>{children}</Text>
      {required && <Text style={styles.labelAsterisk}>*</Text>}
    </View>
  );
}

export interface SeparatorProps {
  orientation?: "horizontal" | "vertical";
  style?: StyleProp<ViewStyle>;
}

export function Separator({
  orientation = "horizontal",
  style,
}: SeparatorProps) {
  return (
    <View
      style={[
        orientation === "horizontal"
          ? styles.separatorHorizontal
          : styles.separatorVertical,
        style,
      ]}
    />
  );
}

export interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

function getInitials(name: string): string {
  if (!name) return "?";
  const trimmed = name.trim();
  const words = trimmed.split(/\s+/);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function Avatar({
  name,
  size = "md",
  style,
  textStyle,
}: AvatarProps) {
  const initials = getInitials(name);

  const getSizeStyle = () => {
    switch (size) {
      case "sm":
        return styles.avatarSm;
      case "lg":
        return styles.avatarLg;
      case "md":
      default:
        return styles.avatarMd;
    }
  };

  const getTextSizeStyle = () => {
    switch (size) {
      case "sm":
        return styles.avatarTextSm;
      case "lg":
        return styles.avatarTextLg;
      case "md":
      default:
        return styles.avatarTextMd;
    }
  };

  return (
    <View style={[styles.avatarBase, getSizeStyle(), style]}>
      <Text style={[styles.avatarTextBase, getTextSizeStyle(), textStyle]}>
        {initials}
      </Text>
    </View>
  );
}

export type AlertVariant = "default" | "destructive" | "info" | "warning";

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  description: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Alert({
  variant = "default",
  title,
  description,
  icon,
  style,
}: AlertProps) {
  const getVariantStyles = () => {
    switch (variant) {
      case "destructive":
        return {
          container: styles.alertDestructive,
          title: styles.alertDestructiveTitle,
          description: styles.alertDestructiveDescription,
          defaultIconName: "alert-circle-outline" as const,
          iconColor: shadcn.status.danger.text,
        };
      case "info":
        return {
          container: styles.alertInfo,
          title: styles.alertInfoTitle,
          description: styles.alertInfoDescription,
          defaultIconName: "information-circle-outline" as const,
          iconColor: shadcn.status.info.text,
        };
      case "warning":
        return {
          container: styles.alertWarning,
          title: styles.alertWarningTitle,
          description: styles.alertWarningDescription,
          defaultIconName: "warning-outline" as const,
          iconColor: shadcn.status.warning.text,
        };
      case "default":
      default:
        return {
          container: styles.alertDefault,
          title: styles.alertDefaultTitle,
          description: styles.alertDefaultDescription,
          defaultIconName: "notifications-outline" as const,
          iconColor: shadcn.primary,
        };
    }
  };

  const v = getVariantStyles();

  return (
    <View style={[styles.alertBase, v.container, style]}>
      <View style={styles.alertIconCol}>
        {icon || <Ionicons name={v.defaultIconName} size={20} color={v.iconColor} />}
      </View>
      <View style={styles.alertBodyCol}>
        {Boolean(title) && <Text style={[styles.alertTitleBase, v.title]}>{title}</Text>}
        <Text style={[styles.alertDescriptionBase, v.description]}>{description}</Text>
      </View>
    </View>
  );
}

export interface TabItem {
  value: string;
  label: string;
  accessibilityLabel?: string;
  count?: number;
}

export interface TabsProps {
  value: string;
  onValueChange: (value: string) => void;
  items: TabItem[];
  style?: StyleProp<ViewStyle>;
}

export function Tabs({
  value,
  onValueChange,
  items,
  style,
}: TabsProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const reducedMotion = useReducedMotion();
  const layoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const slotRefs = useRef<Array<View | null>>([]);
  const hasInitializedRef = useRef(false);
  const thumbX = useRef(new Animated.Value(0)).current;
  const thumbWidth = useRef(new Animated.Value(0)).current;
  const [thumbVisible, setThumbVisible] = useState(false);

  const moveThumb = (target: { x: number; width: number }, immediate: boolean) => {
    if (immediate) {
      thumbX.setValue(target.x);
      thumbWidth.setValue(target.width);
      return;
    }
    Animated.parallel([
      Animated.spring(thumbX, {
        toValue: target.x,
        ...MOTION.springGlide,
        useNativeDriver: false,
      }),
      Animated.spring(thumbWidth, {
        toValue: target.width,
        ...MOTION.springGlide,
        useNativeDriver: false,
      }),
    ]).start();
  };

  useEffect(() => {
    const target = layoutsRef.current[value];
    if (target && hasInitializedRef.current) {
      moveThumb(target, reducedMotion);
    }
  }, [value, reducedMotion]);

  const handleTabLayout = (itemValue: string, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    layoutsRef.current[itemValue] = { x, width };
    if (itemValue === value) {
      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
        moveThumb({ x, width }, true);
        setThumbVisible(true);
      } else {
        moveThumb({ x, width }, reducedMotion);
      }
    }
  };

  const handleTabKeyDown = (index: number, event: any) => {
    const key = event?.nativeEvent?.key ?? event?.key;
    if (items.length === 0) return;

    let nextIndex: number | null = null;
    if (key === "ArrowRight") {
      nextIndex = (index + 1) % items.length;
    } else if (key === "ArrowLeft") {
      nextIndex = (index - 1 + items.length) % items.length;
    } else if (key === "Home") {
      nextIndex = 0;
    } else if (key === "End") {
      nextIndex = items.length - 1;
    }

    if (nextIndex === null) return;
    event?.preventDefault?.();

    const nextItem = items[nextIndex];
    if (nextItem) {
      onValueChange(nextItem.value);
    }

    if (Platform.OS === "web") {
      const slot = slotRefs.current[nextIndex] as any;
      const target =
        slot && typeof slot.querySelector === "function"
          ? slot.querySelector('[role="tab"]')
          : null;
      (target ?? slot)?.focus?.();
    }
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.tabsRail, isTablet && styles.tabsRailDesktop, style]}
    >
      {thumbVisible && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tabActiveThumb,
            {
              width: thumbWidth,
              transform: [{ translateX: thumbX }],
            },
          ]}
        />
      )}
      {items.map((item, index) => {
        const isActive = item.value === value;
        return (
          <View
            key={item.value}
            ref={(el) => {
              slotRefs.current[index] = el;
            }}
            style={[
              styles.tabTriggerSlot,
              !isTablet && styles.tabTriggerSlotMobile,
            ]}
            onLayout={(e) => handleTabLayout(item.value, e)}
          >
            <SpringPressable
              onPress={() => onValueChange(item.value)}
              onKeyDown={(e) => handleTabKeyDown(index, e)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={item.accessibilityLabel || item.label}
              style={[styles.tabTrigger, isTablet && styles.tabTriggerDesktop]}
            >
              <Text
                style={[
                  styles.tabTriggerText,
                  isActive ? styles.tabTriggerTextActive : styles.tabTriggerTextInactive,
                ]}
              >
                {item.label}
              </Text>
              {item.count !== undefined && (
                <View
                  style={[
                    styles.tabCountBadge,
                    isActive ? styles.tabCountBadgeActive : styles.tabCountBadgeInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabCountText,
                      isActive ? styles.tabCountTextActive : styles.tabCountTextInactive,
                    ]}
                  >
                    {item.count}
                  </Text>
                </View>
              )}
            </SpringPressable>
          </View>
        );
      })}
    </View>
  );
}

export interface SkeletonProps {
  width?: number | `${number}%` | "auto";
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

export function Skeleton({
  width = "100%",
  height = 16,
  radius: customRadius = radius.sm,
  style,
}: SkeletonProps) {
  const reducedMotion = useReducedMotion();
  const pulseAnim = useRef(new Animated.Value(reducedMotion ? 0.65 : 0.45)).current;

  useEffect(() => {
    if (reducedMotion) {
      pulseAnim.setValue(0.65);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 700,
          easing: MOTION.easeSmooth,
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.45,
          duration: 700,
          easing: MOTION.easeSmooth,
          useNativeDriver: Platform.OS !== "web",
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [reducedMotion]);

  return (
    <Animated.View
      style={[
        styles.skeletonBase,
        {
          width: width as any,
          height,
          borderRadius: customRadius,
          opacity: pulseAnim,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  cardHeader: {
    marginBottom: spacing.sm,
  },
  cardTitle: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.cardForeground,
    letterSpacing: typography.tracking.snug,
  },
  cardDescription: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    lineHeight: typography.lineHeight.sm,
    marginTop: 2,
  },
  cardContent: {
    paddingVertical: spacing.xs,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
  },

  labelContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  label: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
  labelAsterisk: {
    color: shadcn.destructive,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    marginLeft: 3,
  },

  separatorHorizontal: {
    height: 1,
    backgroundColor: shadcn.border,
    width: "100%",
  },
  separatorVertical: {
    width: 1,
    backgroundColor: shadcn.border,
    height: "100%",
  },

  avatarBase: {
    backgroundColor: shadcn.secondary,
    borderWidth: 1,
    borderColor: shadcn.border,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSm: {
    width: 32,
    height: 32,
  },
  avatarMd: {
    width: 40,
    height: 40,
  },
  avatarLg: {
    width: 48,
    height: 48,
  },
  avatarTextBase: {
    color: shadcn.primary,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
  },
  avatarTextSm: {
    fontSize: 12,
  },
  avatarTextMd: {
    fontSize: 14,
  },
  avatarTextLg: {
    fontSize: 16,
  },

  alertBase: {
    flexDirection: "row",
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  alertIconCol: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  alertBodyCol: {
    flex: 1,
  },
  alertTitleBase: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    marginBottom: 2,
  },
  alertDescriptionBase: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    lineHeight: typography.lineHeight.sm,
  },
  alertDefault: {
    backgroundColor: shadcn.secondary,
    borderColor: shadcn.border,
  },
  alertDefaultTitle: {
    color: shadcn.foreground,
  },
  alertDefaultDescription: {
    color: shadcn.mutedForeground,
  },
  alertDestructive: {
    backgroundColor: shadcn.status.danger.bg,
    borderColor: shadcn.status.danger.border,
  },
  alertDestructiveTitle: {
    color: shadcn.status.danger.text,
  },
  alertDestructiveDescription: {
    color: shadcn.status.danger.text,
  },
  alertInfo: {
    backgroundColor: shadcn.status.info.bg,
    borderColor: shadcn.status.info.border,
  },
  alertInfoTitle: {
    color: shadcn.status.info.text,
  },
  alertInfoDescription: {
    color: shadcn.status.info.text,
  },
  alertWarning: {
    backgroundColor: shadcn.status.warning.bg,
    borderColor: shadcn.status.warning.border,
  },
  alertWarningTitle: {
    color: shadcn.status.warning.text,
  },
  alertWarningDescription: {
    color: shadcn.status.warning.text,
  },

  tabsRail: {
    position: "relative",
    flexDirection: "row",
    backgroundColor: "#E8E8E3",
    padding: 4,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
  },
  tabsRailDesktop: {
    alignSelf: "flex-start",
  },
  tabTriggerSlot: {
    zIndex: 1,
  },
  tabTriggerSlotMobile: {
    flex: 1,
  },
  tabTrigger: {
    flexDirection: "row",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: "transparent",
  },
  tabTriggerDesktop: {
    paddingHorizontal: 18,
  },
  tabActiveThumb: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: radius.md,
    backgroundColor: "#FFFFFF",
    ...Platform.select({
      ios: {
        shadowColor: shadows.card.shadowColor,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: shadows.card.elevation,
      },
      web: {
        boxShadow: "0 1px 2px rgba(20, 20, 30, 0.08), 0 3px 8px rgba(20, 20, 30, 0.06)",
      },
    }),
  },
  tabTriggerText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
  },
  tabTriggerTextActive: {
    color: shadcn.foreground,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
  },
  tabTriggerTextInactive: {
    color: shadcn.mutedForeground,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
  },
  tabCountBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  tabCountBadgeActive: {
    backgroundColor: shadcn.primary,
  },
  tabCountBadgeInactive: {
    backgroundColor: shadcn.border,
  },
  tabCountText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
  },
  tabCountTextActive: {
    color: shadcn.primaryForeground,
  },
  tabCountTextInactive: {
    color: shadcn.mutedForeground,
  },

  // Skeleton
  skeletonBase: {
    backgroundColor: shadcn.border,
  },
});
