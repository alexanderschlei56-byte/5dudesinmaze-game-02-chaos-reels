const WORLD_BG_DATA = '/assets/backgrounds/chaos-world.b64?v=789b3aef';

void fetch(WORLD_BG_DATA)
  .then((response) => {
    if (!response.ok) throw new Error(`Failed to load world background (${response.status})`);
    return response.text();
  })
  .then((base64) => {
    document.documentElement.style.setProperty(
      '--chaos-world-image',
      `url("data:image/jpeg;base64,${base64.trim()}")`
    );
  })
  .catch((error) => console.error('Unable to load CHAOS REELS world background', error));
