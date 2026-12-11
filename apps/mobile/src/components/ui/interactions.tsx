/**
 * Tactile interaction primitives for NeoSchola App (Expo / React Native / RN Web).
 * Adapted from guanmo-ai/ui-moments (MIT License, Copyright (c) 2026 guanmo-ai).
 * Pure React Native Animated + PanResponder - zero extra dependencies.
 * All primitives honor useReducedMotion(), WCAG 2.1 AA contrast, and >= 44pt tap targets.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  bento,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
} from "../../theme/tokens";
import { MOTION, useReducedMotion } from "./motion";
import { useI18n } from "../../i18n";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rubberBand(value: number, min: number, max: number, limit = 18): number {
  const edge = clamp(value, min, max);
  const excess = (value - edge) * 0.35;
  return edge + excess / (1 + Math.abs(excess) / limit);
}

/* -------------------------------------------------------------------------- */
/* 1. HoldToConfirmButton                                                     */
/* -------------------------------------------------------------------------- */

export interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  onConfirm: () => void | Promise<void>;
  onAccessibleActivate?: () => void;
  holdDurationMs?: number;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: "primary" | "mint" | "destructive";
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function HoldToConfirmButton({
  label,
  holdingLabel,
  confirmedLabel,
  onConfirm,
  onAccessibleActivate,
  holdDurationMs = 800,
  disabled = false,
  loading = false,
  icon = "checkmark-done-outline",
  variant = "primary",
  accessibilityHint,
  style,
}: HoldToConfirmButtonProps) {
  const { t } = useI18n();
  const resolvedHoldingLabel = holdingLabel ?? t("interact.holding");
  const resolvedConfirmedLabel = confirmedLabel ?? t("interact.confirmed");
  const resolvedAccessibilityHint =
    accessibilityHint ?? t("interact.holdHint");
  const reducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<"idle" | "holding" | "confirmed">("idle");
  const [trackWidth, setTrackWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggeredRef = useRef(false);

  const isDisabled = disabled || loading;

  const palette = useMemo(() => {
    if (variant === "mint") {
      return {
        bg: bento.mint,
        fill: "#BBF7D0",
        fg: bento.mintText,
        border: shadcn.status.success.border,
      };
    }
    if (variant === "destructive") {
      return {
        bg: shadcn.destructive,
        fill: shadcn.destructivePressed,
        fg: shadcn.destructiveForeground,
        border: shadcn.destructive,
      };
    }
    return {
      bg: bento.obsidian,
      fill: bento.iceBlueActive,
      fg: bento.obsidianForeground,
      border: bento.obsidian,
    };
  }, [variant]);

  const clearTimers = useCallback(() => {
    animRef.current?.stop();
    animRef.current = null;
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const completeHold = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setPhase("confirmed");

    if (!reducedMotion) {
      Animated.sequence([
        Animated.spring(scale, {
          toValue: 1.02,
          ...MOTION.springGlide,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          ...MOTION.springGlide,
          useNativeDriver: true,
        }),
      ]).start();
    }

    Promise.resolve(onConfirm()).catch(() => {});

    resetTimerRef.current = setTimeout(() => {
      triggeredRef.current = false;
      progress.setValue(0);
      setPhase("idle");
    }, 1400);
  }, [onConfirm, progress, reducedMotion, scale]);

  const handlePressIn = () => {
    if (isDisabled || phase === "confirmed") return;
    clearTimers();
    triggeredRef.current = false;
    setPhase("holding");

    if (reducedMotion) {
      progress.setValue(1);
      completeHold();
      return;
    }

    Animated.spring(scale, {
      toValue: 0.98,
      ...MOTION.springGlide,
      useNativeDriver: true,
    }).start();

    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: holdDurationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animRef.current = anim;
    anim.start(({ finished }) => {
      if (finished) {
        completeHold();
      }
    });
  };

  const handlePressOut = () => {
    if (!reducedMotion) {
      Animated.spring(scale, {
        toValue: 1,
        ...MOTION.springGlide,
        useNativeDriver: true,
      }).start();
    }
    if (triggeredRef.current) return;
    animRef.current?.stop();
    animRef.current = null;
    setPhase("idle");
    Animated.timing(progress, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  const handleKeyDown = (event: any) => {
    if (isDisabled || phase === "confirmed") return;
    const key = event?.nativeEvent?.key ?? event?.key;
    if (key === "Enter" || key === " ") {
      event?.preventDefault?.();
      if (onAccessibleActivate) onAccessibleActivate();
      else { progress.setValue(1); completeHold(); }
    }
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
  };

  const fillWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(trackWidth, 1)],
  });

  const activeLabel =
    phase === "confirmed"
      ? resolvedConfirmedLabel
      : phase === "holding"
      ? resolvedHoldingLabel
      : label;

  const activeIcon: keyof typeof Ionicons.glyphMap =
    phase === "confirmed" ? "checkmark-circle" : icon;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onLayout={handleLayout}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={activeLabel}
        accessibilityHint={resolvedAccessibilityHint}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        {...(Platform.OS === "web" ? ({ onKeyDown: handleKeyDown } as any) : {})}
        style={[
          styles.holdRoot,
          {
            backgroundColor: palette.bg,
            borderColor: palette.border,
            opacity: isDisabled ? 0.55 : 1,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.holdFill,
            {
              backgroundColor: palette.fill,
              width: fillWidth,
            },
          ]}
        />
        <View style={styles.holdContent}>
          {loading ? (
            <ActivityIndicator size="small" color={palette.fg} />
          ) : (
            <Ionicons name={activeIcon} size={18} color={palette.fg} />
          )}
          <Text style={[styles.holdText, { color: palette.fg }]} numberOfLines={1}>
            {activeLabel}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. SwipeToConfirm                                                          */
/* -------------------------------------------------------------------------- */

export interface SwipeToConfirmProps {
  label: string;
  confirmedLabel?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const THUMB_SIZE = 44;
const TRACK_PAD = 4;

export function SwipeToConfirm({
  label,
  confirmedLabel,
  onConfirm,
  disabled = false,
  loading = false,
  accessibilityLabel,
  style,
}: SwipeToConfirmProps) {
  const { t } = useI18n();
  const resolvedConfirmedLabel = confirmedLabel ?? t("interact.verified");
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const translateX = useRef(new Animated.Value(0)).current;
  const maxTravelRef = useRef(0);
  const confirmedRef = useRef(false);
  const disabledRef = useRef(disabled || loading);

  useEffect(() => {
    disabledRef.current = disabled || loading;
  }, [disabled, loading]);

  const maxTravel = Math.max(0, trackWidth - THUMB_SIZE - TRACK_PAD * 2);
  maxTravelRef.current = maxTravel;

  const triggerConfirm = useCallback(() => {
    if (confirmedRef.current || disabledRef.current) return;
    confirmedRef.current = true;
    setConfirmed(true);

    if (reducedMotion) {
      translateX.setValue(maxTravelRef.current);
    } else {
      Animated.spring(translateX, {
        toValue: maxTravelRef.current,
        ...MOTION.springGlide,
        useNativeDriver: false,
      }).start();
    }

    Promise.resolve(onConfirm())
      .catch(() => {
        confirmedRef.current = false;
        setConfirmed(false);
        translateX.setValue(0);
      });
  }, [onConfirm, reducedMotion, translateX]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () =>
          !disabledRef.current && !confirmedRef.current,
        onMoveShouldSetPanResponder: (_, gesture) =>
          !disabledRef.current &&
          !confirmedRef.current &&
          Math.abs(gesture.dx) > 4 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_, gesture) => {
          const limit = maxTravelRef.current;
          if (limit <= 0) return;
          const next = rubberBand(gesture.dx, 0, limit, 14);
          translateX.setValue(clamp(next, 0, limit));
        },
        onPanResponderRelease: (_, gesture) => {
          const limit = maxTravelRef.current;
          if (limit > 0 && gesture.dx >= limit * 0.8) {
            triggerConfirm();
            return;
          }
          Animated.spring(translateX, {
            toValue: 0,
            ...MOTION.springGlide,
            useNativeDriver: false,
          }).start();
        },
        onPanResponderTerminate: () => {
          if (confirmedRef.current) return;
          Animated.spring(translateX, {
            toValue: 0,
            ...MOTION.springGlide,
            useNativeDriver: false,
          }).start();
        },
      }),
    [translateX, triggerConfirm]
  );

  const handleKeyDown = (event: any) => {
    if (disabled || loading || confirmed) return;
    const key = event?.nativeEvent?.key ?? event?.key;
    if (key === "Enter" || key === " " || key === "ArrowRight") {
      event?.preventDefault?.();
      triggerConfirm();
    }
  };

  const progressWidth = translateX.interpolate({
    inputRange: [0, Math.max(maxTravel, 1)],
    outputRange: [THUMB_SIZE + TRACK_PAD, Math.max(trackWidth, THUMB_SIZE + TRACK_PAD)],
    extrapolate: "clamp",
  });

  const labelOpacity = translateX.interpolate({
    inputRange: [0, Math.max(maxTravel * 0.6, 1)],
    outputRange: [1, 0.2],
    extrapolate: "clamp",
  });

  const isDisabled = disabled || loading;

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={t("interact.swipeHint")}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      {...(Platform.OS === "web"
        ? ({
            tabIndex: isDisabled ? -1 : 0,
            onKeyDown: handleKeyDown,
          } as any)
        : {})}
      style={[
        styles.swipeTrack,
        confirmed && styles.swipeTrackConfirmed,
        isDisabled && styles.disabledOpacity,
        style,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.swipeFill,
          {
            width: confirmed ? "100%" : progressWidth,
            backgroundColor: confirmed ? bento.mint : bento.iceBlue,
          },
        ]}
      />

      <View pointerEvents="none" style={styles.swipeLabelWrap}>
        {confirmed ? (
          <View style={styles.swipeConfirmedRow}>
            <Ionicons name="checkmark-circle" size={18} color={bento.mintText} />
            <Text style={styles.swipeConfirmedText}>{resolvedConfirmedLabel}</Text>
          </View>
        ) : (
          <Animated.Text
            style={[styles.swipeLabelText, { opacity: labelOpacity }]}
            numberOfLines={1}
          >
            {loading ? t("interact.processing") : label}
          </Animated.Text>
        )}
      </View>

      {!confirmed && (
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.swipeThumb,
            { transform: [{ translateX }] },
          ]}
        >
          <Pressable
            onPress={reducedMotion ? triggerConfirm : undefined}
            style={styles.swipeThumbInner}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {loading ? (
              <ActivityIndicator size="small" color={bento.obsidianForeground} />
            ) : (
              <Ionicons
                name="arrow-forward"
                size={18}
                color={bento.obsidianForeground}
              />
            )}
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. MorphingCopyButton                                                      */
/* -------------------------------------------------------------------------- */

export interface MorphingCopyButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  onCopied?: (value: string) => void;
  resetMs?: number;
  compact?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

async function copyTextCrossPlatform(value: string): Promise<boolean> {
  try {
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      navigator.clipboard?.writeText
    ) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function MorphingCopyButton({
  value,
  label,
  copiedLabel,
  onCopied,
  resetMs = 1800,
  compact = false,
  accessibilityLabel,
  style,
}: MorphingCopyButtonProps) {
  const { t } = useI18n();
  const resolvedLabel = label ?? t("interact.copy");
  const resolvedCopiedLabel = copiedLabel ?? t("interact.copied");
  const reducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  const handlePress = async () => {
    await copyTextCrossPlatform(value);
    setCopied(true);
    onCopied?.(value);

    if (!reducedMotion) {
      Animated.sequence([
        Animated.spring(scale, {
          toValue: 0.94,
          ...MOTION.springGlide,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          ...MOTION.springGlide,
          useNativeDriver: true,
        }),
      ]).start();
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), resetMs);
  };

  return (
    <Animated.View
      style={[styles.copyButtonWrap, { transform: [{ scale }] }, style]}
    >
      <Pressable
        onPress={handlePress}
        hitSlop={compact ? { top: 8, bottom: 8, left: 6, right: 6 } : undefined}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ??
          (copied ? resolvedCopiedLabel : `${resolvedLabel} ${value}`)
        }
        style={({ pressed }) => [
          styles.copyButton,
          compact && styles.copyButtonCompact,
          copied && styles.copyButtonCopied,
          pressed && !copied && styles.copyButtonPressed,
        ]}
      >
        <Ionicons
          name={copied ? "checkmark-circle" : "copy-outline"}
          size={compact ? 14 : 16}
          color={copied ? bento.mintText : shadcn.foreground}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.copyButtonText,
            copied && styles.copyButtonTextCopied,
          ]}
        >
          {copied ? resolvedCopiedLabel : resolvedLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ShakeView                                                               */
/* -------------------------------------------------------------------------- */

export interface ShakeViewProps {
  triggerKey: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ShakeView({ triggerKey, children, style }: ShakeViewProps) {
  const reducedMotion = useReducedMotion();
  const translateX = useRef(new Animated.Value(0)).current;
  const prevKeyRef = useRef(triggerKey);

  useEffect(() => {
    if (triggerKey === prevKeyRef.current) return;
    prevKeyRef.current = triggerKey;
    if (triggerKey <= 0 || reducedMotion) return;

    translateX.setValue(0);
    Animated.sequence([
      Animated.timing(translateX, { toValue: -8, duration: 48, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 7, duration: 52, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -5, duration: 52, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 3, duration: 48, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 44, useNativeDriver: true }),
    ]).start();
  }, [triggerKey, reducedMotion, translateX]);

  return (
    <Animated.View style={[style, { transform: [{ translateX }] }]}>
      {children}
    </Animated.View>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. StepTrack                                                               */
/* -------------------------------------------------------------------------- */

export interface StepTrackItem {
  label: string;
}

export interface StepTrackProps {
  steps: StepTrackItem[];
  currentStep: number; // 0-indexed active/reached step
  tone?: "info" | "success" | "danger" | "warning";
  style?: StyleProp<ViewStyle>;
}

export function StepTrack({
  steps,
  currentStep,
  tone = "info",
  style,
}: StepTrackProps) {
  const reducedMotion = useReducedMotion();
  const clampedStep = clamp(currentStep, 0, Math.max(0, steps.length - 1));
  const ratio = steps.length > 1 ? clampedStep / (steps.length - 1) : 1;
  const progress = useRef(new Animated.Value(ratio)).current;
  const [barWidth, setBarWidth] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(ratio);
      return;
    }
    Animated.spring(progress, {
      toValue: ratio,
      ...MOTION.springGlide,
      useNativeDriver: false,
    }).start();
  }, [ratio, reducedMotion, progress]);

  const activeColor =
    tone === "success"
      ? bento.mintText
      : tone === "danger"
      ? shadcn.destructive
      : tone === "warning"
      ? bento.butterText
      : bento.iceBlueText;

  const fillWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(barWidth, 1)],
  });

  return (
    <View
      style={[styles.stepTrackRoot, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 0,
        max: Math.max(1, steps.length - 1),
        now: clampedStep,
        text: steps[clampedStep]?.label,
      }}
    >
      <View
        style={styles.stepRailWrap}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        <View style={styles.stepRailBg} />
        <Animated.View
          style={[
            styles.stepRailFill,
            { backgroundColor: activeColor, width: fillWidth },
          ]}
        />
        <View style={styles.stepNodesRow}>
          {steps.map((step, index) => {
            const reached = index <= clampedStep;
            const isCurrent = index === clampedStep;
            return (
              <View
                key={`${step.label}-${index}`}
                style={[
                  styles.stepNode,
                  reached && {
                    backgroundColor: activeColor,
                    borderColor: activeColor,
                  },
                  isCurrent && styles.stepNodeCurrent,
                ]}
              >
                {reached && (
                  <Ionicons
                    name={
                      tone === "danger" && isCurrent
                        ? "close"
                        : "checkmark"
                    }
                    size={10}
                    color={bento.surface}
                  />
                )}
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.stepLabelsRow}>
        {steps.map((step, index) => {
          const isCurrent = index === clampedStep;
          const alignStyle =
            index === 0
              ? styles.stepLabelLeft
              : index === steps.length - 1
              ? styles.stepLabelRight
              : styles.stepLabelCenter;
          return (
            <Text
              key={`${step.label}-lbl-${index}`}
              style={[
                styles.stepLabel,
                alignStyle,
                isCurrent && {
                  color: activeColor,
                  fontFamily: typography.family.semibold,
                },
              ]}
              numberOfLines={1}
            >
              {step.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. AckConfirmButton                                                        */
/* -------------------------------------------------------------------------- */

export interface AckConfirmButtonProps {
  acknowledged: boolean;
  onPress: () => void;
  loading?: boolean;
  label?: string;
  acknowledgedLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function AckConfirmButton({
  acknowledged,
  onPress,
  loading = false,
  label,
  acknowledgedLabel,
  style,
}: AckConfirmButtonProps) {
  const { t } = useI18n();
  const resolvedLabel = label ?? t("interact.ackIdle");
  const resolvedAcknowledgedLabel = acknowledgedLabel ?? t("interact.ackDone");
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!acknowledged || reducedMotion) return;
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 1.03,
        ...MOTION.springGlide,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        ...MOTION.springGlide,
        useNativeDriver: true,
      }),
    ]).start();
  }, [acknowledged, reducedMotion, scale]);

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        disabled={acknowledged || loading}
        accessibilityRole="button"
        accessibilityLabel={
          acknowledged ? resolvedAcknowledgedLabel : resolvedLabel
        }
        accessibilityState={{
          disabled: acknowledged || loading,
          checked: acknowledged,
          busy: loading,
        }}
        style={[
          styles.ackButton,
          acknowledged ? styles.ackButtonDone : styles.ackButtonIdle,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={bento.obsidianForeground} />
        ) : (
          <Ionicons
            name={acknowledged ? "checkmark-circle" : "checkmark-circle-outline"}
            size={18}
            color={acknowledged ? bento.mintText : bento.obsidianForeground}
          />
        )}
        <Text
          style={[
            styles.ackButtonText,
            acknowledged
              ? styles.ackButtonTextDone
              : styles.ackButtonTextIdle,
          ]}
        >
          {acknowledged ? resolvedAcknowledgedLabel : resolvedLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disabledOpacity: {
    opacity: 0.55,
  },
  holdRoot: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    borderWidth: 1,
    overflow: "hidden",
    justifyContent: "center",
    position: "relative",
  },
  holdFill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
  },
  holdContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  holdText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
  },
  swipeTrack: {
    minHeight: THUMB_SIZE + TRACK_PAD * 2,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.input,
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
    ...(Platform.OS === "web" ? ({ userSelect: "none" } as any) : {}),
  },
  swipeTrackConfirmed: {
    borderColor: shadcn.status.success.border,
    backgroundColor: bento.mint,
  },
  swipeFill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.full,
  },
  swipeLabelWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: THUMB_SIZE + spacing.md,
  },
  swipeLabelText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  swipeConfirmedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  swipeConfirmedText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: bento.mintText,
  },
  swipeThumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    marginLeft: TRACK_PAD,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "grab" } as any) : {}),
  },
  swipeThumbInner: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  copyButtonWrap: {
    alignSelf: "flex-start",
    flexShrink: 0,
  },
  copyButton: {
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.pillSurface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
  copyButtonCompact: {
    minHeight: 30,
    paddingVertical: 5,
    paddingHorizontal: 10,
    gap: 5,
  },
  copyButtonPressed: {
    backgroundColor: shadcn.secondaryPressed,
  },
  copyButtonCopied: {
    backgroundColor: bento.mint,
    borderColor: shadcn.status.success.border,
  },
  copyButtonText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    lineHeight: 16,
    color: shadcn.foreground,
  },
  copyButtonTextCopied: {
    color: bento.mintText,
  },
  stepTrackRoot: {
    width: "100%",
    gap: spacing.xs,
  },
  stepRailWrap: {
    height: 20,
    justifyContent: "center",
    position: "relative",
  },
  stepRailBg: {
    height: 3,
    borderRadius: radius.full,
    backgroundColor: shadcn.border,
    width: "100%",
  },
  stepRailFill: {
    position: "absolute",
    left: 0,
    height: 3,
    borderRadius: radius.full,
  },
  stepNodesRow: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepNode: {
    width: 16,
    height: 16,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: shadcn.input,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNodeCurrent: {
    width: 18,
    height: 18,
  },
  stepLabelsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  stepLabel: {
    flex: 1,
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  stepLabelLeft: {
    textAlign: "left",
  },
  stepLabelCenter: {
    textAlign: "center",
  },
  stepLabelRight: {
    textAlign: "right",
  },
  ackButton: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  ackButtonIdle: {
    backgroundColor: bento.obsidian,
  },
  ackButtonDone: {
    backgroundColor: bento.mint,
    borderWidth: 1,
    borderColor: shadcn.status.success.border,
  },
  ackButtonText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
  },
  ackButtonTextIdle: {
    color: bento.obsidianForeground,
  },
  ackButtonTextDone: {
    color: bento.mintText,
  },
});
