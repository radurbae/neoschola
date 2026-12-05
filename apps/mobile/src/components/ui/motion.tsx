import React, { useEffect, useRef, useState } from "react";
import { handleChoiceKeyDown } from "./choiceKeyboard";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
  GestureResponderEvent,
} from "react-native";

export const MOTION = {
  easeOutExpo: Easing.bezier(0.16, 1, 0.3, 1),
  easeOutBack: Easing.bezier(0.34, 1.35, 0.64, 1),
  easeInQuick: Easing.bezier(0.55, 0.06, 0.68, 0.19),
  easeSmooth: Easing.bezier(0.22, 1, 0.36, 1),
  springGlide: { stiffness: 320, damping: 26, mass: 0.9 },
  springSoft: { stiffness: 260, damping: 30, mass: 1 },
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
  tooltip?: string;
  ariaCurrent?: "page" | boolean;
  ariaPressed?: boolean;
  webDataAttrs?: Record<string, string>;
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
  tooltip,
  ariaCurrent,
  ariaPressed,
  webDataAttrs,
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
            ...(onKeyDown || accessibilityRole === "radio" || accessibilityRole === "checkbox" ? {
              onKeyDown: (event: any) => {
                onKeyDown?.(event);
                if (!disabled && !event.defaultPrevented && (accessibilityRole === "radio" || accessibilityRole === "checkbox")) {
                  handleChoiceKeyDown(event, accessibilityRole);
                }
              },
            } : {}),
            ...(tooltip ? { title: tooltip } : {}),
            ...(ariaCurrent !== undefined ? { "aria-current": ariaCurrent } : {}),
            ...(ariaPressed !== undefined ? { "aria-pressed": ariaPressed } : {}),
            ...(webDataAttrs ?? {}),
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
  offsetY = 6,
  children,
  style,
}: FadeSlideViewProps) {
  const reducedMotion = useReducedMotion();
  const anim = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const clampedOffsetY = Math.max(-6, Math.min(6, offsetY));

  useEffect(() => {
    if (reducedMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(0);
    const springAnim = Animated.spring(anim, {
      toValue: 1,
      ...MOTION.springSoft,
      useNativeDriver: Platform.OS !== "web",
    });
    const composite =
      delay > 0 ? Animated.sequence([Animated.delay(delay), springAnim]) : springAnim;
    composite.start();
    return () => composite.stop();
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

export interface RollingNumberProps {
  value: string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  numberOfLines?: number;
}

const ROLLING_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const DIGIT_RE = /\d/;
const WEB_HIDDEN_PROPS = Platform.OS === "web" ? ({ "aria-hidden": true } as any) : {};

interface RollingDigitProps {
  digit: number;
  lineHeight: number;
  delayMs: number;
  textStyle: TextStyle;
}

function RollingDigit({ digit, lineHeight, delayMs, textStyle }: RollingDigitProps) {
  const useNativeDriver = Platform.OS !== "web";
  const translateY = useRef(new Animated.Value(-digit * lineHeight)).current;
  const prevDigitRef = useRef(digit);

  useEffect(() => {
    if (prevDigitRef.current === digit) {
      translateY.setValue(-digit * lineHeight);
      return;
    }
    prevDigitRef.current = digit;
    const springAnim = Animated.spring(translateY, {
      toValue: -digit * lineHeight,
      ...MOTION.springGlide,
      useNativeDriver,
    });
    const anim =
      delayMs > 0
        ? Animated.sequence([Animated.delay(delayMs), springAnim])
        : springAnim;
    anim.start();
    return () => anim.stop();
  }, [digit, lineHeight, delayMs, translateY, useNativeDriver]);

  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden={true}
      {...WEB_HIDDEN_PROPS}
      style={[rollingStyles.digitColumn, { height: lineHeight }]}
    >
      <Animated.View style={{ transform: [{ translateY }] }}>
        {ROLLING_DIGITS.map((d) => (
          <Text
            key={d}
            style={[
              textStyle,
              rollingStyles.digitGlyph,
              { height: lineHeight, lineHeight },
            ]}
          >
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

export function RollingNumber({
  value,
  style,
  accessibilityLabel,
  numberOfLines,
}: RollingNumberProps) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion || !DIGIT_RE.test(value)) {
    return (
      <Text
        style={style}
        numberOfLines={numberOfLines}
        accessibilityLabel={accessibilityLabel}
      >
        {value}
      </Text>
    );
  }

  const flatStyle = StyleSheet.flatten(style) ?? {};
  const fontSize = typeof flatStyle.fontSize === "number" ? flatStyle.fontSize : 16;
  const lineHeight =
    typeof flatStyle.lineHeight === "number"
      ? flatStyle.lineHeight
      : Math.round(fontSize * 1.25);

  const textStyle: TextStyle = {
    color: flatStyle.color,
    fontFamily: flatStyle.fontFamily,
    fontSize,
    fontStyle: flatStyle.fontStyle,
    fontWeight: flatStyle.fontWeight,
    letterSpacing: flatStyle.letterSpacing,
    textTransform: flatStyle.textTransform,
    fontVariant: ["tabular-nums"],
  };

  const resolvedLabel = accessibilityLabel ?? value;
  const chars = Array.from(value);
  let digitOrder = 0;

  return (
    <View
      accessible={true}
      accessibilityLabel={resolvedLabel}
      {...(Platform.OS === "web" ? ({ "aria-label": resolvedLabel } as any) : {})}
      style={[
        rollingStyles.row,
        numberOfLines === 1 ? { maxHeight: lineHeight } : null,
      ]}
    >
      {chars.map((char, index) => {
        if (char >= "0" && char <= "9") {
          const delayMs = digitOrder * 30;
          digitOrder += 1;
          return (
            <RollingDigit
              key={`d-${index}`}
              digit={Number(char)}
              lineHeight={lineHeight}
              delayMs={delayMs}
              textStyle={textStyle}
            />
          );
        }
        return (
          <Text
            key={`c-${index}`}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden={true}
            {...WEB_HIDDEN_PROPS}
            style={[textStyle, rollingStyles.nonDigitGlyph, { lineHeight }]}
          >
            {char}
          </Text>
        );
      })}
    </View>
  );
}

const rollingStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  digitColumn: {
    overflow: "hidden",
  },
  digitGlyph: {
    textAlign: "center",
    includeFontPadding: false,
  },
  nonDigitGlyph: {
    includeFontPadding: false,
  },
});
