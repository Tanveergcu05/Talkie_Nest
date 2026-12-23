import React from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { Text } from './AppText';
import { themedStyles, type AppColorPalette, radius, spacing, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

const ROW_HEIGHT = 36;
const VISIBLE_ROWS = 3;

interface Props {
  options: string[];
  selected: string[];
  maxSelections: number;
  onToggle: (tag: string) => void;
  fieldError?: string;
  /** Grow to fill remaining screen space (Update Profile). */
  fill?: boolean;
  style?: ViewStyle;
}

export default function InterestEditScrollBox({
  options,
  selected,
  maxSelections,
  onToggle,
  fieldError,
  fill = false,
  style,
}: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={[fill && styles.fillWrap, style]}>
      <View style={[styles.box, fill && styles.boxFill, fieldError && styles.boxError]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          style={fill ? styles.scrollFill : { maxHeight: ROW_HEIGHT * VISIBLE_ROWS + spacing.md }}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.chipWrap}>
            {options.map((tag) => {
              const isSelected = selected.includes(tag);
              const isDisabled = !isSelected && selected.length >= maxSelections;
              return (
                <TouchableOpacity
                  key={tag}
                  onPress={() => onToggle(tag)}
                  disabled={isDisabled}
                  style={[
                    styles.chip,
                    isSelected && styles.chipActive,
                    isDisabled && styles.chipDisabled,
                  ]}
                  activeOpacity={0.85}
                >
                  <Text style={[
                    styles.chipText,
                    isSelected && styles.chipTextActive,
                    isDisabled && styles.chipTextDisabled,
                  ]}>
                    {tag}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
        <Text style={styles.hint}>Scroll up/down • max {maxSelections} selected</Text>
      </View>
      {fieldError ? <Text style={styles.fieldError}>{fieldError}</Text> : null}
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  fillWrap: { flex: 1, minHeight: 160 },
  box: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rose200,
    backgroundColor: colors.exploreBg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    overflow: 'hidden',
  },
  boxFill: {
    flex: 1,
  },
  boxError: { borderColor: colors.red500 },
  scrollFill: { flex: 1 },
  scrollContent: { paddingBottom: spacing.xs, flexGrow: 1 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.rose200,
  },
  chipActive: {
    backgroundColor: colors.textDark,
    borderColor: colors.textDark,
  },
  chipDisabled: { opacity: 0.4 },
  chipText: { fontSize: fontSizes.xs, fontWeight: '600', color: colors.textGray },
  chipTextActive: { color: colors.exploreBg },
  chipTextDisabled: { color: colors.textLight },
  hint: {
    fontSize: fontSizes.xs,
    color: colors.textLight,
    textAlign: 'center',
    paddingTop: spacing.xs,
    fontWeight: '600',
  },
  fieldError: {
    fontSize: fontSizes.xs,
    color: colors.red500,
    fontWeight: '600',
    marginTop: 6,
    marginLeft: 4,
  },
}));
