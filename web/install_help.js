// How to install the game on a phone: the logos of Android and iOS at the bottom
// of the page (.app-links, index.html: only when the game is in the page) open
// a dialog with a video of the screen of a phone, next to its steps. The step
// that the video shows is lit, a click on a step goes to it.
//
// The videos (web/videos/, only downloaded when the dialog opens) are filmed by
// test/install_videos/record.js: the times of the steps follow its taps (TAPS,
// phone.html).
(function() {
  'use strict';

  var icon = function(paths) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  };
  var CLOSE     = icon('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>');
  var MORE      = icon('<path stroke-width="4" d="M12 5v0M12 12v0M12 19v0"/>');
  var PAGE_MENU = icon('<path d="M3 6h18M3 12h18M3 18h12"/>');

  // steps: [the second it starts at in the video, its text]
  var SYSTEMS = {
    android: {
      title: 'Install XMoto on Android',
      steps: [
        [0,   'Open <b>xmoto.io</b> in Chrome'],
        [1.6, 'Tap ' + MORE + ' at the top right'],
        [3.3, 'Tap <b>Install and create shortcut</b>'],
        [5.3, 'Tap <b>Install</b>, then <b>Install</b> again'],
        [8.9, 'Open <b>XMoto</b> from your home screen']
      ]
    },
    ios: {
      title: 'Install XMoto on iPhone or iPad',
      steps: [
        [0,    'Open <b>xmoto.io</b> in Safari'],
        [1.6,  'Tap ' + PAGE_MENU + ' next to the address, then <b>Share</b>'],
        [5,    'Tap <b>View More</b>, then <b>Add to Home Screen</b>'],
        [8.6,  'Keep <b>Open as Web App</b> on, tap <b>Add</b>'],
        [10.9, 'Open <b>XMoto</b> from your Home Screen']
      ]
    }
  };

  var open = function(name) {
    var system = SYSTEMS[name];
    var dialog = document.createElement('dialog');
    dialog.className = 'ih-dialog';
    dialog.setAttribute('aria-labelledby', 'ih-title');
    dialog.innerHTML =
      '<div class="ih-content">' +
        '<video src="web/videos/install-' + name + '.mp4" autoplay loop muted playsinline aria-hidden="true"></video>' +
        '<div>' +
          '<h2 id="ih-title">' + system.title + '</h2>' +
          '<ol>' + system.steps.map(function(step) { return '<li><button class="ih-step" type="button"><span>' + step[1] + '</span></button></li>'; }).join('') + '</ol>' +
        '</div>' +
      '</div>' +
      '<button class="lp-close" type="button" title="Close (Escape)" aria-label="Close">' + CLOSE + '</button>';

    var video = dialog.querySelector('video');
    var steps = Array.prototype.slice.call(dialog.querySelectorAll('.ih-step'));
    var light = function(current) {
      steps.forEach(function(step, i) { step.classList.toggle('ih-current', i === current); });
    };
    // (at each image: "timeupdate" only comes 4 times per second. Not while the
    // video goes to a step clicked, already lit; it can arrive a little before
    // the time asked: the step before must not blink)
    var follow = function() {
      if (!dialog.open) return;
      if (!video.seeking) light(system.steps.filter(function(step) { return step[0] <= video.currentTime + 0.05; }).length - 1);
      requestAnimationFrame(follow);
    };
    steps.forEach(function(step, i) {
      step.addEventListener('click', function() { light(i); video.currentTime = system.steps[i][0]; video.play(); });
    });

    // (the keys are for the dialog, not for the game behind; Escape closes it)
    var trap = function(event) { event.stopPropagation(); };
    ['keydown', 'keyup', 'keypress'].forEach(function(type) { document.addEventListener(type, trap, true); });
    dialog.addEventListener('click', function(event) {
      if (event.target === dialog || event.target.closest('.lp-close')) dialog.close(); // (or beside it)
    });
    dialog.addEventListener('close', function() {
      ['keydown', 'keyup', 'keypress'].forEach(function(type) { document.removeEventListener(type, trap, true); });
      document.documentElement.classList.remove('lp-no-scroll');
      dialog.remove();
      if (document.activeElement) document.activeElement.blur(); // (back in the game, Space would press the logo)
      InterfaceSounds.play('close');
    });

    var level = window.xmoto_level;
    if (level && level.input) level.input.release_keys(); // (their keyup stays in the dialog)
    document.body.appendChild(dialog);
    document.documentElement.classList.add('lp-no-scroll');
    dialog.showModal();
    dialog.querySelector('.lp-close').blur(); // (no ring around it at first)
    follow();
    InterfaceSounds.play('open');
  };

  document.querySelectorAll('.app-links button').forEach(function(button) {
    button.addEventListener('click', function() { open(button.dataset.system); });
  });
})();
