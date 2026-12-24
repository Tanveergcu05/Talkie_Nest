import React, { useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, LogOut, Moon, Sun, X, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../ui/AppText';
import { useAppTheme } from '../../context/ThemeContext';
import { strings } from '../../i18n/strings';
import { spacing } from '../../theme';
import type { UserProfile } from '../../types';
import { mediaUrl } from '../../utils/mediaUrl';
import { createStyles, SIDEBAR_WIDTH } from './styles';


export interface SidebarHandle {
  open: () => void;
  close: () => void;
}

export interface SidebarItem {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  value?: string;
}

interface Props {
  ref: React.Ref<SidebarHandle>;
  userProfile: UserProfile;
  displayId: string;
  avatarUri?: string;
  items: SidebarItem[];
  onOpenChange: (open: boolean) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export default function Sidebar({
  ref, userProfile, displayId, avatarUri, items, onOpenChange, onOpenProfile, onLogout,
}: Props) {
  const insets = useSafeAreaInsets();
  const { colors, mode, setMode } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [visible, setVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const foldAnim = useRef(new Animated.Value(0)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const foldOpacity = foldAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 0.85, 1] });

  const show = (next: boolean) => {
    setVisible(next);
    onOpenChange(next);
  };

  const open = () => {
    slideAnim.setValue(-SIDEBAR_WIDTH);
    foldAnim.setValue(0);
    backdropAnim.setValue(0);
    show(true);
    requestAnimationFrame(() => {
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 68, friction: 11 }),
        Animated.timing(foldAnim, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 1, duration: 280, useNativeDriver: true }),
      ]).start();
    });
  };

  const close = () => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: -SIDEBAR_WIDTH, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(foldAnim, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => show(false));
  };

  useImperativeHandle(ref, () => ({ open, close }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={styles.sidebarModalRoot}>
        <Animated.View style={[styles.sidebarBackdrop, { opacity: backdropAnim }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.closeMenu}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sidebar,
            { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.md },
            {
              transform: [{ translateX: slideAnim }],
              opacity: foldOpacity,
            },
          ]}
        >
          <View style={styles.sidebarHeader}>
            <Text style={styles.sidebarTitle}>Menu</Text>
            <TouchableOpacity
              onPress={close}
              hitSlop={4}
              style={styles.sidebarCloseBtn}
              accessibilityRole="button"
              accessibilityLabel={strings.a11y.closeMenu}
            >
              <X size={20} color={colors.textGray} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              close();
              onOpenProfile();
            }}
            accessibilityRole="button"
            accessibilityLabel="View profile"
          >
            <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.sidebarHero}>
              {avatarUri ? (
                <Image source={{ uri: mediaUrl(avatarUri) }} style={styles.sidebarAvatarImg} />
              ) : (
                <View style={styles.sidebarAvatar}>
                  <Text style={styles.sidebarAvatarText}>{(userProfile.fullName.trim().charAt(0) || '?').toUpperCase()}</Text>
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sidebarName} numberOfLines={1}>{userProfile.fullName}</Text>
                <Text style={styles.sidebarId} numberOfLines={1}>@{displayId}</Text>
              </View>
              <ChevronRight size={18} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
          <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.sidebarScroll}>
            {items.map((item) => (
              <TouchableOpacity key={item.label} style={styles.sidebarItem} onPress={item.onPress} activeOpacity={0.7}>
                <View style={styles.sidebarIconWrap}>
                  <item.icon size={18} color={colors.primary} />
                </View>
                <Text style={styles.sidebarItemText}>{item.label}</Text>
                {'value' in item && item.value ? (
                  <Text style={styles.sidebarItemValue}>{item.value}</Text>
                ) : null}
              </TouchableOpacity>
            ))}
            <View style={styles.sidebarThemeBlock}>
              <View style={styles.sidebarItem}>
                <View style={styles.sidebarIconWrap}>
                  {mode === 'dark'
                    ? <Moon size={18} color={colors.primary} />
                    : <Sun size={18} color={colors.primary} />}
                </View>
                <Text style={styles.sidebarItemText}>Theme</Text>
              </View>
              <View style={styles.themeToggleRow}>
                <TouchableOpacity
                  style={[styles.themeToggleBtn, mode === 'light' && styles.themeToggleBtnActive]}
                  onPress={() => setMode('light')}
                  activeOpacity={0.85}
                >
                  <Sun size={14} color={mode === 'light' ? colors.white : colors.textGray} />
                  <Text style={[styles.themeToggleText, mode === 'light' && styles.themeToggleTextActive]}>Light</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.themeToggleBtn, mode === 'dark' && styles.themeToggleBtnActive]}
                  onPress={() => setMode('dark')}
                  activeOpacity={0.85}
                >
                  <Moon size={14} color={mode === 'dark' ? colors.white : colors.textGray} />
                  <Text style={[styles.themeToggleText, mode === 'dark' && styles.themeToggleTextActive]}>Dark</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
          <TouchableOpacity
            style={[styles.sidebarItem, styles.sidebarLogout]}
            onPress={() => { onLogout(); close(); }}
            activeOpacity={0.7}
          >
            <View style={[styles.sidebarIconWrap, { backgroundColor: mode === 'dark' ? '#2a1518' : '#fef2f2' }]}>
              <LogOut size={18} color={colors.red500} />
            </View>
            <Text style={[styles.sidebarItemText, { color: colors.red500 }]}>Logout</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}
