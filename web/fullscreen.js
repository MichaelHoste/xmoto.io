// The start screen and the fullscreen of XMoto.io (index.html), on a computer
// and on a phone (XMotoMobile, mobile.js: loaded after this file).
//
// The browsers only go fullscreen (and lock the landscape, Android) after a
// click, a tap or a key: "Click to play" (a computer: the game fullscreen) or
// "Tap to play" (a phone: the whole page) over the game, the level starts
// again from there
(function() {
  var XMotoFullscreen = window.XMotoFullscreen = {
    starting: false, // the start screen is shown: the level is a preview (Level#preview)

    // "Tap to play" over the game: the tap goes fullscreen (the whole page,
    // with the controls and the list of levels), then on_start(), once the
    // screen has turned (a phone held upright: the game stays upright until
    // then, it turns only once).
    // A computer: "Click to play", the click or a key (both are gestures for
    // the browser) puts the game (the container) fullscreen. Escape leaves
    // it, the button of the bar (or f) returns to it
    show_start_screen: function(container, on_start) {
      var mobile = XMotoMobile.enabled;
      var start  = document.createElement('div');
      start.className = 'start-screen';
      start.innerHTML =
        // (the logo of the page, #site-logo; a computer: it's above the game)
        (mobile ? '<div class="start-logo"><img src="web/images/logo.svg" alt="XMoto.io"><span class="site-logo-dot" aria-hidden="true"></span></div>' : '') +
        '<button class="start-play" type="button">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>' +
        '</button>' +
        '<div class="start-text">' + (mobile ? 'Tap' : 'Click') + ' to play</div>';
      container.appendChild(start);
      this.starting = true;
      document.documentElement.classList.add('starting'); // (the name of the level waits)

      var self = this;
      var show = function() {
        self.starting = false;
        if (mobile) XMotoMobile.layout();
        start.classList.add('start-hidden');
        document.documentElement.classList.remove('starting');
        setTimeout(function() { start.remove(); }, 400);
        on_start();
      };
      var play = function() {
        start.removeEventListener('click', play);
        document.removeEventListener('keydown', key, true);
        var ready = self.request(mobile ? null : container);
        if (!mobile || window.innerWidth > window.innerHeight) return show();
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
      if (!mobile) document.addEventListener('keydown', key, true);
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
