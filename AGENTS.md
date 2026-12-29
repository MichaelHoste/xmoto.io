# AGENTS.md: XMoto.io

HTML5 port of [X-Moto](https://xmoto.org) that plays the original levels
(XML). CoffeeScript, PixiJS 8 for rendering. The README covers usage, tests
and deployment. It continues github.com/MichaelHoste/xmoto.js (its version 2,
branch `pixijs-planck`), with the physics of the original X-Moto (sources:
github.com/xmoto/xmoto) ported instead of a physics engine.

## Workflow

- Never commit, push or deploy on your own. Leave the changes in the working
  tree: the user reviews them and says, for each feature, when to commit, push
  or deploy. Deploy: `./deploy.sh deploy@xmoto.io` (only the committed files;
  https://xmoto.io shows the deployed commit). The older versions stay on
  js.xmoto.io, the blog (xmoto.io/blog, github.com/MichaelHoste/xmoto-blog)
  has its own folder on the server.
- `bin/xmoto.js` is compiled from `src/` (the watcher of the README, restarted
  after adding or removing a file) and committed with it.
- When the cause of a bug is unknown, port the logic of X-Moto instead of
  improvising a fix. The comments name the X-Moto functions ported.
- Top-level names are shared by all the files (one scope): never assign a local
  variable with the name of a top-level one of another file (ex. `F`, the
  `Math.fround` alias). `src/chipmunk/` uses `F32`.

## Physics of the bike

- `src/moto/bike_physics.coffee` is a port of `PlayerLocalBiker`
  (src/xmscene/BikePlayer.cpp), with the values of `bin/Physics/original.xml`
  (`Constants.physics`). `src/moto/ode.coffee` is the part of ODE (the
  version vendored by X-Moto) that it needs, and
  `src/moto/collision_system.coffee` is X-Moto's `CollisionSystem`.
- They reproduce the original to the last bit (32-bit floats with
  `Math.fround` where X-Moto uses `float`, ODE's row order and random
  shuffle). `yarn test:physics` compares them, step by step, with the
  original code compiled in C++ (`test/physics/reference_simulator`). Run it
  after any change in these 3 files. That's the only proof: the replays of the
  players don't have their keys, a real run can't be played again to compare.
- A physics step allocates as little as possible (100 per second: the garbage
  made Firefox pause on a phone): the rows and contacts of ODE are reused
  (`OdeWorld#row`, `BikePhysics#add_contact`), the collision checks have no
  closure and write their results in buffers (`normalize_into`,
  `intersect_line_circle_into`, `collide_circle` returns a reused list).
  Changes like these must keep the results bit for bit.
- Only the wheels touch the level (lines, solid on their left side: blocks are
  clockwise). The rider doesn't push the bike: he is pulled by springs and
  his head kills him. The world runs at 60% of the real time.
- 100 steps per second, any refresh rate: what moves is drawn between its last
  2 steps (`Physics#remember` before each step, `between*` with `@alpha`): the
  bikes, the camera (look ahead, zoom, rotation), the blocks and entities moved
  by a script or the physics, the particles. Something new that moves at each
  step needs it too, or it shakes against the rest. More than 1m in a step is a
  jump (`Physics.jump`): not drawn in between. `Camera#previous = null`: a cut.
- No other physics engine: `?debug=true&debug_physics=true`
  (`PhysicsDrawingService`) draws the lines of the `CollisionSystem`, the
  entities touched by the bike and the bikes. `AABB` (src/utils/aabb.coffee)
  is the box of the camera and of what is drawn.

## Levels: scripts and features

- `src/scripting/game_scene.coffee` is the port of the rules of X-Moto's
  `Scene` (Scene.cpp): each step of 1/100s runs the game clock (with the
  penalties), the zones and entities touched by the player, the script timers,
  `Tick()`, the blocks/entities moved by the script, then the physics, then the
  events of the step (deaths before wins: `execute_events`).
- The `Game.*` actions are typed events (`{ type: 'SetBlockPos', id, x, y }`,
  the names and values of X-Moto's `MGE_*` events), done by
  `GameScene#apply_event` and logged in `scene.recorded`, like X-Moto records
  them in its replays. Event fields never use `time` (the time of the event):
  `PenaltyTime` has `penalty`.
- `src/lua/` is a Lua 5.1 interpreter (X-Moto opens base, math and table only),
  `yarn test:lua` compares it with the real Lua 5.1 (snippets and the 748
  level scripts). `src/scripting/lua_game_api.coffee` is X-Moto's `LuaLibGame`.
  `node test/check_levels.js --scripted --steps=3000` lists the script errors
  of every scripted level (`test/script_errors.txt`).
- The main chunk of the script runs at the load, its actions are done at once
  and not recorded (X-Moto's replay doesn't exist yet). Watched, the script is
  loaded (no OnLoad, Tick, hooks or keys): its main chunk acts in the first
  step. Ghosts don't run the script: they follow the positions of their replay.
- `src/chipmunk/` is X-Moto's Chipmunk (physics blocks,
  `src/level_elements/physics_blocks.coffee`), `yarn test:chipmunk` compares
  it with the C version. `src/level_elements/particle_sources.coffee`: smoke,
  fire, sparkles, stars and debris.
- The bike calls X-Moto's script hooks (`Moto#script_hooks`, for the bike that
  plays the level): `OnWheel1Touchs`/`OnWheel2Touchs` (+`By`),
  `OnSomersault`/`OnSomersaultBy` (`SomersaultCounter`).
- The bike touches the entities of the cells around it (`EntityGrid`, X-Moto's
  grid of ~3x3m cells, in its order); entities of size 0 too. `Moto#touching`
  is X-Moto's `m_EntitiesTouching`: an entity stays touched until the bike is
  around it again (a flower touched before a teleportation: the last
  strawberry wins).
- `data/` is X-Moto's `bin/` (same names, `Textures/Sounds` too). The theme
  `data/Themes/modern.xml` is xmoto.org's current Modern theme (X-Moto
  downloads it, and its files from xmoto.org/sprites, before new levels:
  `WebThemes::updateTheme`), not the one of the repository of X-Moto. The
  bike and the rider: the `BikerPart` sprites of the theme
  (`Constants.textures`, `Theme#biker_file`).
- The sprites of the level and the strawberry of the time panel have X-Moto's
  alpha test (`glAlphaFunc(GL_GEQUAL, 0.5f)`, except `blendmode="add"`): a
  pixel under 50% of opacity isn't drawn. `Assets#sprite_texture`: a copy of
  the image without these pixels, made once at the load (the files stay
  X-Moto's; the particles use the originals). It hides the faint square of
  `checkball_235_01` to `04` and some sprites (Nenufart).
- The sky is opaque, like X-Moto draws it (`BLEND_MODE_NONE`): an opaque
  copy of a semi-transparent sky image (`Assets#sky_texture`), with the
  colors of the file under the transparent pixels (`PngDecoder`: the browser
  loses them; the white paper of Notebook). Else it would pile up on the
  previous frames (the canvas isn't cleared). X-Moto stretches the sky on the
  screen (`_RenderSky`: a tall window stretches it); ours, at any size, is
  X-Moto's sky on a 4:3 screen (800x600 at our scale) centered on the camera
  (`Camera#xmoto_screen`, `Sky#draw_layer`). Checked with X-Moto 0.6.3.
- Without WebGL nor WebGPU, PixiJS draws on the CPU (`?renderer=canvas`):
  `src/utils/canvas_renderer.coffee` gives its canvas renderer a pipe for the
  meshes (blocks, edges, limits, bike), the tints and blend modes of WebGL.
  `yarn test:levels` ends with one level in it.
- A checkpoint is drawn with `Checkpoint_0`, then `Checkpoint_1` (animated)
  once it's the checkpoint of the player (`Renderer::_GetSpriteDetails`); no
  theme replacement for them.

## Replays (X-Moto's .rpl, the only format)

- They hold the positions of the bike, not the keys: a change of the physics
  never breaks them. `src/moto/official_replay.coffee` reads them (formats 0,
  1 and 3: the states 25 times per second, 8-bit positions around the frame,
  the events with their time, the finish time). `src/moto/official_ghost.coffee`
  plays them like X-Moto's `FileGhost`, but smoother on purpose: every state is
  used (X-Moto: 1 out of 2), on a Hermite curve with their times (X-Moto's cubic
  makes the bike slow down and speed up 12 times per second), and the wheels
  turn between the states. A ghost isn't drawn between 2 steps more than 5m
  apart.
- Watched, the level isn't played (`GameScene#play_events`): the events of the
  replay are applied, and the bike jumps at the teleportations of the script
  (`SetPlayerPosition`) in the step of the event, with the camera (X-Moto's
  ghost jumps later: its camera looks at nothing for a few frames). No keys in
  a replay: the engine sound comes from X-Moto's RPM
  (`ReplayBikePhysics#update_velocities`).
- The runs of the player are recorded (`src/moto/replay_recorder.coffee`,
  `Replay::storeState`, `saveReplay_1`/`_3`): format 3 in the levels with
  physics blocks, else 1; X-Moto reads them (`X-Moto --replayInfos file`).
  The best run of each level is kept by the browser (`LocalRecords`: IndexedDB
  `xmoto`), not a run back from a checkpoint; it becomes the ghost "Your best".
- World records: `records/` (not in git, kept by deploy.sh, uploaded apart
  with rsync): the replays of xmoto.org and `records/records.json` (level file
  => player, time, replay), from `node test/replays/download_world_records.js`.
  `data/Levels/levels.json` and `levels_list.json` come from
  `node test/replays/build_levels_index.js` (run it after adding levels), with
  `packs.json`: X-Moto's level packs (`LevelsManager::makePacks`), the standard
  ones from the list of levels of xmoto.org (X-Moto's cache, or `--list=`: the
  level files don't have them all), "Scripted levels" and "Physics levels" from
  the files. `ordered`: the 7 packs whose levels have a position (`packnum`).
  In `levels_list.json`, `[number, name, 1]`: marked as crappy on xmoto.org.
- `yarn test:replays` plays the level normally while the bike follows a replay
  (`options.check_replay`, `ReplayBikePhysics` with `check: true`) and compares
  the events and the finish time. The replays are only that precise: 99.9% of
  the rebuilt positions closer than 4cm (`test/replays/check_precision.js`), so
  a strawberry, a wrecker, a flower or the edge of a zone missed or touched by
  less than that, or ±0.04s, is not a bug. Not in the replays: the keys
  (`Game.SetKeyHook`), the contacts of the wheels, the random numbers, the
  rider facing the other way (simulated: `simulate_other_rider`, 99% closer
  than 15cm), the positions during a direction change or just before a
  teleportation. The states are interpolated on the times of the steps,
  without the penalties (X-Moto's clock jumps).

## Interface

- The level played: a pill in `#xmoto` (`#levels-block`, index.html), the
  same element on a computer (top right, hidden with the bar) and a phone
  (TouchControls, `options.levels_block`, kept from a level to the next). It
  opens the list of levels (`web/level_picker.js`, in the container: shown in
  fullscreen; it keeps the keys while open). Favorites: `LevelFavorites`
  (localStorage `xmoto-favorites`, level 943 at first). Without
  `?level=`, the page opens the last level played (localStorage
  `xmoto-last-level`), else 943 (Green Hill Zone Act 1). The
  arrows on the sides go to the level before/after in the order of the list
  (only those it shows: the pack, the favorites: `LevelPicker#neighbour`).
  The pill of its filter names what it shows: "All levels", or the level pack
  chosen in its menu, in its order if it has one. The crappy levels are hidden, like
  X-Moto does, except in the favorites; the switch of the menu shows them
  (localStorage `xmoto-crappy-levels`). In the list, their name is
  darker, with a grey tag on hover or selected (always on a phone).
- The bar under the game (`src/replay_player.coffee`, hidden after 3s without
  moving the mouse on the container). Played: restart, sound, fullscreen, and
  "Race" with the chips "Your best" and "WR" (`Ghosts#toggle`; localStorage
  `xmoto-ghosts`; the record is only downloaded when its switch is
  on), their ▶ watches the run (`options.watch_replay`). Watched: a player
  like a video (timeline, speed, Space and ←/→), a square in the pill
  "Replay" that plays the level, on a phone a × at the top right too;
  there, the first tap only shows the hidden buttons, like YouTube
  (`options.exit_replay`). Moving in time plays the steps without drawing nor
  sound (`Level#silent`), from the start when going back. The sound button
  mutes everything (`Sounds.muted`, localStorage `xmoto-muted`).
- The sounds of the interface: `InterfaceSounds.play('arrow')`
  (`src/services/interface_sounds.coffee`, all of them in `SOUNDS`), short and
  dry: X-Moto's clicks (`Button1`, `Button3`) and a few notes
  made with Web Audio. They play in the AudioContext of the game and follow its
  sound button (`Sounds.muted`). Used by the arrows (and "Next level", and
  their "bonk" after the last level), the list of levels (opened, closed
  without a choice, sorted, only the favorites), the hearts and the switches
  of the ghosts.
- After a death of the player, how to go on stays in the middle until the game
  goes on (`GameMessages`, type `dead`): the checkpoint if there is one, or
  the level again (a phone: only what a tap does). The other messages fade out.
- At the flower the level doesn't start again by itself (X-Moto's
  `StateFinished`): `FinishPanel` (time, records, Try again, Next level).
  Each strawberry shows the difference with the ghosts
  (`GameScene#show_ghost_time_diff`, X-Moto's `DisplayDiffFromGhost`). The
  times are written "0:12:34", the differences "+5:00" (`TimePanel.format`; X-Moto
  0.6.3: "00:12:34", "+5.00"); the time panel uses a
  `PIXI.BitmapText` (a `PIXI.Text` changed at each frame was drawn again and
  sent to the graphics chip).
- A computer has no start screen: the level is played at once, in 3 modes like
  a video of YouTube (`web/fullscreen.js`). Wide (the default, class `wide`
  on `<html>`): the game fills the window, laid out like on a phone, with the
  logo and the links of the page over it, and the keys at the bottom, until the
  first ride or another level (`Level.end_welcome`).
  Windowed: the game in the page, with the links and the arrows; the logo starts
  over the game too (class `welcome`), the keys under it, they fade out at the
  same time (`welcomed`), then the logo fades in above it (`welcome` removed);
  `t` (left to a level script that uses the key) or the button
  of the bar switches (`XMotoFullscreen.toggle_wide`, localStorage
  `xmoto-windowed`; `?debug=true`, `?width=`, `?height=`: windowed).
  Fullscreen: `f`, the button, a double click. The game fits the window in
  the 3 of them, and on a phone (`Level#fills_window`).
- `web/fullscreen.js` (computers and phones): the start screen of a phone and
  the fullscreen. In fullscreen on a computer, Escape is left to the page
  (`keyboardLock` in Firefox and Safari, the Keyboard Lock API in Chrome): it
  closes the list of levels if it's open, else leaves a watched replay
  (`ReplayPlayer`), else the fullscreen (`escape_key`).
- `GameSettings` (src/game_settings.coffee): antialiasing, `?fps=true` (the
  meter) and the resolution. The URL wins, else on a phone the menu of the gear
  (localStorage `xmoto-settings`), else the defaults: antialiasing
  on a computer only (a phone: speed first), no meter, the resolution of the
  screen (`devicePixelRatio` between 1 and 2). Changing the antialiasing or the
  resolution starts the level again (`$.xmoto.reload`).
- The page (windowed, not on a phone): the logo `web/images/logo.svg` with X-Moto's
  strawberry turning in its dot (`web/images/strawberry.png`); at the
  top of the page, at the right edge of the game, the links "Changelog" and
  "GitHub" (`.page-links`), like the ones of the changelog ("Blog (old)",
  "Play", "GitHub"). At the bottom, the logos of Android and iOS (`.app-links`):
  how to install the game on a phone (`web/install_help.js`), a dialog with a
  video of a phone next to its steps, the one shown is lit. The videos are
  filmed by `test/install_videos/record.js` in a phone drawn by `phone.html`
  (only what is tapped is written, the rest is grey); the times of the steps
  follow its `TAPS`.

## Visits

`web/stats.js` counts the visits and the runs with GoatCounter (stats.xmoto.io), only on
the host xmoto.io. Nothing in `src/` for it: it looks at `xmoto_level` (`options.playable`,
`moto.started`, `recorder`, `recorder.finished`, `file`, `infos.name`): follow it when one of
them changes. The server: `stats/` (not in git).

## Changelog

The page xmoto.io/changelog (linked from the page of the game) is another repository,
github.com/MichaelHoste/xmoto-changelog, in the folder `changelog/` (ignored by this
one, uploaded apart with rsync): its README tells how to write a change, build the
page and film the old versions of the game. A new change of the game that a player
can see gets its `.md` file there, once it's committed here.

## Phones and tablets

`web/mobile.js`, `options.mobile`, `src/touch_controls.coffee`. A touch screen
without a mouse (`?mobile=true|false` forces it) gets the class `mobile` on
`<html>`: the game fills the screen, turned a quarter when the page stays
upright (`mobile-turned`; the touch zones follow with `elementFromPoint`).

- "Tap to play" first: the browsers only go fullscreen and lock the landscape
  after a tap. A phone held upright shows the game upright until Android has
  turned the screen: it turns only once. Behind the start screen, the level
  is a preview (`Level#preview`): closer, only the bike, at the center.
- The sound starts at the end of a tap (`EngineSound.unlock`: a
  touchstart/pointerdown isn't a gesture for the browser), in the
  AudioContext of pixi-sound. Its buffer is bigger on a phone, or the sound
  crackles (mobile.js: `latencyHint: 0.08` for Chrome, `sampleRate: 44100` for
  Firefox).
- Controls like the mobile games of the kind (Trials, Hill Climb Racing):
  invisible zones around icons at the bottom (left thumb: lean back outside,
  forward inside; right thumb: brake inside, throttle outside), a tap anywhere
  else changes the direction; at the top right the pill of the level,
  fullscreen, settings and restart. A press only changes opacity and
  transform, the glow is a layer painted once (repainting the buttons made the
  game drop frames). Restart is lit by a class (`tc-pressed`), not `:active`,
  which some phone browsers keep after the tap.
- The buttons over the game are clicked when the finger leaves the screen
  (`touchend`, mobile.js): the browser sends no click while another finger is
  on the screen (the throttle), nor after a long press (Firefox).
- Stopped (before the first key, dead, at the flower, paused by the settings
  or the list of levels) the controls and the buttons are clear. After 0.6s of
  play they fade out in 1.2s (class `tc-faint` on the container,
  `TouchControls#update`, `Moto#riding`), the control pressed stays bright.
  Back in 0.3s after 5s without a press (a control, a key, the tap that
  turns the bike), a button pressed, a restart or a checkpoint
  (`TouchControls#show`). Plain `opacity` transitions on each element.
- The phone vibrates for a strawberry and a crash, in time with their sound
  (`TouchControls#vibrate`, Chrome on Android only).
- The renderer of the previous level is destroyed at each new level (its WebGL
  context). Installable on the home screen (`web/manifest.json`, the `apple-*`
  tags, no service worker needed), opened with `?app=true`: class
  `mobile-app` when fullscreen; "standalone" asks the fullscreen at the first
  tap. The game is drawn under the cutout of the camera (`viewport-fit=cover`).
