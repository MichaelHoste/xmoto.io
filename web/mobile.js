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
// - the browsers only go fullscreen (and lock the landscape, Android) after a
//   tap: "Tap to play" over the game, the level starts again from there
//   (a computer: "Click to play", the game fullscreen, show_start_screen);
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
    starting:  false, // the start screen is shown: the level is a preview (Level#preview)
    installed: false, // opened from the home screen
    app_fullscreen: false, // (installed, and opened fullscreen)

    // Called in the <head>: the layout is ready before the page shows
    setup: function() {
      var param = (location.search.match(/[?&]mobile=(true|false)/) || [])[1];
      var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches;
      this.enabled = param ? param === 'true' : !!touch;
      if (!this.enabled) return;
      this.starting = true; // (show_start_screen comes later, the page is laid out now)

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
      var turned = height > width && !this.starting;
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
    },

    // "Tap to play" over the game: the tap goes fullscreen (the whole page,
    // with the controls and the list of levels), then on_start(), once the
    // screen has turned (a phone held upright: the game stays upright until
    // then, it turns only once).
    // A computer: "Click to play", the click or a key (both are gestures for
    // the browser) puts the game (the container) fullscreen. Escape leaves
    // it, the button of the bar (or f) returns to it
    show_start_screen: function(container, on_start) {
      var start = document.createElement('div');
      start.className = 'start-screen';
      start.innerHTML =
        // (the logo of the page, #site-logo; a computer: it's above the game)
        (this.enabled ? '<div class="start-logo"><img src="web/images/logo.svg" alt="XMoto.io"><span class="site-logo-dot" aria-hidden="true"></span></div>' : '') +
        '<button class="start-play" type="button">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>' +
        '</button>' +
        '<div class="start-text">' + (this.enabled ? 'Tap' : 'Click') + ' to play</div>';
      container.appendChild(start);
      this.starting = true;
      document.documentElement.classList.add('starting'); // (the name of the level waits)

      var self = this;
      var show = function() {
        self.starting = false;
        if (self.enabled) self.layout();
        start.classList.add('start-hidden');
        document.documentElement.classList.remove('starting');
        setTimeout(function() { start.remove(); }, 400);
        on_start();
      };
      var play = function() {
        start.removeEventListener('click', play);
        document.removeEventListener('keydown', key, true);
        var ready = self.fullscreen(self.enabled ? null : container);
        if (!self.enabled || window.innerWidth > window.innerHeight) return show();
        // (until the page has its new size; 1.5s at most, if the browser
        // doesn't answer; at once if it can't turn the screen: an iPhone)
        start.classList.add('start-turning');
        var end = Date.now() + 1500, locked = null;
        ready.then(function(result) { locked = result; });
        var wait = function() {
          if (window.innerWidth > window.innerHeight || locked === false || Date.now() > end) show();
          else setTimeout(wait, 30);
        };
        wait();
      };
      // (the key goes on to the game too: ↑ starts riding. Not Escape nor
      // a shortcut of the browser: no gesture)
      var key = function(event) {
        if (event.key === 'Escape' || event.key === 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return;
        if (/^(Shift|Control|Alt|Meta|CapsLock|Fn)$/.test(event.key)) return;
        if (!document.activeElement || !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) play();
      };
      start.addEventListener('click', play);
      // (the button looks pressed, a finger or the mouse)
      start.addEventListener('pointerdown', function() { start.classList.add('start-pressed'); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(type) {
        start.addEventListener(type, function() { start.classList.remove('start-pressed'); });
      });
      if (!this.enabled) document.addEventListener('keydown', key, true);
    },

    // (element: the game on a computer, else the whole page, in landscape:
    // Android turns the screen of a phone held upright. The game, turned by the
    // page until then, stays in place, but the keyboard of the filter of the
    // levels follows the screen: it would be sideways without this).
    // Returns a promise: true if the screen is in landscape.
    // A computer: Escape is left to the page (escape_key), or the browser
    // would leave the fullscreen when it closes the list of levels: an option
    // for Firefox and Safari, the Keyboard Lock API for Chrome and Edge. An
    // older browser: Escape leaves the fullscreen, always
    fullscreen: function(element) {
      var root    = element || document.documentElement;
      var request = root.requestFullscreen || root.webkitRequestFullscreen;
      var lock = function() {
        if (element || !screen.orientation || !screen.orientation.lock) return false;
        return screen.orientation.lock('landscape').then(function() { return true; });
      };
      var in_fullscreen = this.app_fullscreen || !request || document.fullscreenElement || document.webkitFullscreenElement;
      return new Promise(function(resolve) {
        resolve(in_fullscreen ? null : request.call(root, element ? { keyboardLock: 'browser' } : { navigationUI: 'hide' }));
      }).catch(function(error) {
        if (error.name !== 'NotSupportedError') throw error;
        return request.call(root); // (no keyboardLock on this system)
      }).then(function() {
        if (element && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(function() {});
        return lock();
      }).catch(function() { return false; });
    },

    // Escape in the game leaves the fullscreen (the list of levels, open,
    // keeps its keys: it closes; not the repetition of the key that closed it)
    escape_key: function(event) {
      if (event.key !== 'Escape' || event.repeat || !document.fullscreenElement) return;
      document.exitFullscreen().catch(function() {}); // (the browser already did)
    }
  };

  XMotoMobile.setup();
  document.addEventListener('keydown', XMotoMobile.escape_key);
})();
