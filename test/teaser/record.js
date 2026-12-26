// Records the shots of the teaser (shots.js) as images, 60 per second, with
// the sounds played by the game (sounds.json: the frame and the name).
//
//   node test/teaser/record.js [--frames=dir] [--sounds] [shot...]
//
// --sounds: the images stay, only the sounds again (sounds.json, engine.f32:
// the engine of the bike, mono, 44.1 kHz)
//
// Requires the dev server running (node server.js → http://localhost:3001)
// and the world records (records/). 4 shots at a time.
const { chromium } = require('playwright');
const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { manual_clock, start_run } = require('../demo_video/page');

const BASE   = process.env.XMOTO_URL || 'http://localhost:3001';
const args   = process.argv.slice(2);
const FRAMES = (args.find((arg) => arg.startsWith('--frames=')) || `--frames=${path.join(os.tmpdir(), 'xmoto-teaser')}`).slice(9);
const IMAGES = !args.includes('--sounds');
const names  = args.filter((arg) => !arg.startsWith('--'));
const SHOTS  = require(process.env.SHOTS || './shots').filter((shot) => !shot.drawn && (!names.length || names.includes(shot.id)));
const RUN    = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo_video', 'run.json')));

const FPS     = 60;
const MS      = 1000 / FPS;
const WARM_UP = 1; // second played before the shot: the particles, the messages

const ease  = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const mix   = (a, b, t) => a + (b - a) * ease(t);
// The value at a time, between keys [time, value]
const along = (keys, time) => {
  for (let i = 1; i < keys.length; i++) {
    if (time < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], (time - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  }
  return keys[keys.length - 1][1];
};

// The keys of a shot as a run of ../demo_video/run.json, a key every 0.05s
const run_of = (shot) => {
  const keys = [];
  for (let time = 0; time < (shot.from || 0) + shot.length; time += 0.05) {
    keys.push(shot.keys.filter(([from]) => from <= time + 1e-6).pop().slice(1));
  }
  return { steps_per_key: 5, keys, turns: shot.turns.map((second) => Math.round(second * 100)) };
};

// The sounds played by the game: { frame, name, volume }
const log_sounds = () => {
  window.__sounds = [];
  const play = PIXI.sound.play.bind(PIXI.sound);
  PIXI.sound.play = (name, options) => {
    if (window.__recording !== undefined) window.__sounds.push({ frame: window.__recording, name, volume: (options && options.volume) ?? 1 });
    try { return play(name, options); } catch (error) { return null; }
  };
};

// The engine: its speed and its throttle at each frame (log_engine), then its
// sound, made by the game (EngineSound) faster than the real time
const log_engine = () => {
  window.__engine = [];
  Object.getPrototypeOf(xmoto_level.sounds.engine).update = function(rpm, throttle) {
    if (window.__recording === undefined) return;
    const { dead, finished } = this.level.camera.active_object();
    window.__engine[window.__recording] = { rpm, throttle, silent: !!(dead || finished || this.level.paused || this.level.preview()), snap: !!this.snap };
    this.snap = false;
  };
};
const engine_sound = async ({ frames, seconds }) => {
  const RATE    = 44100;
  const context = new OfflineAudioContext(1, seconds * RATE, RATE);
  const state   = { silent: false };
  const engine  = new xmoto_level.sounds.engine.constructor({ options: {}, camera: { active_object: () => ({}) }, get paused() { return state.silent; } });
  let seed = 1; // (the same sound each time)
  const random = Math.random;
  Math.random  = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  engine.ctx     = context;
  engine.running = true;
  engine.build_graph();
  Math.random = random;
  const update = window.__engine_update;
  frames.forEach((frame, i) => {
    if (!frame) return;
    const set = () => {
      state.silent = frame.silent;
      engine.snap  = i == 0 || frame.snap;
      update.call(engine, frame.rpm, frame.throttle);
    };
    if (i == 0) set();
    else context.suspend(i / 60).then(() => { set(); context.resume(); });
  });
  const samples = new Uint8Array((await context.startRendering()).getChannelData(0).buffer);
  let text = '';
  for (let i = 0; i < samples.length; i += 32768) text += String.fromCharCode(...samples.subarray(i, i + 32768));
  return btoa(text);
};

class Recorder {
  constructor(page, shot) {
    this.page  = page;
    this.shot  = shot;
    this.dir   = path.join(FRAMES, shot.id);
    this.total = shot.length * FPS;
    this.saved = 0;
    if (IMAGES) fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
  }

  async open(query, { messages = false } = {}) {
    await this.page.goto(`${BASE}/?${query}`);
    await this.loaded();
    await this.page.evaluate(log_sounds);
    await this.page.evaluate(() => { window.__engine_update = Object.getPrototypeOf(xmoto_level.sounds.engine).update; });
    await this.page.evaluate(log_engine);
    if (!messages) await this.page.evaluate(() => {
      // (without the texts of the scripts: too much to read)
      Object.getPrototypeOf(xmoto_level.scene.messages).add = () => {};
      xmoto_level.scene.messages.clear();
    });
    await this.page.addStyleTag({ content: '#level-name, #hint, #site-logo { display: none !important }' });
  }

  async loaded(level) {
    await this.page.waitForFunction((file) => {
      const level = window.xmoto_level;
      return level && level.scene && level.moto && level.replay_player && level.replay_player.element && (!file || level.options.level_name == file || level !== window.__old_level);
    }, level, { timeout: 30000, polling: 50 });
    await this.page.waitForTimeout(500);
  }

  async start_clock() {
    await this.page.evaluate(({ zoom, hide_record }) => {
      if (zoom) xmoto_level.camera.manual_factor = zoom;
      if (hide_record) { const { text, shadow } = xmoto_level.time_panel.world_record; text.visible = shadow.visible = false; } window.__time = window.__time ?? 1000; window.__frame(0); window.__frame(1);
    }, this.shot);
  }

  // The second of the replay where the shot starts, after the warm up
  async seek(seconds) {
    await this.start_clock();
    await this.page.evaluate((time) => { window.xmoto_level.replay_player.seek(time); window.__frame(1); }, Math.round((seconds - WARM_UP) * 100));
    for (let i = 0; i < WARM_UP * FPS; i++) await this.page.evaluate((ms) => { window.__frame(ms); window.__animate(ms); }, MS);
  }

  async frame() {
    await this.page.evaluate(([ms, frame]) => { window.__recording = frame; window.__frame(ms); window.__animate(ms); }, [MS, this.saved]);
    if (!IMAGES) {
      this.saved++;
      if (this.shot.scene == 'levels') await this.page.waitForTimeout(20); // (its filter waits for the real time)
      return;
    }
    await this.page.screenshot({ path: path.join(this.dir, `${String(this.saved++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
  }

  // Every frame of the shot (before: what to do at this second of the shot)
  async film(before) {
    while (this.saved < this.total) {
      if (before) await before(this.saved / FPS);
      await this.frame();
    }
    const sounds = await this.page.evaluate(() => window.__sounds);
    fs.writeFileSync(path.join(this.dir, 'sounds.json'), JSON.stringify(sounds));
    const frames = await this.page.evaluate(() => Array.from(window.__engine, (frame) => frame || null));
    const engine = await this.page.evaluate(engine_sound, { frames, seconds: this.shot.length });
    fs.writeFileSync(path.join(this.dir, 'engine.f32'), Buffer.from(engine, 'base64'));
    fs.writeFileSync(path.join(this.dir, 'engine.json'), JSON.stringify(frames));
  }

  // A mouse cursor, or a finger, drawn in the page (a screenshot has none)
  async add_pointer(kind) {
    await this.page.evaluate((kind) => {
      const pointer = document.createElement('div');
      pointer.id = 'teaser-pointer';
      pointer.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;';
      pointer.innerHTML = kind == 'mouse'
        ? '<svg width="30" height="30" viewBox="0 0 24 24" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))"><path d="M4 2l15 11.2-6.6 1L9 20.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>'
        : '<div style="width:44px;height:44px;margin:-22px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid rgba(255,255,255,.9);box-shadow:0 2px 10px rgba(0,0,0,.4)"></div>';
      document.body.appendChild(pointer);
    }, kind);
  }

  async point(x, y, visible = true) {
    await this.page.mouse.move(x, y);
    await this.page.evaluate(([x, y, visible]) => {
      const pointer = document.getElementById('teaser-pointer');
      pointer.style.transform = `translate(${x}px, ${y}px)`;
      pointer.style.opacity   = visible ? 1 : 0;
    }, [x, y, visible]);
  }
}

const box = (page, selector) => page.evaluate((selector) => {
  const { left, top, width, height } = document.querySelector(selector).getBoundingClientRect();
  return { left, top, width, height };
}, selector);

const SCENES = {
  // A world record, without the interface
  async record(recorder) {
    const { shot, page } = recorder;
    await recorder.open(`level=${shot.level}&record=watch`);
    await page.addStyleTag({ content: '.rp-player, #levels-block { display: none !important }' });
    await recorder.seek(shot.from);
    await recorder.film();
  },

  // A race against the ghosts of the world record and of the best run: this one
  // is the same run, played before and kept like the game keeps it (LocalRecords),
  // then started a bit later (shot.behind, in hundredths)
  async race(recorder) {
    const { shot, page } = recorder;
    const query = `level=${shot.level}`;
    const ride  = async () => {
      await recorder.open(query, { messages: true }); // (the difference of time at each strawberry)
      await page.addStyleTag({ content: '#levels-block { display: none !important }' });
      await page.evaluate(() => { xmoto_level.touch_controls.flip = () => { xmoto_level.input.space = true; }; });
      await page.evaluate(start_run, { run: RUN, zoom: shot.zoom || 1 });
    };
    await ride();
    await page.evaluate(async (seconds) => {
      for (let i = 0; i < seconds * 60; i++) window.__frame(1000 / 60);
      const file = xmoto_level.file, rpl = await xmoto_level.recorder.file('You');
      const db = await new Promise((resolve) => { const request = indexedDB.open('xmoto', 1); request.onsuccess = () => resolve(request.result); });
      await new Promise((resolve) => {
        const transaction = db.transaction(['times', 'replays'], 'readwrite');
        transaction.objectStore('times').put({ file, level_id: xmoto_level.infos.identifier, time: 7821, date: new Date().toISOString(), player: 'You' });
        transaction.objectStore('replays').put({ file, rpl });
        transaction.oncomplete = resolve;
      });
    }, shot.from + shot.length + 2);
    await ride();
    await page.evaluate((behind) => {
      const replay = xmoto_level.ghosts.replays.personal;
      for (const state of replay.states) state.game_time += behind;
      for (const event of replay.events) event.time += behind;
    }, shot.behind);
    for (let i = 0; i < shot.from * FPS; i++) await page.evaluate((ms) => { window.__frame(ms); window.__animate(ms); }, MS);

    // (the cursor goes from a switch to the next, both are off at first)
    await recorder.add_pointer('mouse');
    const show  = () => page.evaluate(() => document.querySelector('.rp-player').classList.remove('rp-idle'));
    const place = async (kind) => {
      const { left, top, width, height } = await box(page, `.rp-ghost[data-kind="${kind}"] .rp-switch`);
      return { x: left + width / 2, y: top + height / 2 };
    };
    const [from, there, until, back] = shot.bigger;
    const grow = (size) => page.evaluate((size) => { document.querySelector('.rp-center').style.transform = `translate(-50%, calc(-50% - ${(size - 1) * 18}px)) scale(${size})`; }, size);
    await show();
    await grow(2.1); // (the places of the switches, once bigger)
    const stops = [{ time: 0.3, x: 640, y: 400 }];
    for (const [time, kind] of shot.switches) {
      const at = await place(kind);
      stops.push({ time: time - 0.15, ...at }, { time: time + 0.35, ...at });
    }
    stops.push({ time: shot.length - 0.5, x: 660, y: 430 });
    const clicks = [...shot.switches];
    await recorder.film(async (time) => {
      await show();
      await grow(along([[from, 1], [there, 2.1], [until, 2.1], [back, 1]], time));
      await recorder.point(along(stops.map((stop) => [stop.time, stop.x]), time), along(stops.map((stop) => [stop.time, stop.y]), time));
      if (!clicks.length || time < clicks[0][0]) return;
      const [, kind] = clicks.shift();
      await page.mouse.down(); await page.mouse.up();
      await page.waitForFunction((kind) => xmoto_level.ghosts.replays[kind], kind, { polling: 50 }); // (the record is downloaded)
    });
  },

  // The player of the replays: the cursor drags the timeline back, then forward
  async replay(recorder) {
    const { shot, page } = recorder;
    await recorder.open(`level=${shot.level}&record=watch`);
    await recorder.add_pointer('mouse');
    await page.mouse.move(560, 320);
    await recorder.seek(shot.from);
    const line     = await box(page, '.rp-timeline');
    const duration = await page.evaluate(() => xmoto_level.replay_player.duration / 100);
    const x_of     = (seconds) => line.left + line.width * seconds / duration;
    const y        = line.top + line.height / 2;
    const grab     = shot.from + 1.5;
    const drag     = [[1.5, x_of(grab)], [1.6, x_of(grab)], [3.3, x_of(grab - 7)], [3.4, x_of(grab - 7)], [5, x_of(grab + 2)], [5.1, x_of(grab + 2)]];
    let held = false;
    await recorder.film(async (time) => {
      if (time < 1.5)      await recorder.point(mix(610, x_of(grab), (time - 0.3) / 1), mix(336, y, (time - 0.3) / 1));
      else if (time < 5.1) await recorder.point(along(drag, time), y);
      else                 await recorder.point(mix(x_of(grab + 2), 610, (time - 5.2) / 1), mix(y, 376, (time - 5.2) / 1));
      if (time >= 1.5 && time < 5.1 && !held) { held = true; await page.mouse.down(); }
      if (time >= 5.1 && held) { held = false; await page.mouse.up(); }
    });
  },

  // The list of the levels: opened, scrolled, filtered, a level chosen
  async levels(recorder) {
    const { shot, page } = recorder;
    await recorder.open(`level=${shot.level}`);
    await recorder.start_clock();
    await recorder.add_pointer('mouse');
    for (let i = 0; i < 30; i++) await page.evaluate((ms) => { window.__frame(ms); window.__animate(ms); }, MS);
    const pill = await box(page, '#level-picker-button');
    const at   = { x: pill.left + pill.width * 0.6, y: pill.top + pill.height * 0.6 };
    let opened = false, typed = 0, chosen = false, row = null, from = null;
    const text = 'tropical';
    await recorder.film(async (time) => {
      if (time < 0.6) return recorder.point(mix(640, at.x, time / 0.5), mix(336, at.y, time / 0.5));
      if (!opened) {
        opened = true;
        await page.mouse.down(); await page.mouse.up();
        return;
      }
      if (time < 2.5) {
        await recorder.point(mix(at.x, 610, (time - 0.7) / 0.6), mix(at.y, 344, (time - 0.7) / 0.6));
        await page.evaluate((t) => { const list = document.getElementById('lp-list'); window.__top = window.__top ?? list.scrollTop; list.scrollTop = window.__top + t * (list.scrollHeight * 0.6); }, Math.pow(Math.max(0, (time - 0.9) / 1.6), 2.2));
        return;
      }
      const letters = Math.min(text.length, Math.floor((time - 2.6) / 0.1) + 1);
      if (typed < letters) {
        await page.focus('.lp-filter');
        await page.keyboard.type(text[typed++]);
        return;
      }
      if (typed == text.length && time > 3.5 && !chosen) {
        if (!row) {
          from = { x: 610, y: 344 };
          row  = await page.evaluate(() => {
            const row = [...document.querySelectorAll('.lp-row')].find((row) => row.offsetParent && /Markus - Tropical island/.test(row.textContent));
            const { left, top, height } = row.getBoundingClientRect();
            return { x: left + 210, y: top + height / 2 };
          });
        }
        await recorder.point(mix(from.x, row.x, (time - 3.5) / 0.4), mix(from.y, row.y, (time - 3.5) / 0.4));
        if (time >= 4) {
          chosen = true;
          await page.evaluate(() => { window.__old_level = window.xmoto_level; });
          await page.mouse.down(); await page.mouse.up(); await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 });
          await recorder.loaded('new');
        }
      }
    });
  },

  // A phone: the run of the README's video, or the keys of the shot ([second,
  // throttle or brake, lean], see run.json; turns: the seconds of the taps that
  // turn the bike), the fingers on the controls
  async phone_ride(recorder) {
    const { shot, page } = recorder;
    await recorder.open(`level=${shot.level}&mobile=true`);
    await page.evaluate(() => document.querySelector('.start-play').click());
    await page.waitForTimeout(600);
    await page.evaluate(start_run, { run: shot.keys ? run_of(shot) : RUN, zoom: shot.zoom || 1.3 });
    // (a finger on each control pressed)
    await page.evaluate(() => {
      const frame = window.__frame;
      const fingers = {};
      const finger  = (x, y) => {
        const element = document.createElement('div');
        element.style.cssText = `position:fixed;z-index:99999;pointer-events:none;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.4);border:2px solid rgba(255,255,255,.85);left:${x}px;top:${y}px`;
        document.body.appendChild(element);
        return element;
      };
      // (the tap that turns the bike: 0.2s)
      const controls = xmoto_level.touch_controls, flip = controls.flip;
      const tap      = finger(410, 195);
      let tapped     = -1000;
      controls.flip  = (event) => { tapped = window.__time; flip.call(controls, event); };
      window.__frame = (ms) => {
        frame(ms);
        tap.style.opacity = window.__time - tapped < 200 ? 1 : 0;
        for (const zone of ['lean-back', 'lean-forward', 'brake', 'throttle']) {
          if (!fingers[zone]) {
            const { left, top, width, height } = document.querySelector(`.tc-${zone} .tc-pad`).getBoundingClientRect();
            fingers[zone] = finger(left + width / 2 - 14, top + height / 2 - 6);
          }
          fingers[zone].style.opacity = Object.values(xmoto_level.touch_controls.pointers).includes(zone) ? 1 : 0;
        }
      };
    });
    for (let i = 0; i < (shot.from || 0) * FPS; i++) await page.evaluate((ms) => { window.__frame(ms); window.__animate(ms); }, MS);
    await recorder.film();
  },

  // A phone held upright: the start screen, a finger taps it (compose.html
  // shows it once the app is opened)
  async phone_start(recorder) {
    const { shot, page } = recorder;
    await recorder.open(`level=${shot.level}&mobile=true&app=true`);
    await recorder.start_clock();
    await recorder.add_pointer('finger');
    const play = await box(page, '.start-play');
    await recorder.film((time) => recorder.point(play.left + play.width / 2, play.top + play.height / 2, time > 1 && time < 1.4));
  },

  // A phone: a world record, a finger drags its timeline
  async phone_replay(recorder) {
    const { shot, page } = recorder;
    await recorder.open(`level=${shot.level}&record=watch&mobile=true`);
    await page.evaluate(() => document.querySelector('.start-play').click());
    await page.waitForTimeout(600);
    await recorder.add_pointer('finger');
    await recorder.seek(shot.from);
    await page.evaluate(() => document.querySelector('.rp-player').classList.remove('rp-idle'));
    const line     = await box(page, '.rp-timeline');
    const duration = await page.evaluate(() => xmoto_level.replay_player.duration / 100);
    const x_of     = (seconds) => line.left + line.width * seconds / duration;
    const y        = line.top + line.height / 2;
    const grab     = shot.from + 1.2;
    const drag     = [[1.2, x_of(grab)], [2.2, x_of(grab + 8)], [2.4, x_of(grab + 8)], [3.2, x_of(grab + 1)]];
    let held = false;
    await recorder.film(async (time) => {
      await page.evaluate(() => document.querySelector('.rp-player').classList.remove('rp-idle'));
      if (time < 0.9) return;
      const x = along(drag, time);
      await recorder.point(x, y, time >= 1 && time < 3.4);
      if (time >= 1.2 && time < 3.2 && !held) { held = true; await page.mouse.down(); }
      if (time >= 3.2 && held) { held = false; await page.mouse.up(); }
    });
  },
};

(async () => {
  // (the engine of the game is silent: only the names of its sounds are kept)
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const queue   = [...SHOTS];
  const worker  = async () => {
    while (queue.length) {
      const shot   = queue.shift();
      const phone  = /^phone/.test(shot.scene);
      const upright = shot.scene == 'phone_start';
      const start  = Date.now();
      const context = await browser.newContext(phone
        ? { viewport: upright ? { width: 390, height: 848 } : { width: 800, height: 370 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
        // (in a window of the teaser, the interface is bigger, to be read)
        : shot.frame == 'window' || shot.bigger ? { viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1.875 }
        : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
      const page = await context.newPage();
      page.on('pageerror', (error) => console.log(shot.id, 'page error:', error.message));
      await page.addInitScript(manual_clock);
      const recorder = new Recorder(page, shot);
      try {
        await SCENES[shot.scene || 'record'](recorder);
        console.log(`${shot.id}: ${recorder.saved} frames in ${((Date.now() - start) / 1000).toFixed(0)}s`);
      } catch (error) {
        console.log(`${shot.id}: ${error.stack.split('\n').slice(0, 4).join('\n')}`);
        process.exitCode = 1;
      }
      await context.close();
    }
  };
  await Promise.all([1, 2, 3, 4].map(worker));
  await browser.close();
  console.log(FRAMES);
})();
