import React, { useRef, useSyncExternalStore } from 'react';
import AppDialog from './AppDialog';
import { ActiveDialog, getActiveDialog, subscribeDialogs } from '../../services/dialogService';

/**
 * Renders the app-wide branded dialog queue. Mount once, last, at the app root
 * so it draws above screens. Use `showAppDialog()` instead of `Alert.alert()`.
 */
export default function AppDialogHost() {
  const active = useSyncExternalStore(subscribeDialogs, getActiveDialog, getActiveDialog);
  // Keep the last dialog's text while the modal fades out, so it never flashes empty.
  const lastRef = useRef<ActiveDialog | null>(null);
  if (active) lastRef.current = active;
  const shown = active ?? lastRef.current;
  const noop = () => {};

  return (
    <AppDialog
      visible={!!active}
      animationKey={shown?.id}
      title={shown?.title ?? ''}
      message={shown?.message ?? ''}
      variant={shown?.variant}
      confirmLabel={shown?.confirmLabel}
      confirmDestructive={shown?.confirmDestructive}
      cancelLabel={shown?.cancelLabel}
      extraActions={active ? active.extraActions : []}
      onConfirm={active ? active.onConfirm : noop}
      onCancel={active ? active.onCancel : noop}
    />
  );
}
