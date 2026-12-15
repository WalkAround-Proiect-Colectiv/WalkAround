let activeStop: (() => void) | null = null;

/**
 * Ensures only one voice message plays at a time by pausing any previous player.
 */
export function claimPlayback(stop: () => void): void {
  if (activeStop && activeStop !== stop) {
    try {
      activeStop();
    } catch {
      // Ignore cleanup errors from an already-disposed player.
    }
  }
  activeStop = stop;
}

/**
 * Clears the active playback handle when a player pauses, finishes, or unmounts.
 */
export function releasePlayback(stop: () => void): void {
  if (activeStop === stop) {
    activeStop = null;
  }
}
