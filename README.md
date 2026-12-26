# ⚔️ Cursed Duel

A browser-based 2D arena fighting game with cursed-energy combos, signature techniques and Domain Expansions. Built with React, TypeScript and Vite.

> Unofficial, non-commercial fan project inspired by *Jujutsu Kaisen*. Not affiliated with or endorsed by its creator, publisher or studio.

## Features
- **Four modes:** 2P local, 1P vs CPU, 1 vs 2, and Solo vs Squad
- **Three CPU difficulties:** Grade 2, Grade 1, Special
- **14 fighters**, one of them (Sukuna) locked to the project owner's verified account
- Cursed-energy management, domain clashes and domain counters
- Google sign-in and match history through Firebase

## Controls
| Action | Player 1 | Player 2 |
|---|---|---|
| Move / jump / crouch | `A` `D` / `W` / `S` | Arrow keys |
| Light / heavy / special | `F` `G` `H` | `J` `K` `L` |
| Domain Expansion | `R` | `I` |
| Dash | `Left Shift` or `E` | `Right Shift`, `/` or `O` |
| Domain counter | `Q` | `U` |
| Domain amplification | `C` | `M` |

Some fighters have extra moves on other keys, shown on the character select screen. `Esc` pauses.

## Run locally
```bash
npm install    # or: bun install
npm run dev    # http://localhost:3000
```
Sign-in and match history need a Firebase project (`firebase-applet-config.json`, `firestore.rules`).

## Structure
- `src/game/` – engine, renderer, sound and fighter data
- `src/components/` – title screen, character select, battle HUD
- `src/lib/firebase.ts` – auth and match records
