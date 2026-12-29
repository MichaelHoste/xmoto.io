// The visits, and every run started and finished on each level, counted by
// GoatCounter (goatcounter.com: no cookies) on our own server, stats.xmoto.io.
// The game knows nothing about it: this file looks at the level played. Only on
// xmoto.io: not in development, nor on the copies of the game.
// To not be counted: xmoto.io/#toggle-goatcounter
(function() {
  'use strict';

  var SERVER = 'https://stats.xmoto.io';

  if (location.hostname !== 'xmoto.io') return;

  // GoatCounter's script counts the page opened ("/") on its own, then what is
  // played. Blocked, or the server is down: nothing is counted.
  var script = document.createElement('script');
  script.async = true;
  script.src   = SERVER + '/count.js';
  script.setAttribute('data-goatcounter', SERVER + '/count');
  script.onload = function() {
    waiting.forEach(function(event) { goatcounter.count(event); });
    waiting = null;
  };
  document.head.appendChild(script);

  var waiting = [];      // (played before the script is loaded)
  var played = false;    // (a run started since the page is opened)
  var started, finished; // the last runs counted (a run: its ReplayRecorder, a new one at each restart)

  // At each frame, like the game: a run can't start or end in between
  function look_at_the_level() {
    requestAnimationFrame(look_at_the_level);
    var level = window.xmoto_level;
    if (!level || !level.options.playable) return; // (loading, or a watched replay)
    var run = level.recorder;

    if (level.moto.started && run !== started) { // (its first key)
      started = run;
      if (!played) count('play/started', 'Played a level');
      played = true;
      count_level(level, 'started');
    }
    if (run.finished && run !== finished) { // (the flower)
      finished = run;
      count_level(level, 'finished');
    }
  }

  // "level/943/started", "level/943/finished"
  function count_level(level, name) {
    var number = level.file.replace(/\D/g, '');
    count('level/' + number + '/' + name, '#' + number + ' ' + level.infos.name);
  }

  function count(path, title) {
    var event = { path: path, title: title, event: true };
    if (waiting) waiting.push(event); else goatcounter.count(event);
  }

  requestAnimationFrame(look_at_the_level);
})();
