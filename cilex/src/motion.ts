// Un solo posto per il movimento dell'app: due "personalità", una per mondo.
// Standard = rapido e deciso, glow azzurro. Luxury = lento e morbido, luce oro. Mai oltre 600 ms.
import { Easing } from 'react-native-reanimated';
import { colors, luxury } from './theme';

export type World = 'standard' | 'luxury';

export const motion = {
  standard: { enter: 280, exit: 200, fade: 220, stagger: 45, rise: 14, glow: colors.brand },
  luxury: { enter: 520, exit: 380, fade: 420, stagger: 90, rise: 8, glow: luxury.brand },
} as const;

export const MAX_STAGGER = 6;           // oltre la sesta carta compaiono subito
export const ease = { out: Easing.out(Easing.cubic), in: Easing.in(Easing.cubic), inOut: Easing.inOut(Easing.cubic) };
export const worldMotion = (w: World = 'standard') => motion[w];
