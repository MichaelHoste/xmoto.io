class Level

  constructor: (renderer, options) ->
    @renderer = renderer
    @options  = options
    @time     = 0 # ms since the first frame of the level, clock for the game
    @speed    = 1 # (watched replays: ReplayPlayer, ×0.5 to ×3)
    @paused   = false
    @silent   = false # (ReplayPlayer moves in time: no sound)

    window.level = @ # to get access through console

    @show_loading()

    # Context
    @debug_ctx   = $('#xmoto-debug')[0].getContext('2d') # Debug canvas to validate physics shapes/joints (?debug=true&debug_physics=true)
    @stage       = new PIXI.Container()
    @stage.label = @options.container # id of div

    # Debug
    @init_debug_physics()
    @init_devtools()

    # Level independant objects
    @assets    = new Assets(this)
    @camera    = new Camera(this)
    @physics   = new Physics(this)
    @input     = new Input(this)
    @listeners = new Listeners(this)
    @moto      = @new_player_moto()

    # Level dependent objects
    @infos        = new Infos(this)
    @replacements = new Replacements(this)
    @layers       = new Layers(this)
    @animations   = new SpriteAnimations(this) # frames of the animated sprites of the theme
    @sky          = new Sky(this)
    @blocks       = new Blocks(this)
    @limits       = new Limits(this)
    @script       = new Script(this)
    @entities     = new Entities(this)
    @particle_sources = new ParticleSources(this) # smoke, fire, sparkles, stars, debris
    @zones        = new Zones(this)
    @physics_blocks = new PhysicsBlocks(this)
    @sounds       = new Sounds(this)
    @scene        = new GameScene(this) # rules of the level while it's played (script, events...)
    @time_panel   = new TimePanel(this)
    @replay_player = new ReplayPlayer(this) # (a watched replay: like a video)
    @touch_controls = new TouchControls(this) # (a phone: options.mobile)
    @finish_panel   = new FinishPanel(this) # (the end of the level: try again, next level...)

    # The run of the player, recorded as an X-Moto replay (.rpl)
    @recorder = new ReplayRecorder(this)

    # Ghosts: the replays of the options (world record...) and the best run of
    # the player (LocalRecords)
    @ghosts        = new Ghosts(this)
    @personal_best = null # best time of the player on this level (hundredths)

    # Manage fullscreen on/off
    @bind_fullscreen()

  # The bike of the player. With options.check_replay (an OfficialReplay), it
  # follows the replay while the level is played normally: the replay check
  # (test/replays) compares what the level does with what the replay recorded
  new_player_moto: ->
    replay = @options.check_replay
    if replay
      new Moto(this, false, => new ReplayBikePhysics(replay, { check: true, penalties: => @scene.penalties }))
    else
      new Moto(this)

  load_from_file: (filename, callback) ->
    @file = filename
    @personal_loading = Promise.all([@load_personal_best(filename), @load_world_record()])
    @assets.parse_theme( =>
      $.ajax({
        type:     "GET",
        url:      "#{@options.data_path}/Levels/#{filename}",
        dataType: "xml",
        success:  (xml) -> @load_level(xml, callback)
        context:  @
      })
    )

  load_level: (xml, callback) ->
    @infos       .parse(xml)
    @replacements.parse(xml)
    @sky         .parse(xml)
    @layers      .parse(xml)
    @blocks      .parse(xml)
    @limits      .parse(xml)
    @script      .parse(xml)
    @entities    .parse(xml)
    @physics_blocks.parse(xml)
    @zones       .parse(xml)
    @sounds      .parse(xml)

    @sky     .load_assets()
    @blocks  .load_assets()
    @limits  .load_assets()
    @entities.load_assets()
    @particle_sources.load_assets()
    @moto    .load_assets()
    @ghosts  .load_assets()
    @time_panel.load_assets()

    @script.load( =>
      @sounds.load_assets() # (with the sounds of the script)
      @assets.misc.push('Arrow.png')
      @assets.load(=> @personal_loading.then(-> callback()))
    )

  # The best run of the player on this level (LocalRecords): its time and,
  # when the level is played, its ghost
  load_personal_best: (file) ->
    return Promise.resolve() if !@options.local_records || @options.check_replay
    LocalRecords.get(file).then((record) =>
      return if !record
      @personal_best = record.time
      return if !@options.playable
      OfficialReplay.parse(record.rpl).then((replay) => @ghosts.set_personal(replay))
    ).catch((error) ->
      console.warn("XMoto warning: the best run of the player can't be read (#{error.message}).")
    )

  # The world record of the level (options.world_record.replay): its ghost
  # when the level is played, loaded once its switch is on (Ghosts.enabled)
  load_world_record: ->
    url = @options.world_record?.replay
    return Promise.resolve() if !url || !@options.playable || @options.check_replay || !Ghosts.enabled.record
    @record_loading ?= OfficialReplay.load(url).then((replay) => @ghosts.set_record(replay)).catch((error) ->
      console.warn("XMoto warning: the world record can't be read (#{error.message}).")
    )

  # A finished run better than the best one of the player: kept with its
  # replay (LocalRecords), and its ghost replaces the previous one
  save_personal_best: (recorder) ->
    return if !@options.local_records || !recorder.savable()
    time = recorder.finish_time
    return if @personal_best? && @personal_best <= time

    @personal_best = time
    player = LocalRecords.player_name()
    recorder.file(player).then((rpl) =>
      LocalRecords.save({ file: @file, level_id: @infos.identifier, time: time, date: new Date().toISOString(), player: player, rpl: rpl })
      OfficialReplay.parse(rpl).then((replay) => @ghosts.set_personal(replay) if window.xmoto_level == this)
    ).catch((error) ->
      console.error("XMoto error: the replay of the run can't be saved (#{error.message}).")
    )

  init: ->
    @sky      .init()
    @layers   .init()
    @blocks   .init()
    @limits   .init()
    @entities .init()
    @particle_sources.init()
    @sounds   .init()
    @blocks   .init_dynamic_states()
    @collision = @build_collision_system()
    @ghosts   .init() # ghosts are drawn behind the player
    @moto     .init()
    @physics  .init()
    @physics_blocks.init([@moto])
    @input    .init()
    @camera   .init()
    @scene    .init() # script: OnLoad()

    @time_panel.init()
    @replay_player.init()
    @touch_controls.init()
    @enter_fullscreen() if @fills_window()
    Level.end_welcome() if Level.arrived # (another level)
    Level.arrived = true

    @hide_loading()
    @show_level_name()

  # Another level is loaded: this one stops its music, sounds and keys
  destroy: ->
    @input .destroy()
    @sounds.destroy()
    @replay_player.destroy()
    @touch_controls.destroy()
    @finish_panel.hide()
    Constants.default_scale = @original_scale if @fullscreen # (the next level starts from the scale of the page)

  # Lines touched by the wheels (Scene::_GenerateLevel and Block::loadToPlay of X-Moto)
  build_collision_system: ->
    F      = Math.fround
    limits = @limits.player
    grip   = F(Constants.physics.bike_wheelblock_grip)

    # Blocks in the order of X-Moto: the blocks of the level, then the 4 blocks
    # around the limits (Level::addLimits)
    blocks = []
    for block in @blocks.in_file_order
      blocks.push(
        block:      block
        vertices:   ({ x: F(F(block.position.x) + F(v.x)), y: F(F(block.position.y) + F(v.y)) } for v in block.vertices)
        collision:  !block.position.background && (block.position.layerid ? -1) == -1
        dynamic:    block.dynamic_state.dynamic
        grip:       if isNaN(block.physics.grip) then 20.0 else block.physics.grip
      )

    for vertices in Level.border_blocks(limits)
      blocks.push(vertices: vertices, collision: true, dynamic: false, grip: 20.0)

    # Dimensions: the limits and every block
    min_x = F(limits.left)
    max_x = F(limits.right)
    min_y = F(limits.bottom)
    max_y = F(limits.top)
    for block in blocks
      for vertex in block.vertices
        min_x = Math.min(min_x, vertex.x)
        min_y = Math.min(min_y, vertex.y)
        max_x = Math.max(max_x, vertex.x)
        max_y = Math.max(max_y, vertex.y)

    collision = new CollisionSystem(min_x, min_y, max_x, max_y)
    @entities.init_grid(collision)

    for block in blocks when block.collision
      block_grip = F(F(F(block.grip) * grip) / 20.0)
      vertices   = block.vertices
      lines      = for vertex, i in vertices
        next = vertices[(i + 1) % vertices.length]
        [vertex.x, vertex.y, next.x, next.y, block_grip]

      if block.dynamic
        block.block.dynamic_state.collision = collision.define_dynamic_block(@blocks.dynamic_lines(block.block, block_grip))
      else
        collision.define_line(line...) for line in lines

    # limits of the level (the bike is inside)
    collision.define_line(limits.left,  limits.top,    limits.left,  limits.bottom, grip)
    collision.define_line(limits.left,  limits.bottom, limits.right, limits.bottom, grip)
    collision.define_line(limits.right, limits.bottom, limits.right, limits.top,    grip)
    collision.define_line(limits.right, limits.top,    limits.left,  limits.top,    grip)

    collision

  # Level::addLimits: blocks of 20m around the limits (vertices in floats)
  @border_blocks: (limits) ->
    F      = Math.fround
    margin = 20
    left   = F(limits.left)
    right  = F(limits.right)
    top    = F(limits.top)
    bottom = F(limits.bottom)
    point  = (x, y) -> { x: F(x), y: F(y) }

    [
      [point(left - margin, top + margin),    point(right + margin, top + margin),       point(right, top),                    point(left, top)]
      [point(right, bottom),                  point(right + margin, bottom - margin),    point(left - margin, bottom - margin), point(left, bottom)]
      [point(left, top),                      point(left, bottom),                       point(left - margin, bottom - margin), point(left - margin, top + margin)]
      [point(right, top),                     point(right + margin, top + margin),       point(right + margin, bottom - margin), point(right, bottom)]
    ]

  # frame_time: given by requestAnimationFrame
  # The clock of the game (@time) goes with the frames, at @speed, and stands
  # still when @paused (the player of the watched replays: ReplayPlayer)
  update: (frame_time) ->
    @last_frame_time ?= frame_time
    @time += (frame_time - @last_frame_time) * @speed if !@paused
    @last_frame_time = frame_time

    @replay_player.seek_pending()
    @physics.update()
    @camera.compute_aabb()

    @sky      .update()
    @layers   .update()
    @limits   .update()
    @entities .update()
    @sounds   .update()
    @camera   .update()
    @blocks   .update()
    @particle_sources.render(@physics.alpha)
    @moto     .update() if @options.playable
    @ghosts   .update()
    @scene    .messages.render()
    @scene    .arrow.render()
    @time_panel.render()
    @replay_player.update()
    @touch_controls.update()

    Level.end_welcome() if !Level.welcomed && @options.playable && @moto.riding()

  show_loading: ->
    $(@options.loading).show()

  hide_loading: ->
    $(@options.loading).hide()

  show_level_name: ->
    selector = $(@options.level_name)
    selector.text(@infos.name)

    # Force animation refresh
    selector.removeClass('fade-out')
    selector[0].offsetWidth
    selector.addClass('fade-out')

  # The level as it was at the start (blocks and entities moved by the
  # script, strawberries...)
  reset_level_state: ->
    for block in @blocks.blocks when block.dynamic_state?.moved
      for mesh in [block.graphics].concat(polygon.graphics for polygon in block.edges.polygons when polygon.graphics)
        mesh.pivot.set(0, 0)
        mesh.position.set(0, 0)
        mesh.rotation = 0

    @blocks.init_dynamic_states()
    @entities.reset()
    @particle_sources.reset()
    @collision = @build_collision_system()

  restart: ->
    @finish_panel.hide()
    @touch_controls.show()
    @recorder = new ReplayRecorder(this)
    @reset_level_state()

    @ghosts.reload()

    @moto.destroy()
    @moto = @new_player_moto()
    @moto.init()
    @physics_blocks.reset([@moto])

    @camera.restart()
    @scene.restart()

  # Back to the start of a watched replay (ReplayPlayer going back in time):
  # like restart, but the bikes keep their sprites (no blink)
  rewind: ->
    @reset_level_state()
    @ghosts.rewind()
    @moto.rewind()
    @physics_blocks.reset([@moto])
    @camera.restart()
    @scene.restart()

  # Back to the last checkpoint after a death (Scene::playToCheckpoint): the
  # time goes on, and this run can't be saved anymore
  restart_at_checkpoint: (position, direction) ->
    @recorder.no_saving = true
    @touch_controls.show()

    @scene.player().revive_at(position, direction)
    @camera.init_camera()

  init_debug_physics: ->
    if Constants.debug_physics
      $("#{@options.container} > canvas").hide()
      $('#xmoto-debug').show()

  # To debug the stage in Chrome: https://pixijs.io/devtools/
  init_devtools: ->
    window.__PIXI_DEVTOOLS__ =
      stage:    @stage
      renderer: @renderer

  # (a phone: the whole page, with the controls and the list of levels)
  toggle_fullscreen: ->
    if Level.fullscreen_element()
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)
    else if window.XMotoFullscreen # (a phone: the landscape again; a computer: Escape)
      XMotoFullscreen.request(if @options.mobile then null else $(@options.container)[0])
    else
      element = if @options.mobile then document.documentElement else $(@options.container)[0]
      (element.requestFullscreen || element.webkitRequestFullscreen)?.call(element)

  @fullscreen_element: ->
    document.fullscreenElement || document.webkitFullscreenElement

  # The logo, the links and the keys over the game of a visitor who arrives (a computer,
  # fullscreen.js) leave for good: the first ride, another level
  @end_welcome: ->
    Level.welcomed = true
    document.documentElement.classList.add('welcomed')

  # A computer: the game in the window or in the page (fullscreen.js)
  toggle_wide: ->
    window.XMotoFullscreen?.toggle_wide()

  # The game fills the window: in fullscreen, on a phone, or "wide" on a computer
  fills_window: ->
    !!(Level.fullscreen_element() || @options.mobile || window.XMotoFullscreen?.wide)

  bind_fullscreen: ->
    @bind_fullscreen_double_click()
    @bind_fullscreen_change()

  # A double click on the game, not on what is over it (the buttons, the bar,
  # the panel of the end...). Its first click too: a button that closes what it's
  # on (Try again) leaves the second one to the game, sometimes in
  # another level (Level.game_clicked)
  bind_fullscreen_double_click: ->
    $(@options.container).off('.double-click') # unbind if level changed to avoid binding several times
    return if @options.mobile # (2 taps on the controls)
    on_game = (event) -> $(event.target).is('canvas, .rp-player, .rp-screen') # (the layers of ReplayPlayer over it)
    $(@options.container).on('click.double-click', (event) ->
      Level.game_clicked = on_game(event) if event.originalEvent?.detail == 1
    ).on('dblclick.double-click', (event) =>
      @toggle_fullscreen() if Level.game_clicked && on_game(event)
    )

  # The game fills the window or goes back in the page (the fullscreen, t on
  # a computer); the window is resized (the zoom of the browser changes the
  # size of the screen in pixels of the page): the game follows
  bind_fullscreen_change: ->
    fit_window = => if @fills_window() then @enter_fullscreen() else @exit_fullscreen()
    $(document).off('fullscreenchange webkitfullscreenchange mozfullscreenchange MSFullscreenChange') # unbind if level changed to avoid binding several times
               .on('fullscreenchange webkitfullscreenchange mozfullscreenchange MSFullscreenChange', fit_window)
    # (xmoto-layout: mobile.js lays out the page again, turned or not;
    # fullscreen.js, the game in the window or in the page)
    $(window).off('.xmoto').on('resize.xmoto xmoto-layout.xmoto', fit_window)

  enter_fullscreen: ->
    if !@fullscreen
      @fullscreen      = true
      @original_width  = @options.width
      @original_height = @options.height
      @original_scale  = Constants.default_scale
    @fit_fullscreen()

  # The size of the window (in pixels of the page; a phone: the size of the
  # container, laid out by mobile.js), the scale of the camera in proportion
  # (the same part of the level is seen)
  fit_fullscreen: ->
    container = $(@options.container)[0]
    width  = if @options.mobile then container.clientWidth  else window.innerWidth
    height = if @options.mobile then container.clientHeight else window.innerHeight
    return if !width || !height
    @resize(width, height)

    # (a phone held upright, the preview: as high as X-Moto's screen, or the
    # parallax layers would show their ends)
    upright = @preview() && height > width
    ratio   = height / @original_height
    ratio   = Math.min(ratio, width / @original_width) if !upright
    Constants.default_scale = { x: @original_scale.x * ratio, y: @original_scale.y * ratio }
    @camera.scale.x = Constants.default_scale.x
    @camera.scale.y = Constants.default_scale.y
    @camera.previous = null

  # The level is only a preview, behind the start screen (fullscreen.js): only the
  # bike, at the center and closer (Camera), without the clock, the messages and
  # the ghosts
  preview: ->
    !!window.XMotoFullscreen?.starting

  exit_fullscreen: ->
    return if !@fullscreen || @options.mobile # (a phone: the whole screen anyway)
    @fullscreen = false
    @resize(@original_width, @original_height)
    Constants.default_scale = @original_scale
    @camera.scale.x = @original_scale.x
    @camera.scale.y = @original_scale.y
    @camera.previous = null

  resize: (width, height) ->
    return if width == @options.width && height == @options.height
    @renderer.resize(width, height)
    @options.width  = width
    @options.height = height

    debug_canvas = $('#xmoto-debug')[0]
    if debug_canvas
      debug_canvas.width   = width
      debug_canvas.height  = height
      @debug_ctx.lineWidth = 0.03 # must be redefined
