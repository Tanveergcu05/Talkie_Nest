import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../context/ThemeContext';
import { showAppDialog } from '../services/dialogService';
import { answerChatRequest, getChatRequests, type ChatRequest } from '../services/matchApi';
import { offSocket, onSocket } from '../services/socketService';
import { fontSizes, radius, spacing } from '../theme';
import { toUserMessage } from '../utils/userFacingError';
import { Text } from './ui/AppText';
import { GradientAvatar } from './ui/GradientAvatar';
import GradientButton from './ui/GradientButton';

/** People who asked to chat. Shows nothing when there are none. */
export default function ChatRequestsList({ onAccepted }: { onAccepted: (peerId: string) => void }) {
  const { colors } = useAppTheme();
  const [requests, setRequests] = useState<ChatRequest[]>([]);
  const [answering, setAnswering] = useState<string | null>(null);

  const load = useCallback(() => {
    getChatRequests().then(setRequests).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    onSocket('chat_request', load);
    onSocket('connect', load);
    return () => {
      offSocket('chat_request', load);
      offSocket('connect', load);
    };
  }, [load]);

  const answer = async (request: ChatRequest, accept: boolean) => {
    if (answering) return;
    setAnswering(request.id);
    try {
      await answerChatRequest(request.id, accept);
      if (accept) onAccepted(request.from.id);
    } catch (err) {
      showAppDialog('Chat request', toUserMessage(err, 'Please try again.'), undefined, 'error');
    } finally {
      setAnswering(null);
      load();
    }
  };

  if (!requests.length) return null;
  return (
    <View style={styles.list}>
      <Text style={[styles.title, { color: colors.textDark }]}>Chat requests ({requests.length})</Text>
      {requests.map((r) => (
        <View key={r.id} style={[styles.row, { backgroundColor: colors.card, borderColor: colors.rose200 }]}>
          <GradientAvatar id={r.from.id} name={r.from.name} uri={r.from.avatarUri} size={40} />
          <View style={styles.who}>
            <Text style={[styles.name, { color: colors.textDark }]} numberOfLines={1}>{r.from.name}</Text>
            <Text style={{ color: colors.textGray, fontSize: fontSizes.xs }} numberOfLines={1}>
              @{r.from.displayId} · {r.from.age}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => { void answer(r, false); }}
            disabled={!!answering}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Decline ${r.from.name}`}
          >
            <Text style={[styles.decline, { color: colors.textGray }]}>Decline</Text>
          </TouchableOpacity>
          <GradientButton
            label="Accept"
            size="sm"
            onPress={() => { void answer(r, true); }}
            disabled={!!answering}
            accessibilityLabel={`Accept ${r.from.name}`}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, marginTop: spacing.md },
  title: { fontSize: fontSizes.md, fontWeight: '700' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    padding: spacing.md, borderRadius: radius.lg, borderWidth: 1,
  },
  who: { flex: 1, minWidth: 0 },
  name: { fontSize: fontSizes.sm, fontWeight: '700' },
  decline: { fontSize: fontSizes.sm, fontWeight: '600' },
});
