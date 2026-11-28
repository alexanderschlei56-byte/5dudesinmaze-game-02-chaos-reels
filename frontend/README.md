# CHAOS REELS frontend

Stake Engine client for the 7×7 CHAOS REELS cluster-cascade game.

## Stack

- Svelte 5
- PixiJS 8
- TypeScript
- Vite static build (`base: './'`)

## Launch modes

- **Stake:** the operator provides `sessionID` and `rgs_url`. The client obtains wallet data and the complete Book through RGS. Reconnecting authenticates again and restores an active round before allowing another spin.
- **Public replay:** the operator provides `replay=true`, `game`, `version`, `mode`, `event`, and `rgs_url`. Playback uses the archived Book through the anonymous replay endpoint.
- **Local sandbox:** `npm run dev` and `/?sandbox=1` enable the marked deterministic sandbox. `mockResume=1` starts with an active fixture round. The normal production build excludes the sandbox transport.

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
npm run smoke:stake
npm run build
npm run test:e2e
```

The production upload artifact is the static `dist/` directory.
