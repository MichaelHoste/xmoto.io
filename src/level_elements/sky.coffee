class Sky

  # XMoto scrolls each sky layer by one texture every N seconds
  # Keep the 25:15 base:drift ratio to match the original
  @SKY_WIND   = 25 # seconds — base sky
  @DRIFT_WIND = 15 # seconds — drift layer

  constructor: (level) ->
    @level   = level
    @assets  = level.assets
    @options = level.options

  parse: (xml) ->
    xml_sky = $(xml).find('level info sky')

    @name = xml_sky.text() || 'sky1'

    @color =
      r: @parse_color(xml_sky, 'color_r')
      g: @parse_color(xml_sky, 'color_g')
      b: @parse_color(xml_sky, 'color_b')
      a: @parse_color(xml_sky, 'color_a')

    @drift_color =
      r: @parse_color(xml_sky, 'driftColor_r')
      g: @parse_color(xml_sky, 'driftColor_g')
      b: @parse_color(xml_sky, 'driftColor_b')
      a: @parse_color(xml_sky, 'driftColor_a')

    @zoom       = @parse_float(xml_sky.attr('zoom'),      1.0)
    @drift_zoom = @parse_float(xml_sky.attr('driftZoom'), 1.0)
    @offset     = @parse_float(xml_sky.attr('offset'),    0.015)
    @drifted    = xml_sky.attr('drifted') == 'true'     # Enable the secondary scrolling drift layer
    @blend_name = xml_sky.attr('BlendTexture') || @name # Empty => the drift layer reuses the sky texture
    @use_params = xml_sky.attr('use_params') == 'true'  # Not found in C++ code, can be ignored

    # Apply legacy values for some skies if no advanced options are used.
    if !@has_advanced_options(xml_sky)
      @apply_old_xmoto_values()

    # Get texture filenames from theme (can be animated!)
    # (1) For sky
    sky_params = @assets.theme.texture_params(@name)

    if !sky_params
      console.error("XMoto error: sky texture \"#{@name}\" was not found in the theme, falling back to sky1.")
      @name      = 'sky1'
      sky_params = @assets.theme.texture_params(@name)

    if sky_params.frames_count
      @sky_frames_count = sky_params.frames_count
      @sky_params       = sky_params
      @sky_filenames    = @texture_names(sky_params)
    else
      @sky_filenames = [sky_params.file]

    # (2) For drifted sky
    drifted_sky_params = @assets.theme.texture_params(@blend_name)

    if !drifted_sky_params
      console.error("XMoto error: sky blend texture \"#{@blend_name}\" was not found in the theme, falling back to sky1.")
      @blend_name         = 'sky1'
      drifted_sky_params = @assets.theme.texture_params(@blend_name)

    if drifted_sky_params.frames_count
      @drifted_sky_frames_count = drifted_sky_params.frames_count
      @drifted_sky_params       = drifted_sky_params
      @drifted_sky_filenames    = @texture_names(drifted_sky_params)
    else
      @drifted_sky_filenames = [drifted_sky_params.file]

    return this

  # Detect if XMoto should fallback to the legacy per-texture presets (XMoto Level.cpp: v_useAdvancedOptions).
  has_advanced_options: (xml_sky) ->
    ['zoom', 'offset', 'color_r', 'color_g', 'color_b', 'color_a', 'drifted', 'BlendTexture'].some((attr) ->
      xml_sky.attr(attr)?
    )

  # Specific xmoto values for certain skies (only if no advanced options are used)
  # => https://github.com/xmoto/xmoto/blob/539984a84e8b1ad6f1ab7f90f92e5af9c9878e1c/src/xmscene/SkyApparence.cpp#L46
  apply_old_xmoto_values: ->
    switch @name
      when 'sky1'
        @zoom = 2.0
      when 'sky2'
        @zoom = 1.53
      when 'Sky2Drift'
        @zoom        = 1.53
        @drift_zoom  = 1.17
        @drifted     = true
        @color       = { r: 128, g: 128, b: 128, a: 128 }
        @drift_color = { r: 255, g: 128, b: 128, a: 128 }

  load_assets: ->
    # static/animated files for both skies
    for sky_filename in @sky_filenames.concat(@drifted_sky_filenames)
      @assets.textures.push(sky_filename)
    @assets.png_pixels.push(name) for name in @sky_filenames # (see opaque_texture)

  init: ->
    @init_graphics()

  init_graphics: ->
    @init_sky()
    @init_drifting_sky() if @drifted

  init_sky: ->
    textures = (Sky.opaque_texture(@assets.get_url(name), @assets.file_pixels[name]) for name in @sky_filenames)
    @sprite  = new PIXI.TilingSprite({ texture: textures[0], width: @options.width, height: @options.height })

    if @sky_frames_count
      @sprite.textures        = textures
      @sprite.frames_count    = @sky_frames_count
      @sprite.params          = @sky_params
      @sprite.current_frame   = 0

    @sprite.label = "sky"

    @sprite.position.x = 0
    @sprite.position.y = 0

    @fit(@sprite, @zoom)

    # Add tint to sprite (alpha is ignored in original code)
    @sprite.tint = (@color.r << 16) + (@color.g << 8) + @color.b

    @level.stage.addChildAt(@sprite, 0) # Fixed on the root level of stage (not influenced by scale/translation)

  # X-Moto draws the sky without blending (BLEND_MODE_NONE, _RenderSky): the
  # alpha of its image is ignored (blue_shadow: 31% opaque), the colors under
  # the transparent pixels are shown (the white paper of Notebook). The image
  # itself if it is opaque, else an opaque copy (made once) with the colors of
  # the file (PngPixels), else with the ones the browser reads (premultiplied:
  # black under an alpha of 0). A semi-transparent sky would pile up on the
  # previous frames (the canvas is not cleared)
  @opaque_textures: {} # url => texture

  @opaque_texture: (url, file_pixels) ->
    Sky.opaque_textures[url] ?= do ->
      texture       = PIXI.Texture.from(url)
      canvas        = document.createElement('canvas')
      canvas.width  = texture.source.pixelWidth
      canvas.height = texture.source.pixelHeight
      context       = canvas.getContext('2d', { willReadFrequently: true })

      if file_pixels && file_pixels.width == canvas.width && file_pixels.height == canvas.height
        image = new ImageData(new Uint8ClampedArray(file_pixels.data), canvas.width, canvas.height)
      else
        context.drawImage(texture.source.resource, 0, 0)
        image = context.getImageData(0, 0, canvas.width, canvas.height)

      pixels = image.data
      opaque = true
      for i in [3...pixels.length] by 4 when pixels[i] != 255
        pixels[i] = 255
        opaque    = false
      return texture if opaque
      context.putImageData(image, 0, 0) # (opaque: the colors are kept as they are)
      PIXI.Texture.from(canvas)

  # Second tiling texture drifting over the sky (moving clouds / atmosphere).
  init_drifting_sky: ->
    textures      = (PIXI.Texture.from(@assets.get_url(name)) for name in @drifted_sky_filenames)
    @drift_sprite = new PIXI.TilingSprite({ texture: textures[0], width: @options.width, height: @options.height })

    if @drifted_sky_frames_count
      @drift_sprite.textures        = textures
      @drift_sprite.frames_count    = @drifted_sky_frames_count
      @drift_sprite.params          = @drifted_sky_params
      @drift_sprite.current_frame   = 0

    @drift_sprite.label = "sky drift"

    @drift_sprite.position.x = 0
    @drift_sprite.position.y = 0

    @fit(@drift_sprite, @drift_zoom)

    # Add tint to sprite (alpha is ignored in original code)
    @drift_sprite.tint = (@drift_color.r << 16) + (@drift_color.g << 8) + @drift_color.b

    # Additive so the drift combines with the sky instead of hiding it
    @drift_sprite.blendMode = 'add'

    @level.stage.addChildAt(@drift_sprite, 1) # Just above the sky, below the game world

  update: ->
    ctx = @level.debug_ctx

    if Constants.debug_physics
      ctx.beginPath()
      ctx.moveTo(@options.width, @options.height)
      ctx.lineTo(0,              @options.height)
      ctx.lineTo(0,              0)
      ctx.lineTo(@options.width, 0)
      ctx.closePath()

      ctx.fillStyle = "#222228"
      ctx.fill()
    else
      @update_sky()
      @update_drifting_sky() if @drifted

  # GameRenderer::_RenderSky stretches the texture on the screen: 1/zoom tiles
  # across its width and down its height, the tiles take the proportions of
  # the screen (a tall window stretches the sky). Here, whatever the size of
  # our screen, the sky of X-Moto on its default screen, 4:3 (800x600, where
  # the levels were made): a screen of X-Moto with our scale (its scale is
  # ZOOM_DEFAULT x height / 2 pixels per meter: 600px high at 72), centered
  # like ours on the camera, and its sky around it
  xmoto_screen: ->
    height = Constants.default_scale.x * 2 / Camera.ZOOM_DEFAULT # (fullscreen: bigger)
    width  = height * 4 / 3
    { x: (@options.width - width) / 2, y: (@options.height - height) / 2, width: width, height: height }

  # Its tiles: zoom x the size of that screen
  fit: (sprite, zoom) ->
    scale = Constants.default_scale.x
    return if sprite.fitted_width == @options.width && sprite.fitted_height == @options.height && sprite.fitted_scale == scale
    sprite.width         = @options.width
    sprite.height        = @options.height
    sprite.fitted_width  = @options.width
    sprite.fitted_height = @options.height
    sprite.fitted_scale  = scale
    screen               = @xmoto_screen()
    sprite.tileScale.x   = zoom * screen.width  / sprite.texture.width
    sprite.tileScale.y   = zoom * screen.height / sprite.texture.height

  # The texture coordinates at the top left corner of that screen, in tiles
  # (_RenderSky: camX * offset + drift, -camY * offset; the drift: a tile
  # every wind_seconds), in pixels of our screen
  place: (sprite, wind_seconds) ->
    screen = @xmoto_screen()
    target = @level.camera.target()
    drift  = if wind_seconds then @level.time / 1000.0 / wind_seconds else 0
    sprite.tilePosition.x = screen.x - (target.x * @offset + drift) * sprite.tileScale.x * sprite.texture.width
    sprite.tilePosition.y = screen.y + (target.y * @offset)         * sprite.tileScale.y * sprite.texture.height

  update_sky: ->
    @fit(@sprite, @zoom)
    @place(@sprite, if @drifted then Sky.SKY_WIND else 0) # (only the drifted skies have the wind)
    @update_animation(@sprite) if @sprite.frames_count

  update_drifting_sky: ->
    @fit(@drift_sprite, @drift_zoom)
    @place(@drift_sprite, Sky.DRIFT_WIND)
    @update_animation(@drift_sprite) if @drift_sprite.frames_count

  # Swap an animated sky layer to its current frame (@level.animations)
  # The animation state lives on custom attributes of sprite, like Blocks (not perfect! Refactor?)
  update_animation: (sprite) ->
    frame = @level.animations.frame(sprite.params)

    if frame != sprite.current_frame
      sprite.current_frame = frame
      sprite.texture       = sprite.textures[frame]

  texture_names: (texture_params) ->
    for frame_i in [0..texture_params.frames_count - 1]
      "#{texture_params.file_base}#{(frame_i/100.0).toFixed(2).toString().substring(2)}.#{texture_params.file_extension}"

  parse_color: (xml_sky, name) ->
    value = $(xml_sky).attr(name)
    if value? then parseInt(value) else 255 # to manage that if NaN => 255, but if 0 => 0

  parse_float: (value, fallback) ->
    if value? then parseFloat(value) else fallback
