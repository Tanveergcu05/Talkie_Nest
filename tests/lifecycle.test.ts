import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  shouldRunSearchPoll,
  lifecycleActions,
  shouldReuseDisconnectedSocket,
  joinRoomShouldEmit,
  bootRestoreTarget,
  interruptOutcome,
  LIFECYCLE_SCENARIOS,
  scenarioExpectations,
  applyListenerOp,
} from '../scripts/lifecyclePolicy.mjs';

const root = process.cwd();
const socketSrc = readFileSync(join(root, 'mobile/src/services/socketService.ts'), 'utf8');
const appSrc = readFileSync(join(root, 'mobile/src/App.tsx'), 'utf8');
const searchSrc = readFileSync(join(root, 'mobile/src/components/SearchingScreen.tsx'), 'utf8');
const appConfig = readFileSync(join(root, 'mobile/app.config.ts'), 'utf8');
const mobilePolicy = readFileSync(join(root, 'mobile/src/utils/lifecyclePolicy.ts'), 'utf8');
const bannerSrc = readFileSync(join(root, 'mobile/src/components/OfflineBanner.tsx'), 'utf8');

describe('lifecycle policy matrix', () => {
  it('covers every requested scenario', () => {
    expect(LIFECYCLE_SCENARIOS).toEqual([
      'cold_start',
      'warm_start',
      'background',
      'foreground',
      'screen_lock',
      'app_switch',
      'interrupt_operation',
      'network_change',
      'process_termination',
      'app_restart',
      'orientation',
    ]);
    for (const scenario of LIFECYCLE_SCENARIOS) {
      const exp = scenarioExpectations(scenario);
      expect(exp.crashes).toBe(false);
      expect(exp.stuckLoading).toBe(false);
    }
  });

  it('cold start restores session or welcome, never mid-search', () => {
    expect(bootRestoreTarget({ hasValidSession: true, pendingCredentials: false })).toBe('explore');
    expect(bootRestoreTarget({ hasValidSession: false, pendingCredentials: false })).toBe('welcome');
    expect(bootRestoreTarget({ hasValidSession: true, pendingCredentials: true })).toBe('credentials_modal');
  });

  it('foreground / unlock / app switch reconnects without tearing the socket down', () => {
    for (const [previous, next] of [
      ['background', 'active'],
      ['inactive', 'active'],
    ] as const) {
      const actions = lifecycleActions({
        previous, next, loggedIn: true, inChat: true, inSearch: false,
      });
      expect(actions).toContain('reconnect_socket');
      expect(actions).toContain('rejoin_room');
      expect(actions).toContain('check_force_update');
      expect(actions).not.toContain('disconnect_socket');
    }
  });

  it('background and lock pause search polls but keep the socket', () => {
    for (const next of ['background', 'inactive']) {
      const actions = lifecycleActions({
        previous: 'active', next, loggedIn: true, inChat: false, inSearch: true,
      });
      expect(actions).toContain('pause_search');
      expect(actions).toContain('keep_socket');
    }
    expect(shouldRunSearchPoll({
      inFlight: false, cancelled: false, matched: false, restricted: false, appState: 'background',
    })).toBe(false);
    expect(shouldRunSearchPoll({
      inFlight: false, cancelled: false, matched: false, restricted: false, appState: 'active',
    })).toBe(true);
  });

  it('does not overlap search polls or continue when restricted/cancelled', () => {
    expect(shouldRunSearchPoll({
      inFlight: true, cancelled: false, matched: false, restricted: false, appState: 'active',
    })).toBe(false);
    expect(shouldRunSearchPoll({
      inFlight: false, cancelled: true, matched: false, restricted: false, appState: 'active',
    })).toBe(false);
    expect(shouldRunSearchPoll({
      inFlight: false, cancelled: false, matched: true, restricted: false, appState: 'active',
    })).toBe(false);
    expect(shouldRunSearchPoll({
      inFlight: false, cancelled: false, matched: false, restricted: true, appState: 'active',
    })).toBe(false);
  });

  it('reuses a disconnected socket so listeners are not wiped', () => {
    expect(shouldReuseDisconnectedSocket({
      hasExistingSocket: true, connected: false, tokenChanged: false,
    })).toBe(true);
    expect(shouldReuseDisconnectedSocket({
      hasExistingSocket: true, connected: true, tokenChanged: false,
    })).toBe(false);
    expect(shouldReuseDisconnectedSocket({
      hasExistingSocket: true, connected: false, tokenChanged: true,
    })).toBe(false);
  });

  it('join_room emits once per connection', () => {
    expect(joinRoomShouldEmit({
      roomId: 'r1', connected: true, alreadyJoinedOnThisSocket: false,
    })).toBe(true);
    expect(joinRoomShouldEmit({
      roomId: 'r1', connected: true, alreadyJoinedOnThisSocket: true,
    })).toBe(false);
    expect(joinRoomShouldEmit({
      roomId: 'r1', connected: false, alreadyJoinedOnThisSocket: false,
    })).toBe(false);
  });

  it('interrupting login/search/send/purchase does not crash or duplicate', () => {
    expect(interruptOutcome({ operation: 'login', event: 'background' }).keepInFlight).toBe(true);
    expect(interruptOutcome({ operation: 'search', event: 'background' }).pausePoll).toBe(true);
    expect(interruptOutcome({ operation: 'search', event: 'unmount' }).cancelQueue).toBe(true);
    expect(interruptOutcome({ operation: 'search', event: 'background' }).duplicateMatchHandlers).toBe(false);
    expect(interruptOutcome({ operation: 'send_message', event: 'offline' }).keepPending).toBe(true);
    expect(interruptOutcome({ operation: 'send_message', event: 'connect' }).flushOnReconnect).toBe(true);
    expect(interruptOutcome({ operation: 'send_message', event: 'disconnect' }).duplicateSend).toBe(false);
    expect(interruptOutcome({ operation: 'purchase', event: 'foreground' }).listenersStaySingle).toBe(true);
  });

  it('listener registry survives socket rebind and clears on logout', () => {
    let reg: Array<{ event: string; cb: string }> = [];
    const cb = 'handler';
    reg = applyListenerOp(reg, 'on', 'match_found', cb);
    reg = applyListenerOp(reg, 'on', 'inbox_message', cb);
    expect(reg).toHaveLength(2);
    const rebound = applyListenerOp(reg, 'rebind', 'match_found', cb);
    expect(rebound).toHaveLength(2);
    const offOne = applyListenerOp(rebound, 'off', 'match_found', cb);
    expect(offOne.map((l) => l.event)).toEqual(['inbox_message']);
    expect(applyListenerOp(offOne, 'disconnect_logout', '', cb)).toEqual([]);
  });
});

describe('lifecycle wiring in app code', () => {
  it('keeps mobile policy helpers in sync', () => {
    expect(mobilePolicy).toContain('shouldRunSearchPoll');
    expect(mobilePolicy).toContain('reconnect_socket');
    expect(mobilePolicy).toContain('pause_search');
  });

  it('socket service reuses the client and rebinds registered listeners', () => {
    expect(socketSrc).toContain('registeredListeners');
    expect(socketSrc).toContain('bindRegisteredListeners');
    expect(socketSrc).toContain('waitUntilConnected');
    expect(socketSrc).toContain('rejoinDesiredRoom');
    expect(socketSrc).toMatch(/if \(socket\) \{\s*connectPromise = waitUntilConnected\(socket\)/);
    expect(socketSrc).not.toContain('pendingListeners');
  });

  it('App resumes socket on foreground and network restore', () => {
    expect(appSrc).toContain('subscribeNetwork');
    expect(appSrc).toContain("state === 'active' && previous !== 'active'");
    expect(appSrc).toContain('resumeSession');
  });

  it('SearchingScreen uses an in-flight poll lock and does not re-attach listeners while polling', () => {
    expect(searchSrc).toContain('shouldRunSearchPoll');
    expect(searchSrc).toContain('pollInFlightRef');
    expect(searchSrc).toContain('AppState.addEventListener');
    const tickStart = searchSrc.indexOf('const tickPoll');
    const tickEnd = searchSrc.indexOf('const run =');
    const tickBody = searchSrc.slice(tickStart, tickEnd);
    expect(tickBody.length).toBeGreaterThan(80);
    expect(tickBody).not.toContain('onSocket(');
  });

  it('locks orientation to portrait (no landscape config restore)', () => {
    expect(appConfig).toMatch(/orientation:\s*'portrait'/);
    const exp = scenarioExpectations('orientation');
    expect(exp.lockedPortrait).toBe(true);
  });

  it('OfflineBanner stops animations on unmount', () => {
    expect(bannerSrc).toContain('return () => anim.stop()');
  });
});
