import type { PresentationState } from '../presentation';
import { AudioDirector } from './AudioDirector';
import { resolveMusicIntensity } from './cuePlanner';
import type { AudioCue } from './types';

const director = new AudioDirector();
let installed = false;

export function playAudioCues(cues: readonly AudioCue[]): void {
  director.play(cues);
}

export function syncAudioMix(state: PresentationState, chain: number, chaosEnergy: number): void {
  director.setMusicIntensity(resolveMusicIntensity(state, chain, chaosEnergy));
}

function soundToggle(): HTMLButtonElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLButtonElement>('button[aria-label="Toggle sound"]');
}

function syncMuteFromHud(): boolean {
  const muted = soundToggle()?.getAttribute('aria-pressed') === 'true';
  director.setMuted(muted);
  return muted;
}

export function installAudioRuntime(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || installed) {
    return () => undefined;
  }

  installed = true;

  const unlock = () => { void director.unlock(); };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') void director.unlock();
  };
  const onClick = (event: MouseEvent) => {
    const button = (event.target as HTMLElement | null)?.closest('button');
    if (!button) return;
    const isTopSound = button.getAttribute('aria-label') === 'Toggle sound';
    const isSettingsSound = Boolean(button.closest('.settings-actions')) && button.textContent?.trim().startsWith('SOUND');
    if (!isTopSound && !isSettingsSound) return;

    queueMicrotask(() => {
      const muted = syncMuteFromHud();
      if (!muted) {
        void director.unlock().then((running) => {
          if (running) director.playConfirmation();
        });
      }
    });
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVisibilityChange);
  syncMuteFromHud();

  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('keydown', unlock);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    director.dispose();
    installed = false;
  };
}
