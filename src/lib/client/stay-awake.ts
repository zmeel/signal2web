/**
 * Keeps the screen on, because a phone that locks itself also stops the page. Returns a
 * function that ends this. Nothing happens in a browser that does not offer it.
 */
export function stayAwake(): () => void {
  let lock: WakeLockSentinel | undefined;
  let isNeeded = true;
  const ask = async () => {
    if (!isNeeded || document.visibilityState !== 'visible') return;
    lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
    if (!isNeeded) await lock?.release();
  };
  // The browser forgets it as soon as another page is in front.
  document.addEventListener('visibilitychange', ask);
  void ask();
  return () => {
    isNeeded = false;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
