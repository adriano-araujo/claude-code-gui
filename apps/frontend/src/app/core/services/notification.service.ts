import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private static readonly PREFS_KEY = 'claude-gui:notification-prefs';

  readonly enabled = signal(true);
  readonly soundEnabled = signal(true);
  private audioContext: AudioContext | null = null;

  constructor() { this.loadPreferences(); }

  async requestPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    return Notification.requestPermission();
  }

  notifyPermissionNeeded(toolName: string): void {
    this.playSound('permission');
    if (this.enabled() && this.isDocumentHidden()) {
      this.showOsNotification('Permission Required',
        'Claude needs permission: ' + toolName, 'permission');
    }
  }

  notifySessionComplete(isError: boolean): void {
    if (!this.isDocumentHidden()) return;
    if (isError) {
      this.playSound('error');
      if (this.enabled()) {
        this.showOsNotification('Session Error',
          'The Claude session encountered an error.', 'error');
      }
    } else {
      this.playSound('complete');
      if (this.enabled()) {
        this.showOsNotification('Session Complete',
          'The Claude session has finished.', 'complete');
      }
    }
  }

  playSound(type: 'permission' | 'complete' | 'error'): void {
    if (!this.soundEnabled()) return;
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      switch (type) {
        case 'permission': this.playChime(ctx, [660, 880]); break;
        case 'complete': this.playChime(ctx, [523, 659, 784]); break;
        case 'error': this.playChime(ctx, [440, 330]); break;
      }
    } catch { /* Audio not available */ }
  }

  isDocumentHidden(): boolean {
    return typeof document !== 'undefined' && document.hidden === true;
  }

  setEnabled(v: boolean): void {
    this.enabled.set(v);
    this.savePreferences();
  }

  setSoundEnabled(v: boolean): void {
    this.soundEnabled.set(v);
    this.savePreferences();
  }

  private getAudioContext(): AudioContext | null {
    if (!this.audioContext) {
      try {
        this.audioContext = new (window.AudioContext
          || (window as any).webkitAudioContext)();
      } catch { return null; }
    }
    return this.audioContext;
  }

  private playChime(ctx: AudioContext, freqs: number[]): void {
    const now = ctx.currentTime;
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.25, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.12 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.25);
    });
  }

  private showOsNotification(title: string, body: string, tag: string): void {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const n = new Notification(title, { body, tag: 'claude-gui:' + tag, icon: '/favicon.ico', silent: true });
      setTimeout(() => n.close(), 5000);
      n.onclick = () => { window.focus(); n.close(); };
    } catch { /* failed */ }
  }

  private loadPreferences(): void {
    try {
      const raw = localStorage.getItem(NotificationService.PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (typeof prefs.enabled === 'boolean') this.enabled.set(prefs.enabled);
      if (typeof prefs.soundEnabled === 'boolean')
        this.soundEnabled.set(prefs.soundEnabled);
    } catch { /* invalid */ }
  }

  private savePreferences(): void {
    try {
      localStorage.setItem(NotificationService.PREFS_KEY,
        JSON.stringify({
          enabled: this.enabled(),
          soundEnabled: this.soundEnabled(),
        }));
    } catch { /* unavailable */ }
  }
}
