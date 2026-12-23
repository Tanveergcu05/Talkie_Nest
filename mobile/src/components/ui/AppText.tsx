import React, { createContext, useContext } from 'react';
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextProps,
  type TextInputProps,
} from 'react-native';
import { MAX_FONT_SCALE } from '../../theme';
import { fontFor } from '../../theme/fonts';

/** True inside another Text, where a piece without its own weight keeps the outer one. */
const InsideText = createContext(false);

function withFont(style: TextProps['style'], inherit: boolean): TextProps['style'] {
  const flat = StyleSheet.flatten(style);
  if (flat?.fontFamily || (inherit && !flat?.fontWeight)) return style;
  const font = fontFor(flat?.fontWeight);
  return font ? [style, font] : style;
}

/**
 * Drop-in replacements for React Native's Text and TextInput (report P2-17).
 *
 * Both use the app's own font, and still follow the phone's font-size setting, but stop
 * growing at MAX_FONT_SCALE so rows, pills, headers and the tab bar keep their shape at the
 * largest system size. Pass `maxFontSizeMultiplier` to override per element.
 *
 * React 19 dropped `defaultProps` on function components, so a wrapper is the only
 * reliable way to set this app-wide.
 */
export function Text({
  maxFontSizeMultiplier = MAX_FONT_SCALE, style, children, ...rest
}: TextProps & { ref?: React.Ref<RNText> }) {
  const inside = useContext(InsideText);
  const plain = typeof children === 'string' || typeof children === 'number';
  return (
    <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} style={withFont(style, inside)}>
      {plain || inside ? children : <InsideText.Provider value>{children}</InsideText.Provider>}
    </RNText>
  );
}

export function TextInput({
  maxFontSizeMultiplier = MAX_FONT_SCALE, style,
  ...rest
}: TextInputProps & { ref?: React.Ref<RNTextInput> }) {
  return <RNTextInput maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} style={withFont(style, false)} />;
}

/** `useRef<TextInput>()` / `useRef<Text>()` keep working: the type is the native instance. */
export type Text = RNText;
export type TextInput = RNTextInput;
