import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
  GestureResponderEvent,
} from "react-native";

export const MOTION = {
  easeOutExpo: Easing.bezier(0.16, 1, 0.3, 1),
  easeOutBack: Easing.bezier(0.34, 1.35, 0.64, 1),
  easeInQuick: Easing.bezier(0.55, 0.06, 0.68, 0.19),
  easeSmooth: Easing.bezier(0.22, 1, 0.36, 1),
  duration: {
    fast: 160,
    normal: 260,
    enter: 340,
    stagger: 45,
    exit: 200,
    chart: 420,
  },
} as const;

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(enabled);
      })
      .catch(() => {});

    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => {
        setReduced(enabled);
      }
    );

    let mediaQuery: MediaQueryList | undefined;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      mediaQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
      if (mediaQuery) {
        setReduced(mediaQuery.matches);
        mediaQuery.addEventListener?.("change", handleMediaChange);
      }
    }

    return () => {
      mounted = false;
      subscription?.remove?.();
      mediaQuery?.removeEventListener?.("change", handleMediaChange);
    };
  }, []);

  return reduced;
}

export interface SpringPressableProps {
  children: React.ReactNode;
  onPress?: ((event: GestureResponderEvent) => void) | undefined;
  onLayout?: PressableProps["onLayout"];
  onKeyDown?: (event: any) => void;
  disabled?: boolean;
  accessibilityRole?: PressableProps["accessibilityRole"];
  accessibilityLabel?: string;
  accessibilityState?: PressableProps["accessibilityState"];
  hitSlop?: PressableProps["hitSlop"];
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  testID?: string;
  activeScale?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function SpringPressable({
  children,
  onPress,
  onLayout,
  onKeyDown,
  disabled = false,
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  style,
  testID,
  activeScale = 0.975,
}: SpringPressableProps) {
  const reducedMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const useNativeDriver = Platform.OS !== "web";

  const handlePressIn = (_e: GestureResponderEvent) => {
    if (disabled) return;
    setPressed(true);
    if (reducedMotion) return;
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: activeScale,
        duration: 90,
        easing: MOTION.easeOutExpo,
        useNativeDriver,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0.92,
        duration: 90,
        easing: MOTION.easeOutExpo,
        useNativeDriver,
      }),
    ]).start();
  };

  const handlePressOut = (_e: GestureResponderEvent) => {
    if (disabled) return;
    setPressed(false);
    if (reducedMotion) return;
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 300,
        friction: 20,
        useNativeDriver,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 150,
        easing: MOTION.easeSmooth,
        useNativeDriver,
      }),
    ]).start();
  };

  const resolvedStyle = typeof style === "function" ? style({ pressed }) : style;

  return (
    <AnimatedPressable
      onPress={onPress}
      onLayout={onLayout}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      hitSlop={hitSlop}
      testID={testID}
      {...(Platform.OS === "web"
        ? ({
            ...(onKeyDown ? { onKeyDown } : {}),
            ...(accessibilityState?.expanded !== undefined
              ? { "aria-expanded": accessibilityState.expanded }
              : {}),
            ...(accessibilityState?.selected !== undefined
              ? { "aria-selected": accessibilityState.selected }
              : {}),
            ...(accessibilityState?.disabled !== undefined
              ? { "aria-disabled": accessibilityState.disabled }
              : {}),
            ...(accessibilityState?.checked !== undefined
              ? { "aria-checked": accessibilityState.checked }
              : {}),
            ...(accessibilityState?.busy !== undefined
              ? { "aria-busy": accessibilityState.busy }
              : {}),
          } as any)
        : {})}
      style={[
        resolvedStyle,
        {
          transform: [{ scale: scaleAnim }],
          opacity: opacityAnim,
        },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}

export interface FadeSlideViewProps {
  transitionKey?: string;
  delay?: number;
  offsetY?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function FadeSlideView({
  transitionKey,
  delay = 0,
  offsetY = 8,
  children,
  style,
}: FadeSlideViewProps) {
  const reducedMotion = useReducedMotion();
  const anim = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const clampedOffsetY = Math.max(-8, Math.min(8, offsetY));

  useEffect(() => {
    if (reducedMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: MOTION.duration.enter,
      delay,
      easing: MOTION.easeOutExpo,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [transitionKey, delay, reducedMotion]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [clampedOffsetY, 0],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export interface StaggerItemProps {
  index: number;
  stepMs?: number;
  baseDelayMs?: number;
  offsetY?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function StaggerItem({
  index,
  stepMs = 45,
  baseDelayMs = 20,
  offsetY = 8,
  children,
  style,
}: StaggerItemProps) {
  const reducedMotion = useReducedMotion();
  const anim = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const clampedOffsetY = Math.max(-8, Math.min(8, offsetY));

  useEffect(() => {
    if (reducedMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: MOTION.duration.enter,
      delay: baseDelayMs + index * stepMs,
      easing: MOTION.easeOutExpo,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [index, stepMs, baseDelayMs, reducedMotion]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [clampedOffsetY, 0],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
