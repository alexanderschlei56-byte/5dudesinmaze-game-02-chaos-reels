<script lang="ts">
  import { audioSettings, updateAudioSettings } from './settings';

  const volumeControls = [
    { field: 'master', label: 'Master volume' },
    { field: 'music', label: 'Music volume' },
    { field: 'sfx', label: 'Effects volume' }
  ] as const;
</script>

<fieldset class="audio-settings">
  <legend>Audio</legend>
  {#each volumeControls as { field, label } (field)}
    <label>
      <span>{label}</span>
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        value={Math.round($audioSettings[field] * 100)}
        oninput={(event) => updateAudioSettings({ [field]: event.currentTarget.valueAsNumber / 100 })}
      />
      <span aria-hidden="true">{Math.round($audioSettings[field] * 100)}%</span>
    </label>
  {/each}
  <label class="mute-control">
    <input type="checkbox" checked={$audioSettings.muted} onchange={(event) => updateAudioSettings({ muted: event.currentTarget.checked })} />
    <span>Mute audio</span>
  </label>
</fieldset>

<style>
  .audio-settings {
    display: grid;
    min-inline-size: 0;
    gap: 0.2rem;
    margin: 0 0 0.8rem;
    border: 1px solid #63687c;
    border-radius: 0.55rem;
    padding: 0.5rem 0.75rem;
    background: #171c28;
    color: #f6f7ff;
  }

  legend {
    padding: 0 0.25rem;
    color: #b5ff63;
    font-weight: 700;
  }

  label {
    display: grid;
    grid-template-columns: minmax(6.4rem, 1fr) minmax(3rem, 1.3fr) 2.8rem;
    align-items: center;
    gap: 0.45rem;
    min-block-size: 2.75rem;
  }

  label > :last-child {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  input {
    accent-color: #b5ff63;
    min-inline-size: 0;
    margin: 0;
  }

  input[type='range'] {
    width: 100%;
    min-block-size: 2.5rem;
  }

  input:focus-visible {
    outline: 2px solid #d7a8ff;
    outline-offset: 3px;
  }

  .mute-control {
    grid-template-columns: 1.25rem 1fr;
    justify-items: start;
  }

  .mute-control input {
    inline-size: 1.2rem;
    block-size: 1.2rem;
  }
</style>
