import React, { useCallback, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles } from 'lucide-react-native';
import { Text, TextInput } from '../ui/AppText';
import type { ShowDialog } from '../ui/AppDialog';
import { GradientAvatar } from '../ui/GradientAvatar';
import { useAppTheme } from '../../context/ThemeContext';
import { genderLabel } from '../../i18n/strings';
import { ID_SEARCH_COST, lookupTalkieId, type LookupUserResult } from '../../services/matchApi';
import { BUTTON_GRADIENT } from '../../theme/buttons';
import { toUserMessage } from '../../utils/userFacingError';
import { createStyles } from './styles';

interface Props {
  coins: number;
  onBalance: (coins: number) => void;
  onWalletChanged: () => void;
  onOpenPeerChat?: (peerId: string) => void;
  showDialog: ShowDialog;
}

/** Paid search for a person by Talkie ID. */
export default function TalkieIdSearch({
  coins, onBalance, onWalletChanged, onOpenPeerChat, showDialog,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [talkieSearch, setTalkieSearch] = useState('');
  const [talkieSearching, setTalkieSearching] = useState(false);
  const [talkieResult, setTalkieResult] = useState<LookupUserResult | null>(null);
  const [talkieSearchError, setTalkieSearchError] = useState('');
  const [openingLookup, setOpeningLookup] = useState(false);

  const handleTalkieSearch = useCallback(async () => {
    const q = talkieSearch.trim();
    setTalkieResult(null);
    setTalkieSearchError('');
    if (q.length < 3) {
      setTalkieSearchError('Enter at least 3 characters of a Talkie ID.');
      return;
    }
    if (coins < ID_SEARCH_COST) {
      setTalkieSearchError(`Need ${ID_SEARCH_COST} coins to search by ID.`);
      showDialog(
        'Not enough coins',
        `Searching by ID costs ${ID_SEARCH_COST} coins. Get more coins to continue.`,
        'info',
      );
      return;
    }
    setTalkieSearching(true);
    try {
      const user = await lookupTalkieId(q);
      setTalkieResult(user);
      if (typeof user.balance === 'number') {
        onBalance(user.balance);
      } else {
        void onWalletChanged();
      }
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'User not found.');
      setTalkieSearchError(msg);
      if (/coin/i.test(msg)) {
        void onWalletChanged();
      }
    } finally {
      setTalkieSearching(false);
    }
  }, [talkieSearch, coins, showDialog, onBalance, onWalletChanged]);

  const handleOpenLookupChat = useCallback(async () => {
    if (!talkieResult || !onOpenPeerChat) return;
    setOpeningLookup(true);
    try {
      onOpenPeerChat(talkieResult.id);
    } finally {
      setOpeningLookup(false);
    }
  }, [talkieResult, onOpenPeerChat]);

  return (
    <View style={styles.userSearchCard}>
      <TextInput
        value={talkieSearch}
        onChangeText={(t) => {
          setTalkieSearch(t);
          setTalkieSearchError('');
          setTalkieResult(null);
        }}
        placeholder="Search by Talkie ID, like @Ali_20"
        placeholderTextColor={colors.textLight}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.userSearchInputFull}
        returnKeyType="search"
        onSubmitEditing={() => { void handleTalkieSearch(); }}
      />
      <TouchableOpacity
        onPress={() => { void handleTalkieSearch(); }}
        disabled={talkieSearching}
        activeOpacity={0.85}
        style={talkieSearching ? styles.userSearchPayBtnDisabled : undefined}
      >
        <LinearGradient
          colors={[...BUTTON_GRADIENT]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.userSearchPayBtn}
        >
          <Sparkles size={16} color="#fff" />
          <Text style={styles.userSearchPayBtnText}>
            {talkieSearching ? 'Searching…' : `Search for ${ID_SEARCH_COST} coins`}
          </Text>
        </LinearGradient>
      </TouchableOpacity>
      {!!talkieSearchError && (
        <Text style={styles.userSearchError}>{talkieSearchError}</Text>
      )}
      {talkieResult ? (
        <View style={styles.userSearchResult}>
          <GradientAvatar
            id={talkieResult.id}
            name={talkieResult.displayName}
            uri={talkieResult.avatarUri}
            size={40}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.userSearchName} numberOfLines={1}>
              {talkieResult.displayName}
            </Text>
            <Text style={styles.userSearchId} numberOfLines={1}>
              @{talkieResult.userId} · {genderLabel(talkieResult.gender)} · {talkieResult.age}
            </Text>
            <Text style={[
              styles.userSearchOnline,
              { color: talkieResult.online ? colors.emerald600 : colors.textLight },
            ]}>
              {talkieResult.online ? 'Online' : 'Offline'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => { void handleOpenLookupChat(); }}
            disabled={openingLookup || !onOpenPeerChat}
            activeOpacity={0.9}
            style={(openingLookup || !onOpenPeerChat) ? { opacity: 0.5 } : undefined}
          >
            <LinearGradient
              colors={[...BUTTON_GRADIENT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.userSearchChatBtn}
            >
              <Text style={styles.userSearchChatBtnText}>
                {openingLookup ? '…' : 'Chat'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}
