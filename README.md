XMoto.js
========

An HTML5 port of [X-Moto](https://xmoto.org) that plays the original levels,
written in [CoffeeScript](http://coffeescript.org) and drawn with
[PixiJS 8](https://pixijs.com).

▶ [Click here to play](https://js.xmoto.io/original/?level=943)

[![XMoto.js](image.jpg)](https://js.xmoto.io/original/?level=943)

**This branch (`original-physics`)** starts from version 2 (`pixijs-planck`)
and replaces its physics with a port of the original X-Moto: the bike, the
camera, the Lua scripts of the levels, the physics blocks and the replays
behave like in the game. See [Versions](#versions) for the others.

## Versions

| Version | Rendering | Physics | Branch | Release | Play |
|---|---|---|---|---|---|
| 1 | PixiJS 8 | Box2DWeb | [`pixijs-box2dweb`](https://github.com/MichaelHoste/xmoto.js/tree/pixijs-box2dweb) | [v1-pixijs-box2dweb](https://github.com/MichaelHoste/xmoto.js/releases/tag/v1-pixijs-box2dweb) | [js.xmoto.io/box2d](https://js.xmoto.io/box2d/) |
| 2 | PixiJS 8 | Planck.js 1.5 | [`pixijs-planck`](https://github.com/MichaelHoste/xmoto.js/tree/pixijs-planck) | [v2-pixijs-planck](https://github.com/MichaelHoste/xmoto.js/releases/tag/v2-pixijs-planck) | [js.xmoto.io/planck](https://js.xmoto.io/planck/) |
| 3 | Three.js r187 | Planck.js 1.5 | [`threejs-planck`](https://github.com/MichaelHoste/xmoto.js/tree/threejs-planck) | [v3-threejs-planck](https://github.com/MichaelHoste/xmoto.js/releases/tag/v3-threejs-planck) | [js.xmoto.io/threejs](https://js.xmoto.io/threejs/) |
| this branch | PixiJS 8 | X-Moto (ODE, Chipmunk) | [`original-physics`](https://github.com/MichaelHoste/xmoto.js/tree/original-physics) | | [js.xmoto.io/original](https://js.xmoto.io/original/) |

What changed in each version is described in its release. `master` is the
continuation of `threejs-planck`.

## Playing

 * **Computer:** the arrows, Space to change direction, Enter to restart,
   Backspace to go back to the last checkpoint, F for fullscreen.
   The arrows on the sides of the game go to the level before/after, the pill
   at the top right opens the list of levels (with the world records and your
   best times).
 * **Phone and tablet:** the game fills the screen in landscape after a first
   tap. Lean back/forward under the left thumb, brake/throttle under the right
   one, a tap anywhere else changes the direction. It can be installed on the
   home screen ("Add to home screen" in Chrome, Share > "Add to Home Screen" in
   Safari). `?mobile=true` (or `false`) forces it.
 * **Ghosts and replays:** your best run of each level is kept by the browser
   and becomes your ghost, with the world record of xmoto.org. The chips of
   the bar under the game show/hide them, their ▶ watches the run
   (`?level=189&record=watch`). An X-Moto replay (`.rpl`) dropped on the page
   is raced (with Shift: watched), or `?rpl=path/to/replay.rpl&watch=true`.

## Debug mode

Add `debug=true` to the URL (ex. `?level=1&debug=true`) to change the values
of the physics (`Constants.physics`, from `bin/Physics/original.xml` of X-Moto);
the URL keeps them. `debug_physics=true` draws the lines touched by the wheels,
the entities and the bike, like the debug mode of X-Moto.

Other parameters: `fps=true` (frames per second, time of an update and of a
render, the renderer), `resolution=1.5` (pixels drawn per pixel of the page,
0.5 to 3), `antialiasing=false` and `renderer=canvas` (PixiJS on the CPU).

**Examples:**

 * [Tractor](https://js.xmoto.io/original/?level=1010&debug=true&physics.bike_wheel_radius=0.55)
 * [Rodeo](https://js.xmoto.io/original/?level=1010&debug=true&physics.bike_suspensions_spring=5000&physics.bike_suspensions_damp=30000)
 * [Physics](https://js.xmoto.io/original/?level=1010&debug=true&debug_physics=true)
 * [Big Head](https://js.xmoto.io/original/?level=1010&debug=true&debug_physics=true&physics.rider_head_size=0.5)
 * [Moon](https://js.xmoto.io/original/?level=1010&debug=true&physics.world_gravity=3)
 * [Furious](https://js.xmoto.io/original/?level=1010&debug=true&physics.engine_power_max=3000&physics.bike_wheel_roll_velocity_max=120&physics.rider_attitude_torque=20000)
 * [Original](https://js.xmoto.io/original/?level=943&debug=true&automatic_scale=false&manual_scale=false&default_scale.x=90&default_scale.y=-90&width=1024&height=768): the zoom and size of X-Moto, to compare screen to screen

## Development

    brew install nodejs yarn   # on macOS
    yarn install
    ./node_modules/.bin/coffee -j bin/xmoto.js -wc src/*.coffee src/*/*.coffee   # compiles at each change (restart it after adding a file)
    node server.js             # http://localhost:3001

`index.html` is the page of the game: it loads the libraries of `lib/`,
`bin/xmoto.js` and calls `$.xmoto('l1.lvl', options)` (`src/main.coffee`
lists the options).

### How it works

 * **Physics** (`src/physics.coffee`): 100 steps per second, whatever the
   refresh rate of the screen. Each step is X-Moto's `Scene` (the clock, the
   zones and entities touched, the script, the physics blocks, the bike, then
   the events: `src/scripting/game_scene.coffee`).
 * **The bike** (`src/moto/bike_physics.coffee`, `ode.coffee`,
   `collision_system.coffee`): X-Moto's `PlayerLocalBiker` and the part of
   ODE it needs, to the last bit. Only the wheels touch the lines of the
   blocks; the rider is pulled by springs and his head kills him.
 * **Scripts** (`src/lua/`, `src/scripting/`): a Lua 5.1 interpreter and
   X-Moto's `Game.*` API.
 * **Physics blocks** (`src/chipmunk/`): X-Moto's Chipmunk.
 * **Replays** (`src/moto/official_replay.coffee`, `replay_recorder.coffee`):
   X-Moto's `.rpl` files, read and written.
 * **Rendering** (`src/level_elements/`, `src/moto/`, `src/camera.coffee`):
   PixiJS (WebGL, else WebGPU, else its canvas renderer on the CPU:
   `?renderer=canvas`), X-Moto's camera, parallax layers; what the camera
   doesn't see is hidden (`?debug=true&debug_culling=true` shows it).
 * **Sounds**: the engine is synthesized with Web Audio
   (`src/services/engine_sound.coffee`), the other sounds are the samples of
   X-Moto (`data/Textures/Sounds`), in stereo.

### Tests

Most of them compare XMoto.js with the original code (C or C++) or with
X-Moto's replays. Those with a browser need the web server.

    yarn test:physics      # the bike, step by step, with X-Moto compiled in C++ (test/physics)
    yarn test:chipmunk     # the physics blocks, with X-Moto's Chipmunk in C
    yarn test:lua          # the Lua interpreter, with Lua 5.1 (snippets and the 748 level scripts)
    yarn test:levels       # loads every level in a browser (slow), then one in the canvas renderer
    node test/check_levels.js --limit=60      # only the first ones
    node test/check_levels.js --filter=l101   # only the files containing "l101"
    node test/check_levels.js --scripted --steps=3000   # runs every scripted level for 30s
    yarn test:recording    # plays levels, saves the runs as .rpl and reads them back (--xmoto=path/to/X-Moto)
    yarn test:replays      # plays X-Moto's replays (~/.local/share/xmoto/Replays) and compares the events and times
    node test/replays/check_replays.js --dir=records --verbose   # another folder, every difference
    node test/replays/check_precision.js      # the precision of the replays (4cm), with our physics recorded like X-Moto

### World records

The world-record replays of xmoto.org are in `records/` (not in git,
~175 MB):

    node test/replays/download_world_records.js   # from X-Moto's cache of the high-scores list
    node test/replays/download_world_records.js --list=https://xmoto.org/highscores.xml

`deploy.sh` keeps `records/` on the server but doesn't upload it: do it once
(and after each download) with

    rsync -r --progress records/ deploy@xmoto.io:/home/deploy/apps/xmoto_js/original/records/

### Deployment

`deploy.sh` uploads a commit to a server with rsync (over SSH):

    ./deploy.sh deploy@xmoto.io --sub original                  # HEAD on https://js.xmoto.io/original/
    ./deploy.sh deploy@xmoto.io --sub original --branch my-branch   # a branch
    ./deploy.sh deploy@xmoto.io --sub original --commit f1baaf9     # a specific commit
    ./deploy.sh deploy@xmoto.io --sub original --uncommitted    # HEAD + uncommitted changes, to test before committing
    ./deploy.sh deploy@xmoto.io --sub original --dry-run        # only show what would change

 * **Don't forget `--sub original`**: without it, this version replaces the one at the root of https://js.xmoto.io.
 * Only the files of the commit are uploaded (untracked and ignored files never are).
 * Directories of the server that aren't in the commit (other instances, `records/`) are kept.
 * The deployed commit is shown at the bottom of the page. `./deploy.sh --help` lists the options.
