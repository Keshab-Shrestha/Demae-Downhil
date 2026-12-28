# Demae Downhill (出前ダウンヒル), working title

Status, 2026-12-28: version 0.2, the open town, is built. The feel test (v0.1) was approved by the owner before it.

- The approved feel test stays playable in `archive/feel-test-v0.1.html`. Do not change or delete it.
- Play: open `dist/index.html`, or run `npm run dev`
- Check: `npm test`, `npm run typecheck`, `npm run build`
- Rules (no browser needed): `src/core/`. Picture: `src/view/`. Sound: `src/audio.ts`. Loop, camera and menus: `src/main.ts`
- Open the page with `?debug` to get `window.demae` for automated checks

## Owner feedback on v0.1
"Game overall is very good." Asked for: better graphics, orders that keep coming, a much bigger map, a small GTA-style minimap, many obstacles, and many things to do.

## Concept
You deliver food by bicycle in a Japanese hill town above the sea, with a swaying tower of trays on your shoulder. Orders never stop. You ride where you like, choose jobs, take shortcuts and explore.

## Reference and its limits
- Reel: https://www.instagram.com/reel/DhZ-LFqBUfv/ and game: https://github.com/somnath-07/sora-drift
- **Its licence is "All rights reserved". It forbids copying, reuse and works based on it.** Use it only as a quality bar for the look. Do not open, copy, port or adapt its source, shaders, models, textures, sounds, text, characters or maps.
- Allowed: our own code and art, npm packages with permissive licences, and CC0 assets downloaded from their original publishers. Record every outside asset in `CREDITS.md` with source link and licence.

## Version 0.2: what to build

### 1. Open town (much bigger map)
- Free riding on a connected road network in both directions, not one-way branches. The v0.1 map is about 1.1 km long.
- At least 1.5 km by 1.5 km, at least 8 km of rideable road, with loops and no forced dead ends.
- Five districts, recognisable at a glance: hilltop shrine and old shops, stepped residential lanes, shopping arcade, harbour and fish market, tea fields with a mountain view.
- Steep downhill runs stay the heart of the game. The bicycle has electric assist, so climbing is comfortable. A cable car links harbour and hilltop.
- Buildings, walls and water stop the bike. The player can never get stuck or fall out of the world; `R` returns to the nearest road without losing the shift.

### 2. Endless orders
- Orders are generated for as long as the player rides. Delivering the last one never ends the game.
- Up to three open offers at a time, each with customer, dish, trays, distance, patience and pay. Carry up to three.
- At least three pickup shops and 24 customer doors spread over all districts.
- Generated orders are always reachable, with patience based on route length. Difficulty and pay rise slowly with the player's rating.
- Offers never stop the riding: accept or skip with one key.
- A missed order lowers the rating and breaks the streak. It does not end the game. The player ends the shift from the pause menu and sees a summary.
- Money, rating, upgrades and finds are saved in the browser, and the game still works if storage is blocked.

### 3. GTA-style minimap
- Round, in the bottom-left corner. Rotates so the riding direction is up; the player arrow stays put, a little below the centre like GTA, so more of the road ahead shows.
- Shows roads, water, a north mark, and icons for shops, customers and activities. Customers, and the nearest place of each other kind, sit on the edge when outside the circle.
- A coloured GPS line follows the shortest road route to the current target and updates after a wrong turn.
- Zooms out at speed. `M` opens the full town map, where a click or keys set a waypoint.

### 4. Obstacles
- Moving: cars and kei trucks that keep to the left lane and give way or brake, a bus, pedestrians, cats, other cyclists.
- A railway crossing with bells, lowering barriers and a passing train.
- Placed: road works, cones, barriers, parked vans, market stalls, crates, puddles that cut grip, speed bumps, stone steps, low branches and laundry poles.
- Every obstacle has a fair warning, a way around, and a clear effect on the bike and tower.

### 5. Things to do
- Ramps and stunt jumps with scores
- 20 or more hidden lucky cats (maneki-neko)
- Time trials between torii gates
- A rival courier to race for a delivery
- Special orders: fragile, giant tower, rush, festival
- Bicycle shop: brakes, tyres, assist motor, steadier trays, and paint colours
- Day to dusk to night, with occasional rain

### 6. Graphics
Anime film look, using our own art:
- Bright painted sky with tall summer clouds, sea and mountain horizon
- Cel shading with coloured shadows, clean silhouettes, warm light and haze with distance
- Real Japanese townscape: tiled roofs, wooden and plaster houses, shop curtains and signs, utility poles and wires, vending machines, guard rails, stone walls, pines, hydrangeas, shrines and torii
- A proper rider with a face, hair, happi coat, moving legs and hands, a detailed delivery bicycle and lacquered trays with soba on them
- Wet-road reflections, wind in trees and cloth, dust, petals, speed blur at the edges, soft glow
- No grey placeholder blocks left anywhere the player can reach

### 7. Sound
Bell, tyres, wind, cicadas, crossing bell, traffic, tray clatter, coins and light music, with a mute control. Made in the browser or CC0.

## Must not change
The owner approved how v0.1 rides: steering, drift, hop, braking, walking back, speed and tray balance. Keep the constants and `src/core/tower.ts` behaviour. Moving to free riding must keep the same turning, drift and tower response on a straight and in a bend, proven by tests against the v0.1 numbers.

## Controls
Arrow keys or WASD steer, pedal and brake; Space drift; J hop; E accept an offer, or use the place you stopped at; Q skip offer; Tab next job; M map; P or Esc pause; R back to road; X give up a challenge; B bell; N sound.

## Technology
Three.js, TypeScript and Vite. Game rules stay separate from rendering so they can be tested without a browser. The build must open by double-clicking `dist/index.html`, with no server and no internet.

## Done when
- A bot rides 10 minutes of generated orders with no errors, no unreachable order and no stuck state
- Tests cover route finding, order generation, minimap maths, traffic, collisions, saving, and unchanged riding feel
- 60 fps at 1440 by 810 on this Mac in the busiest district, with a lower quality setting for slower computers
- Memory stays level over that ride
- Screenshots of all five districts, by day, dusk, night and rain, show no placeholders, gaps, floating or overlapping objects
- An independent reviewer who wrote none of it has played it in a real browser and checked every section above

## Later
Touch controls, more towns, ghost replays, live multiplayer.

## Decisions
- 2026-12-28: customer orders and real deliveries replace the point-to-point race.
- 2026-12-28: owner approved the feel test and asked for version 0.2 as above.
- 2026-12-28: the reference game is inspiration only, because of its licence.
- 2026-12-28: v0.2 was reviewed by an independent agent, which confirmed 13 faults. All were fixed; `test/review.test.ts` guards the rule faults, and the menu, sound and window-size ones were checked in a browser. The fixes themselves have not had a second independent review.
- 2026-12-28: parked hazards stay off corners and narrow forks, and traffic steers round them.
