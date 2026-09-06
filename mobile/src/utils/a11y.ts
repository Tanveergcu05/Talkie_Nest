/** Accessibility defaults for TalkieNest (WCAG 2.2 / Apple HIG / Material). */

export const MIN_TOUCH_TARGET = 44;
/** Dense chrome (headers, chips) may cap scaling so layout still fits. */
export const MAX_FONT_CHROME = 1.4;
export const ICON_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 } as const;

export function a11yIconButton(
  label: string,
  opts?: { disabled?: boolean; hint?: string; selected?: boolean },
) {
  return {
    accessibilityRole: 'button' as const,
    accessibilityLabel: label,
    ...(opts?.hint ? { accessibilityHint: opts.hint } : {}),
    accessibilityState: {
      disabled: !!opts?.disabled,
      selected: opts?.selected,
    },
    hitSlop: ICON_HIT_SLOP,
  };
}

export function a11yField(label: string, error?: string) {
  return {
    accessibilityLabel: label,
    ...(error ? { accessibilityHint: error } : {}),
  };
}

export function a11yErrorProps() {
  return {
    accessibilityRole: 'alert' as const,
    accessibilityLiveRegion: 'polite' as const,
  };
}
