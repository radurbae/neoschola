import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  StyleProp,
  ViewStyle,
  TextStyle,
  TextInputProps,
} from "react-native";
import { SafeAreaView, Edge } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { Student } from "@neoschola/shared";
import {
  colors,
  shadows,
  spacing,
  radius,
  shapes,
  surfaces,
  typography,
  touchTarget,
  shadcn,
  bento,
  breakpoints,
  layout,
} from "../theme/tokens";
import { Avatar } from "./ui/shadcn";
import { headingAria } from "./ui/bento";
import { MOTION, SpringPressable, useReducedMotion } from "./ui/motion";
import { useI18n } from "../i18n";

// Re-export seluruh primitif shadcn/ui, bento, motion, dan tactile interactions
export * from "./ui/shadcn";
export * from "./ui/bento";
export * from "./ui/motion";
export * from "./ui/interactions";
export { RollingNumber, type RollingNumberProps } from "./ui/motion";

export interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  title?: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  headerShown?: boolean;
  safeAreaEdges?: Edge[];
}

export function Screen({
  children,
  scroll = true,
  title,
  subtitle,
  rightAction,
  style,
  contentContainerStyle,
  headerShown = true,
  safeAreaEdges,
}: ScreenProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const hasHeader = headerShown && (Boolean(title) || Boolean(rightAction));
  const resolvedEdges: Edge[] =
    safeAreaEdges ?? (scroll ? ["top", "bottom"] : ["top"]);

  const dynamicPadding = {
    paddingHorizontal: isTablet ? layout.tabletPaddingX : layout.mobilePaddingX,
    paddingTop: spacing.lg,
    paddingBottom: layout.scrollBottomPad,
  };

  return (
    <SafeAreaView
      edges={resolvedEdges}
      style={[
        styles.screenSafeArea,
        isTablet && styles.screenSafeAreaDesktop,
        style,
      ]}
    >
      {hasHeader && (
        <View
          style={[
            styles.screenHeader,
            isTablet && styles.screenSafeAreaDesktop,
            {
              paddingHorizontal: isTablet
                ? layout.tabletPaddingX
                : layout.mobilePaddingX,
            },
          ]}
        >
          <View style={styles.screenHeaderTitleContainer}>
            {Boolean(title) && (
              <Text {...headingAria(1)} style={styles.screenTitle}>
                {title}
              </Text>
            )}
            {Boolean(subtitle) && (
              <Text style={styles.screenSubtitle}>{subtitle}</Text>
            )}
          </View>
          {Boolean(rightAction) && (
            <View style={styles.screenRightAction}>{rightAction}</View>
          )}
        </View>
      )}
      {scroll ? (
        <ScrollView
          style={styles.screenScrollView}
          contentContainerStyle={[
            styles.screenContentContainer,
            dynamicPadding,
            contentContainerStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          decelerationRate="normal"
          bounces={true}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.screenStaticContainer, contentContainerStyle]}>
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

export interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
  testID,
}: CardProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;

  if (onPress) {
    return (
      <SpringPressable
        style={[styles.card, isTablet && styles.cardDesktop, styles.cardTouchable, style]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        {children}
      </SpringPressable>
    );
  }

  return (
    <View style={[styles.card, isTablet && styles.cardDesktop, style]} testID={testID}>
      {children}
    </View>
  );
}

export type ButtonVariant =
  | "default"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "link"
  // Kompatibilitas varian lama
  | "primary"
  | "danger";

export type ButtonSize = "sm" | "default" | "md" | "lg" | "icon";

export interface ButtonProps {
  title?: string;
  children?: React.ReactNode;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export function Button({
  title,
  children,
  onPress,
  variant = "default",
  size = "default",
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  // Normalisasi varian lama ke standar shadcn
  const normalizedVariant:
    | "default"
    | "secondary"
    | "outline"
    | "ghost"
    | "destructive"
    | "link" =
    variant === "primary"
      ? "default"
      : variant === "danger"
      ? "destructive"
      : variant;

  const getVariantStyle = (pressed: boolean) => {
    switch (normalizedVariant) {
      case "default":
        return {
          backgroundColor: pressed ? shadcn.primaryPressed : shadcn.primary,
          borderColor: pressed ? shadcn.primaryPressed : shadcn.primary,
          borderWidth: 1,
        };
      case "secondary":
        return {
          backgroundColor: pressed ? shadcn.secondaryPressed : shadcn.secondary,
          borderColor: pressed ? shadcn.secondaryPressed : shadcn.secondary,
          borderWidth: 1,
        };
      case "outline":
        return {
          backgroundColor: pressed ? shadcn.secondary : shadcn.background,
          borderColor: shadcn.input,
          borderWidth: 1,
        };
      case "ghost":
        return {
          backgroundColor: pressed ? shadcn.secondary : "transparent",
          borderColor: "transparent",
          borderWidth: 1,
        };
      case "destructive":
        return {
          backgroundColor: pressed
            ? shadcn.destructivePressed
            : shadcn.destructive,
          borderColor: pressed
            ? shadcn.destructivePressed
            : shadcn.destructive,
          borderWidth: 1,
        };
      case "link":
        return {
          backgroundColor: "transparent",
          borderColor: "transparent",
          borderWidth: 0,
        };
    }
  };

  const getTextColor = () => {
    switch (normalizedVariant) {
      case "default":
        return shadcn.primaryForeground;
      case "secondary":
        return shadcn.secondaryForeground;
      case "outline":
      case "ghost":
      case "link":
        return shadcn.foreground;
      case "destructive":
        return shadcn.destructiveForeground;
    }
  };

  const getSizeStyle = () => {
    switch (size) {
      case "sm":
        return {
          paddingHorizontal: spacing.md,
          minHeight: touchTarget.minHeight,
        };
      case "lg":
        return {
          paddingHorizontal: spacing.xxl,
          minHeight: 48,
        };
      case "icon":
        return {
          width: touchTarget.minWidth,
          minHeight: touchTarget.minHeight,
          paddingHorizontal: 0,
          justifyContent: "center" as const,
          alignItems: "center" as const,
        };
      case "md":
      case "default":
      default:
        return {
          paddingHorizontal: spacing.lg,
          minHeight: touchTarget.minHeight,
        };
    }
  };

  const displayTitle = title || (typeof children === "string" ? children : "");

  return (
    <SpringPressable
      onPress={onPress}
      disabled={isDisabled}
      activeScale={0.975}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || displayTitle}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      testID={testID}
      style={({ pressed }) => [
        styles.buttonBase,
        getSizeStyle(),
        getVariantStyle(pressed),
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={getTextColor()} />
      ) : (
        <View style={styles.buttonContent}>
          {Boolean(leftIcon) && (
            <View style={styles.buttonIconLeft}>{leftIcon}</View>
          )}
          {displayTitle ? (
            <Text
              style={[
                styles.buttonText,
                { color: getTextColor() },
                normalizedVariant === "link" && styles.buttonTextLink,
                textStyle,
              ]}
            >
              {displayTitle}
            </Text>
          ) : (
            children
          )}
          {Boolean(rightIcon) && (
            <View style={styles.buttonIconRight}>{rightIcon}</View>
          )}
        </View>
      )}
    </SpringPressable>
  );
}

export type BadgeVariant =
  | "default"
  | "secondary"
  | "outline"
  | "destructive"
  | "success"
  | "warning"
  | "info"
  | "neutral"
  // Kompatibilitas varian lama
  | "danger";

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function Badge({
  label,
  variant = "neutral",
  style,
  textStyle,
}: BadgeProps) {
  const getBadgeColors = () => {
    switch (variant) {
      case "default":
        return {
          bg: shadcn.primary,
          text: shadcn.primaryForeground,
          border: shadcn.primary,
        };
      case "secondary":
        return {
          bg: shadcn.secondary,
          text: shadcn.secondaryForeground,
          border: shadcn.input,
        };
      case "outline":
        return {
          bg: shadcn.background,
          text: shadcn.foreground,
          border: shadcn.input,
        };
      case "destructive":
      case "danger":
        return shadcn.status.danger;
      case "success":
        return shadcn.status.success;
      case "warning":
        return shadcn.status.warning;
      case "info":
        return shadcn.status.info;
      case "neutral":
      default:
        return shadcn.status.neutral;
    }
  };

  const badgeColor = getBadgeColors();

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: badgeColor.bg,
          borderColor: badgeColor.border,
        },
        style,
      ]}
    >
      <Text style={[styles.badgeText, { color: badgeColor.text }, textStyle]}>
        {label}
      </Text>
    </View>
  );
}

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  count?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: "button" | "radio" | "checkbox";
}

export function Chip({
  label,
  selected = false,
  onPress,
  count,
  style,
  accessibilityLabel,
  accessibilityRole = "button",
}: ChipProps) {
  return (
    <SpringPressable
      style={[
        styles.chip,
        selected ? styles.chipSelected : styles.chipUnselected,
        style,
      ]}
      onPress={onPress}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityRole === "button" ? (Platform.OS === "web" ? undefined : { selected }) : { checked: selected }}
      ariaPressed={accessibilityRole === "button" ? Boolean(selected) : undefined}
      accessibilityLabel={
        accessibilityLabel ||
        `${label}${count !== undefined ? ` (${count})` : ""}`
      }
    >
      <Text
        numberOfLines={1}
        style={[
          styles.chipText,
          selected ? styles.chipTextSelected : styles.chipTextUnselected,
        ]}
      >
        {label}
      </Text>
      {count !== undefined && (
        <View
          style={[
            styles.chipCountBadge,
            selected
              ? styles.chipCountBadgeSelected
              : styles.chipCountBadgeUnselected,
          ]}
        >
          <Text
            style={[
              styles.chipCountText,
              selected
                ? styles.chipCountTextSelected
                : styles.chipCountTextUnselected,
            ]}
          >
            {count}
          </Text>
        </View>
      )}
    </SpringPressable>
  );
}

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helperText?: string;
  containerStyle?: StyleProp<ViewStyle>;
  wrapperStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  leftAddon?: React.ReactNode;
  rightAddon?: React.ReactNode;
}

export function Input({
  label,
  error,
  helperText,
  containerStyle,
  wrapperStyle,
  inputStyle,
  leftAddon,
  rightAddon,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.inputContainer, containerStyle]}>
      {Boolean(label) && <Text style={styles.inputLabel}>{label}</Text>}
      <View
        style={[
          styles.inputWrapper,
          rest.multiline && styles.inputWrapperMultiline,
          wrapperStyle,
          isFocused && styles.inputWrapperFocused,
          Boolean(error) && styles.inputWrapperError,
        ]}
      >
        {Boolean(leftAddon) && (
          <View style={styles.inputAddonLeft}>{leftAddon}</View>
        )}
        <TextInput
          style={[
            styles.inputField,
            rest.multiline && styles.inputFieldMultiline,
            inputStyle,
          ]}
          placeholderTextColor={colors.textMuted}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {Boolean(rightAddon) && (
          <View style={styles.inputAddonRight}>{rightAddon}</View>
        )}
      </View>
      {Boolean(error) ? (
        <Text style={styles.inputErrorText}>{error}</Text>
      ) : Boolean(helperText) ? (
        <Text style={styles.inputHelperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

// SectionHeader

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({
  title,
  subtitle,
  rightAction,
  style,
}: SectionHeaderProps) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionHeaderTitleCol}>
        <Text {...headingAria(2)} style={styles.sectionHeaderTitle}>
          {title}
        </Text>
        {Boolean(subtitle) && (
          <Text style={styles.sectionHeaderSubtitle}>{subtitle}</Text>
        )}
      </View>
      {Boolean(rightAction) && (
        <View style={styles.sectionHeaderRight}>{rightAction}</View>
      )}
    </View>
  );
}

// ChildSwitcher

export interface ChildSwitcherProps {
  students: Student[];
  activeStudentId: string | null;
  onSelectStudent: (studentId: string) => void;
  style?: StyleProp<ViewStyle>;
}

export function ChildSwitcher({
  students,
  activeStudentId,
  onSelectStudent,
  style,
}: ChildSwitcherProps) {
  const { t } = useI18n();

  if (!students || students.length === 0) {
    return null;
  }

  // Single-child compact card with hairline border
  if (students.length === 1) {
    const student = students[0];
    const studentName = student.nickname || student.full_name;
    return (
      <View style={[styles.childSwitcherSingleCard, style]}>
        <Avatar name={studentName} size="md" style={styles.childSingleAvatar} />
        <View style={styles.childInfoCol}>
          <Text style={styles.childSingleName}>{student.full_name}</Text>
          <Text style={styles.childSingleClass}>
            {t("childSwitcher.nisMeta", {
              className:
                student.class_name || t("childSwitcher.studentFallback"),
              nis: student.nis,
            })}
          </Text>
        </View>
      </View>
    );
  }

  // Multi-child interactive selector
  return (
    <View style={[styles.childSwitcherContainer, style]}>
      <Text style={styles.childSwitcherLabel}>
        {t("childSwitcher.selectPrompt")}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.childSwitcherScrollList}
      >
        {students.map((student) => {
          const isActive = student.id === activeStudentId;
          const studentName = student.nickname || student.full_name;
          return (
            <SpringPressable
              key={student.id}
              style={[
                styles.childTabItem,
                isActive
                  ? styles.childTabItemActive
                  : styles.childTabItemInactive,
              ]}
              onPress={() => onSelectStudent(student.id)}
              accessibilityRole="button"
              accessibilityLabel={t("childSwitcher.selectA11y", {
                name: studentName,
                className: student.class_name || "",
              })}
            >
              <View
                style={[
                  styles.childTabAvatar,
                  isActive
                    ? styles.childTabAvatarActive
                    : styles.childTabAvatarInactive,
                ]}
              >
                <Text
                  style={[
                    styles.childTabAvatarText,
                    isActive
                      ? styles.childTabAvatarTextActive
                      : styles.childTabAvatarTextInactive,
                  ]}
                >
                  {studentName ? studentName.slice(0, 1).toUpperCase() : "A"}
                </Text>
              </View>
              <View style={styles.childTabTextCol}>
                <Text
                  style={[
                    styles.childTabName,
                    isActive
                      ? styles.childTabNameActive
                      : styles.childTabNameInactive,
                  ]}
                  numberOfLines={1}
                >
                  {studentName}
                </Text>
                <Text
                  style={[
                    styles.childTabClass,
                    isActive
                      ? styles.childTabClassActive
                      : styles.childTabClassInactive,
                  ]}
                >
                  {student.class_name || t("childSwitcher.shortFallback")}
                </Text>
              </View>
            </SpringPressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// StateView (Loading, Empty, Error)

export interface StateViewProps {
  type: "loading" | "empty" | "error";
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function StateView({
  type,
  title,
  message,
  actionLabel,
  onAction,
  style,
}: StateViewProps) {
  const { t } = useI18n();

  if (type === "loading") {
    return (
      <View style={[styles.stateViewContainer, style]}>
        <ActivityIndicator size="large" color={shadcn.primary} />
        <Text style={styles.stateLoadingText}>
          {message || t("state.loading")}
        </Text>
      </View>
    );
  }

  if (type === "empty") {
    return (
      <View style={[styles.stateViewContainer, style]}>
        <View style={styles.stateIconCircle}>
          <Ionicons
            name="file-tray-outline"
            size={28}
            color={shadcn.mutedForeground}
          />
        </View>
        <Text style={styles.stateTitle}>
          {title || t("state.emptyTitle")}
        </Text>
        <Text style={styles.stateMessage}>
          {message || t("state.emptyBody")}
        </Text>
        {Boolean(actionLabel && onAction) && (
          <Button
            title={actionLabel!}
            onPress={onAction}
            variant="default"
            style={styles.stateActionButton}
          />
        )}
      </View>
    );
  }

  // Error State
  return (
    <View style={[styles.stateViewContainer, style]}>
      <View style={[styles.stateIconCircle, styles.stateErrorIconCircle]}>
        <Ionicons
          name="alert-circle-outline"
          size={28}
          color={shadcn.status.danger.text}
        />
      </View>
      <Text style={styles.stateTitle}>{title || t("state.errorTitle")}</Text>
      <Text style={styles.stateMessage}>
        {message || t("state.errorBody")}
      </Text>
      <Button
        title={actionLabel || t("state.retry")}
        onPress={onAction}
        variant="default"
        style={styles.stateActionButton}
      />
    </View>
  );
}

// ModalSheet (Responsive Bottom Sheet / Modal)

export interface ModalSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  variant?: "sheet" | "floating";
  children: React.ReactNode;
}

export function ModalSheet({
  visible,
  onClose,
  title,
  variant = "sheet",
  children,
}: ModalSheetProps) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const isFloating = variant === "floating";
  const reducedMotion = useReducedMotion();
  const [rendered, setRendered] = useState(visible);
  const scrimAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(
    new Animated.Value(isFloating ? 18 : isTablet ? 480 : 420)
  ).current;

  useEffect(() => {
    const offscreen = isFloating ? 18 : isTablet ? 480 : 420;
    const useNativeDriver = Platform.OS !== "web";

    if (visible) {
      setRendered(true);
      if (reducedMotion) {
        scrimAnim.setValue(1);
        slideAnim.setValue(0);
        return;
      }
      scrimAnim.setValue(0);
      slideAnim.setValue(offscreen);
      Animated.parallel([
        Animated.timing(scrimAnim, {
          toValue: 1,
          duration: 220,
          easing: MOTION.easeSmooth,
          useNativeDriver,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: isFloating ? 260 : 320,
          easing: MOTION.easeOutExpo,
          useNativeDriver,
        }),
      ]).start();
      return;
    }

    if (rendered) {
      if (reducedMotion) {
        scrimAnim.setValue(0);
        slideAnim.setValue(offscreen);
        setRendered(false);
        return;
      }
      Animated.parallel([
        Animated.timing(scrimAnim, {
          toValue: 0,
          duration: 180,
          easing: MOTION.easeInQuick,
          useNativeDriver,
        }),
        Animated.timing(slideAnim, {
          toValue: offscreen,
          duration: MOTION.duration.exit,
          easing: MOTION.easeInQuick,
          useNativeDriver,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setRendered(false);
        }
      });
    }
  }, [visible, isTablet, isFloating, reducedMotion]);

  useEffect(() => {
    if (Platform.OS !== "web" || !visible || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [visible, onClose]);

  const floatingScale = scrimAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1],
  });

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[
          styles.modalBackdrop,
          isFloating && styles.modalBackdropFloating,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.modalScrim, { opacity: scrimAnim }]}
        />
        <Pressable
          style={
            isFloating ? styles.modalDismissAreaFloating : styles.modalDismissArea
          }
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("modal.closeA11y")}
        />
        <Animated.View
          role="dialog"
          aria-modal={true}
          aria-label={title || t("modal.dialogFallback")}
          style={
            isFloating
              ? [
                  styles.modalFloatingCard,
                  {
                    opacity: scrimAnim,
                    transform: [
                      { translateY: slideAnim },
                      { scale: floatingScale },
                    ],
                  },
                ]
              : [
                  styles.modalSheetCard,
                  isTablet && [
                    styles.modalDrawerCard,
                    { width: Math.min(420, width - 32) },
                  ],
                  {
                    transform: [
                      isTablet
                        ? { translateX: slideAnim }
                        : { translateY: slideAnim },
                    ],
                  },
                ]
          }
        >
          {!isTablet && !isFloating && (
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHandleBar} />
            </View>
          )}
          <View style={styles.modalTitleRow}>
            <Text {...headingAria(2)} style={styles.modalTitleText}>
              {title || ""}
            </Text>
            <SpringPressable
              style={styles.modalCloseButton}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t("modal.closeFormA11y")}
            >
              <Ionicons name="close" size={20} color={shadcn.foreground} />
            </SpringPressable>
          </View>
          <ScrollView
            style={styles.modalScrollBody}
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Ekspor alias Sheet untuk kompatibilitas shadcn/ui
export const Sheet = ModalSheet;
export type SheetProps = ModalSheetProps;

// Styles

const styles = StyleSheet.create({
  // Screen
  screenSafeArea: {
    flex: 1,
    backgroundColor: bento.surface,
  },
  screenSafeAreaDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  screenScrollView: {
    flex: 1,
  },
  screenContentContainer: {
    maxWidth: 1040,
    alignSelf: "center",
    width: "100%",
  },
  screenStaticContainer: {
    flex: 1,
    maxWidth: 1040,
    alignSelf: "center",
    width: "100%",
  },
  screenHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    maxWidth: 1040,
    alignSelf: "center",
    width: "100%",
    paddingVertical: spacing.md,
    backgroundColor: bento.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  screenHeaderTitleContainer: {
    flex: 1,
  },
  screenTitle: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: colors.textPrimary,
    letterSpacing: typography.tracking.tight,
  },
  screenSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  screenRightAction: {
    marginLeft: spacing.md,
    minHeight: touchTarget.minHeight,
    justifyContent: "center",
  },

  // Card
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: layout.cardPadding,
    marginBottom: spacing.md,
    ...Platform.select({
      ios: {
        shadowColor: shadows.xs.shadowColor,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: "0 1px 2px rgba(9, 9, 11, 0.03)",
      },
    }),
  },
  cardDesktop: {
    backgroundColor: bento.surface,
    borderColor: "rgba(20, 20, 30, 0.06)",
    ...Platform.select({
      ios: {
        shadowColor: shadows.card.shadowColor,
        shadowOffset: shadows.card.shadowOffset,
        shadowOpacity: shadows.card.shadowOpacity,
        shadowRadius: shadows.card.shadowRadius,
      },
      android: {
        elevation: shadows.card.elevation,
      },
      web: {
        boxShadow: "0 1px 2px rgba(20, 20, 30, 0.05), 0 4px 12px rgba(20, 20, 30, 0.04)",
      },
    }),
  },
  cardTouchable: {
    minHeight: touchTarget.minHeight,
  },

  // Button
  buttonBase: {
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
    textAlign: "center",
  },
  buttonTextLink: {
    textDecorationLine: "underline",
  },
  buttonIconLeft: {
    marginRight: spacing.sm,
  },
  buttonIconRight: {
    marginLeft: spacing.sm,
  },

  // Badge
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
  },

  // Chip
  chip: {
    height: touchTarget.minHeight,
    minHeight: touchTarget.minHeight,
    minWidth: 92,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    flexShrink: 0,
    gap: 6,
  },
  chipSelected: {
    backgroundColor: shadcn.primary,
    borderColor: shadcn.primary,
  },
  chipUnselected: {
    backgroundColor: colors.card,
    borderColor: shadcn.input,
  },
  chipText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
  },
  chipTextSelected: {
    color: shadcn.primaryForeground,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
  },
  chipTextUnselected: {
    color: colors.textSecondary,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
  },
  chipCountBadge: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  chipCountBadgeSelected: {
    backgroundColor: shadcn.primaryPressed,
  },
  chipCountBadgeUnselected: {
    backgroundColor: colors.cardSecondary,
  },
  chipCountText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
  },
  chipCountTextSelected: {
    color: shadcn.primaryForeground,
  },
  chipCountTextUnselected: {
    color: colors.textSecondary,
  },

  // Input
  inputContainer: {
    marginBottom: spacing.md,
  },
  inputLabel: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
    color: colors.textPrimary,
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: shadcn.input,
    borderRadius: radius.md,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
  },
  inputWrapperMultiline: {
    minHeight: 88,
    alignItems: "flex-start",
    paddingVertical: spacing.sm,
  },
  inputWrapperFocused: {
    borderColor: shadcn.primary,
    ...Platform.select({
      web: {
        boxShadow: "0 0 0 2px rgba(24, 24, 27, 0.14)",
      },
      default: {
        borderWidth: 1.5,
      },
    }),
  },
  inputWrapperError: {
    borderColor: shadcn.destructive,
  },
  inputField: {
    flex: 1,
    fontSize: typography.size.base,
    fontFamily: typography.family.regular,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight,
    paddingVertical: 0,
  },
  inputFieldMultiline: {
    minHeight: 72,
    textAlignVertical: "top",
  },
  inputAddonLeft: {
    marginRight: spacing.sm,
  },
  inputAddonRight: {
    marginLeft: spacing.sm,
    minHeight: touchTarget.minHeight,
    justifyContent: "center",
    alignItems: "center",
  },
  inputErrorText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.status.danger.text,
    marginTop: spacing.xs,
  },
  inputHelperText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },

  // SectionHeader
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },
  sectionHeaderTitleCol: {
    flex: 1,
  },
  sectionHeaderTitle: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: colors.textPrimary,
    letterSpacing: typography.tracking.snug,
  },
  sectionHeaderSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  sectionHeaderRight: {
    marginLeft: spacing.md,
    minHeight: touchTarget.minHeight,
    justifyContent: "center",
  },

  // ChildSwitcher
  childSwitcherSingleCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  childSingleAvatar: {
    marginRight: spacing.md,
  },
  childInfoCol: {
    flex: 1,
  },
  childSingleName: {
    fontSize: typography.size.base,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: colors.textPrimary,
    letterSpacing: typography.tracking.snug,
  },
  childSingleClass: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  childSwitcherContainer: {},
  childSwitcherLabel: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  childSwitcherScrollList: {
    paddingVertical: spacing.xs,
  },
  childTabItem: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    marginRight: spacing.sm,
  },
  childTabItemActive: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  childTabItemInactive: {
    backgroundColor: colors.card,
    borderColor: shadcn.input,
  },
  childTabAvatar: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  childTabAvatarActive: {
    backgroundColor: bento.obsidianHover,
  },
  childTabAvatarInactive: {
    backgroundColor: shadcn.secondary,
  },
  childTabAvatarText: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
  },
  childTabAvatarTextActive: {
    color: shadcn.primaryForeground,
  },
  childTabAvatarTextInactive: {
    color: shadcn.secondaryForeground,
  },
  childTabTextCol: {
    justifyContent: "center",
  },
  childTabName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
  },
  childTabNameActive: {
    color: shadcn.primaryForeground,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
  },
  childTabNameInactive: {
    color: colors.textPrimary,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
  },
  childTabClass: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.regular,
  },
  childTabClassActive: {
    color: colors.textInverseMuted,
  },
  childTabClassInactive: {
    color: colors.textSecondary,
  },

  // StateView
  stateViewContainer: {
    padding: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 200,
  },
  stateLoadingText: {
    marginTop: spacing.md,
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: colors.textSecondary,
  },
  stateIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.cardSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  stateErrorIconCircle: {
    backgroundColor: shadcn.status.danger.bg,
    borderColor: shadcn.status.danger.border,
  },
  stateTitle: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: colors.textPrimary,
    letterSpacing: typography.tracking.snug,
    marginBottom: spacing.xs,
    textAlign: "center",
  },
  stateMessage: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: typography.lineHeight.sm,
    maxWidth: 320,
    marginBottom: spacing.lg,
  },
  stateActionButton: {
    minWidth: 160,
  },

  // ModalSheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: "transparent",
    justifyContent: "flex-end",
  },
  modalBackdropFloating: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  modalScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(9, 9, 11, 0.45)",
  },
  modalDismissArea: {
    flex: 1,
  },
  modalDismissAreaFloating: {
    ...StyleSheet.absoluteFillObject,
  },
  modalFloatingCard: {
    width: "100%",
    maxWidth: 500,
    maxHeight: "88%",
    ...surfaces.popupCard,
    overflow: "hidden",
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    ...Platform.select<ViewStyle>({
      ios: {
        shadowColor: shadows.popup.shadowColor,
        shadowOffset: shadows.popup.shadowOffset,
        shadowOpacity: shadows.popup.shadowOpacity,
        shadowRadius: shadows.popup.shadowRadius,
      },
      android: {
        elevation: shadows.popup.elevation,
      },
      web: {
        boxShadow: "0 20px 48px rgba(9, 9, 11, 0.16)",
      } as ViewStyle,
    }),
  },
  modalSheetCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: shapes.popup,
    borderTopRightRadius: shapes.popup,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    maxHeight: "85%",
    paddingBottom: spacing.xxl,
    ...Platform.select({
      ios: {
        shadowColor: shadows.popup.shadowColor,
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  modalDrawerCard: {
    position: "absolute",
    top: 12,
    right: 12,
    bottom: 12,
    maxHeight: undefined,
    ...surfaces.popupCard,
    paddingTop: spacing.sm,
    ...Platform.select<ViewStyle>({
      ios: {
        shadowColor: shadows.popup.shadowColor,
        shadowOffset: shadows.popup.shadowOffset,
        shadowOpacity: shadows.popup.shadowOpacity,
        shadowRadius: shadows.popup.shadowRadius,
      },
      android: {
        elevation: shadows.popup.elevation,
      },
      web: {
        boxShadow: "0 16px 40px rgba(9, 9, 11, 0.14)",
      } as ViewStyle,
    }),
  },
  modalHeaderRow: {
    alignItems: "center",
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  modalHandleBar: {
    width: 36,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.modalHandle,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitleText: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    letterSpacing: typography.tracking.snug,
    color: colors.textPrimary,
    flex: 1,
  },
  modalCloseButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: shapes.control,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: spacing.sm,
  },
  modalScrollBody: {
    paddingHorizontal: layout.cardPadding,
  },
  modalScrollContent: {
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
});
