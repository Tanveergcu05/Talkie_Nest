import React from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  type TextProps,
  type TextInputProps,
} from 'react-native';
import { MAX_FONT_SCALE } from '../../theme';

/**
 * Drop-in replacements for React Native's Text and TextInput (report P2-17).
 *
 * Both still follow the phone's font-size setting, but stop growing at MAX_FONT_SCALE
 * so rows, pills, headers and the tab bar keep their shape at the largest system size.
 * Pass `maxFontSizeMultiplier` to override per element.
 *
 * React 19 dropped `defaultProps` on function components, so a wrapper is the only
 * reliable way to set this app-wide.
 */
export function Text({ maxFontSizeMultiplier = MAX_FONT_SCALE, ...rest }: TextProps & { ref?: React.Ref<RNText> }) {
  return <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} />;
}

export function TextInput({
  maxFontSizeMultiplier = MAX_FONT_SCALE,
  ...rest
}: TextInputProps & { ref?: React.Ref<RNTextInput> }) {
  return <RNTextInput maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} />;
}

/** `useRef<TextInput>()` / `useRef<Text>()` keep working: the type is the native instance. */
export type Text = RNText;
export type TextInput = RNTextInput;
