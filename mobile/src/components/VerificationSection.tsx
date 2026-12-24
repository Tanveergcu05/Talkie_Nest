import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import { Text, TextInput } from './ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import type { ImagePickerAsset } from 'expo-image-picker';
import { ShieldCheck, Camera, IdCard, Phone, Clock, XCircle, Check, Images } from 'lucide-react-native';
import { themedStyles, type AppColorPalette, spacing, radius, fontSizes } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import { BUTTON_GRADIENT } from '../theme/buttons';
import GradientButton from './ui/GradientButton';
import AppNotice from './ui/AppNotice';
import { showAppDialog } from '../services/dialogService';
import {
  submitVerification,
  sendVerificationOtp,
  confirmVerificationOtp,
  fetchPhoneVerificationStatus,
} from '../services/verificationApi';
import { FIREBASE_TEST_PHONES, e164Phone } from '../services/firebasePhoneAuth';
import { saveLocalProfile } from '../services/profileStorage';
import { toUserMessage } from '../utils/userFacingError';
import { launchGallerySafely, launchCameraSafely } from '../utils/pickImage';
import {
  isValidPakistanPhone,
  normalizePakistanPhone,
  toPakistanNationalDigits,
  formatPakistanNationalDisplay,
  formatPakistanLocalDisplay,
  pakistanE164FromNational,
  PAKISTAN_PHONE_HINT,
} from '../utils/pakistanPhone';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | null;

type Step = 1 | 2 | 3;
type NavKey = 'back' | 'next';

/** Local only — equal capsules; filled color follows which one was tapped. */
function VerifyNavCapsule({
  label,
  filled,
  onPress,
}: {
  label: string;
  filled: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const navStyles = createNavStyles(colors);
  return (
    <TouchableOpacity
      style={navStyles.btn}
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {filled ? (
        <LinearGradient
          colors={[...BUTTON_GRADIENT]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={navStyles.inner}
        >
          <Text style={navStyles.textFilled}>{label}</Text>
        </LinearGradient>
      ) : (
        <View style={[navStyles.inner, navStyles.outline]}>
          <Text style={navStyles.textOutline}>{label}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const createNavStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  btn: { flex: 1, minWidth: 0 },
  inner: {
    height: 52,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  outline: {
    borderWidth: 1.5,
    borderColor: colors.rose200,
    backgroundColor: colors.card,
  },
  textFilled: { color: colors.onPrimary, fontWeight: '700', fontSize: fontSizes.sm },
  textOutline: { color: colors.accent, fontWeight: '700', fontSize: fontSizes.sm },
}));

interface Props {
  userId: string;
  isVerified: boolean;
  verificationStatus?: VerificationStatus;
  /** Called after documents are submitted - status stays pending until admin approves. */
  onSubmitted?: () => void;
}

export default function VerificationSection({
  userId,
  isVerified,
  verificationStatus = null,
  onSubmitted,
}: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(1);
  const [phone, setPhone] = useState(''); // national digits after country code (3XXXXXXXXX)
  /** false = +92 prefix mode; true = user entering 03… local format */
  const [phoneLocalMode, setPhoneLocalMode] = useState(false);
  const [otp, setOtp] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>();
  /** File URI for on-screen preview (data: URIs often fail to render). */
  const [idCardFrontPreviewUri, setIdCardFrontPreviewUri] = useState<string | undefined>();
  const [idCardBackPreviewUri, setIdCardBackPreviewUri] = useState<string | undefined>();
  /** data:/file URI sent to the API */
  const [idCardFrontUri, setIdCardFrontUri] = useState<string | undefined>();
  const [idCardBackUri, setIdCardBackUri] = useState<string | undefined>();
  const [selfiePreviewUri, setSelfiePreviewUri] = useState<string | undefined>();
  const [selfieUploadUri, setSelfieUploadUri] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [localPending, setLocalPending] = useState(false);
  const [photoPickKind, setPhotoPickKind] = useState<'idFront' | 'idBack' | 'selfie' | null>(null);
  /** Which verify nav capsule is filled (Back / Next). Only this screen. */
  const [navFilled, setNavFilled] = useState<NavKey | null>(null);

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
          setPhone(toPakistanNationalDigits(s.phone));
          setPhoneLocalMode(false);
          setPhoneVerified(true);
          setStep(2);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const uploadUriFromAsset = (asset: ImagePickerAsset): string => {
    if (asset.base64) {
      const mime = asset.mimeType || 'image/jpeg';
      return `data:${mime};base64,${asset.base64}`;
    }
    return asset.uri;
  };

  const applyPickedAsset = (kind: 'idFront' | 'idBack' | 'selfie', asset: ImagePickerAsset) => {
    const uploadUri = uploadUriFromAsset(asset);
    if (kind === 'idFront') {
      setIdCardFrontPreviewUri(asset.uri);
      setIdCardFrontUri(uploadUri);
    } else if (kind === 'idBack') {
      setIdCardBackPreviewUri(asset.uri);
      setIdCardBackUri(uploadUri);
    } else {
      setSelfiePreviewUri(asset.uri);
      setSelfieUploadUri(uploadUri);
    }
  };

  const pickFromSource = async (
    kind: 'idFront' | 'idBack' | 'selfie',
    source: 'camera' | 'gallery',
  ) => {
    const isSelfie = kind === 'selfie';
    // Standard ID / CNIC card ratio (~85.6 × 54 mm)
    const idAspect: [number, number] = [86, 54];
    // Close sheet first so camera/gallery can open cleanly
    setPhotoPickKind(null);
    // Small defer helps Android present the camera after the modal dismisses
    await new Promise((r) => setTimeout(r, 280));
    try {
      const result = source === 'camera'
        ? await launchCameraSafely({
            allowsEditing: isSelfie,
            aspect: isSelfie ? [1, 1] : idAspect,
            quality: 0.75,
            base64: true,
          })
        : await launchGallerySafely({
            allowsEditing: false,
            aspect: isSelfie ? [1, 1] : idAspect,
            quality: 0.75,
            base64: true,
          });

      if (result.canceled || !result.assets?.[0]) return;
      applyPickedAsset(kind, result.assets[0]);
    } catch (err) {
      setNotice(toUserMessage(
        err,
        source === 'camera'
          ? 'Could not open camera. Allow camera permission and try again.'
          : 'Could not open gallery. Try taking a photo instead.',
      ));
    }
  };

  const openPhotoPicker = (kind: 'idFront' | 'idBack' | 'selfie') => {
    setPhotoPickKind(kind);
  };

  const photoPickTitle =
    photoPickKind === 'selfie'
      ? 'Add selfie'
      : photoPickKind === 'idBack'
        ? 'ID card - Back'
        : 'ID card - Front';

  const idCardComplete = !!(idCardFrontUri && idCardBackUri);
  const selfieComplete = !!(selfiePreviewUri || selfieUploadUri);
  const stepComplete = (n: Step) => {
    if (n === 1) return phoneVerified;
    if (n === 2) return idCardComplete;
    return selfieComplete;
  };

  const phoneE164 = () =>
    pakistanE164FromNational(phone)
    || normalizePakistanPhone(phone)
    || (__DEV__ ? e164Phone(phone) : '');

  const handleSendOtp = async () => {
    const e164 = phoneE164();
    const okPk = isValidPakistanPhone(e164) || !!pakistanE164FromNational(phone);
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
      setPhone(toPakistanNationalDigits(resolvedPhone));
      setPhoneLocalMode(false);
      setOtpSent(true);
      const phoneKey = e164Phone(resolvedPhone);
      const knownTest = FIREBASE_TEST_PHONES[phoneKey];
      if (res.devCode) { // Only test servers send it.
        setDevCode(res.devCode);
        setOtp(res.devCode);
        setNotice(res.provider === 'dev'
          ? 'Code sent. Test server: the code is filled in for you.'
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
      setPhone(toPakistanNationalDigits(res.phone || phone));
      setPhoneLocalMode(false);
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
    if (!selfieUploadUri && !selfiePreviewUri) {
      setNotice('Take a selfie to finish.');
      setStep(3);
      return;
    }

    const selfieForUpload = selfieUploadUri || selfiePreviewUri!;
    setNotice('');
    setLoading(true);
    try {
      const result = await submitVerification({
        phone: phoneE164() || e164Phone(phone),
        idCardBase64: idCardFrontUri,
        idCardBackBase64: idCardBackUri,
        selfieBase64: selfieForUpload,
      });
      await saveLocalProfile(userId, {
        isVerified: false,
        verificationStatus: result.verificationStatus || 'pending',
      });
      setLocalPending(true);
      onSubmitted?.();
      showAppDialog(
        'Submitted for review',
        'Your documents were sent. You will get a Verified badge after admin approval.',
        undefined,
        'success',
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
          <ShieldCheck size={22} color={colors.emerald600} />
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
            <Clock size={22} color={colors.textGray} />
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
        <ShieldCheck size={18} color={colors.accent} />
        <Text style={styles.title}>Get Verified</Text>
      </View>

      {status === 'rejected' && (
        <View style={styles.rejectedBanner}>
          <XCircle size={16} color={colors.dangerText} />
          <Text style={styles.rejectedText}>
            Your last submission was not approved. Please try again with clear photos.
          </Text>
        </View>
      )}

      <View style={styles.stepper}>
        {([1, 2, 3] as Step[]).map((n, index) => {
          const labels = ['Phone', 'ID card', 'Selfie'] as const;
          const icons = [Phone, IdCard, Camera] as const;
          const Icon = icons[index];
          const label = labels[index];
          const done = stepComplete(n);
          const active = step === n;
          const reachable =
            n === 1 || (n === 2 && phoneVerified) || (n === 3 && phoneVerified && idCardComplete);
          const prevDone = index > 0 && stepComplete(index as Step);

          return (
            <React.Fragment key={n}>
              {index > 0 ? (
                <View
                  style={styles.stepperArrowWrap}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {/* Complete thick arrow: shaft + head */}
                  <View
                    style={[
                      styles.stepperArrowShaft,
                      {
                        backgroundColor: prevDone
                          ? colors.emerald600
                          : (active || done)
                            ? colors.primary
                            : colors.rose200,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.stepperArrowHead,
                      {
                        borderLeftColor: prevDone
                          ? colors.emerald600
                          : (active || done)
                            ? colors.primary
                            : colors.rose200,
                      },
                    ]}
                  />
                </View>
              ) : null}
              <TouchableOpacity
                activeOpacity={reachable ? 0.85 : 1}
                disabled={!reachable}
                onPress={() => {
                  if (reachable) setStep(n);
                }}
                style={styles.stepperItem}
                accessibilityRole="button"
                accessibilityState={{ selected: active, checked: done, disabled: !reachable }}
                accessibilityLabel={`${label}${done ? ', completed' : active ? ', current step' : ''}`}
              >
                <View
                  style={[
                    styles.stepperDot,
                    done && styles.stepperDotDone,
                    active && !done && styles.stepperDotActive,
                    active && done && styles.stepperDotDoneActive,
                    !reachable && !done && styles.stepperDotLocked,
                  ]}
                >
                  {done ? (
                    <Check size={14} color={colors.white} strokeWidth={3} />
                  ) : (
                    <Icon size={14} color={active ? colors.white : colors.textGray} />
                  )}
                </View>
                <Text
                  style={[
                    styles.stepperLabel,
                    done && styles.stepperLabelDone,
                    active && styles.stepperLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            </React.Fragment>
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
            Step 1: Verify your phone number with a code. You also need it to reset a forgotten password.
          </Text>
          <Text style={styles.label}>Phone Number</Text>
          <View style={styles.inputWrap}>
            {!phoneLocalMode ? (
              <Text style={styles.phonePrefix}>+92</Text>
            ) : (
              <Phone size={16} color={colors.textGray} />
            )}
            <TextInput
              value={
                phoneLocalMode
                  ? formatPakistanLocalDisplay(phone)
                  : formatPakistanNationalDisplay(phone)
              }
              onChangeText={(t) => {
                const digits = t.replace(/\D/g, '');
                if (phoneVerified) setPhoneVerified(false);
                setOtpSent(false);
                setOtp('');
                setDevCode(undefined);

                // Pasted / typed +92… or 92…
                if (digits.startsWith('92')) {
                  setPhoneLocalMode(false);
                  setPhone(digits.slice(2).slice(0, 10));
                  return;
                }
                // User wants 03… local format
                if (digits.startsWith('0')) {
                  setPhoneLocalMode(true);
                  setPhone(digits.slice(1).slice(0, 10));
                  return;
                }
                // Digits starting with 3… under +92 prefix
                setPhoneLocalMode(false);
                setPhone(digits.slice(0, 10));
              }}
              placeholder={phoneLocalMode ? '0300 1234567' : '300 1234567'}
              placeholderTextColor={colors.textLight}
              keyboardType="phone-pad"
              style={styles.input}
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={phoneLocalMode ? 12 : 11}
            />
            {(phone.length > 0 || phoneLocalMode) ? (
              <TouchableOpacity
                onPress={() => {
                  setPhone('');
                  setPhoneLocalMode(false);
                  setPhoneVerified(false);
                  setOtpSent(false);
                  setOtp('');
                  setDevCode(undefined);
                  setNotice('');
                }}
                hitSlop={8}
                accessibilityLabel="Clear phone number"
              >
                <XCircle size={18} color={colors.textLight} />
              </TouchableOpacity>
            ) : null}
          </View>
          {phoneVerified ? (
            <Text style={styles.phoneVerifiedHint}>
              Verified. Clear or edit the number to use a different one.
            </Text>
          ) : (
            <Text style={styles.phoneHint}>{PAKISTAN_PHONE_HINT}</Text>
          )}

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
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.loadingText}>Sending code... this can take up to 40 seconds.</Text>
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
          <Text style={styles.label}>ID Card - Front</Text>
          <TouchableOpacity style={styles.idBtn} onPress={() => openPhotoPicker('idFront')} activeOpacity={0.85}>
            {idCardFrontPreviewUri ? (
              <Image source={{ uri: idCardFrontPreviewUri }} style={styles.idPreview} resizeMode="cover" />
            ) : (
              <>
                <IdCard size={24} color={colors.accent} />
                <Text style={styles.uploadHint}>Camera or gallery</Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.label}>ID Card - Back</Text>
          <TouchableOpacity style={styles.idBtn} onPress={() => openPhotoPicker('idBack')} activeOpacity={0.85}>
            {idCardBackPreviewUri ? (
              <Image source={{ uri: idCardBackPreviewUri }} style={styles.idPreview} resizeMode="cover" />
            ) : (
              <>
                <IdCard size={24} color={colors.accent} />
                <Text style={styles.uploadHint}>Camera or gallery</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.navRow}>
            <VerifyNavCapsule
              label="Back"
              filled={navFilled === 'back'}
              onPress={() => {
                setNavFilled('back');
                setStep(1);
              }}
            />
            <VerifyNavCapsule
              label="Next"
              filled={navFilled === 'next'}
              onPress={() => {
                setNavFilled('next');
                if (!idCardFrontUri || !idCardBackUri) {
                  setNotice('Upload both front and back of your ID card.');
                  return;
                }
                setNotice('');
                setStep(3);
              }}
            />
          </View>
        </>
      )}

      {step === 3 && (
        <>
          <Text style={styles.privacyNoteText}>
            Step 3: Take a selfie, then submit for admin review. Only our review team sees your selfie and ID card, and both are deleted after the review.
          </Text>
          <Text style={styles.label}>Selfie</Text>
          <TouchableOpacity style={styles.selfieBtn} onPress={() => openPhotoPicker('selfie')} activeOpacity={0.85}>
            {selfiePreviewUri ? (
              <Image
                key={selfiePreviewUri}
                source={{ uri: selfiePreviewUri }}
                style={styles.selfiePreview}
                resizeMode="cover"
              />
            ) : (
              <>
                <Camera size={24} color={colors.accent} />
                <Text style={styles.uploadHint}>Camera or gallery</Text>
              </>
            )}
          </TouchableOpacity>

          {loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} />
          ) : (
            <View style={styles.navRow}>
              <VerifyNavCapsule
                label="Back"
                filled={navFilled === 'back'}
                onPress={() => {
                  setNavFilled('back');
                  setStep(2);
                }}
              />
              <VerifyNavCapsule
                label={status === 'rejected' ? 'Resubmit for review' : 'Submit for review'}
                filled={navFilled === 'next'}
                onPress={() => {
                  setNavFilled('next');
                  void handleSubmit();
                }}
              />
            </View>
          )}
        </>
      )}

      <Modal
        visible={photoPickKind !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoPickKind(null)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setPhotoPickKind(null)}>
          <Pressable style={[styles.sheetCard, { paddingBottom: insets.bottom + spacing.xl }]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{photoPickTitle}</Text>
            <Text style={styles.sheetSub}>Choose how you want to add the photo</Text>

            <TouchableOpacity
              style={styles.sheetOption}
              activeOpacity={0.85}
              onPress={() => {
                if (photoPickKind) void pickFromSource(photoPickKind, 'camera');
              }}
            >
              <View style={[styles.sheetOptionIcon, { backgroundColor: colors.rose50 }]}>
                <Camera size={20} color={colors.accent} />
              </View>
              <View style={styles.sheetOptionTextWrap}>
                <Text style={styles.sheetOptionTitle}>Take photo</Text>
                <Text style={styles.sheetOptionSub}>Use your camera</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetOption}
              activeOpacity={0.85}
              onPress={() => {
                if (photoPickKind) void pickFromSource(photoPickKind, 'gallery');
              }}
            >
              <View style={[styles.sheetOptionIcon, { backgroundColor: colors.rose50 }]}>
                <Images size={20} color={colors.accent} />
              </View>
              <View style={styles.sheetOptionTextWrap}>
                <Text style={styles.sheetOptionTitle}>Choose from gallery</Text>
                <Text style={styles.sheetOptionSub}>Upload an existing photo</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetCancel}
              activeOpacity={0.85}
              onPress={() => setPhotoPickKind(null)}
            >
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.rose200,
    alignSelf: 'stretch',
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.rose200,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.rose200,
    marginBottom: spacing.md,
  },
  sheetTitle: {
    fontSize: fontSizes.md,
    fontWeight: '800',
    color: colors.textDark,
    textAlign: 'center',
  },
  sheetSub: {
    fontSize: fontSizes.sm,
    color: colors.textGray,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: spacing.md,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rose200,
    backgroundColor: colors.rose50,
    marginBottom: spacing.sm,
  },
  sheetOptionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetOptionTextWrap: { flex: 1 },
  sheetOptionTitle: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.textDark },
  sheetOptionSub: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 2 },
  sheetCancel: {
    marginTop: spacing.sm,
    height: 48,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.rose200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
  verifiedCard: { backgroundColor: colors.successBg, borderColor: colors.successBorder },
  pendingCard: { backgroundColor: colors.card, borderColor: colors.border },
  pendingIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.mutedBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingTitle: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.textDark },
  rejectedBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  rejectedText: { flex: 1, fontSize: fontSizes.xs, color: colors.dangerText, lineHeight: 18, fontWeight: '600' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  title: { fontSize: fontSizes.md, fontWeight: '800', color: colors.textDark },
  stepper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
    marginTop: spacing.sm,
    paddingHorizontal: 2,
  },
  stepperItem: {
    alignItems: 'center',
    gap: 6,
    minWidth: 64,
  },
  stepperDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.rose50,
    borderWidth: 1.5,
    borderColor: colors.rose200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDotActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stepperDotDone: {
    backgroundColor: colors.emerald600,
    borderColor: colors.emerald600,
  },
  stepperDotDoneActive: {
    backgroundColor: colors.emerald600,
    borderColor: colors.emerald600,
  },
  stepperDotLocked: {
    opacity: 0.55,
  },
  stepperArrowWrap: {
    flex: 1,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 28,
    paddingHorizontal: 4,
  },
  /** Thick line body of → */
  stepperArrowShaft: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  /** Filled triangle tip so the arrow looks complete */
  stepperArrowHead: {
    width: 0,
    height: 0,
    marginLeft: -1,
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderLeftWidth: 9,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  phonePrefix: {
    fontSize: fontSizes.sm,
    fontWeight: '800',
    color: colors.textDark,
  },
  stepperLabel: {
    fontSize: fontSizes.xs,
    fontWeight: '700',
    color: colors.textGray,
    textAlign: 'center',
  },
  stepperLabelActive: { color: colors.accent },
  stepperLabelDone: { color: colors.emerald600 },
  privacyNoteText: { fontSize: fontSizes.xs, color: colors.textGray, lineHeight: 17, marginBottom: spacing.sm },
  phoneHint: { fontSize: fontSizes.xs, color: colors.textLight, marginTop: 6, lineHeight: 17 },
  phoneVerifiedHint: {
    fontSize: fontSizes.xs, color: colors.emerald600, fontWeight: '600', marginTop: 6, lineHeight: 17,
  },
  label: { fontSize: fontSizes.xs, fontWeight: '600', color: colors.textGray, marginBottom: 6, marginTop: spacing.sm },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.rose50, borderRadius: radius.lg,
    paddingHorizontal: spacing.md, height: 48,
    borderWidth: 1, borderColor: colors.rose200,
  },
  input: { flex: 1, fontSize: fontSizes.sm, color: colors.textDark },
  /** Compact ID cell — grows with preview, no huge empty plate */
  idBtn: {
    width: '100%',
    minHeight: 88,
    maxHeight: 160,
    aspectRatio: 86 / 54,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.rose200,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.rose50,
    overflow: 'hidden',
    marginBottom: spacing.xs,
  },
  idPreview: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  selfieBtn: {
    width: '56%',
    maxWidth: 220,
    alignSelf: 'center',
    aspectRatio: 1,
    maxHeight: 220,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.rose200,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.rose50,
    overflow: 'hidden',
    position: 'relative',
  },
  selfiePreview: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  uploadHint: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 6, fontWeight: '600' },
  uploadHintSub: { fontSize: fontSizes.xs, color: colors.textLight, marginTop: 2 },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  verifiedTextWrap: { flex: 1 },
  verifiedTitle: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.textDark },
  verifiedSub: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 2, lineHeight: 18 },
  btnCol: { width: '100%' },
  loadingWrap: {
    marginTop: spacing.md,
    alignItems: 'center',
    gap: 10,
    paddingVertical: spacing.sm,
  },
  loadingText: {
    fontSize: fontSizes.xs,
    color: colors.textGray,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: spacing.sm,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    width: '100%',
  },
  navBtn: { flex: 1 },
  backLink: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  backLinkText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textGray },
  devHint: { fontSize: fontSizes.xs, color: colors.emerald600, fontWeight: '700', marginTop: 6 },
}));

