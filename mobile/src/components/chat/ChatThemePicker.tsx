import React from 'react';
import { Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../ui/AppText';
import GradientButton from '../ui/GradientButton';
import { strings } from '../../i18n/strings';
import { useAppTheme } from '../../context/ThemeContext';
import {
  AUTO_CHAT_THEME, PICKABLE_CHAT_THEMES, resolveChatTheme, type ChatTheme,
} from '../../theme/chatThemes';
import {
  fontSizes, radius, spacing, themedStyles, type AppColorPalette,
} from '../../theme';

interface Props {
  visible: boolean;
  themeId: string;
  /** What "Auto" looks like right now. */
  appMode: 'light' | 'dark';
  onSelect: (themeId: string) => void;
  onClose: () => void;
}

/** Bottom sheet, so the chat above it shows each theme as soon as it is tapped. */
export default function ChatThemePicker({ visible, themeId, appMode, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const auto: ChatTheme = { ...resolveChatTheme(null, appMode), id: AUTO_CHAT_THEME, name: strings.chatTheme.auto };
  const options = [auto, ...PICKABLE_CHAT_THEMES];
  const active = PICKABLE_CHAT_THEMES.some((t) => t.id === themeId) ? themeId : AUTO_CHAT_THEME;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.above} onPress={onClose} accessibilityLabel={strings.a11y.closeMenu} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <Text style={styles.title}>{strings.chatTheme.title}</Text>
        <Text style={styles.sub}>{strings.chatTheme.subtitle}</Text>
        <View style={styles.grid}>
          {options.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={styles.option}
              onPress={() => onSelect(t.id)}
              activeOpacity={0.8}
              accessibilityRole="radio"
              accessibilityState={{ checked: active === t.id }}
              accessibilityLabel={t.name}
            >
              <View style={[styles.frame, active === t.id && styles.frameActive]}>
                <View style={[styles.swatch, { backgroundColor: t.bg }]}>
                  <View style={[styles.peer, { backgroundColor: t.peerBubble, borderColor: t.border }]} />
                  <View style={[styles.mine, { backgroundColor: t.userBubble[0] }]} />
                </View>
              </View>
              <Text style={[styles.name, active === t.id && styles.nameActive]} numberOfLines={1}>{t.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <GradientButton label={strings.chatTheme.done} onPress={onClose} />
      </View>
    </Modal>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  above: { flex: 1 },
  sheet: {
    backgroundColor: colors.modalBg, borderTopWidth: 1, borderColor: colors.modalBorder,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.xl, paddingTop: spacing.xl,
  },
  title: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.modalText },
  sub: { fontSize: fontSizes.sm, color: colors.textGray, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, marginVertical: spacing.lg },
  option: { width: '25%', alignItems: 'center', paddingHorizontal: 6, paddingBottom: spacing.md },
  frame: { width: '100%', padding: 3, borderRadius: 17, borderWidth: 2, borderColor: 'transparent' },
  frameActive: { borderColor: colors.modalText },
  swatch: {
    height: 64, borderRadius: radius.md, padding: 9, justifyContent: 'space-between',
    borderWidth: 1, borderColor: colors.modalBorder,
  },
  peer: { width: '62%', height: 15, borderRadius: 6, borderWidth: 1 },
  mine: { width: '62%', height: 15, borderRadius: 6, alignSelf: 'flex-end' },
  name: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 6 },
  nameActive: { color: colors.modalText, fontWeight: '700' },
}));
