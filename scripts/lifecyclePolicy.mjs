/**
 * App lifecycle policy — cold/warm start, background, interrupt, network, restore.
 * Keep decision helpers in sync with mobile/src/utils/lifecyclePolicy.ts.
 */

export function shouldRunSearchPoll({
  inFlight,
  cancelled,
  matched,
  restricted,
  appState,
}) {
  if (inFlight || cancelled || matched || restricted) return false;
  if (appState === 'background' || appState === 'inactive') return false;
  return true;
}

/**
 * @param {{ previous: string, next: string, loggedIn: boolean, inChat: boolean, inSearch: boolean }} input
 * @returns {string[]}
 */
export function lifecycleActions({ previous, next, loggedIn, inChat, inSearch }) {
  const actions = [];
  const becameActive = next === 'active' && previous !== 'active';
  const leftForeground = previous === 'active' && (next === 'background' || next === 'inactive');

  if (becameActive) {
    actions.push('check_force_update');
    if (loggedIn) actions.push('reconnect_socket');
    if (inChat) actions.push('rejoin_room');
    if (inSearch) actions.push('resume_search');
  }

  if (leftForeground) {
    if (inSearch) actions.push('pause_search');
    actions.push('keep_socket');
  }

  return actions;
}

export function shouldReuseDisconnectedSocket({ hasExistingSocket, connected, tokenChanged }) {
  if (!hasExistingSocket) return false;
  if (tokenChanged) return false;
  if (connected) return false;
  return true;
}

export function joinRoomShouldEmit({
  roomId,
  connected,
  alreadyJoinedOnThisSocket,
}) {
  if (!roomId || !connected) return false;
  if (alreadyJoinedOnThisSocket) return false;
  return true;
}

export function bootRestoreTarget({
  hasValidSession,
  pendingCredentials,
}) {
  if (pendingCredentials) return 'credentials_modal';
  if (!hasValidSession) return 'welcome';
  // In-progress search is ephemeral — do not restore SEARCHING after process death
  return 'explore';
}

export function interruptOutcome({ operation, event }) {
  const crashes = false;
  switch (operation) {
    case 'login':
      return {
        crashes,
        keepInFlight: event === 'background' || event === 'lock',
        teardownAuth: event === 'logout',
      };
    case 'search':
      return {
        crashes,
        pausePoll: event === 'background' || event === 'lock',
        cancelQueue: event === 'unmount' || event === 'back' || event === 'process_kill',
        duplicateMatchHandlers: false,
      };
    case 'send_message':
      return {
        crashes,
        keepPending: event === 'offline' || event === 'background' || event === 'disconnect',
        flushOnReconnect: event === 'foreground' || event === 'online' || event === 'connect',
        duplicateSend: false,
      };
    case 'purchase':
      return {
        crashes,
        listenersStaySingle: true,
        finishOnResume: event === 'foreground',
      };
    default:
      return { crashes };
  }
}

export const LIFECYCLE_SCENARIOS = [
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
];

export function scenarioExpectations(scenario) {
  const base = {
    crashes: false,
    stuckLoading: false,
    listenersCleanedOnUnmount: true,
    staleData: false,
  };
  switch (scenario) {
    case 'cold_start':
      return { ...base, restore: 'session_or_welcome', splashUntilReady: true };
    case 'warm_start':
    case 'foreground':
    case 'screen_lock':
    case 'app_switch':
      return { ...base, reconnectIfLoggedIn: true, rejoinRoomIfChatting: true };
    case 'background':
      return { ...base, keepSocket: true, pauseSearchPoll: true, noBackgroundMatchSpam: true };
    case 'interrupt_operation':
      return { ...base, noDuplicateOps: true, pendingMessagesSurvive: true };
    case 'network_change':
      return { ...base, reconnectOnOnline: true, queueSendsOffline: true };
    case 'process_termination':
    case 'app_restart':
      return { ...base, restore: 'explore_not_search', chatHistorySurvives: true };
    case 'orientation':
      return { ...base, lockedPortrait: true, noConfigRerenderLoss: true };
    default:
      return base;
  }
}

export function applyListenerOp(registry, op, event, cb) {
  const next = registry.map((l) => ({ ...l }));
  if (op === 'on') {
    next.push({ event, cb });
    return next;
  }
  if (op === 'off' && cb) {
    const idx = next.findIndex((l) => l.event === event && l.cb === cb);
    if (idx >= 0) next.splice(idx, 1);
    return next;
  }
  if (op === 'off') {
    return next.filter((l) => l.event !== event);
  }
  if (op === 'rebind') {
    // Recreate socket: registry itself is unchanged (listeners must survive)
    return next;
  }
  if (op === 'disconnect_logout') {
    return [];
  }
  return next;
}
