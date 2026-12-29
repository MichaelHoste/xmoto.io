// The start screen of a phone, the fullscreen, and the game in the window or in
// the page on a computer (index.html; XMotoMobile, mobile.js: loaded after
// this file).
//
// A phone: the browsers only go fullscreen (and lock the landscape, Android)
// after a tap: "Tap to play" over the game, the level starts again from there.
//
// A computer has no start screen, the level is played at once, in 3 modes
// (like a video of YouTube):
// - wide (the default, class "wide" of <html>): the game fills the window,
//   with the logo, the links and the keys over it until the first ride or another
//   level (Level.end_welcome);
// - windowed: the game in the page, with the links and the arrows. Until then,
//   the logo is over the game too (class "welcome") and the keys under it.
//   t or the button of the bar goes from one to the other (toggle_wide),
//   kept by the browser (localStorage xmoto-windowed);
// - fullscreen: f, the button of the bar, a double click, from both
(function() {
  var XMotoFullscreen = window.XMotoFullscreen = {
    starting: false, // the start screen is shown: the level is a preview (Level#preview)
    wide:     false, // a computer: the game fills the window

    // (called by mobile.js, in the <head>: the layout is ready before the page
    // shows. ?debug=true, ?width=, ?height=: the game in the page, at its size)
    setup_wide: function() {
      var windowed = /[?&](debug=true|width=|height=)/.test(location.search);
      try { windowed = windowed || localStorage.getItem('xmoto-windowed') === 'true'; } catch (e) {}
      this.wide = !windowed;
      document.documentElement.classList.toggle('wide', this.wide);
      document.documentElement.classList.add('welcome'); // (removed by Level.end_welcome)
    },

    // The game in the window or in the page (not in fullscreen: it has no
    // page). The game fits itself (Level#fit_window, on "xmoto-layout")
    toggle_wide: function() {
      if (XMotoMobile.enabled || document.fullscreenElement || document.webkitFullscreenElement) return;
      this.wide = !this.wide;
      document.documentElement.classList.toggle('wide', this.wide);
      try { localStorage.setItem('xmoto-windowed', String(!this.wide)); } catch (e) {}
      window.dispatchEvent(new Event('xmoto-layout'));
    },

    // "Tap to play" over the game (a phone): the tap goes fullscreen (the whole
    // page, with the controls and the list of levels), then on_start(), once
    // the screen has turned (a phone held upright: the game stays upright
    // until then, it turns only once)
    show_start_screen: function(container, on_start) {
      var start = document.createElement('div');
      start.className = 'start-screen';
      start.innerHTML =
        // (the logo of the page, #site-logo)
        '<div class="start-logo"><img src="web/images/logo.svg" alt="XMoto.io"><span class="site-logo-dot" aria-hidden="true"></span></div>' +
        '<button class="start-play" type="button">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>' +
        '</button>' +
        '<div class="start-text">Tap to play</div>';
      container.appendChild(start);
      this.starting = true;
      document.documentElement.classList.add('starting'); // (the buttons of the game wait)

      var self = this;
      var show = function() {
        self.starting = false;
        XMotoMobile.layout();
        start.classList.add('start-hidden');
        document.documentElement.classList.remove('starting');
        setTimeout(function() { start.remove(); }, 400);
        on_start();
      };
      var play = function() {
        start.removeEventListener('click', play);
        var ready = self.request();
        if (window.innerWidth > window.innerHeight) return show();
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
      start.addEventListener('click', play);
      // (the button looks pressed)
      start.addEventListener('pointerdown', function() { start.classList.add('start-pressed'); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(type) {
        start.addEventListener(type, function() { start.classList.remove('start-pressed'); });
      });
    },

    // Goes fullscreen (element: the game on a computer, else the whole page, in
    // landscape: Android turns the screen of a phone held upright. The game,
    // turned by the page until then, stays in place, but the keyboard of the
    // filter of the levels follows the screen: it would be sideways without this).
    // Returns a promise: true if the screen is in landscape.
    // A computer: Escape is left to the page (escape_key), or the browser
    // would leave the fullscreen when it closes the list of levels: an option
    // for Firefox and Safari, the Keyboard Lock API for Chrome and Edge. An
    // older browser: Escape leaves the fullscreen, always
    request: function(element) {
      var root  = element || document.documentElement;
      var enter = root.requestFullscreen || root.webkitRequestFullscreen;
      var lock = function() {
        if (element || !screen.orientation || !screen.orientation.lock) return false;
        return screen.orientation.lock('landscape').then(function() { return true; });
      };
      var in_fullscreen = XMotoMobile.app_fullscreen || !enter || document.fullscreenElement || document.webkitFullscreenElement;
      return new Promise(function(resolve) {
        resolve(in_fullscreen ? null : enter.call(root, element ? { keyboardLock: 'browser' } : { navigationUI: 'hide' }));
      }).catch(function(error) {
        if (error.name !== 'NotSupportedError') throw error;
        return enter.call(root); // (no keyboardLock on this system)
      }).then(function() {
        if (element && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(function() {});
        return lock();
      }).catch(function() { return false; });
    },

    // Escape in the game leaves the fullscreen, if nothing else took it: the
    // list of levels, open, closes; a watched replay is left (ReplayPlayer).
    // Not the repetition of the key that did it. (on the window: after them)
    escape_key: function(event) {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || !document.fullscreenElement) return;
      document.exitFullscreen().catch(function() {}); // (the browser already did)
    }
  };

  window.addEventListener('keydown', XMotoFullscreen.escape_key);
})();
