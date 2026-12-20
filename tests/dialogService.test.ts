import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildDialog,
  getActiveDialog,
  resetDialogsForTests,
  showAppDialog,
  subscribeDialogs,
} from '../mobile/src/services/dialogService';

describe('dialogService (branded Alert.alert replacement)', () => {
  beforeEach(() => resetDialogsForTests());

  it('defaults to a single OK button with no cancel', () => {
    const d = buildDialog(1, 'Title', 'Body');
    expect(d.confirmLabel).toBe('OK');
    expect(d.cancelLabel).toBeUndefined();
    expect(d.extraActions).toEqual([]);
    expect(d.variant).toBe('info');
  });

  it('maps cancel + destructive buttons like Alert.alert', () => {
    const d = buildDialog(1, 'Discard changes?', 'Unsaved', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive' },
    ]);
    expect(d.cancelLabel).toBe('Keep editing');
    expect(d.confirmLabel).toBe('Discard');
    expect(d.confirmDestructive).toBe(true);
    expect(d.variant).toBe('error');
  });

  it('puts extra buttons (3-button alerts) into extraActions', () => {
    const d = buildDialog(1, 'Profile photo', 'Choose', [
      { text: 'Take photo' },
      { text: 'Choose from files' },
      { text: 'Cancel', style: 'cancel' },
    ]);
    expect(d.extraActions.map((a) => a.label)).toEqual(['Take photo']);
    expect(d.confirmLabel).toBe('Choose from files');
    expect(d.cancelLabel).toBe('Cancel');
  });

  it('closes the dialog before running the handler, once only', () => {
    const onPress = vi.fn(() => {
      // handler sees the dialog already closed
      expect(getActiveDialog()).toBeNull();
    });
    showAppDialog('Account created', 'Hi', [{ text: 'Continue', onPress }]);
    const active = getActiveDialog()!;
    active.onConfirm();
    active.onConfirm(); // double tap
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('back / backdrop (onCancel) runs the cancel button handler', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    showAppDialog('Blocked', 'x', [
      { text: 'Keep blocked', style: 'cancel', onPress: onCancel },
      { text: 'Unblock', onPress: onConfirm },
    ]);
    getActiveDialog()!.onCancel();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(getActiveDialog()).toBeNull();
  });

  it('queues dialogs in order and notifies subscribers', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDialogs(listener);
    showAppDialog('First', 'a', undefined, 'error');
    showAppDialog('Second', 'b', undefined, 'success');
    expect(getActiveDialog()!.title).toBe('First');
    expect(getActiveDialog()!.variant).toBe('error');
    getActiveDialog()!.onConfirm();
    expect(getActiveDialog()!.title).toBe('Second');
    getActiveDialog()!.onConfirm();
    expect(getActiveDialog()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(4);
    unsubscribe();
  });

  it('a handler can open a follow-up dialog (Unblock -> Unblocked)', () => {
    showAppDialog('User blocked', 'x', [
      { text: 'Keep blocked', style: 'cancel' },
      { text: 'Unblock', onPress: () => { showAppDialog('Unblocked', 'ok', undefined, 'success'); } },
    ]);
    getActiveDialog()!.onConfirm();
    expect(getActiveDialog()!.title).toBe('Unblocked');
  });
});
