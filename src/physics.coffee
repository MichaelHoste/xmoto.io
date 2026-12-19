class Physics

  # Define physics (not directly correlated to FPS!)
  # --
  # More steps = more stable physics
  # 100 steps/s like Trackmania, 0.01s precision for level time
  # --
  # Use Gaffer's fixed timestep: https://gafferongames.com/post/fix_your_timestep/
  # with @alpha (0 <= α <= 1) to interpolate graphics positions for smoother rendering at any FPS
  STEPS_PER_SEC       = 100 # Like Trackmania and X-Moto, ideal for round 0.01 increment of replay time
  MAX_STEPS_PER_FRAME = 10  # StateScene::update of X-Moto

  constructor: (level) ->
    @level   = level
    @options = level.options
    @camera  = level.camera

    @physics_drawing_service = new PhysicsDrawingService(@level.debug_ctx, @level)

  init: ->
    @last_step_ms = @level.time
    @step_ms      = 1000 / STEPS_PER_SEC # Time in ms of a single step

  # Another run (Enter, the buttons): a better run of the player is kept (its
  # replay and its ghost; already done at the end of the level: Listeners)
  restart: ->
    @level.save_personal_best(@level.recorder)
    @level.restart()
    @init()

  update: ->
    steps_now = 0

    while @level.time - @last_step_ms > @step_ms
      # Like X-Moto, at most 10 steps per frame: after that, the time is lost
      # (ex. after a pause of the browser) instead of being played blindly
      if steps_now >= MAX_STEPS_PER_FRAME
        @last_step_ms = @level.time
        break

      steps_now     += 1
      @last_step_ms += @step_ms
      @step()

    # For Gaffer's fixed timestep: leftover time not yet consumed by a full physics step (0.0 <= alpha <= 1.0).
    # The bikes are drawn between their last 2 steps (Moto.interpolated_state)
    delta_ms = @level.time - @last_step_ms
    @alpha   = Math.max(0, Math.min(1, delta_ms / @step_ms))

  # One step of 1/100s: Scene::updateLevel of X-Moto. The bikes have their own
  # physics (BikePhysics). (ReplayPlayer runs steps without drawing to move in time)
  step: ->
    @level.particle_sources.update_physics(@level.scene.time) # (every other step, like X-Moto)
    @level.scene.before_players()
    @level.ghosts.move()
    @level.moto.move()
    @level.physics_blocks?.update_wheels([@level.moto])

    moto = @level.moto
    if @level.options.playable && moto.physics.wheel_spin && !moto.finished
      @level.particle_sources.wheel_spin(moto.physics.wheel_spin_point, @level.scene.time)

    @level.scene.execute_events()
    @level.recorder.step()
    @level.camera.move()

    @level.input.space = false # Space can't stay pressed (used for `.move` and `.add_step`)

    if @level.need_to_restart
      @restart()
      @level.need_to_restart = false

  # Draw the physics in the debug context (?debug=true&debug_physics=true)
  draw: ->
    @physics_drawing_service.draw()

    motos = [@level.moto].concat(ghost.moto for ghost in @level.ghosts.all_ghosts() when ghost.replay)
    @physics_drawing_service.draw_moto(moto) for moto in motos when moto.physics
