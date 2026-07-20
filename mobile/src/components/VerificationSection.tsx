import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Image, StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ShieldCheck, Camera, IdCard, Phone, Clock, XCircle } from 'lucide-react-native';
import { colors, spacing, radius } from '../theme';
import GradientButton from './ui/GradientButton';
import AppNotice from './ui/AppNotice';
import { submitVerification } from '../services/verificationApi';
import { saveLocalProfile } from '../services/profileStorage';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | null;

interface Props {
  userId: string;
  isVerified: boolean;
  verificationStatus?: VerificationStatus;
  /** Called after documents are submitted — status stays pending until admin approves. */
  onSubmitted?: (selfieUri: string) => void;
}

export default function VerificationSection({
  userId,
  isVerified,
  verificationStatus = null,
  onSubmitted,
}: Props) {
  const [phone, setPhone] = useState('');
  const [idCardUri, setIdCardUri] = useState<string | undefined>();
  const [selfieUri, setSelfieUri] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [localPending, setLocalPending] = useState(false);

  const status = isVerified
    ? 'approved'
    : (localPending || verificationStatus === 'pending')
      ? 'pending'
      : verificationStatus === 'rejected'
        ? 'rejected'
        : null;

  const pickImage = async (kind: 'id' | 'selfie') => {
    const useCamera = kind === 'selfie';
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setNotice(useCamera
        ? 'Allow camera access to take a selfie.'
        : 'Allow photo access to upload your ID card.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.7,
          base64: true,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [4, 3],
          quality: 0.7,
          base64: true,
        });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
    if (kind === 'id') setIdCardUri(uri);
    else setSelfieUri(uri);
  };

  const handleSubmit = async () => {
    if (!phone.trim() || phone.trim().length < 10) {
      setNotice('Enter your phone number.');
      return;
    }
    if (!idCardUri) {
      setNotice('Upload a photo of your ID card.');
      return;
    }
    if (!selfieUri) {
      setNotice('Take a selfie to verify your identity.');
      return;
    }

    setNotice('');
    setLoading(true);
    try {
      const result = await submitVerification({
        phone: phone.trim(),
        idCardBase64: idCardUri,
        selfieBase64: selfieUri,
      });
      // Never auto-verify — only admin approval sets isVerified
      await saveLocalProfile(userId, {
        isVerified: false,
        verificationStatus: result.verificationStatus || 'pending',
        avatarUri: selfieUri,
      });
      setLocalPending(true);
      onSubmitted?.(selfieUri);
      Alert.alert(
        'Submitted for review',
        'Your documents were sent to our team. You will see Verified after an admin approves your request.',
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (status === 'approved' || isVerified) {
    return (
      <View style={[styles.card, styles.verifiedCard]}>
        <View style={styles.verifiedRow}>
          <ShieldCheck size={22} color={colors.emerald400} />
          <View style={styles.verifiedTextWrap}>
            <Text style={styles.verifiedTitle}>Profile Verified</Text>
            <Text style={styles.verifiedSub}>Your Verified badge shows in chat and on your profile.</Text>
          </View>
        </View>
      </View>
    );
  }

  if (status === 'pending') {
    return (
      <View style={[styles.card, styles.pendingCard]}>
        <View style={styles.verifiedRow}>
          <View style={styles.pendingIcon}>
            <Clock size={22} color="#b45309" />
          </View>
          <View style={styles.verifiedTextWrap}>
            <Text style={styles.pendingTitle}>Verification pending</Text>
            <Text style={styles.verifiedSub}>
              Your documents are under review. This usually takes a little while — we will update your badge when an admin approves.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <ShieldCheck size={18} color={colors.primary} />
        <Text style={styles.title}>Get Verified</Text>
      </View>

      {status === 'rejected' && (
        <View style={styles.rejectedBanner}>
          <XCircle size={16} color="#b91c1c" />
          <Text style={styles.rejectedText}>
            Your last submission was not approved. Please upload clear documents and try again.
          </Text>
        </View>
      )}

      <View style={styles.privacyNote}>
        <Text style={styles.privacyNoteText}>
          Enter your phone number, upload your ID card photo, and take a selfie. An admin will review your
          request — verification is not automatic.
        </Text>
      </View>

      <AppNotice
        message={notice}
        variant="error"
        visible={!!notice}
        onHide={() => setNotice('')}
        autoHideMs={5000}
      />

      <Text style={styles.label}>Phone Number</Text>
      <View style={styles.inputWrap}>
        <Phone size={16} color={colors.textGray} />
        <TextInput
          value={phone}
          onChangeText={setPhone}
          placeholder="e.g. 03001234567"
          placeholderTextColor={colors.textLight}
          keyboardType="phone-pad"
          style={styles.input}
        />
      </View>

      <Text style={styles.label}>ID Card Photo</Text>
      <TouchableOpacity style={styles.idBtn} onPress={() => pickImage('id')} activeOpacity={0.85}>
        {idCardUri ? (
          <Image source={{ uri: idCardUri }} style={styles.idPreview} />
        ) : (
          <>
            <IdCard size={24} color={colors.primary} />
            <Text style={styles.uploadHint}>Tap to upload ID card</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.label}>Selfie</Text>
      <TouchableOpacity style={styles.selfieBtn} onPress={() => pickImage('selfie')} activeOpacity={0.85}>
        {selfieUri ? (
          <Image source={{ uri: selfieUri }} style={styles.selfiePreview} />
        ) : (
          <>
            <Camera size={28} color={colors.primary} />
            <Text style={styles.uploadHint}>Tap to take selfie</Text>
          </>
        )}
      </TouchableOpacity>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
      ) : (
        <GradientButton
          label={status === 'rejected' ? 'Resubmit for review' : 'Submit for review'}
          onPress={handleSubmit}
          style={{ marginTop: spacing.md }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.rose200,
  },
  verifiedCard: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  pendingCard: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  pendingIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingTitle: { fontSize: 15, fontWeight: '800', color: '#92400e' },
  rejectedBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  rejectedText: { flex: 1, fontSize: 12, color: '#991b1b', lineHeight: 18, fontWeight: '600' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  title: { fontSize: 16, fontWeight: '800', color: colors.textDark },
  privacyNote: {
    backgroundColor: colors.rose50, padding: spacing.md, borderRadius: radius.lg,
    marginBottom: spacing.md, borderWidth: 1, borderColor: colors.rose200,
  },
  privacyNoteText: { fontSize: 11, color: colors.textGray, lineHeight: 17 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textGray, marginBottom: 6, marginTop: spacing.sm },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.rose50, borderRadius: radius.lg,
    paddingHorizontal: spacing.md, height: 48,
    borderWidth: 1, borderColor: colors.rose200,
  },
  input: { flex: 1, fontSize: 15, color: colors.textDark },
  idBtn: {
    height: 120, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.rose200,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.rose50, overflow: 'hidden',
  },
  idPreview: { width: '100%', height: '100%' },
  selfieBtn: {
    height: 140, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.rose200,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.rose50, overflow: 'hidden',
  },
  selfiePreview: { width: '100%', height: '100%' },
  uploadHint: { fontSize: 12, color: colors.textGray, marginTop: 6 },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  verifiedTextWrap: { flex: 1 },
  verifiedTitle: { fontSize: 15, fontWeight: '800', color: colors.textDark },
  verifiedSub: { fontSize: 12, color: colors.textGray, marginTop: 2, lineHeight: 18 },
});
