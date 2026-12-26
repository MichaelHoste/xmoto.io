// XMoto.io on a phone or a tablet (index.html): the game fills the screen,
// in landscape, with touch controls (TouchControls, in the game).
//
// - detected by a touch screen without a mouse (?mobile=true or false to
//   force it): the class "mobile" on <html> hides the rest of the page;
// - the game takes the size of the screen. When the page stays upright
//   (portrait: a phone that doesn't turn, or locked), the game is turned a
//   quarter (class "mobile-turned"): turning the phone shows it the right
//   way, the touch controls follow (elementFromPoint). Not before "Tap to
//   play": the page upright shows the game upright;
// - the start screen ("Tap to play") and the fullscreen: fullscreen.js (the
//   fullscreen: for the computers too);
// - installed on the home screen (manifest.json, the apple-* tags of
//   index.html): opened fullscreen (class "mobile-app"), no fullscreen to ask,
//   only the landscape; opened "standalone" (a shortcut: the status bar
//   stays), the tap asks the fullscreen too;
// - the game is drawn under the cutout of the camera too (viewport-fit=cover:
//   no black band; nothing is moved out of it for now);
// - the sound has a bigger buffer (no crackles: the AudioContext of the page).
(function() {
  var XMotoMobile = window.XMotoMobile = {
    enabled:   false,
    turned:    false, // the page is upright: the game is turned
    installed: false, // opened from the home screen
    app_fullscreen: false, // (installed, and opened fullscreen)

    // Called in the <head>: the layout is ready before the page shows
    setup: function() {
      var param = (location.search.match(/[?&]mobile=(true|false)/) || [])[1];
      var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches;
      this.enabled = param ? param === 'true' : !!touch;
      if (!this.enabled) return;
      XMotoFullscreen.starting = true; // (show_start_screen comes later, the page is laid out now)

      var display = function(mode) { return window.matchMedia && matchMedia('(display-mode: ' + mode + ')').matches; };
      this.app_fullscreen = display('fullscreen');
      this.installed      = this.app_fullscreen || display('standalone') || navigator.standalone === true;
      document.documentElement.classList.add('mobile');
      document.documentElement.classList.toggle('mobile-app', this.app_fullscreen);
      var viewport = document.querySelector('meta[name=viewport]') || document.head.appendChild(document.createElement('meta'));
      viewport.name    = 'viewport';
      viewport.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
      document.addEventListener('gesturestart', function(event) { event.preventDefault(); }); // (iOS: no pinch zoom)

      // The sound (the AudioContext of the page: pixi-sound's, created when it
      // loads, after this; the engine of the bike plays in it too): a phone
      // busy drawing the game is sometimes late to fill a small output buffer,
      // and it crackles (even the music alone: tried with music.html, branch
      // sound-investigation). A bigger buffer: Chrome takes latencyHint (80ms;
      // "playback" is 240ms there: the sounds come late); Firefox ignores it,
      // but at 44.1kHz (the files, not the 48kHz of the phone) it converts the
      // sound with its own bigger buffer (80ms instead of 28ms)
      var Native = window.AudioContext || window.webkitAudioContext;
      if (Native) {
        var Context = function(options) { return new Native(options || { latencyHint: 0.08, sampleRate: 44100 }); };
        Context.prototype = Native.prototype;
        window.AudioContext = Context;
        if (window.webkitAudioContext) window.webkitAudioContext = Context;
      }

      var self = this, layout = function() { self.layout(); };
      window.addEventListener('resize', layout);
      window.addEventListener('orientationchange', function() { layout(); setTimeout(layout, 300); });
      if (window.visualViewport) visualViewport.addEventListener('resize', layout);
      // (the page changes size without a "resize" in some cases: observed too)
      if (window.ResizeObserver) new ResizeObserver(layout).observe(document.documentElement);
      document.addEventListener('focusout', function() { setTimeout(layout, 50); }); // (the keyboard closed)
      document.addEventListener('fullscreenchange', layout);
      document.addEventListener('webkitfullscreenchange', layout);
      this.layout();

      // The button under the finger is lit (the bar of the game, the panel of
      // the end; TouchControls has its own): not :active, which some phone
      // browsers keep after the tap
      document.addEventListener('pointerdown', function(event) {
        var button = event.target.closest && event.target.closest('.rp-player button, .fp-panel button');
        if (button) button.classList.add('tc-pressed');
      }, true);
      ['pointerup', 'pointercancel'].forEach(function(type) {
        document.addEventListener(type, function() {
          document.querySelectorAll('.rp-player .tc-pressed, .fp-panel .tc-pressed').forEach(function(button) { button.classList.remove('tc-pressed'); });
        }, true);
      });
      // A tap on a button always clicks: the browser sends no click while another
      // finger is on the screen (the throttle), nor after a long press (Firefox)
      document.addEventListener('touchend', function(event) {
        var button = event.target.closest && event.target.closest('.rp-player button, .fp-panel button, .tc-top button');
        if (!button || !event.cancelable) return;
        event.preventDefault(); // (not the click of the browser too)
        button.click();
      }, { passive: false });
      // (a long press: no menu of the browser, it would take the tap; the
      // filter of the levels keeps it, to paste)
      document.addEventListener('contextmenu', function(event) {
        if (event.target.tagName !== 'INPUT') event.preventDefault();
      });
    },

    // The size of the game (CSS variables of <html>): the screen, or the
    // screen turned when the page is upright. The game fits itself to it
    // (Level#fit_fullscreen, on the event "xmoto-layout")
    layout: function() {
      var width = window.innerWidth, height = window.innerHeight;
      if (!width || !height) return;
      // (the keyboard of the filter of the levels shrinks the window: the
      // layout waits, unless the phone turns: another width)
      var focused = document.activeElement;
      if (focused && /^(INPUT|TEXTAREA)$/.test(focused.tagName) && width === this.width) return;
      var turned = height > width && !XMotoFullscreen.starting;
      var root   = document.documentElement;
      root.classList.toggle('mobile-turned', turned);
      // (fullscreen: no button to leave it, the back of the phone does; the
      // button only comes back to return to it)
      root.classList.toggle('mobile-fullscreen', !!(document.fullscreenElement || document.webkitFullscreenElement));
      root.style.setProperty('--mobile-width',  (turned ? height : width) + 'px');
      root.style.setProperty('--mobile-height', (turned ? width : height) + 'px');
      var changed = turned !== this.turned || width !== this.width || height !== this.height;
      this.turned = turned; this.width = width; this.height = height;
      if (changed) window.dispatchEvent(new Event('xmoto-layout'));
    }
  };

  XMotoMobile.setup();
  if (!XMotoMobile.enabled) XMotoFullscreen.setup_wide(); // (a computer: the game fills the window)
})();
