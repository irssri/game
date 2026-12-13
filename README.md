# PROJECT OVERDRIVE

Nova City, 2089. The artificial intelligence NOVA has cut power to the lower city. Fly through the skyline, recover the missing citizens’ memories and bring down the three guardians protecting its core.

## Start playing

The game runs in a modern WebGL 2 browser with sound enabled after a gesture. The entire release, including fonts, lives in `docs/`. All geometry, city textures, animation, effects, music and sounds are generated in the browser. No CDN, API key, account system or install is needed to play.

**First flight** — Select Start Game. Press F and hold W, or tap Fly and push the left stick forward. Face the gold gates for steering assistance. At the end of the route use Q or Impact above the patrol for a ground slam. Stay inside the cyan uplink zone to reconnect the district.

| Action | Desktop | Touch |
|---|---|---|
| Move and steer | WASD and mouse, or arrows to look | Stick and swipe |
| Jump or rise | Space | ↑ |
| Toggle flight | F | Fly |
| Descend | C | ↓ |
| Sprint or boost | Hold Shift | Hold Boost |
| Fire energy blasts | Hold left click or J | Hold Blast |
| Shockwave or aerial slam | Q | Impact |
| Telekinesis | E to lift and again to throw | Tap Lift twice |
| Chain lightning | R or right click | Arc |
| Time warp | T | Warp |
| Pause | P or Esc | Pause button |

- Aim near an enemy for assisted targeting. If mouse lock is unavailable, drag to look or use the arrow keys. Stay above 160 m and hold boost for supersonic flight.
- The campaign has 12 chapters and 50 objectives. Unlock Lift in chapter 2, Arc in chapter 3 and Warp in chapter 5. Throw cars, cargo and smaller machines. Destroy pylons to disable guards. Break a guardian's shield by killing its tether drones.
- Gold marks the mission. Red marks enemies. Purple marks eight optional patrols and cyan marks twelve rooftop shards. On later flight routes, beat 2.4 seconds per gate interval for bonus XP.
- Gain levels to raise health and damage. Dodge fire for five seconds to regenerate health. Each objective saves a checkpoint in the browser's local storage. Shards and optional patrols also save progress. Settings includes a reset option. Progress is specific to the browser and site.
- Auto and High graphics add a cinematic pass: HDR bloom, sun shafts through the skyline, filmic grading, lens falloff and grain, with reflective armour and drifting dust. In Settings, switch to Low graphics for slower devices; it draws without the cinematic pass. You can also adjust camera shake, gate assist and look speed. Landscape is recommended on phones.

## Deploy on GitHub Pages

The production game is already built. In [Settings → Pages](https://github.com/irssri/game/settings/pages) select **Deploy from a branch**, choose **main** and **/docs**, then Save. Wait for GitHub's Pages build and deployment to finish. Use the URL shown there, normally [irssri.github.io/game/](https://irssri.github.io/game/).

Availability for a private repository depends on the GitHub plan and account policy. A Pages site may be public even with private source. An alternative is to serve the contents of `docs/` over HTTPS on a static host. Preserve the relative asset paths.

## Cloud development

Use Node 22.12+ or Node 24 and npm in a cloud workspace. Run `npm ci`, then `npm run dev`. Use `npm test` for the campaign simulation. Run `npm run build` to regenerate `docs/` and commit it alongside source changes. `npm run preview` serves the production build.

`npm run test:browser` uses Playwright Core with an existing cloud Chromium executable (`CHROME_BIN`, default `/usr/bin/chromium`). It serves the built game under a nested path and verifies desktop and touch launch, flight, pause and checkpoint behavior. Browser automation exercises emulated touch input. Physical hardware performance varies.

- `src/game.js`, `src/input.js`, `src/hud.js` handle movement, powers, collisions, saves and UI.
- `src/story.js` and `src/enemies.js` manage missions, encounters and opponents.
- `src/hero.js`, `src/city.js`, `src/sky.js`, `src/effects.js` and `src/wind.js` generate the scene. `src/post.js` renders the cinematic pass, and the sky supplies a reflection map for the metal surfaces. Shadows combine baked street shading and contact projections. The shaders approximate reflections. Impacts damage vehicles, cargo, pylons and surface finishes. Tower structures remain standing.
- `src/audio.js` synthesizes the adaptive score and effects using Web Audio.

Three.js and the bundled Barlow Condensed, Rajdhani and Space Grotesk fonts are credited in [third-party notices](public/THIRD_PARTY_NOTICES.txt).
