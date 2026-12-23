import type { TextStyle } from 'react-native';

/** Figtree (SIL Open Font License, see assets/fonts/OFL.txt). One file per weight. */
export const FONT_FILES = {
  Figtree_400Regular: require('../../assets/fonts/Figtree_400Regular.ttf'),
  Figtree_500Medium: require('../../assets/fonts/Figtree_500Medium.ttf'),
  Figtree_600SemiBold: require('../../assets/fonts/Figtree_600SemiBold.ttf'),
  Figtree_700Bold: require('../../assets/fonts/Figtree_700Bold.ttf'),
};

let ready = false;

/** Until the files are loaded (or if that fails) text uses the phone's own font. */
export function setFontsReady(value: boolean): void {
  ready = value;
}

/**
 * Android ignores fontWeight on a custom font, so each weight is its own family.
 * One step lighter than asked: Figtree reads heavier than Roboto at the same weight.
 */
export function fontFor(weight: TextStyle['fontWeight']): TextStyle | null {
  if (!ready) return null;
  const w = weight === 'bold' ? 700 : Number(weight) || 400;
  const fontFamily = w >= 800 ? 'Figtree_700Bold'
    : w >= 700 ? 'Figtree_600SemiBold'
      : w >= 500 ? 'Figtree_500Medium'
        : 'Figtree_400Regular';
  return { fontFamily, fontWeight: 'normal' };
}
