// Carte a catena: dissolvenza + piccolo scorrimento, con ritardo a scalare (solo le prime 6, le altre subito).
// Tempi dal mondo (Standard rapido, Luxury lento). "Riduci movimento" = sola dissolvenza semplice, senza ritardi.
import React, { useEffect } from 'react';
import { ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { ease, MAX_STAGGER, World, worldMotion } from '../motion';

export default function FadeIn({ index = 0, world = 'standard', children, style }: { index?: number; world?: World; children: React.ReactNode; style?: ViewStyle }) {
  const m = worldMotion(world);
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    const delay = reduce ? 0 : (index < MAX_STAGGER ? index : 0) * m.stagger;
    v.value = withDelay(delay, withTiming(1, { duration: reduce ? 150 : m.fade, easing: ease.out }));
  }, []);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: reduce ? 0 : (1 - v.value) * m.rise }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}
