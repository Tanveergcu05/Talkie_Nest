let serverReady = false;

/** Mark the server ready after migrations and storage init complete. */
export function markServerReady(): void {
  serverReady = true;
}

export function isServerReady(): boolean {
  return serverReady;
}

export function resetServerReadyForTests(): void {
  serverReady = false;
}
