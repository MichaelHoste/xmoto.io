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
    @skies    = [] # textures of the sky (sky_texture)

    @sky_pixels = {} # name => the pixels of its file (PngDecoder) or null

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
    for item in @skies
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

    pngs    = (name for name in @skies when /\.png$/i.test(name))
    decoded = (PngDecoder.load("#{@data_path}/Textures/Textures/#{name}") for name in pngs)

    Promise.all([PIXI.Assets.load(urls), Promise.all(decoded)]).then(([textures, pixels]) =>
      for item in items
        @resources[item.id] = { url: item.src }
      for name, i in pngs
        @sky_pixels[name] = pixels[i]

      callback()
    )

  # Get an asset by its name ("id")
  get: (name) ->
    @resources[name].data

  get_url: (name) ->
    @resources[name].url

  # The texture of an image, with mipmaps like in X-Moto (FM_MIPMAP): smaller
  # copies of the image, used when it's drawn smaller than its file (else thin
  # lines and dots come out as streaks). { mipmaps: false } for the bike, the
  # rider and the edges, that X-Moto draws without (FM_LINEAR).
  texture: (name, options = {}) ->
    texture = PIXI.Texture.from(@get_url(name))
    texture.source.autoGenerateMipmaps = options.mipmaps ? true
    texture

  # The texture of a sprite of the level, as X-Moto draws it: with an alpha
  # test (_RenderSprite: glAlphaFunc(GL_GEQUAL, 0.5f)), the pixels under 50% of
  # opacity aren't drawn (the faint square of the checkball), except for the
  # additive sprites. PixiJS has no alpha test: a copy of the image without
  # these pixels, made once.
  @sprite_textures: {} # url => texture (kept from a level to the next)

  sprite_texture: (name, blendmode) ->
    return @texture(name) if blendmode == 'add'
    Assets.sprite_textures[@get_url(name)] ?= Assets.without_transparent_pixels(@texture(name))

  # The texture of a sky, as X-Moto draws it: without blending (_RenderSky:
  # BLEND_MODE_NONE), its alpha is ignored and the colors under its
  # transparent pixels are shown (the white paper of Notebook). The image
  # itself if it is opaque, else an opaque copy, made once (a semi-transparent
  # sky would pile up on the previous frames: the canvas isn't cleared).
  @sky_textures: {} # url => texture (kept from a level to the next)

  sky_texture: (name) ->
    Assets.sky_textures[@get_url(name)] ?= Assets.opaque(@texture(name), @sky_pixels[name])

  # The image with an alpha of 255 everywhere, the colors of the file (the
  # pixels read by PngDecoder), else the ones the browser read (black under
  # an alpha of 0). The texture itself if it is opaque.
  @opaque: (texture, file_pixels) ->
    width   = texture.source.pixelWidth
    height  = texture.source.pixelHeight
    canvas  = Assets.canvas(width, height)
    context = canvas.getContext('2d', { willReadFrequently: true })

    if file_pixels && file_pixels.width == width && file_pixels.height == height
      image = new ImageData(new Uint8ClampedArray(file_pixels.data), width, height)
    else
      context.drawImage(texture.source.resource, 0, 0)
      image = context.getImageData(0, 0, width, height)

    pixels = image.data
    opaque = true
    for i in [3...pixels.length] by 4 when pixels[i] != 255
      pixels[i] = 255
      opaque    = false
    return texture if opaque

    context.putImageData(image, 0, 0) # (opaque: the colors are kept as they are)
    Assets.copy(canvas, texture)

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

    Assets.copy(canvas, texture)

  # The texture of a canvas, with the mipmaps of the texture it copies
  @copy: (canvas, texture) ->
    copy = PIXI.Texture.from(canvas)
    copy.source.autoGenerateMipmaps = texture.source.autoGenerateMipmaps
    copy

  @canvas: (width, height) ->
    canvas        = document.createElement('canvas')
    canvas.width  = width
    canvas.height = height
    canvas
