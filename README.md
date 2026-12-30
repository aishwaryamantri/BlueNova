# ReefPulse — Hackathon Fish Game & Living Reef Simulator

**ReefPulse** is a playable browser-based fish arcade game built as a hackathon showcase website. Inspired by classic fish games like *Feeding Frenzy*, every action directly drives a real-time ocean conservation feedback loop: rescuing plankton and smashing microplastics with your **Bubble Dash** restores a bleached coral reef into vibrant color!

## Features
- **Playable 60 FPS HTML5 Canvas Game** — Zero external libraries or build step required.
- **Controls** — Mouse / Touch follow or `WASD` / Arrow keys, `Space` / Click to Bubble Dash, `P` to pause.
- **4-Stage Fish Evolution** — Clownfish → Butterflyfish → Royal Tang → Manta Guardian (with plankton magnet aura & predator deflection at max stage).
- **Reactive Living Coral Reef** — Procedurally rendered corals shift smoothly from ash-gray to glowing colors as Reef Vitality rises from 0% to 100%.
- **Fast Judge Demo Mode** — Checkbox right on the start overlay doubles reef growth speed for quick 30-second hackathon pitches.
- **Synthesized Web Audio SFX** — Bubble pops, pearl chimes, dash bursts, and level-up fanfares generated via the Web Audio API.
- **Hackathon Website & Pitch Kit** — Includes live telemetry cards, local high-score leaderboard (`localStorage`), 60-second pitch script (with Copy button), tech stack breakdown, and roadmap.

## How to Run Locally
1. Simply open `index.html` in any modern web browser (Chrome, Edge, Firefox, Safari).
2. *(Optional)* Serve locally with Python:
   ```bash
   python -m http.server 8000
   ```
   Then visit `http://localhost:8000`.

## Project Structure
- `index.html` — Showcase landing page, HUD, playable game canvas, leaderboard, and pitch kit.
- `styles.css` — Deep-ocean glassmorphism styling, ambient rays/bubbles, and responsive layout.
- `game.js` — Custom 60 FPS fish game engine, physics, procedural rendering, and Web Audio synthesizer.
- `app.js` — Leaderboard persistence, pitch kit tabs, and clipboard copy logic.
