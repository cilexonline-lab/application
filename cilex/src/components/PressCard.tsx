// Carta che risponde al tocco: si abbassa di un soffio (scala 0,97) e torna, senza rimbalzi.
// Con "Riduci movimento" solo un lieve cambio di opacità. Stesse props di Pressable (anche style come funzione).
import React, { useRef } from 'react';
import { Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { World, worldMotion } from '../motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type Rect = { x: number; y: number; w: number; h: number };

// openFrom: al tocco misura la carta e passa la sua posizione (il foglio si espande da lì). Se non si riesce a misurare, apre comunque.
type Props = Omit<PressableProps, 'style'> & { openFrom?: (from?: Rect) => void; world?: World; style?: StyleProp<ViewStyle> | ((s: { pressed: boolean }) => StyleProp<ViewStyle>) };

export default function PressCard({ world = 'standard', style, onPressIn, onPressOut, onPress, openFrom, ...rest }: Props) {
  const ref = useRef<View>(null);
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  const down = worldMotion(world) === worldMotion('luxury') ? 120 : 80; // Luxury un po' più lento
  const a = useAnimatedStyle(() => ({
    transform: [{ scale: reduce ? 1 : 1 - 0.03 * p.value }],
    opacity: reduce ? 1 - 0.15 * p.value : 1,
  }));
  return (
    <AnimatedPressable
      {...rest}
      ref={ref as any}
      onPress={openFrom ? () => {
        const r: any = ref.current;
        if (r?.measureInWindow) r.measureInWindow((x: number, y: number, w: number, h: number) => openFrom(w > 0 ? { x, y, w, h } : undefined));
        else openFrom(undefined);
      } : onPress}
      onPressIn={(e) => { p.value = withTiming(1, { duration: down, easing: Easing.out(Easing.quad) }); onPressIn?.(e); }}
      onPressOut={(e) => { p.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) }); onPressOut?.(e); }}
      style={[typeof style === 'function' ? style({ pressed: false }) : style, a]}
    />
  );
}
