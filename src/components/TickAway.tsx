import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent } from 'react-native';

/** How long a ticked item stays struck through before it leaves. */
export const TICK_HOLD_MS = 1000;
/** How long it takes to fade and drift out of view. */
export const TICK_FADE_MS = 760;
/** How long the space it leaves takes to close, once the fade is underway. */
export const TICK_COLLAPSE_MS = 420;
/** How far into the fade the gap starts closing. */
const COLLAPSE_AT = 0.45;

/**
 * Holds a ticked item in place for a beat, then eases it out of the list.
 *
 * Ticking something off should be visible: a row that vanished on touch would
 * leave nothing to show it had been the right one. The caller marks the item
 * done in `onGone` rather than on the tap, because the lists these rows live
 * in drop a reminder the moment it is done — toggling first would take the row
 * away before anything could animate.
 *
 * Two values rather than one, because they cannot share a driver: opacity and
 * translation run on the native one, while a height has to be animated in JS.
 * The height trails the fade so the rows below rise into the gap while it is
 * still emptying, instead of snapping up once the row has gone.
 */
export function TickAway({
  ticked,
  onGone,
  children,
}: {
  ticked: boolean;
  onGone: () => void;
  children: React.ReactNode;
}) {
  const fade = useRef(new Animated.Value(0)).current;
  const collapse = useRef(new Animated.Value(0)).current;
  // Measured while the row is still at its natural size: a height can only be
  // animated from a number, and `auto` is not one.
  const [height, setHeight] = useState<number | null>(null);
  // Held in a ref so the timer's callback always reaches the current one
  // rather than the one captured when the effect first ran.
  const gone = useRef(onGone);
  gone.current = onGone;

  useEffect(() => {
    if (!ticked) return;
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(fade, {
          toValue: 1,
          duration: TICK_FADE_MS,
          // Eases out rather than in: accelerating away reads as a yank, while
          // slowing as it goes reads as the row settling out of the list.
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(TICK_FADE_MS * COLLAPSE_AT),
          Animated.timing(collapse, {
            toValue: 1,
            duration: TICK_COLLAPSE_MS,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
      ]).start(({ finished }) => {
        if (finished) gone.current();
      });
    }, TICK_HOLD_MS);
    return () => clearTimeout(timer);
  }, [ticked, fade, collapse]);

  const onLayout = (e: LayoutChangeEvent) => {
    // Only while it is sitting still — re-reading mid-collapse would animate
    // the height towards whatever it had already shrunk to.
    if (!ticked) setHeight(e.nativeEvent.layout.height);
  };

  return (
    <Animated.View
      style={
        ticked && height !== null
          ? {
              height: collapse.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }),
              overflow: 'hidden',
            }
          : undefined
      }
    >
      <Animated.View
        onLayout={onLayout}
        style={{
          opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [
            { translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [0, 10] }) },
          ],
        }}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}
