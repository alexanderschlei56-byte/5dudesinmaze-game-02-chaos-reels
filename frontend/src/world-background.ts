const WORLD_BG_PARTS = Array.from(
  { length: 5 },
  (_, index) => `/assets/backgrounds/world-hq/part${String(index).padStart(2, '0')}.b64?v=hq-avif-1`
);

void Promise.all(
  WORLD_BG_PARTS.map(async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load world background part (${response.status})`);
    return (await response.text()).trim();
  })
)
  .then((parts) => {
    document.documentElement.style.setProperty(
      '--chaos-world-image',
      `url("data:image/avif;base64,${parts.join('')}")`
    );
  })
  .catch((error) => console.error('Unable to load CHAOS REELS world background', error));
