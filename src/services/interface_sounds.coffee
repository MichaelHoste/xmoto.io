# The sounds of the interface (the page, the bar, the list of levels), short
# and dry: the clicks of X-Moto's buttons (Button1, and Button3 for the lists),
# lower or higher, and a few notes made here. Nothing when the sound of the
# game is off.
#
#   InterfaceSounds.play('arrow')
class InterfaceSounds

  FILES = ['Button1', 'Button3']

  # clicks: a file (rate: its speed, so its pitch)
  # notes:  [Hz, delay (s)], each one with its length (s), its slide (the
  #         pitch at its end) and its soft octave (a bell)
  SOUNDS =
    arrow:      { clicks: [{ file: 'Button1', volume: 0.5 }] } # (previous / next level)
    tick:       { clicks: [{ file: 'Button3', volume: 0.6 }] } # (the list of levels: its sort, only the favorites)
    switch_on:  { clicks: [{ file: 'Button1', volume: 0.45, rate: 1.4 }] }
    switch_off: { clicks: [{ file: 'Button1', volume: 0.45, rate: 0.8 }] }
    open:         # the list of levels: 2 small knocks, going up
      notes:  [[620, 0], [820, 0.06]], type: 'sine', length: 0.04, slide: 0.9, volume: 0.12
    close:        # ... and going down
      notes:  [[820, 0], [620, 0.06]], type: 'sine', length: 0.04, slide: 0.9, volume: 0.12
    no_level:     # the end of the list: a soft low "bonk", going down
      notes:  [[196, 0], [146.8, 0.1]], type: 'triangle', length: 0.14, slide: 0.85, volume: 0.3
    favorite:     # 3 bright notes going up
      notes:  [[880, 0], [1318.5, 0.07], [1760, 0.14]], type: 'triangle', length: 0.42, octave: 0.18, volume: 0.16
    not_favorite: # 2 soft notes going down
      notes:  [[659.3, 0], [493.9, 0.09]], type: 'sine', length: 0.26, octave: 0.18, volume: 0.12

  @buffers: null # (file => its decoded sound)

  # Before the first click (each level calls it, only the first one loads)
  @load: (data_path) ->
    return if InterfaceSounds.buffers
    InterfaceSounds.buffers = {}
    context = EngineSound.audio_context()
    for file in FILES
      do (file) ->
        fetch("#{data_path}/Textures/Sounds/#{file}.ogg")
          .then((response) -> response.arrayBuffer())
          .then((data)     -> new Promise((resolve, reject) -> context.decodeAudioData(data, resolve, reject)))
          .then((buffer)   -> InterfaceSounds.buffers[file] = buffer)
          .catch(->) # (no click)
    return

  # (a sound that fails never stops the action of its button)
  @play: (name) ->
    return if Sounds.muted
    try
      InterfaceSounds.play_sound(name)
    catch error
      console.error("XMoto error: interface sound \"#{name}\" failed: #{error.message}")
    return

  @play_sound: (name) ->
    sound   = SOUNDS[name]
    context = EngineSound.audio_context()
    context.resume() if context.state == 'suspended' # (a click: the browser allows it)
    now = context.currentTime + 0.005

    InterfaceSounds.play_click(context, click, now) for click in sound.clicks || []
    for [pitch, delay] in sound.notes || []
      InterfaceSounds.play_note(context, sound, pitch, sound.volume, now + delay)
      InterfaceSounds.play_note(context, sound, pitch * 2, sound.volume * sound.octave, now + delay) if sound.octave
    return

  @play_click: (context, click, now) ->
    buffer = InterfaceSounds.buffers?[click.file]
    return if !buffer
    source = context.createBufferSource()
    gain   = context.createGain()
    source.buffer             = buffer
    source.playbackRate.value = click.rate || 1
    gain.gain.value           = click.volume
    source.connect(gain)
    gain.connect(context.destination)
    source.start(now)

  @play_note: (context, { type, length, slide }, pitch, volume, time) ->
    oscillator = context.createOscillator()
    gain       = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(pitch, time)
    oscillator.frequency.exponentialRampToValueAtTime(pitch * slide, time + length) if slide
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(volume, time + Math.min(0.008, length / 10))
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(time)
    oscillator.stop(time + length + 0.02)

window.InterfaceSounds = InterfaceSounds if typeof window != 'undefined' # (index.html, web/)
