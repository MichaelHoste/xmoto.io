class Assets

  constructor: (level) ->
    @level   = level
    @options = level.options

    @data_path = @options.data_path
    @theme     = undefined

    @textures = [] # texture list
    @anims    = [] # anim list
    @effects  = [] # effect list (edge etc.)
    @sounds   = [] # Sound effects needed on every level
    @moto     = [] # moto list
    @misc     = [] # other textures (arrow of the scripts)
    @fonts    = [] # fonts (time panel)

    @png_pixels  = [] # textures whose pixels are read from the file too (the sky, PngPixels)
    @file_pixels = {} # name => { width, height, data } or null

    @resources = {}

  parse_theme: (callback) ->
    @theme = new Theme("#{@data_path}/Themes/modern.xml", callback)

  load: (callback) ->
    items = []
    for item in @textures
      items.push(
        id:  item
        src: "#{@data_path}/Textures/Textures/#{item}"
      )
    for item in @anims
      items.push(
        id:  item
        src: "#{@data_path}/Textures/Anims/#{item}"
      )
    for item in @effects
      items.push(
        id:  item
        src: "#{@data_path}/Textures/Effects/#{item}"
      )
    for item in @sounds
      items.push(
        id: item,
        src: "#{@data_path}/Textures/Sounds/#{item}"
      )
    for item in @moto
      items.push(
        id:  item
        src: "#{@data_path}/Textures/Riders/#{item}"
      )
    for item in @misc
      items.push(
        id:  item
        src: "#{@data_path}/Textures/Misc/#{item}"
      )
    for item in @fonts
      items.push(
        id:  item
        src: "#{@data_path}/Textures/Fonts/#{item}"
      )

    seen  = {}
    items = (item for item in items when !seen[item.id] && (seen[item.id] = true)) # (the first of each id)
    urls  = (item.src for item in items)

    png_names  = (name for name in @png_pixels when /\.png$/i.test(name))
    png_pixels = (PngPixels.load("#{@data_path}/Textures/Textures/#{name}") for name in png_names)

    Promise.all([PIXI.Assets.load(urls), Promise.all(png_pixels)]).then(([textures, pixels]) =>
      for item in items
        @resources[item.id] = { url: item.src }
      for name, i in png_names
        @file_pixels[name] = pixels[i]

      callback()
    )

  # Get an asset by its name ("id")
  get: (name) ->
    @resources[name].data

  get_url: (name) ->
    @resources[name].url

  # The texture of a sprite of the level, as X-Moto draws it: with an alpha
  # test (_RenderSprite: glAlphaFunc(GL_GEQUAL, 0.5f)), the pixels under 50% of
  # opacity aren't drawn (the faint square of the checkball), except for the
  # additive sprites. PixiJS has no alpha test: a copy of the image without
  # these pixels, made once.
  @sprite_textures: {} # url => texture (kept from a level to the next)

  sprite_texture: (name, blendmode) ->
    url = @get_url(name)
    return PIXI.Texture.from(url) if blendmode == 'add'
    Assets.sprite_textures[url] ?= Assets.without_transparent_pixels(PIXI.Texture.from(url))

  # The image without its pixels under 50% of opacity (alpha < 128), the
  # others unchanged: erased with a mask ("destination-out"). The texture
  # itself if no pixel is erased. (X-Moto tests the pixels after the filtering
  # of the texture: the edges differ by less than a pixel of the image.)
  @without_transparent_pixels: (texture) ->
    width  = texture.source.pixelWidth
    height = texture.source.pixelHeight

    canvas  = Assets.canvas(width, height)
    context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(texture.source.resource, 0, 0)

    mask   = context.getImageData(0, 0, width, height)
    pixels = mask.data
    erased = false
    for i in [3...pixels.length] by 4
      if pixels[i] > 0 && pixels[i] < 128
        pixels[i] = 255 # (erased)
        erased    = true
      else
        pixels[i] = 0   # (kept)

    return texture if !erased

    mask_canvas = Assets.canvas(width, height)
    mask_canvas.getContext('2d').putImageData(mask, 0, 0)
    context.globalCompositeOperation = 'destination-out'
    context.drawImage(mask_canvas, 0, 0)

    PIXI.Texture.from(canvas)

  @canvas: (width, height) ->
    canvas        = document.createElement('canvas')
    canvas.width  = width
    canvas.height = height
    canvas
