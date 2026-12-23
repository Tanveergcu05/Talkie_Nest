import { useCallback, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import type { AppDialogConfig } from '../components/ui/AppDialog';
import { sendMedia } from '../services/coinsApi';
import type { ChatMessage } from '../types';
import { validateChatImage, validateChatVideo } from '../utils/mediaValidation';
import { shrinkPickedImages } from '../utils/pickImage';
import { toUserMessage } from '../utils/userFacingError';

const PHOTO_COST = 50;

interface Options {
  roomId?: string;
  canSend: boolean;
  refreshWallet: () => Promise<number>;
  showDialog: (title: string, message: string, variant?: AppDialogConfig['variant']) => void;
  onBalance: (coins: number) => void;
  onSent: (message: ChatMessage) => void;
}

/** Take a photo or video, look at it, and send it to the chat. */
export function useChatMedia({ roomId, canSend, refreshWallet, showDialog, onBalance, onSent }: Options) {
  const [showPhotoPreview, setShowPhotoPreview] = useState(false);
  const [pendingMediaUri, setPendingMediaUri] = useState<string | null>(null);
  const [pendingMediaType, setPendingMediaType] = useState<'image' | 'video'>('image');
  const [pendingViewOnce, setPendingViewOnce] = useState(false);
  const [isSendingPhoto, setIsSendingPhoto] = useState(false);

  const pickMedia = useCallback(async () => {
    if (!roomId || !canSend) {
      showDialog('Real chat only', 'Photos and videos can only be sent in a live chat.', 'info');
      return;
    }

    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    if (!camPerm.granted) {
      showDialog('Permission needed', 'Allow camera access to take a photo or video.', 'info');
      return;
    }

    // Photos are downscaled so low-RAM phones don't hold a 12 MP bitmap.
    const result = await shrinkPickedImages(await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.9,
      base64: false,
      videoMaxDuration: 30,
    }), { quality: 0.7 });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const isVideo = asset.type === 'video';
    const uri = asset.uri;

    try {
      if (isVideo) {
        // The picker gives milliseconds.
        await validateChatVideo(uri, asset.duration ? asset.duration / 1000 : undefined);
      } else {
        await validateChatImage(uri);
      }
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'This media cannot be sent.');
      showDialog('Invalid media', msg, 'error');
      return;
    }

    setPendingMediaUri(uri);
    setPendingMediaType(isVideo ? 'video' : 'image');
    setPendingViewOnce(false);
    setShowPhotoPreview(true);
  }, [roomId, canSend, showDialog]);

  const confirmPendingPhoto = useCallback(async () => {
    if (!roomId || !pendingMediaUri || isSendingPhoto) return;

    setIsSendingPhoto(true);
    try {
      const balance = await refreshWallet();
      if (balance < PHOTO_COST) {
        // Keep preview — user can buy coins and retry without retaking
        showDialog('Need coins', `You need ${PHOTO_COST} coins to send media. You have ${balance}.`, 'info');
        return;
      }

      if (pendingMediaType === 'video') {
        await validateChatVideo(pendingMediaUri);
      } else {
        await validateChatImage(pendingMediaUri);
      }

      const { balance: newBalance, message } = await sendMedia(
        roomId, pendingMediaUri, pendingMediaType, pendingViewOnce,
      );
      onBalance(newBalance);
      const timeStr = message?.timestamp
        || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const msgType = pendingViewOnce ? 'view-once' : pendingMediaType;
      onSent({
        id: message?.id || `media-${Date.now()}`,
        sender: 'user',
        text: message?.text || pendingMediaUri,
        type: (message?.type as ChatMessage['type']) || msgType,
        mediaType: pendingMediaType,
        timestamp: timeStr,
        createdAt: new Date().toISOString(),
        status: 'sent',
      });
      setShowPhotoPreview(false);
      setPendingMediaUri(null);
      setPendingViewOnce(false);
    } catch (e: unknown) {
      // Keep pendingMediaUri so user can tap Send again without retaking
      const msg = toUserMessage(e, 'Please try again.');
      showDialog('Could not send', msg, 'error');
    } finally {
      setIsSendingPhoto(false);
    }
  }, [roomId, pendingMediaUri, pendingMediaType, pendingViewOnce, isSendingPhoto, refreshWallet, showDialog, onBalance, onSent]);

  const retakePendingPhoto = useCallback(async () => {
    setShowPhotoPreview(false);
    setPendingMediaUri(null);
    await pickMedia();
  }, [pickMedia]);

  return {
    pickMedia,
    previewProps: {
      visible: showPhotoPreview,
      mediaUri: pendingMediaUri || '',
      mediaType: pendingMediaType,
      viewOnce: pendingViewOnce,
      sending: isSendingPhoto,
      onViewOnceChange: setPendingViewOnce,
      onRetake: retakePendingPhoto,
      onSend: confirmPendingPhoto,
      onClose: () => {
        setShowPhotoPreview(false);
        setPendingMediaUri(null);
        setPendingViewOnce(false);
      },
    },
  };
}
