import type { PresentationState } from '../presentation';
import { AudioDirector } from './AudioDirector';
import { resolveMusicIntensity } from './cuePlanner';
import { audioSettings } from './settings';
import type { AudioCue } from './types';

const director = new AudioDirector();
let installed = false;

export function playAudioCues(cues: readonly AudioCue[]): void {
  director.play(cues);
}

export function syncAudioMix(state: PresentationState, chain: number, chaosEnergy: number): void {
  director.setMusicState(
    resolveMusicIntensity(state, chain, chaosEnergy),
    state === 'free_spins' || state === 'chaos_run' || state === 'chaos_core'
  );
}

export function installAudioRuntime(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || installed) {
    return () => undefined;
  }

  installed = true;
  const unsubscribe = audioSettings.subscribe((settings) => director.setSettings(settings));
  const unlock = () => { void director.unlock().catch(() => undefined); };
  const preparePointer = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') unlock();
  };
  const onHover = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const button = event.target.closest('button:not(:disabled)');
    if (button && (!(event.relatedTarget instanceof Node) || !button.contains(event.relatedTarget))) {
      playAudioCues([{ id: 'ui_hover' }]);
    }
  };
  const onVisibilityChange = () => director.setPageVisible(!document.hidden);
  onVisibilityChange();

  window.addEventListener('pointerdown', preparePointer, { passive: true });
  window.addEventListener('pointerup', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  document.addEventListener('pointerover', onHover, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    window.removeEventListener('pointerdown', preparePointer);
    window.removeEventListener('pointerup', unlock);
    window.removeEventListener('keydown', unlock);
    document.removeEventListener('pointerover', onHover);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unsubscribe();
    director.dispose();
    installed = false;
  };
}
