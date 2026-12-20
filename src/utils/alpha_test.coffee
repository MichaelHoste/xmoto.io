# The alpha test of X-Moto. The sprites of the level (GameRenderer::_RenderSprite)
# and the strawberry of the game status (_RenderGameStatus) are drawn with
#   glEnable(GL_ALPHA_TEST); glAlphaFunc(GL_GEQUAL, 0.5f);
# unless their sprite has blendmode="add": a pixel under 50% of opacity is not
# drawn at all (the faint square of checkball_235_01 to 04, the lights,
# Nenufart: invisible in X-Moto).
#
# PixiJS has no alpha test (and its canvas renderer no shader): these sprites
# get a copy of their image without its pixels under 50%, made once. (X-Moto
# tests the pixels after the filtering of the texture: on the edges, the copy
# fades out over 1 pixel of the image, under 1 pixel of the screen for a
# sprite drawn smaller than its image.)
class AlphaTest

  @textures: {} # url => texture (kept from a level to the next, like the textures of PIXI.Assets)

  # The texture of an image (its url, loaded) for a sprite of this blend mode
  @texture: (url, blendmode) ->
    return PIXI.Texture.from(url) if blendmode == 'add'
    @textures[url] ?= @without_transparent_pixels(PIXI.Texture.from(url))

  # The image without its pixels under 50% of opacity (alpha < 128), the
  # others unchanged: erased with a mask ("destination-out"). The texture
  # itself if no pixel is erased.
  @without_transparent_pixels: (texture) ->
    width  = texture.source.pixelWidth
    height = texture.source.pixelHeight

    canvas  = @canvas(width, height)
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

    mask_canvas = @canvas(width, height)
    mask_canvas.getContext('2d').putImageData(mask, 0, 0)
    context.globalCompositeOperation = 'destination-out'
    context.drawImage(mask_canvas, 0, 0)

    PIXI.Texture.from(canvas)

  @canvas: (width, height) ->
    canvas        = document.createElement('canvas')
    canvas.width  = width
    canvas.height = height
    canvas
