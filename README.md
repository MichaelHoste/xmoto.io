XMoto.io | X-Moto in browser & mobile
=====================================

[X-Moto](https://xmoto.org), the 2D motocross platform game, in the browser:
its thousands of levels, its original physics, the world records and their
replays. Written in [CoffeeScript](https://coffeescript.org), drawn with
[PixiJS 8](https://pixijs.com).

▶ **[Play on xmoto.io](https://xmoto.io)**, on a computer or a phone (it can be
installed like an app)

[![Green Hill Zone Act 1 (level 943) on a phone](web/images/demo.webp)](https://xmoto.io/?level=943)

The bike, the camera, the Lua scripts of the levels, the physics blocks and the
replays are ports of the original game (C++): they behave like in X-Moto, and
most of them are tested against it.

## Where it comes from

XMoto.io continues [XMoto.js](https://github.com/MichaelHoste/xmoto.js), started
in 2013 (its story is on the [blog](https://xmoto.io/blog/)). The older
versions used general physics engines, and can still be played:

| Version | Rendering | Physics | Play |
|---|---|---|---|
| **XMoto.io** | PixiJS 8 | X-Moto's (ODE, Chipmunk) | [xmoto.io](https://xmoto.io) |
| [XMoto.js](https://github.com/MichaelHoste/xmoto.js) | Three.js r187 | Planck.js 1.5 | [js.xmoto.io](https://js.xmoto.io) |
| [XMoto.js v2](https://github.com/MichaelHoste/xmoto.js/releases/tag/v2-pixijs-planck) | PixiJS 8 | Planck.js 1.5 | [js.xmoto.io/planck](https://js.xmoto.io/planck/) |
| [XMoto.js v1](https://github.com/MichaelHoste/xmoto.js/releases/tag/v1-pixijs-box2dweb) | PixiJS 8 | Box2DWeb | [js.xmoto.io/box2d](https://js.xmoto.io/box2d/) |

## Playing

 * **Computer:** the arrows, Space to change direction, Enter to restart,
   Backspace to go back to the last checkpoint, F for fullscreen.
   The arrows on the sides of the game go to the level before/after, the pill
   at the top right opens the list of levels (with the world records and your
   best times, your favorites and the level packs of X-Moto).
 * **Phone and tablet:** the game fills the screen in landscape after a first
   tap. Lean back/forward under the left thumb, brake/throttle under the right
   one, a tap anywhere else changes the direction. It can be installed on the
   home screen ("Install and create shortcut" in the menu of Chrome, Share >
   "Add to Home Screen" in Safari: the logos at the bottom of the page, on a
   computer, show how). `?mobile=true` (or `false`) forces it.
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

 * [Tractor](https://xmoto.io/?level=1010&debug=true&physics.bike_wheel_radius=0.55)
 * [Rodeo](https://xmoto.io/?level=1010&debug=true&physics.bike_suspensions_spring=5000&physics.bike_suspensions_damp=30000)
 * [Physics](https://xmoto.io/?level=1010&debug=true&debug_physics=true)
 * [Big Head](https://xmoto.io/?level=1010&debug=true&debug_physics=true&physics.rider_head_size=0.5)
 * [Moon](https://xmoto.io/?level=1010&debug=true&physics.world_gravity=3)
 * [Furious](https://xmoto.io/?level=1010&debug=true&physics.engine_power_max=3000&physics.bike_wheel_roll_velocity_max=120&physics.rider_attitude_torque=20000)

## Development

    brew install nodejs yarn   # on macOS
    yarn install
    ./node_modules/.bin/coffee -j bin/xmoto.js -wc src/*.coffee src/*/*.coffee   # compiles at each change (restart it after adding a file)
    node server.js             # http://localhost:3001

`index.html` is the page of the game (its styles, scripts, images and icons are
in `web/`): it loads the libraries of `lib/`, `bin/xmoto.js` and calls
`$.xmoto('l1.lvl', options)` (`src/main.coffee` lists the options).

### How it works

 * **Physics** (`src/physics.coffee`): 100 steps per second, whatever the
   refresh rate of the screen. Each step is X-Moto's `Scene` (the clock, the
   zones and entities touched, the script, the physics blocks, the bike, then
   the events: `src/scripting/game_scene.coffee`).
 * **The bike** (`src/moto/bike_physics.coffee`, `ode.coffee`,
   `collision_system.coffee`): X-Moto's `PlayerLocalBiker` and the part of
   ODE it needs, step by step. Only the wheels touch the lines of the
   blocks; the rider is pulled by springs and his head kills him.
 * **Scripts** (`src/lua/`, `src/scripting/`): a Lua 5.1 interpreter and
   X-Moto's `Game.*` API.
 * **Physics blocks** (`src/chipmunk/`): X-Moto's Chipmunk.
 * **Replays** (`src/moto/official_replay.coffee`, `replay_recorder.coffee`):
   X-Moto's `.rpl` files, read and written.
   A replay of X-Moto holds the positions of the bike (25 per second, to a few
   cm), not the keys of the player: it's shown from these positions, not
   played again by the physics. So the replays can't prove that the physics is
   exact: `yarn test:physics` compares it with the original code, on the same
   keys.
 * **Rendering** (`src/level_elements/`, `src/moto/`, `src/camera.coffee`):
   PixiJS (WebGL, else WebGPU, else its canvas renderer on the CPU:
   `?renderer=canvas`), X-Moto's camera, parallax layers; what the camera
   doesn't see is hidden (`?debug=true&debug_culling=true` shows it).
 * **Sounds**: the engine is synthesized with Web Audio
   (`src/services/engine_sound.coffee`), the other sounds are the samples of
   X-Moto (`data/Textures/Sounds`), in stereo.

### Tests

Most of them compare XMoto.io with the original code (C or C++) or with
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

    rsync -r --progress records/ deploy@xmoto.io:/home/deploy/apps/xmoto_io/records/

### Videos

They are filmed in the game by a script, image by image (they need the web
server and ffmpeg).

The video of this README (`web/images/demo.webp`, needs img2webp too): a run of
level 943 on a phone, played from the keys of `test/demo_video/run.json`.

    node test/demo_video/record.js

The teaser (`xmoto-io-teaser.mp4`, a bit more than 1 minute, not in git), made mostly
from the world records (needs `records/`; the titles use a font of macOS). Its
shots, their texts and their order are in `test/teaser/shots.js`.

    node test/teaser/record.js            # films the shots (or only some: record.js mario replay)
    node test/teaser/compose.js           # the titles, the music, the video
    node test/teaser/compose.js --at=4.5  # only an image, at this second
    node test/teaser/compose.js --sound   # only the sound again, in the same video (--no-engine: without the bike)

How to install the game on a phone (`web/videos/`, shown by `web/install_help.js`):
the start screen of the game, in the menus of Chrome and Safari drawn by
`test/install_videos/phone.html` (to update when these menus change).

    node test/install_videos/record.js             # both (or only one: record.js ios)
    node test/install_videos/record.js ios --at=5  # only an image, at this second

### Deployment

`deploy.sh` uploads a commit to a server with rsync (over SSH):

    ./deploy.sh deploy@xmoto.io                      # HEAD on https://xmoto.io
    ./deploy.sh deploy@xmoto.io --branch my-branch   # a branch
    ./deploy.sh deploy@xmoto.io --commit f1baaf9     # a specific commit
    ./deploy.sh deploy@xmoto.io --uncommitted        # HEAD + uncommitted changes, to test before committing
    ./deploy.sh deploy@xmoto.io --dry-run            # only show what would change

 * Only the files of the commit are uploaded (untracked and ignored files never are).
 * Directories of the server that aren't in the commit (other instances, `records/`) are kept.
 * The deployed commit is shown at the bottom of the page. `./deploy.sh --help` lists the options.

## License and credits

XMoto.io is under the [GNU GPL v2](LICENSE), like
[X-Moto](https://github.com/xmoto/xmoto), whose code it ports. X-Moto is made
by Rasmus Neckelmann, Nicolas Adenis-Lamarre, Emmanuel Gorse and its
contributors. The levels, the textures, the musics and the replays come from
X-Moto and [xmoto.org](https://xmoto.org), and belong to their authors.
