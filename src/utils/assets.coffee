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
