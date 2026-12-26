// Functions run in the page of the game (Playwright) by the recorders of
// videos: record.js (README) and ../teaser/record.js

// The clock of the page: __frame(ms) draws a frame, __animate(ms) moves the
// CSS animations and transitions (and the "⇄" of a turn, removed after 600ms)
const manual_clock = () => {
  localStorage.setItem('xmoto-ghosts', '{"record":false,"personal":false}');

  const real_now = performance.now.bind(performance);
  performance.now = () => window.__time !== undefined ? window.__time : real_now();

  let callbacks = new Map(), last_id = 0;
  window.requestAnimationFrame = (callback) => { callbacks.set(++last_id, callback); return last_id; };
  window.cancelAnimationFrame  = (id) => { callbacks.delete(id); };
  window.__frame = (ms) => {
    window.__time += ms;
    const now = callbacks;
    callbacks = new Map();
    now.forEach((callback) => callback(window.__time));
  };

  let timers = [];
  const set_timeout = window.setTimeout;
  window.setTimeout = (callback, ms, ...args) => {
    if (!window.__animating || ms != 600) return set_timeout(callback, ms, ...args);
    timers.push({ left: ms, callback });
    return 0;
  };
  window.__animate = (ms) => {
    window.__animating = true;
    document.getAnimations().forEach((animation) => {
      if (animation.__time === undefined) {
        animation.pause();
        animation.__time = 0;
      } else {
        animation.__time += ms;
      }
      if (animation.__time >= animation.effect.getComputedTiming().endTime) animation.finish();
      else animation.currentTime = animation.__time;
    });
    timers = timers.filter((timer) => {
      timer.left -= ms;
      if (timer.left <= 0) timer.callback();
      return timer.left > 0;
    });
  };
};

// The level again, then the keys of the run at each step of the physics
const start_run = ({ run, zoom }) => {
  const level   = window.xmoto_level;
  const physics = level.physics;
  const step    = physics.step.bind(physics);
  const zones   = ([throttle, lean]) => {
    const pointers = {};
    if (throttle > 0) pointers[1] = 'throttle';
    if (throttle < 0) pointers[1] = 'brake';
    if (lean > 0) pointers[2] = 'lean-back';
    if (lean < 0) pointers[2] = 'lean-forward';
    return pointers;
  };

  level.camera.manual_factor = zoom;
  window.__time = 1000;
  window.__frame(0);
  window.__frame(20);

  let steps = 0, started = false;
  window.__steps = () => steps;
  level.need_to_restart = true;
  physics.step = () => {
    if (started) {
      if (run.turns.includes(steps)) level.touch_controls.flip({ clientX: 430, clientY: 215 });
      if (steps % run.steps_per_key == 0) {
        level.touch_controls.pointers = zones(run.keys[steps / run.steps_per_key] || [0, 0]);
        level.touch_controls.apply();
      }
      steps++;
    }
    const restarting = level.need_to_restart;
    step();
    // (just restarted: the first step of the run is the next one)
    if (restarting && !started) { started = true; steps = 0; }
  };
  while (!started) window.__frame(10);
};

module.exports = { manual_clock, start_run };
