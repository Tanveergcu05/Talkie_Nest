import React, { useMemo } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from '../ui/AppText';
import AppBrandLogo from '../ui/AppBrandLogo';
import GradientButton from '../ui/GradientButton';
import { useAppTheme } from '../../context/ThemeContext';
import { APP_VERSION_LABEL, SUPPORT_EMAIL } from '../../constants/links';
import { openPrivacyPolicy, openTermsOfService } from '../../services/legalLinks';
import { createStyles } from './styles';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function AboutModal({
  visible, onClose,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, styles.aboutModalCard]}>
          <ScrollView
            style={styles.aboutScroll}
            contentContainerStyle={styles.aboutScrollContent}
            showsVerticalScrollIndicator={false}
          >
            <AppBrandLogo variant="full" width={160} />
            <Text style={styles.modalSub}>
              A private, anonymous chat app where you can meet new people safely —
              without sharing your phone number or email.
            </Text>
            <View style={styles.aboutPoints}>
              <Text style={styles.aboutPoint}>• Anonymous matching & timed chats</Text>
              <Text style={styles.aboutPoint}>• Safe Zone when both people want to continue</Text>
              <Text style={styles.aboutPoint}>• Profile verification for trusted chats</Text>
              <Text style={styles.aboutPoint}>• Report & block tools to stay in control</Text>
              <Text style={styles.aboutPoint}>• Your phone number and email are never shown</Text>
            </View>
            <Text style={styles.aboutMission}>
              Our goal is simple: real conversations, less risk, and privacy first.
            </Text>
            <Text style={styles.versionText}>Version {APP_VERSION_LABEL}</Text>
            <Text style={styles.settingsHint}>Support: {SUPPORT_EMAIL}</Text>
          </ScrollView>
          <View style={styles.aboutActions}>
            <TouchableOpacity
              style={styles.aboutLinkBtn}
              onPress={() => { void openTermsOfService(); }}
              activeOpacity={0.7}
            >
              <Text style={styles.aboutLinkText}>App rules</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.aboutLinkBtn}
              onPress={() => { void openPrivacyPolicy(); }}
              activeOpacity={0.7}
            >
              <Text style={styles.aboutLinkText}>Your data</Text>
            </TouchableOpacity>
            <GradientButton label="Close" onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
