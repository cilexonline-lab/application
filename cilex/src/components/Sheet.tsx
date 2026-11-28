// Foglio che sale dal basso per i dettagli (locali, club, servizi). Si chiude trascinando la maniglia
// verso il basso, toccando lo sfondo o col tasto ×. Solo Reanimated + Gesture Handler.
// "Riduci movimento" attivo = semplice dissolvenza (nessuno scorrimento).
import React, { useCallback, useEffect } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useT } from '../i18n';
import { colors, radius } from '../theme';
import { World, worldMotion } from '../motion';

// detents: si apre a ~70% dell'altezza; trascinando su sale a schermo intero, giù chiude. Senza: sempre a schermo intero.
export default function Sheet({ children, world = 'standard', bg = colors.bg, detents = false }: { children: React.ReactNode; world?: World; bg?: string; detents?: boolean }) {
  const m = worldMotion(world);
  const accent = m.glow;
  const OPEN_MS = m.enter;
  const CLOSE_MS = m.exit;
  const t = useT();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { width: W, height: H } = Dimensions.get('window');
  // Se arriva da una carta (route.params.from) il foglio nasce con la sua forma e si espande fino a schermo; chiudendo torna alla carta.
  const from = (useRoute<any>().params ?? {}).from as { x: number; y: number; w: number; h: number } | undefined;
  const sheetTop = insets.top + 16;
  const Hs = H - sheetTop;
  const morph = !!from && !reduce && from.w > 0;
  const sx0 = morph ? Math.min(1, from!.w / W) : 1;
  const sy0 = morph ? Math.min(1, from!.h / Hs) : 1;
  const dx0 = morph ? from!.x + from!.w / 2 - W / 2 : 0;
  const dy0 = morph ? from!.y + from!.h / 2 - (sheetTop + Hs / 2) : 0;
  const p = useSharedValue(0);   // 0 = chiuso, 1 = aperto
  const HALF = detents ? Math.round(Hs * 0.3) : 0; // quanto resta abbassato nella posizione intermedia
  const snap = useSharedValue(HALF); // posizione a riposo (0 = schermo intero)
  const drag = useSharedValue(0);    // px trascinati rispetto alla posizione a riposo (+ giù)

  useEffect(() => {
    p.value = withTiming(1, { duration: reduce ? 180 : OPEN_MS, easing: Easing.out(Easing.cubic) });
  }, []);

  const leave = useCallback(() => { if (nav.canGoBack()) nav.goBack(); }, [nav]);
  const close = useCallback(() => {
    p.value = withTiming(0, { duration: reduce ? 150 : CLOSE_MS, easing: Easing.in(Easing.cubic) }, (done) => { if (done) runOnJS(leave)(); });
  }, [leave, reduce]);

  const pan = Gesture.Pan()
    .onUpdate((e) => { drag.value = Math.max(-snap.value, e.translationY); })
    .onEnd((e) => {
      const pos = snap.value + drag.value;
      const closeAt = HALF + 110;
      if (pos > closeAt || (e.velocityY > 900 && snap.value >= HALF)) {
        // chiude partendo dalla posizione raggiunta
        snap.value = pos; drag.value = 0;
        p.value = withTiming(0, { duration: CLOSE_MS, easing: Easing.out(Easing.quad) }, (done) => { if (done) runOnJS(leave)(); });
        return;
      }
      let target = pos < HALF / 2 ? 0 : HALF;
      if (e.velocityY < -700) target = 0;
      else if (e.velocityY > 900 && HALF > 0) target = HALF;
      snap.value = pos; drag.value = 0;
      snap.value = withTiming(target, { duration: 240, easing: Easing.out(Easing.cubic) });
    });

  const back = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0, 0.6]) * interpolate(snap.value + drag.value, [0, H * 0.5], [1, 0.3], 'clamp') }));
  const sheet = useAnimatedStyle(() => {
    if (morph) {
      const q = 1 - p.value;
      return { opacity: 1, transform: [{ translateX: dx0 * q }, { translateY: dy0 * q + snap.value + drag.value }, { scaleX: sx0 + (1 - sx0) * p.value }, { scaleY: sy0 + (1 - sy0) * p.value }] };
    }
    return {
      opacity: reduce ? p.value : interpolate(p.value, [0, 0.25, 1], [0, 1, 1]),
      transform: [{ translateY: reduce ? 0 : interpolate(p.value, [0, 1], [H, 0]) + snap.value + drag.value }],
    };
  });
  const inner = useAnimatedStyle(() => ({ opacity: morph ? interpolate(p.value, [0, 0.5, 1], [0, 0, 1], 'clamp') : 1, paddingBottom: Math.max(0, snap.value + drag.value) }));

  return (
    <View style={s.root}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, back]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel={t('back')} />
      </Animated.View>
      <Animated.View style={[s.glow, { shadowColor: accent, marginTop: sheetTop }, sheet]}>
      <View style={[s.sheet, { backgroundColor: bg, borderColor: accent + '77' }]}>
        <Animated.View style={[{ flex: 1 }, inner]}>
        <GestureDetector gesture={pan}>
          <View style={s.grab} accessible accessibilityRole="adjustable" accessibilityLabel={t('back')}>
            <View style={s.handle} />
          </View>
        </GestureDetector>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('back')} style={s.x}>
          <Text style={{ color: accent, fontSize: 22, lineHeight: 24, fontWeight: '600' }}>×</Text>
        </Pressable>
        <View style={{ flex: 1 }}>{children}</View>
        </Animated.View>
      </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  glow: { flex: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, shadowOpacity: 0.55, shadowRadius: 22, shadowOffset: { width: 0, height: -4 }, elevation: 14 },
  sheet: { flex: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, overflow: 'hidden', borderTopWidth: 1.5 },
  grab: { position: 'absolute', top: 0, left: 0, right: 0, height: 44, alignItems: 'center', paddingTop: 10, zIndex: 5 },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  x: { position: 'absolute', top: 8, right: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 6 },
});
