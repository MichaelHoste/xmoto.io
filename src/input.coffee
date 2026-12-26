class Input

  constructor: (level) ->
    @level  = level
    @assets = level.assets

  init: ->
    @disable_scroll()

    $(window)  .on('blur',    @release_keys) # leaving the window (or changing tab)
    $(document).on('keydown', @keydown)
    $(document).on('keyup',   @keyup)

  destroy: ->
    $(window)  .off('blur',    @release_keys)
    $(document).off('keydown', @keydown)
    $(document).off('keyup',   @keyup)

  release_keys: =>
    @up    = false
    @down  = false
    @left  = false
    @right = false
    @space = false
    @level.touch_controls?.release() # (the fingers on the screen too)

  disable_scroll: ->
    keys = [37, 38, 39, 40, 32] # left, up, right, down, spacebar

    preventDefault = (e) ->
      e = e || window.event
      if e.preventDefault
        e.preventDefault()
      else
        e.returnValue = false

    keydown = (e) ->
      for i in keys
        if e.keyCode == i
          preventDefault(e)
          return

    document.onkeydown = keydown

  keydown: (event) =>
    code = event.which || event.keyCode

    # keys of the script of the level (Game.SetKeyHook): letters and digits
    if (code >= 48 && code <= 57) || (code >= 65 && code <= 90)
      @level.scene.key_pressed(String.fromCharCode(code)) if !event.originalEvent?.repeat

    switch(code)
      when 38
        @up = true
      when 40
        @down = true
      when 37
        @left = true
      when 39
        @right = true
      when 32
        @space = true if !event.originalEvent?.repeat # one direction change per press
      when 13 # enter
        @level.need_to_restart = true
      when 8 # backspace: back to the last checkpoint
        if !$(':input').is(':focus')
          @level.scene.play_to_checkpoint()
          event.preventDefault()
      when 70 # f
        if !$(':input').is(':focus')
          if !event.ctrlKey && !event.metaKey && !event.altKey
            @level.toggle_fullscreen()
            event.preventDefault()
      when 84 # t: the game in the window or in the page (the key is left to a script that uses it)
        if !$(':input').is(':focus') && !event.ctrlKey && !event.metaKey && !event.altKey
          @level.toggle_wide() if !@level.scene.key_hooks.some((hook) -> hook.key == 'T')

  keyup: (event) =>
    switch(event.which || event.keyCode)
      when 38
        @up = false
      when 40
        @down = false
      when 37
        @left = false
      when 39
        @right = false
