/**
 * App-wide branded dialog queue (report P1-12).
 *
 * Drop-in replacement for React Native's `Alert.alert(title, message, buttons)`
 * that renders the branded <AppDialog /> through a single <AppDialogHost />
 * mounted at the app root. Works from components *and* plain services.
 *
 * Pure TypeScript (no React Native imports) so it is unit-tested with vitest.
 */

export type DialogVariant = 'error' | 'success' | 'info';

/** Same shape as React Native's AlertButton, so call sites barely change. */
export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface DialogExtraAction {
  label: string;
  destructive?: boolean;
  onPress: () => void;
}

export interface ActiveDialog {
  id: number;
  title: string;
  message: string;
  variant: DialogVariant;
  confirmLabel: string;
  confirmDestructive: boolean;
  cancelLabel?: string;
  extraActions: DialogExtraAction[];
  onConfirm: () => void;
  /** Cancel button, close (X), backdrop tap and Android back all call this. */
  onCancel: () => void;
}

type Listener = () => void;

let nextId = 1;
let queue: ActiveDialog[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

function dismiss(id: number) {
  if (queue[0]?.id !== id) return; // already closed (double tap)
  queue = queue.slice(1);
  emit();
}

/** Close the dialog first, then run the handler (it may open another dialog). */
function wrap(id: number, handler?: () => void): () => void {
  return () => {
    if (queue[0]?.id !== id) return;
    dismiss(id);
    handler?.();
  };
}

/**
 * Map Alert-style buttons onto the dialog layout:
 * - a `cancel` button becomes the outlined Cancel action (also used for X/back);
 * - the last non-cancel button is the main (gradient) action;
 * - any other buttons render as extra full-width actions above them.
 */
export function buildDialog(
  id: number,
  title: string,
  message: string,
  buttons?: DialogButton[],
  variant?: DialogVariant,
): ActiveDialog {
  const list = (buttons ?? []).filter((b) => b && typeof b.text === 'string');
  const cancel = list.find((b) => b.style === 'cancel');
  const rest = list.filter((b) => b !== cancel);
  const primary = rest.length > 0 ? rest[rest.length - 1] : undefined;
  const extras = rest.slice(0, -1);
  const confirmDestructive = primary?.style === 'destructive';

  return {
    id,
    title,
    message,
    variant: variant ?? (confirmDestructive ? 'error' : 'info'),
    confirmLabel: primary?.text ?? 'OK',
    confirmDestructive,
    cancelLabel: cancel?.text,
    extraActions: extras.map((b) => ({
      label: b.text,
      destructive: b.style === 'destructive',
      onPress: wrap(id, b.onPress),
    })),
    onConfirm: wrap(id, primary?.onPress),
    onCancel: wrap(id, cancel?.onPress),
  };
}

/** Show a branded dialog. Calls made while one is open are queued in order. */
export function showAppDialog(
  title: string,
  message = '',
  buttons?: DialogButton[],
  variant?: DialogVariant,
): number {
  const id = nextId++;
  queue = [...queue, buildDialog(id, title, message, buttons, variant)];
  emit();
  return id;
}

export function getActiveDialog(): ActiveDialog | null {
  return queue[0] ?? null;
}

export function subscribeDialogs(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test helper — clears queued dialogs. */
export function resetDialogsForTests() {
  queue = [];
  nextId = 1;
  emit();
}
