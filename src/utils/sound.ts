export function playChime(type: 'info' | 'success' | 'warning' | 'error' = 'info', soundOn = true): void {
  if (!soundOn) return;
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;
    const freqs =
      type === 'success'
        ? [523.25, 659.25]
        : type === 'error'
          ? [320, 240]
          : type === 'warning'
            ? [440, 392]
            : [587.33];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      g.gain.setValueAtTime(0.0001, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.045, now + i * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.18);
    });
    window.setTimeout(() => ctx.close().catch(() => {}), 450);
  } catch {
    // ignore audio block
  }
}

export function sendDesktopNotif(title: string, body: string): boolean {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {body, tag: 'smartshop-pro', icon: './pwa-192x192.png'});
    return true;
  } catch {
    return false;
  }
}

export async function requestDesktopPerm(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  } catch {
    return false;
  }
}

