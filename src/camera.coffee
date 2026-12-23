# Camera of the original X-Moto (src/xmscene/Camera.cpp): it looks 1.7m ahead
# of the bike in its direction, swings faster when the bike changes direction,
# zooms out at high speed ("active zoom"), and follows the knee of the rider
# when he dies, while the screen gets darker.
class Camera

  HORIZONTAL_OFFSET  = 1.7  # normal_hoffset (look ahead)
  VERTICAL_OFFSET    = 2.0  # normal_voffset (with a sideways gravity)
  CAMERA_OFFSET_X    = 0.6  # CAMERA_OFFSETX_DEFAULT
  CAMERA_OFFSET_Y    = 0.0  # CAMERA_OFFSETY_DEFAULT
  SMOOTHNESS         = 0.5  # CAMERA_SMOOTHNESS
  MOVE_SPEED         = 0.01 # v_move_camera_max
  MOVE_SPEED_FAST    = 0.05 # after a direction change
  START_GRAVITY      = { x: 0, y: -9.81 } # first position, whatever the script set (Camera::prepareForNewLevel)
  ZOOM_DEFAULT       = 0.24 # height of the screen = 2 / zoom (meters)
  ZOOM_NO_AUTOZOOM   = 0.195
  PREVIEW_ZOOM       = 1.5  # behind the start screen (Level#preview)
  ROTATION_SPEED     = 1.0  # degrees per frame of X-Moto (50 frames per second)
  ZOOM_FAR           = 0.18
  ZOOM_SPEED         = 0.0004
  SPEED_ZOOM_OUT     = 24.0 # km/h (BikePhysics.linear_velocity)
  SPEED_ZOOM_IN      = 15.0
  ZOOM_DELAY         = 1000 # ms above/below these speeds before zooming
  SHADE_ALPHA        = 150 / 255 # dark screen after death
  SHADE_TIME         = 0.3       # seconds

  constructor: (level) ->
    @level   = level
    @options = level.options

    # level unities * scale = pixels
    @scale =
      x: Constants.default_scale.x
      y: Constants.default_scale.y

    @aabb = new AABB()
    @reset()

  # Camera::prepareForNewLevel
  reset: ->
    @zoom           = ZOOM_DEFAULT # m_fScale (Constants.default_scale is the scale at this zoom)
    @use_zoom       = Constants.automatic_scale # active zoom (until a script changes the zoom)
    @offset         = { x: CAMERA_OFFSET_X, y: CAMERA_OFFSET_Y } # m_cameraOffsetX/Y
    @reset_rotation()
    @manual_factor ?= 1.0          # mouse wheel
    @shift          = { x: 0, y: 0 } # m_fCurrentHorizontal/VerticalScrollShift
    @recenter_fast  = true
    @previous_dir   = null
    @death_offset   = null
    @death_time     = null
    @zoom_timer_in  = 0
    @zoom_timer_out = 0
    @active_zoom    = 'none'
    @shade.alpha    = 0 if @shade
    @snap           = true # the first position is not smoothed, with START_GRAVITY (setScroll(false))

  init: ->
    if Constants.manual_scale && Constants.debug # (the zoom with the mouse wheel: debug mode only)
      @init_scroll()

    if Constants.debug_culling
      @culling = new PIXI.Graphics()
      @culling.label = 'culling (window)'
      @culling.alpha = 0.2
      @level.layers.translate_layer.addChild(@culling)

    # Dark screen after death (GameRenderer::_RenderScreenShadow)
    @shade = new PIXI.Graphics()
    @shade.label = 'death shade'
    @shade.rect(0, 0, 1, 1).fill(0x000000)
    @shade.alpha = 0
    @level.stage.addChild(@shade)

    @move()
    @compute_aabb()

  restart: ->
    @reset()
    @move()

  # Camera::initCamera (checkpoint): offset and zoom, the rotation stays
  init_camera: ->
    @offset       = { x: CAMERA_OFFSET_X, y: CAMERA_OFFSET_Y }
    @zoom         = if @use_zoom then ZOOM_DEFAULT else ZOOM_NO_AUTOZOOM
    @death_offset = null
    @death_time   = null
    @shade.alpha  = 0 if @shade
    @previous     = null
    @reset_active_zoom()

  reset_rotation: ->
    @rotation         = 0.0 # degrees
    @desired_rotation = 0.0
    @rotation_speed   = ROTATION_SPEED

  # SCRIPTS (Game.CameraZoom, CameraMove, SetCameraPosition, CameraRotate...)

  # Camera::desactiveActionZoom
  stop_active_zoom: ->
    if @use_zoom
      @use_zoom = false
      @zoom     = ZOOM_NO_AUTOZOOM

  script_zoom: (zoom) ->
    @stop_active_zoom()
    @zoom = Math.max(0, @zoom + zoom)

  script_move: (x, y) ->
    @stop_active_zoom()
    @offset.x += x
    @offset.y += y

  # Camera::setCameraPosition: the camera is at (x, y), and then follows the bike from there
  script_set_position: (x, y) ->
    @stop_active_zoom()
    base = @base_position()
    @offset.x = -base.x + @shift.x + x
    @offset.y = -base.y + @shift.y + y

  set_desired_rotation: (angle) ->
    @desired_rotation = angle * 180.0 / Math.PI

  set_rotation_speed: (speed) ->
    @rotation_speed = speed * 180.0 / Math.PI

  # Camera::adaptRotationAngleToGravity
  adapt_rotation_to_gravity: ->
    gravity = @active_object().physics.gravity

    if gravity.x == 0.0
      @desired_rotation = if gravity.y > 0 then 180.0 else 0.0
      return

    v_x = gravity.x
    v_y = -gravity.y

    angle = if v_x > 0.0
      if v_y > 0.0 then Math.atan(v_y / v_x) else -Math.atan(-v_y / v_x)
    else
      if v_y > 0.0 then Math.PI - Math.atan(v_y / -v_x) else Math.PI + Math.atan(-v_y / -v_x)

    angle = angle * 180.0 / Math.PI - 90.0
    @desired_rotation = Math.trunc(angle + 360.0) % 360

  # Camera::guessDesiredAngleRotation (X-Moto turns at each frame: half the speed per step)
  update_rotation: ->
    speed = @rotation_speed / 2

    if Math.abs(@desired_rotation - @rotation) <= speed * 3.0
      @rotation = @desired_rotation
      return

    if @desired_rotation < 0.0
      @desired_rotation = Math.trunc(@desired_rotation) % 360 + 360
    else if @desired_rotation >= 360.0
      @desired_rotation = Math.trunc(@desired_rotation) % 360

    diff = if @rotation > @desired_rotation then @rotation - @desired_rotation else @rotation - @desired_rotation + 360.0

    # rotate in the fastest way
    @rotation = if diff <= 180.0 then @rotation - speed + 360.0 else @rotation + speed + 360.0
    @rotation -= Math.trunc(@rotation / 360) * 360.0
  active_object: ->
    if @level.options.playable
      @level.moto
    else
      @level.ghosts.player.moto

  # The followed rider died (Camera::setPlayerDead)
  player_dead: (moto) ->
    return if moto != @active_object()
    knee          = moto.knee_position()
    center        = moto.physics.state.center
    @death_offset = { x: Math.fround(center.x - knee.x), y: Math.fround(center.y - knee.y) }
    @death_time   = @level.time
    @previous     = null # (it follows the knee now, not the center of the bike)

  # What the camera adds to the position of the bike (look ahead, scripts, death)
  shift_x: -> @offset.x - @shift.x + (@death_offset?.x || 0)
  shift_y: -> @offset.y - @shift.y + (@death_offset?.y || 0)

  remember: ->
    previous          = @previous ?= { shift: {}, scale: {} }
    previous.shift.x  = @shift_x()
    previous.shift.y  = @shift_y()
    previous.scale.x  = @scale.x
    previous.scale.y  = @scale.y
    previous.rotation = @rotation

  # (radians for the rotation)
  drawn_scale: ->
    return @scale if !@previous
    physics = @level.physics
    { x: physics.between(@previous.scale.x, @scale.x), y: physics.between(@previous.scale.y, @scale.y) }

  drawn_rotation: ->
    rotation = @rotation * Math.PI / 180
    return rotation if !@previous
    @level.physics.between_angles(@previous.rotation * Math.PI / 180, rotation)

  # Every step of physics (Camera::setScroll, 100 times per second like StateScene::update)
  move: ->
    moto = @active_object()
    return if !moto || !moto.physics

    dir     = moto.physics.dir
    gravity = if @snap then START_GRAVITY else moto.physics.gravity

    @update_rotation()

    @recenter_fast = true if @previous_dir? && @previous_dir != dir
    @previous_dir  = dir
    move_max       = if @recenter_fast then MOVE_SPEED_FAST else MOVE_SPEED

    @update_death_offset() if moto.dead && @death_offset

    # guessDesiredCameraPosition: look ahead, in the direction of the bike
    desired_x = gravity.y * HORIZONTAL_OFFSET / 9.81
    desired_x = -desired_x if dir == -1
    desired_y = gravity.x * VERTICAL_OFFSET / 9.81
    desired_y = -desired_y if dir == 1
    desired_x = Math.max(-HORIZONTAL_OFFSET, Math.min(HORIZONTAL_OFFSET, desired_x))
    desired_y = Math.max(-VERTICAL_OFFSET,   Math.min(VERTICAL_OFFSET,   desired_y))

    @update_zoom(moto) if @use_zoom

    @recenter_fast = false if Math.abs(desired_x - @shift.x) < move_max

    for [axis, desired] in [['x', desired_x], ['y', desired_y]]
      if desired != @shift[axis]
        d = desired - @shift[axis]
        if Math.abs(d) < 0.01 || @snap
          @shift[axis] = desired
        else
          @shift[axis] += move_max * d * SMOOTHNESS

    @previous = null if @snap
    @snap     = false

    zoom     = @zoom * @manual_factor
    zoom    *= PREVIEW_ZOOM if @level.preview() && @options.width > @options.height # (upright: already close)
    @scale.x = Constants.default_scale.x * zoom / ZOOM_DEFAULT
    @scale.y = Constants.default_scale.y * zoom / ZOOM_DEFAULT

    @compute_aabb()

  # The death offset fades (with the same conditions as X-Moto)
  update_death_offset: ->
    o = @death_offset

    if o.x != 0.0 && o.y != 0.0
      if Math.abs(o.x) > 0.015
        o.x += if o.x > 0.0 then -0.01 else 0.01
      else
        o.x = 0.0

    if o.y != 0.0
      if Math.abs(o.x) > 0.015
        o.y += if o.y > 0.0 then -0.01 else 0.01
      else
        o.y = 0.0

  # Camera::guessDesiredCameraZoom (once per step)
  update_zoom: (moto) ->
    speed = moto.physics.linear_velocity()

    if speed > SPEED_ZOOM_OUT
      @zoom_timer_out += 10
      @zoom_timer_in   = 0
      @active_zoom     = 'out' if @zoom_timer_out > ZOOM_DELAY
    else if speed < SPEED_ZOOM_IN
      @zoom_timer_in  += 10
      @zoom_timer_out  = 0
      @active_zoom     = 'in' if @zoom_timer_in > ZOOM_DELAY
    else
      @reset_active_zoom()

    switch @active_zoom
      when 'in'
        if @zoom <= ZOOM_DEFAULT then @zoom += ZOOM_SPEED else @reset_active_zoom()
      when 'out'
        if @zoom >= ZOOM_FAR then @zoom -= ZOOM_SPEED else @reset_active_zoom()

  reset_active_zoom: ->
    @zoom_timer_in  = 0
    @zoom_timer_out = 0
    @active_zoom    = 'none'

  update: ->
    if Constants.debug_physics
      ctx = @level.debug_ctx

      ctx.save()

      ctx.translate(@options.width/2, @options.height/2) # Center of canvas
      ctx.scale(@scale.x, @scale.y)                      # Scale (zoom)
      ctx.translate(-@target().x, -@target().y)          # Camera on moto

      @level.physics.draw()

      ctx.restore()
    else
      t        = @target()
      zoomed   = @drawn_scale()
      rotation = @drawn_rotation()

      @update_shade()

      @level.layers.scale_layer.x = @options.width  / 2
      @level.layers.scale_layer.y = @options.height / 2

      @level.layers.scale_layer.scale.x = zoomed.x
      @level.layers.scale_layer.scale.y = -zoomed.y
      @level.layers.scale_layer.rotation = -rotation # (rotation of the camera by the scripts)

      @level.layers.translate_layer.x = -t.x
      @level.layers.translate_layer.y = t.y

      # Parallax layers (GameRenderer::_RenderLayer): the top left corner of
      # the screen, seen from the top left corner of the level, moved by the
      # offsets of the layer. A layer close to the main one (offsets between 0.3
      # and 1.7) has the zoom of the camera, the others the default zoom.
      left        = @level.limits.player.left # (Level::LeftLimit, TopLimit)
      top         = @level.limits.player.top
      aabb_factor = if Constants.debug_culling then 0.6 else 1.0

      for parallax, i in @level.layers.list
        scale_layer     = @level.layers.parallax_scale_layers[i]
        translate_layer = @level.layers.parallax_translate_layers[i]

        near  = 0.3 < parallax.x < 1.7 && 0.3 < parallax.y < 1.7
        scale = if near then zoomed else Constants.default_scale
        half  = @screen_half_size(scale, rotation)

        # Camera of the layer: the screen at the top left corner of the level
        # (offset 0), or where it is (offset 1)
        x = left + half.x + parallax.x * (t.x - half.x - left)
        y = top  - half.y + parallax.y * (t.y + half.y - top)

        scale_layer.x        = @options.width  / 2
        scale_layer.y        = @options.height / 2
        scale_layer.scale.x  =  scale.x
        scale_layer.scale.y  = -scale.y
        scale_layer.rotation = -rotation
        translate_layer.x    = -x
        translate_layer.y    =  y

        # What the layer shows (for the blocks drawn)
        hw = half.x * aabb_factor
        hh = half.y * aabb_factor
        parallax.camera_aabb ?= new AABB()
        parallax.camera_aabb.set(x - hw, y - hh, x + hw, y + hh)

      # Opaque culling to see where sprites are "filtered out"
      if Constants.debug_culling
        size_x = @options.width  /  @scale.x * 0.6
        size_y = @options.height / -@scale.y * 0.6

        @culling.clear()
        @culling.rect(-size_x/2, -size_y/2, size_x, size_y)
        @culling.fill(0x333333)

        @culling.x = t.x
        @culling.y = -t.y

  # Dark screen, 0.3s after the death of the rider
  update_shade: ->
    @shade.width  = @options.width
    @shade.height = @options.height

    if @death_time? && @active_object().dead
      @shade.alpha = SHADE_ALPHA * Math.min(1, (@level.time - @death_time) / 1000 / SHADE_TIME)
    else
      @shade.alpha = 0

  # Half the size of the screen in meters at a scale (pixels per meter), like
  # X-Moto's box of the screen (GameRenderer::calculateCameraScaleAndScreenAABB):
  # 2 opposite corners turned by the rotation of the camera
  screen_half_size: (scale, rotation) ->
    x = @options.width  / (2 * Math.abs(scale.x))
    y = @options.height / (2 * Math.abs(scale.y))
    return { x: x, y: y } if rotation == 0

    a      = Math.abs(rotation)
    r      = Math.sqrt(x * x + y * y)
    alpha  = Math.asin( y / r)
    alpha2 = Math.asin(-y / r)

    if a < Math.PI / 2 || (a > Math.PI && a < 1.5 * Math.PI)
      { x: Math.abs(Math.cos(alpha2 + a) * r), y: Math.abs(Math.sin(alpha + a) * r) }
    else
      { x: Math.abs(Math.cos(alpha + a) * r), y: Math.abs(Math.sin(alpha2 + a) * r) }

  # The screen of X-Moto at 4:3 (where the levels were made), at our scale and
  # centered on the camera like ours, in pixels of our screen: 2 / ZOOM_DEFAULT
  # meters high (800x600 at 72 pixels per meter, bigger in fullscreen). The
  # sky is drawn on it (Sky#draw_layer)
  xmoto_screen: ->
    height = 2 / ZOOM_DEFAULT * Constants.default_scale.x
    width  = height * 4 / 3
    { x: (@options.width - width) / 2, y: (@options.height - height) / 2, width: width, height: height }

  # Position of the camera (Camera::getCameraPositionX/Y): the bike (or the
  # knee of its dead rider) plus the look ahead, between the last 2 steps
  target: ->
    bike = @followed_position()
    return bike if @level.preview()
    shift = { x: @shift_x(), y: @shift_y() }
    shift = @level.physics.between_points(@previous.shift, shift) if @previous
    { x: bike.x + shift.x, y: bike.y + shift.y }

  followed_position: ->
    moto = @active_object()
    if moto.dead && @death_offset then moto.knee_position(true) else moto.position()

  # The bike, or the knee of its dead rider (-m_Scroll without the shift)
  base_position: ->
    moto = @active_object()
    if moto.dead && @death_offset
      knee = moto.knee_position()
      { x: knee.x + @death_offset.x, y: knee.y + @death_offset.y }
    else
      moto.current.center

  # If there are some issues on other systems than MacOS,
  # check this to find a solution : http://stackoverflow.com/questions/5527601/normalizing-mousewheel-speed-across-browsers
  init_scroll : ->
    scroll = (event) =>
      if event.wheelDelta
        delta = event.wheelDelta/40
      else if event.detail
        delta = -event.detail
      else
        delta = 0

      # zoom / dezoom (on top of the zoom of the camera)
      @manual_factor += (@manual_factor / 200) * delta
      @manual_factor  = Math.max(0.5, Math.min(2.0, @manual_factor))

      return event.preventDefault() && false # defensive for old browsers

    # Add scroll to game div container
    container = $(@level.options.container)[0]
    container.addEventListener('DOMMouseScroll', scroll, false)
    container.addEventListener('mousewheel',     scroll, false)

  compute_aabb: ->
    factor = if Constants.debug_culling then 0.6 else 1.0

    scale  = @drawn_scale()
    size_x =   @options.width  * factor / scale.x
    size_y = - @options.height * factor / scale.y

    t = @target()

    half_w = size_x / 2
    half_h = size_y / 2

    @aabb.set(t.x - half_w, t.y - half_h, t.x + half_w, t.y + half_h)
