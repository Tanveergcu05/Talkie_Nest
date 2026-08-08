import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Image, StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ShieldCheck, Camera, IdCard, Phone, Clock, XCircle, Check } from 'lucide-react-native';
import { colors, spacing, radius } from '../theme';
import GradientButton from './ui/GradientButton';
import AppNotice from './ui/AppNotice';
import {
  submitVerification,
  sendVerificationOtp,
  confirmVerificationOtp,
  fetchPhoneVerificationStatus,
} from '../services/verificationApi';
import { FIREBASE_TEST_PHONES, e164Phone } from '../services/firebasePhoneAuth';
import { saveLocalProfile } from '../services/profileStorage';
import { toUserMessage } from '../utils/userFacingError';
import { launchGallerySafely } from '../utils/pickImage';
import { isValidPakistanPhone, normalizePakistanPhone, PAKISTAN_PHONE_HINT } from '../utils/pakistanPhone';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | null;

type Step = 1 | 2 | 3;

interface Props {
  userId: string;
  isVerified: boolean;
  verificationStatus?: VerificationStatus;
  /** Called after documents are submitted â€” status stays pending until admin approves. */
  onSubmitted?: (selfieUri: string) => void;
}

export default function VerificationSection({
  userId,
  isVerified,
  verificationStatus = null,
  onSubmitted,
}: Props) {
  const [step, setStep] = useState<Step>(1);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>();
  const [idCardFrontUri, setIdCardFrontUri] = useState<string | undefined>();
  const [idCardBackUri, setIdCardBackUri] = useState<string | undefined>();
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

  useEffect(() => {
    let cancelled = false;
    fetchPhoneVerificationStatus()
      .then((s) => {
        if (cancelled) return;
        if (s.verified && s.phone) {
          setPhone(s.phone);
          setPhoneVerified(true);
          setStep(2);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const pickImage = async (kind: 'idFront' | 'idBack' | 'selfie') => {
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

    let result: ImagePicker.ImagePickerResult;
    try {
      result = useCamera
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
            base64: true,
          })
        : await launchGallerySafely({
            allowsEditing: true,
            aspect: [4, 3],
            quality: 0.7,
            base64: true,
          });
    } catch (err) {
      setNotice(toUserMessage(err, 'Could not open camera/gallery on this phone. Try again.'));
      return;
    }

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
    if (kind === 'idFront') setIdCardFrontUri(uri);
    else if (kind === 'idBack') setIdCardBackUri(uri);
    else setSelfieUri(uri);
  };

  const idCardComplete = !!(idCardFrontUri && idCardBackUri);
  const selfieComplete = !!selfieUri;
  const stepComplete = (n: Step) => {
    if (n === 1) return phoneVerified;
    if (n === 2) return idCardComplete;
    return selfieComplete;
  };

  const handleSendOtp = async () => {
    const normalizedPk = normalizePakistanPhone(phone);
    // Allow Firebase US test numbers in __DEV__; otherwise Pakistan only
    const e164 = normalizedPk || e164Phone(phone);
    const okPk = isValidPakistanPhone(phone);
    const okTest = __DEV__ && /^\+1\d{10}$/.test(e164);
    if (!okPk && !okTest) {
      setNotice(PAKISTAN_PHONE_HINT);
      return;
    }
    setNotice('');
    setLoading(true);
    try {
      const res = await sendVerificationOtp(e164);
      const resolvedPhone = res.phone || e164;
      setPhone(resolvedPhone);
      setOtpSent(true);
      const phoneKey = e164Phone(resolvedPhone);
      const knownTest = FIREBASE_TEST_PHONES[phoneKey];
      if (__DEV__ && res.devCode) {
        setDevCode(res.devCode);
        setOtp(res.devCode);
        setNotice(res.provider === 'dev'
          ? 'Dev code ready (Firebase not connected yet).'
          : 'Code sent.');
      } else if (__DEV__ && knownTest) {
        setDevCode(knownTest);
        setOtp(knownTest);
        setNotice('Test number ready. Use code 123456.');
      } else {
        setDevCode(undefined);
        setNotice(res.provider === 'firebase'
          ? 'Code sent via Firebase. Check your SMS.'
          : 'Code sent. Check your SMS.');
      }
    } catch (err) {
      setOtpSent(false);
      setNotice(toUserMessage(err, 'Could not send code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOtp = async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      setNotice('Enter the 6-digit code.');
      return;
    }
    setNotice('');
    setLoading(true);
    try {
      const res = await confirmVerificationOtp(otp.trim());
      setPhoneVerified(true);
      setPhone(res.phone || phone);
      setStep(2);
      setNotice('');
    } catch (err) {
      setNotice(toUserMessage(err, 'Wrong code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!phoneVerified) {
      setNotice('Verify your phone number first.');
      setStep(1);
      return;
    }
    if (!idCardFrontUri) {
      setNotice('Upload the front of your ID card.');
      setStep(2);
      return;
    }
    if (!idCardBackUri) {
      setNotice('Upload the back of your ID card.');
      setStep(2);
      return;
    }
    if (!selfieUri) {
      setNotice('Take a selfie to finish.');
      setStep(3);
      return;
    }

    setNotice('');
    setLoading(true);
    try {
      const result = await submitVerification({
        phone: normalizePakistanPhone(phone) || e164Phone(phone),
        idCardBase64: idCardFrontUri,
        idCardBackBase64: idCardBackUri,
        selfieBase64: selfieUri,
      });
      await saveLocalProfile(userId, {
        isVerified: false,
        verificationStatus: result.verificationStatus || 'pending',
        avatarUri: selfieUri,
      });
      setLocalPending(true);
      onSubmitted?.(selfieUri);
      Alert.alert(
        'Submitted for review',
        'Your documents were sent. You will get a Verified badge after admin approval.',
      );
    } catch (err) {
      setNotice(toUserMessage(err, 'Please try again.'));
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
              Your documents are under review. Your badge will update when an admin approves.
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
            Your last submission was not approved. Please try again with clear photos.
          </Text>
        </View>
      )}

      <View style={styles.stepsRow}>
        {([1, 2, 3] as Step[]).map((n) => {
          const done = stepComplete(n);
          const active = step === n;
          return (
            <TouchableOpacity
              key={n}
              activeOpacity={0.85}
              onPress={() => {
                // Allow revisiting completed / earlier steps
                if (n === 1 || (n === 2 && phoneVerified) || (n === 3 && phoneVerified && idCardComplete)) {
                  setStep(n);
                }
              }}
              style={[
                styles.stepPill,
                done && styles.stepPillDone,
                active && !done && styles.stepPillActive,
                active && done && styles.stepPillDoneActive,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active, checked: done }}
              accessibilityLabel={`${n === 1 ? 'Phone' : n === 2 ? 'ID card' : 'Selfie'}${done ? ', completed' : ''}`}
            >
              <View style={styles.stepPillInner}>
                {done ? (
                  <Check size={12} color={active ? '#fff' : colors.emerald600} strokeWidth={3} />
                ) : null}
                <Text
                  style={[
                    styles.stepPillText,
                    done && styles.stepPillTextDone,
                    active && !done && styles.stepPillTextActive,
                    active && done && styles.stepPillTextActive,
                  ]}
                >
                  {n === 1 ? 'Phone' : n === 2 ? 'ID card' : 'Selfie'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <AppNotice
        message={notice}
        variant={/code sent/i.test(notice) ? 'success' : 'error'}
        visible={!!notice}
        onHide={() => setNotice('')}
        autoHideMs={5000}
      />

      {step === 1 && (
        <>
          <Text style={styles.privacyNoteText}>
            Step 1: Enter your phone number and verify with the OTP code.
          </Text>
          <Text style={styles.label}>Phone Number</Text>
          <View style={styles.inputWrap}>
            <Phone size={16} color={colors.textGray} />
            <TextInput
              value={phone}
              onChangeText={(t) => {
                setPhone(t);
                setPhoneVerified(false);
                setOtpSent(false);
              }}
              placeholder="+923001234567 or 03001234567"
              placeholderTextColor={colors.textLight}
              keyboardType="phone-pad"
              style={styles.input}
              editable={!phoneVerified}
              autoComplete="tel"
              textContentType="telephoneNumber"
            />
          </View>
          <Text style={styles.phoneHint}>{PAKISTAN_PHONE_HINT}</Text>

          {otpSent && (
            <>
              <Text style={styles.label}>OTP Code</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  placeholder="6-digit code"
                  placeholderTextColor={colors.textLight}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.input}
                />
              </View>
              {__DEV__ && !!devCode && (
                <Text style={styles.devHint}>Dev code: {devCode}</Text>
              )}
            </>
          )}

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Sending codeâ€¦ this can take up to 40 seconds.</Text>
            </View>
          ) : (
            <View style={styles.btnCol}>
              <GradientButton
                label={otpSent ? 'Resend code' : 'Send OTP'}
                onPress={() => { void handleSendOtp(); }}
                style={{ marginTop: spacing.md }}
              />
              {otpSent && (
                <GradientButton
                  label="Verify OTP"
                  onPress={() => { void handleConfirmOtp(); }}
                  style={{ marginTop: spacing.sm }}
                />
              )}
            </View>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <Text style={styles.privacyNoteText}>
            Step 2: Upload the front and back of your ID card.
          </Text>
          <Text style={styles.label}>ID Card â€” Front</Text>
          <TouchableOpacity style={styles.idBtn} onPress={() => pickImage('idFront')} activeOpacity={0.85}>
            {idCardFrontUri ? (
              <Image source={{ uri: idCardFrontUri }} style={styles.idPreview} />
            ) : (
              <>
                <IdCard size={24} color={colors.primary} />
                <Text style={styles.uploadHint}>Tap to upload front</Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.label}>ID Card â€” Back</Text>
          <TouchableOpacity style={styles.idBtn} onPress={() => pickImage('idBack')} activeOpacity={0.85}>
            {idCardBackUri ? (
              <Image source={{ uri: idCardBackUri }} style={styles.idPreview} />
            ) : (
              <>
                <IdCard size={24} color={colors.primary} />
                <Text style={styles.uploadHint}>Tap to upload back</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.navRow}>
            <TouchableOpacity onPress={() => setStep(1)} style={styles.backLink}>
              <Text style={styles.backLinkText}>Back</Text>
            </TouchableOpacity>
            <GradientButton
              label="Next"
              onPress={() => {
                if (!idCardFrontUri || !idCardBackUri) {
                  setNotice('Upload both front and back of your ID card.');
                  return;
                }
                setNotice('');
                setStep(3);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}

      {step === 3 && (
        <>
          <Text style={styles.privacyNoteText}>
            Step 3: Take a selfie, then submit for admin review.
          </Text>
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
            <View style={styles.navRow}>
              <TouchableOpacity onPress={() => setStep(2)} style={styles.backLink}>
                <Text style={styles.backLinkText}>Back</Text>
              </TouchableOpacity>
              <GradientButton
                label={status === 'rejected' ? 'Resubmit for review' : 'Submit for review'}
                onPress={() => { void handleSubmit(); }}
                style={{ flex: 1 }}
              />
            </View>
          )}
        </>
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
  stepsRow: { flexDirection: 'row', gap: 6, marginBottom: spacing.md, marginTop: spacing.sm },
  stepPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.rose50,
    borderWidth: 1,
    borderColor: colors.rose200,
    alignItems: 'center',
  },
  stepPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepPillDone: {
    backgroundColor: '#dcfce7',
    borderColor: colors.emerald400,
  },
  stepPillDoneActive: {
    backgroundColor: colors.emerald600,
    borderColor: colors.emerald600,
  },
  stepPillInner: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stepPillText: { fontSize: 11, fontWeight: '700', color: colors.textGray },
  stepPillTextActive: { color: '#fff' },
  stepPillTextDone: { color: colors.emerald600 },
  privacyNoteText: { fontSize: 12, color: colors.textGray, lineHeight: 17, marginBottom: spacing.sm },
  phoneHint: { fontSize: 11, color: colors.textLight, marginTop: 6, lineHeight: 15 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textGray, marginBottom: 6, marginTop: spacing.sm },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.rose50, borderRadius: radius.lg,
    paddingHorizontal: spacing.md, height: 48,
    borderWidth: 1, borderColor: colors.rose200,
  },
  input: { flex: 1, fontSize: 15, color: colors.textDark },
  idBtn: {
    height: 110, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.rose200,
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
  btnCol: { width: '100%' },
  loadingWrap: {
    marginTop: spacing.md,
    alignItems: 'center',
    gap: 10,
    paddingVertical: spacing.sm,
  },
  loadingText: {
    fontSize: 12,
    color: colors.textGray,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: spacing.sm,
  },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  backLink: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  backLinkText: { fontSize: 14, fontWeight: '700', color: colors.textGray },
  devHint: { fontSize: 11, color: colors.emerald600, fontWeight: '700', marginTop: 6 },
});

