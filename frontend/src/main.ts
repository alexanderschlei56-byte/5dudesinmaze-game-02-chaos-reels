import './app.css';
import './world-background.css';
import './world-background';
import App from './App.svelte';
import { installAudioRuntime } from './lib/audio/runtime';
import { mount } from 'svelte';

const disposeAudio = installAudioRuntime();

mount(App, {
  target: document.getElementById('app')!
});

window.addEventListener('beforeunload', disposeAudio, { once: true });
