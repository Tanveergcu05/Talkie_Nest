import React from 'react';
import { View, ScrollView, StyleSheet, ViewStyle } from 'react-native';
import { Text } from './AppText';
import { themedStyles, type AppColorPalette, radius, spacing, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

const ROW_HEIGHT = 34;
const VISIBLE_ROWS = 3;

interface Props {
  interests: string[];
  variant?: 'light' | 'dark' | 'plain' | 'bare' | 'chips';
  style?: ViewStyle;
  emptyLabel?: string;
  /** Compact box for profile (sizes with selection count) */
  compact?: boolean;
}

function boxHeight(count: number, compact: boolean): number {
  if (count === 0) return ROW_HEIGHT + spacing.md * 2;
  if (compact) {
    if (count <= 2) return ROW_HEIGHT + spacing.md * 2 + 4;
    if (count <= 4) return ROW_HEIGHT * 2 + spacing.md * 2 + 8;
  }
  return ROW_HEIGHT * VISIBLE_ROWS + spacing.md * 2 + 8;
}

export default function InterestScrollBox({
  interests,
  variant = 'light',
  style,
  emptyLabel = 'No interests yet',
  compact = false,
}: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const isDark = variant === 'dark';
  const isPlain = variant === 'plain';
  const isBare = variant === 'bare';
  const isChips = variant === 'chips';
  const maxH = boxHeight(interests.length, compact);

  if (isChips) {
    if (interests.length === 0) {
      return (
        <Text style={[styles.emptyBare, style]}>{emptyLabel}</Text>
      );
    }
    return (
      <View style={[styles.chipsOnlyWrap, style]}>
        {interests.map((tag) => (
          <View key={tag} style={styles.chipOnly}>
            <Text style={styles.chipOnlyText}>{tag}</Text>
          </View>
        ))}
      </View>
    );
  }

  if (isBare) {
    if (interests.length === 0) {
      return (
        <Text style={[styles.emptyBare, style]}>{emptyLabel}</Text>
      );
    }
    return (
      <View style={[styles.bareWrap, style]}>
        {interests.map((tag, index) => (
          <React.Fragment key={tag}>
            {index > 0 && <Text style={styles.bareDot}>·</Text>}
            <Text style={styles.bareText}>{tag}</Text>
          </React.Fragment>
        ))}
      </View>
    );
  }

  return (
    <View style={[
      styles.box,
      isDark && styles.boxDark,
      isPlain && styles.boxPlain,
      { maxHeight: maxH },
      style,
    ]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        contentContainerStyle={styles.scrollContent}
      >
        {interests.length === 0 ? (
          <Text style={[styles.empty, isDark && styles.emptyDark]}>{emptyLabel}</Text>
        ) : (
          <View style={styles.chipWrap}>
            {interests.map((tag) => (
              <View key={tag} style={[styles.chip, isDark && styles.chipDark, isPlain && styles.chipPlain]}>
                <Text style={[styles.chipText, isDark && styles.chipTextDark, isPlain && styles.chipTextPlain]}>{tag}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      {interests.length > (compact ? 4 : 9) && (
        <Text style={[styles.hint, isDark && styles.hintDark]}>Scroll for more</Text>
      )}
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  box: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rose200,
    backgroundColor: colors.rose50,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    overflow: 'hidden',
  },
  boxDark: {
    backgroundColor: '#121926',
    borderColor: '#26344d',
  },
  boxPlain: {
    backgroundColor: colors.card,
    borderColor: colors.border,
  },
  scrollContent: { paddingBottom: spacing.xs },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.rose200,
  },
  chipDark: {
    backgroundColor: '#1a2333',
    borderColor: '#374151',
  },
  chipPlain: {
    backgroundColor: colors.mutedBg,
    borderColor: colors.border,
  },
  chipText: {
    fontSize: fontSizes.xs,
    fontWeight: '700',
    color: colors.textDark,
  },
  chipTextDark: { color: '#e5e7eb' },
  chipTextPlain: { color: colors.textGray },
  empty: {
    fontSize: fontSizes.xs,
    color: colors.textLight,
    fontStyle: 'italic',
    padding: spacing.xs,
  },
  emptyDark: { color: '#6b7280' },
  hint: {
    fontSize: fontSizes.xs,
    color: colors.textLight,
    textAlign: 'center',
    marginTop: 4,
    fontWeight: '600',
  },
  hintDark: { color: '#6b7280' },
  bareWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  bareText: {
    fontSize: fontSizes.sm,
    fontWeight: '500',
    color: colors.textGray,
    letterSpacing: 0.2,
  },
  bareDot: {
    fontSize: fontSizes.sm,
    color: colors.textLight,
    fontWeight: '400',
  },
  emptyBare: {
    fontSize: fontSizes.xs,
    color: colors.textLight,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  chipsOnlyWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chipOnly: {
    backgroundColor: colors.rose50,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.rose200,
  },
  chipOnlyText: {
    fontSize: fontSizes.xs,
    fontWeight: '700',
    color: colors.textDark,
  },
}));
