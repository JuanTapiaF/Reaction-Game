# Reaction Timer

A browser-based reaction time trainer with a 3D Three.js scene. Built as a portfolio piece to demonstrate vanilla JavaScript, WebGL graphics, and precise timing.

**[Live Demo](#)** <!-- replace with your deployed URL -->

---

## Features

- **Two difficulty modes**
  - **Easy** — click or tap the canvas when the shape turns green
  - **Hard** — a random letter or number appears; press the exact key when the shape turns green
- **10-round sessions** with automatic round progression
- **False start detection** — reacting before the green signal retries the same round
- **Sub-millisecond timing** via `performance.now()`
- **Session stats** — best time, average, per-round history, and a final score screen
- **3D animated scene** — icosahedron core, torus rings, satellite cubes, and a 120-particle system; colors lerp smoothly across game states

## Tech Stack

| Layer | Detail |
|-------|--------|
| Rendering | [Three.js](https://threejs.org/) v0.165 (loaded via CDN importmap) |
| Logic | Vanilla JS ES modules — no framework, no build step |
| Fonts | Inter & Poppins via Google Fonts |
| Timing | `performance.now()` |

## Getting Started

No install or build step required. Serve the files from any static file server:

```bash
# Python (built into macOS / Linux)
python3 -m http.server 8080

# Node.js (npx, no global install)
npx serve .
```

Then open `http://localhost:8080` in your browser.

> Opening `index.html` directly as a `file://` URL will block the ES module import. A local server is required.

## Project Structure

```
ReactionTime/
├── index.html   # markup + importmap
├── game.js      # Three.js scene + game state machine
└── styles.css   # all styling
```

## Game State Machine

```
IDLE → WAITING (random 1–5 s delay) → REACT → RESULT → next round
                                             ↘ FALSE_START (retries round)
                              GAME_OVER after 10 completed rounds
```

## Contact

jctapia95@gmail.com