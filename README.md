# Floe

Floe is a single-screen arcade crossing game built for the browser.

You play a tundra critter that must cross a frozen strait in one lane set while
being chased by a pursuing polar bear. The near shore starts at the bottom row,
fourteen lanes of ice and water in the middle, and bays at the top row must be
filled to clear each level.

## Requirements

- Node.js and npm
- Modern browser with Canvas and keyboard support

## Install

From the project root:

```bash
npm ci
```

## Development

```bash
npm run dev
```

Serves the project in development mode.

## Production build

```bash
npm run build
```

Build output is written to `dist/` with `dist/index.html` as the game entry.

## Run the build

Any static server can host the output directory. The game is page-relative and
works from non-root sub-paths.

## Controls

- **WASD / Arrow keys**: hop one tile (up, down, left, right)
- **P** or **Escape**: pause / resume
- **M**: mute toggle
- **Enter** or **Space**: menu select

## Game states

- Title menu with `CROSS` and `HOW TO PLAY`
- In-game play screen
- Paused menu: `RESUME`, `RESTART`, `QUIT TO MENU`
- Victory screen
- Game over screen

## Assets and audio

All game sprites are loaded from `assets/` with relative URLs so the game works
from any sub-path. Audio is synthesized with the Web Audio API and is muted by
default unless enabled by the player.
