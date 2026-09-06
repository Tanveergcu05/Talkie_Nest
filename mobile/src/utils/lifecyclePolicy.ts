/** Keep in sync with scripts/lifecyclePolicy.mjs */

export type AppLifecycleState = 'active' | 'background' | 'inactive' | 'unknown' | 'extension';

export function shouldRunSearchPoll(opts: {
  inFlight: boolean;
  cancelled: boolean;
  matched: boolean;
  restricted: boolean;
  appState: string;
}): boolean {
  if (opts.inFlight || opts.cancelled || opts.matched || opts.restricted) return false;
  if (opts.appState === 'background' || opts.appState === 'inactive') return false;
  return true;
}

export function lifecycleActions(opts: {
  previous: string;
  next: string;
  loggedIn: boolean;
  inChat: boolean;
  inSearch: boolean;
}): string[] {
  const actions: string[] = [];
  const becameActive = opts.next === 'active' && opts.previous !== 'active';
  const leftForeground = opts.previous === 'active'
    && (opts.next === 'background' || opts.next === 'inactive');

  if (becameActive) {
    actions.push('check_force_update');
    if (opts.loggedIn) actions.push('reconnect_socket');
    if (opts.inChat) actions.push('rejoin_room');
    if (opts.inSearch) actions.push('resume_search');
  }
  if (leftForeground) {
    if (opts.inSearch) actions.push('pause_search');
    actions.push('keep_socket');
  }
  return actions;
}
