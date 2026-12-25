# NICANOR FORCE - Tactical FPS

A 5v5 tactical shooter for the browser: you and four AI teammates against five AI enemies,
plus a practice range and a PostgreSQL leaderboard. Play in first or third person, on a phone
or a computer. It installs like an app and works offline.

## Setup

You need Node.js 22.12 or newer and PostgreSQL. Run these in the VS Code terminal
(Terminal > New Terminal), inside this folder.

1. Install the packages:

   ```
   npm install
   ```

2. Copy `.env.example` to a new file named `.env`, and replace `YOUR_PASSWORD`
   with your PostgreSQL password. Keep the single quotes.

3. Create the database and its table:

   ```
   npm run db:setup
   ```

   Expected on a new setup: `Created database "nicanor_force"`, two `Applied ...` lines, `Database is ready.`
   If you used the first version, only `002_add_match_mode.sql` is applied and your scores stay.

4. Start the game and the API together:

   ```
   npm run dev
   ```

   Expected: `NICANOR FORCE API: http://localhost:4000` and `Database: connected`.

5. Open http://localhost:5173 in Chrome, Edge or Firefox. Press Ctrl+C in the terminal to stop.

The game runs without PostgreSQL. Only the leaderboard needs steps 2 and 3.

## Play on your phone

Your phone and computer must be on the same Wi-Fi.

1. Stop the game if it is running, then run `npm run dev:phone`.
2. Open the `Network` address it prints, such as `http://192.168.1.20:5173`, on the phone.
3. Turn the phone sideways and tap Play 5v5.

If the page does not open, allow Node.js through your computer's firewall for private networks.

**Installing it as an app** needs the finished build on an https address, because browsers only
allow it there. On any hosting service that runs Node.js: set `HOST=0.0.0.0` and the `PG...`
values, run `npm install`, `npm run build` and `npm run db:setup`, then `npm start`. One server
delivers both the game and the API. On Android tap Install app in the menu. On iPhone tap Share,
then Add to Home Screen. To try it on your computer: `npm run build`, `npm start`, and open
http://localhost:4000.

## Put it online

1. Create a free database at https://neon.com and copy its connection string.
2. Put this folder in a GitHub repository.
3. At https://render.com choose New > Blueprint, pick the repository, and paste the connection
   string as `DATABASE_URL`. The settings are in `render.yaml`.

**Or use Vercel instead of Render** in step 3: import the repository at https://vercel.com/new and add
`DATABASE_URL` under Environment Variables before you deploy. The settings are in `vercel.json`, and
`api/index.js` runs the API there. Vercel's free plan is for personal, non-commercial projects only.

Every `git push` to the main branch then updates the live game.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game and the API |
| `npm run dev:game` / `npm run dev:api` | Runs only one of them |
| `npm run db:setup` | Creates the database and applies new migrations. Safe to repeat |
| `npm test` | Runs the tests, including a full bot match |
| `node tests/simulate.mjs 5` | Plays 5 bot matches without graphics and prints the results. Useful after balance changes |
| `npm run dev:phone` | Like `dev`, and lets phones on your Wi-Fi connect |
| `npm run build`, then `npm start` | Builds the finished game and serves it at port 4000 |
| `npm run bake` | Recalculates the light. Run it after changing a map (takes 2 minutes) |

## Controls

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| W A S D | Move | Shift | Sprint |
| Mouse | Look | C | Crouch or stand |
| Left button | Fire | Space | Jump |
| Right button | Aim down sights | Tab | Scoreboard |
| R | Reload | Esc | Pause |
| 1, 2, Q or wheel | Switch weapon | V | First or third person |

On a touch screen: the left thumb moves, and the right thumb looks around anywhere on the screen.
Push the stick past its edge to sprint. Slide from the fire button to aim while firing. Settings has
auto fire, and an editor for the place, size and opacity of every control.

## Test checklist

- [ ] Bots fight each other behind the main menu.
- [ ] Play 5v5 counts down from 3, then both teams move out.
- [ ] Bantay and Sibat stay near you. Lakan and Amihan attack on their own.
- [ ] Soldiers run, aim, kneel, reload and fall. Their feet do not slide.
- [ ] Right-click looks through the sight. The Marksman shows a scope.
- [ ] R shows the magazine leaving and a new one going in.
- [ ] Red arcs show where damage comes from. Health returns after 5 seconds without a hit.
- [ ] You respawn 4 seconds after being taken down.
- [ ] The match ends at 40 takedowns or 5 minutes, and Save score shows your rank.
- [ ] V, or the eye button, switches between first and third person. Shots land on the crosshair in both.
- [ ] On a phone: move, look and fire at the same time with three fingers.
- [ ] Leaving the app, or turning the phone upright, pauses the match.
- [ ] Loadout changes your weapon, and Enemy skill changes how hard the match is.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Database setup failed: No PGPASSWORD found` | Create `.env` in the project root. In Windows, check it is not named `.env.txt` |
| `PostgreSQL rejected the login` | Correct `PGPASSWORD` in `.env` |
| `PostgreSQL is not running` | Start the PostgreSQL service, or correct `PGPORT` |
| `The baked light ... is out of date` in the console | Run `npm run bake` |
| `Port 5173 is already in use` | Close the other terminal that is running the game |
| `npm` is blocked in PowerShell ("running scripts is disabled") | Use a Command Prompt terminal in VS Code |
| Resume does nothing right after Esc | Chrome blocks mouse capture for about a second. Click again |
| The game stutters | Settings > Graphics quality > Low. Then check that hardware acceleration is on in the browser's settings |
| Console warning: `THREE.Clock ... deprecated` | Harmless. It comes from inside React Three Fiber |

## Folder structure

```
database/
  migrate.js            Creates the database and applies migrations
  migrations/           One numbered .sql file per database change
server/
  index.js  app.js      Starts the API / builds the Express app
  routes/ controllers/ services/ middleware/
shared/
  matchRules.js         Scoring rules used by both the game and the API
src/
  components/  ui/      Interface parts, and one file per screen
  ui/touch/             On-screen controls and their editor
  hooks/                Starts and pauses the match for mouse and touch, installs the app
  stores/               Interface state and saved settings
  services/             Calls to the API
  systems/GameLoop.jsx  Runs the match every frame, moves the camera, triggers sounds
  game/
    session.js          The rules and state of a match. No graphics, so it can run on a server
    bots/               navigation.js finds paths, botBrain.js makes decisions
    soldiers/           soldierRig.js animates the body, Soldiers.jsx draws everyone
    weapons/            Balance, firing rules, 3D models, first-person animation
    maps/               dockyard.js (5v5), trainingRange.js, mesh building, materials, light
    combat/ physics/ player/ effects/ audio/
public/assets/models/   The soldier and first-person arms (.glb)
public/assets/textures  Surface images: colour, bumps (_n) and roughness (_r)
public/assets/light     How much light reaches each part of a map, worked out by npm run bake
public/sw.js            Offline play
tools/                  Programs that make the models, textures and light. Only needed to change them
tests/
```

Easy things to change:

- Weapon balance: `src/game/weapons/weaponConfig.js`
- Bot skill: `DIFFICULTY` at the top of `src/game/bots/botBrain.js`
- 5v5 map: `src/game/maps/dockyard.js`. Edit `westHalf`; the east half is copied from it
- Names and team colours: `src/game/session.js`
- Match length and score limit: `shared/matchRules.js`

All models, textures and sounds are original and made by code in this project.

## Status

| Feature | Status |
| --- | --- |
| 5v5 Team Deathmatch against bots, with AI teammates | Working |
| Dockyard 7 map (three lanes, mirrored for fairness) | Working |
| Bot navigation, vision, hearing, cover, bursts, three skill levels | Working |
| Five weapons with aiming, reload and switching animations | Working |
| Animated 3D soldiers | Working |
| Health, armor, respawn, minimap, scoreboard, loadout | Working |
| Sound effects | Working. No music or voices |
| Practice range, settings, leaderboard for each mode | Working |
| First and third person | Working |
| Touch controls, layout editor, auto fire, landscape prompt | Working. Tested on an emulated phone, not on real ones |
| Installable web app with offline play | Working on https and localhost |
| Player profile, levels, unlocks, accounts | Planned, Phase 8 |
| Online hosting, testing on real phones | Planned, Phase 9 |
| Online multiplayer | Planned, Phase 10. The map and match rules are ready to reuse |

The API recalculates every score and rejects impossible results, but the match itself
runs in the browser, so a determined cheater can still send a believable fake score.
Closing that gap needs the server-run matches planned for Phase 10.
