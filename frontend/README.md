# CHAOS REELS frontend

M4 frontend shell for Stake Engine.

## Stack

- Svelte 5
- PixiJS 8
- TypeScript
- Vite static build (`base: './'`)

## Current scope — 5DU-48

This shell owns responsive layout and HUD only. The 7×7 Pixi surface currently renders development placeholders. Production symbol rendering, gravity and cascade animation belong to 5DU-49.

No player outcome is calculated in this frontend. Real balance, bet levels, `/play` outcomes and `/end-round` communication are wired later in 5DU-51. Until then, UI values are development mocks.

## Required views

- desktop
- portrait mobile
- landscape mobile
- compact popout / mini-player
- safe-area aware layouts for notched devices

## Commands

```bash
npm install
npm run check
npm run build
```

The production upload artifact is the static `dist/` directory.
