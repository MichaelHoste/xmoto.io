# Fixes to the canvas renderer of PixiJS 8.18, so that it draws like WebGL.
#
# Nothing calls this file: like every file, it runs when bin/xmoto.js is
# loaded, and it changes PixiJS (its tint function, a method of its canvas
# context, its registry of "pipes": the objects that draw each kind of display
# object for a renderer). Only the canvas renderer uses them: with WebGL or
# WebGPU, nothing changes.
#
# The canvas renderer draws with the Canvas 2D API, on the CPU. PixiJS picks it
# when the browser has neither WebGL nor WebGPU (an old phone, a GPU blocked by
# the browser), or with ?renderer=canvas (main.coffee).
#
# Why it doesn't draw like WebGL: PixiJS 8 came without a canvas renderer, and
# 8.16 brought it back as "experimental", for the main cases only (sprites,
# graphics, text). Canvas 2D has no shaders and can't draw a texture on a
# triangle: PixiJS imitates the GPU with images, patterns and composite
# operations, and some of it is missing (the meshes: our blocks, edges, limits
# and bike) or inexact (the tints, the blend modes).
#
# Checked: `yarn test:levels` ends with level 943 in the canvas renderer, and
# its frames were compared with WebGL's on 95 levels (at most 1.1% of the
# pixels differ: the antialiasing of the edges). After an update of PixiJS,
# check whether each fix below is still needed.
#
# 1. The tints multiply each pixel like the GPU (tintWithPerPixel): PixiJS
#    composes with "multiply" when the browser can, which turns the
#    semi-transparent pixels grey (the black shadow darken_288.png of the
#    edges, the drift of the sky).
PIXI.canvasUtils.tintMethod = PIXI.canvasUtils.tintWithPerPixel

# 2. The blend mode is always set: PixiJS skips it when it is the one it set
#    last, but its pipes of graphics, TilingSprite (the sky), particles...
#    set it between a save and a restore of the context, and the restore takes
#    the previous mode back (an additive sprite, then everything drawn
#    additively from the next frame: a white screen).
do ->
  set_blend_mode = PIXI.CanvasContextSystem.prototype.setBlendMode
  PIXI.CanvasContextSystem.prototype.setBlendMode = (mode) ->
    @_activeBlendMode = null # (not the one of the context after a restore)
    set_blend_mode.call(this, mode)

# 3. A TilingSprite with a tile scale of 0 (the sky of 9 levels has a zoom of
#    0: 1 / 0 in X-Moto's _RenderSky): WebGL draws one texel everywhere, the
#    pipe of PixiJS nothing (it inverts the scale). Drawn with a huge scale:
#    the texel at the origin of the tiles everywhere.
class CanvasTilingPipe extends PIXI.CanvasTilingSpritePipe
  @extension: { type: [PIXI.ExtensionType.CanvasPipes], name: 'tilingSprite' }

  HUGE_SCALE = 1e6

  execute: (tiling_sprite) ->
    scale = tiling_sprite.tileScale
    return super(tiling_sprite) if scale.x != 0 && scale.y != 0

    [x, y] = [scale.x, scale.y]
    scale.set(x || HUGE_SCALE, y || HUGE_SCALE)
    super(tiling_sprite)
    scale.set(x, y)

PIXI.extensions.remove(PIXI.CanvasTilingSpritePipe)
PIXI.extensions.add(CanvasTilingPipe)

# 4. No pipe for the meshes (the blocks, their edges, the limits, the parts of
#    the bike and the rider): "Cannot read properties of undefined (reading
#    'validateRenderable')". CanvasMeshPipe fills each triangle with a pattern
#    of its texture, placed by the affine transform that takes the texture to
#    the triangle (the GPU does the same). The triangles that follow with the
#    same transform (all the triangles of a block, of a quad of the bike) are
#    filled together: one path, no seams.
class CanvasMeshPipe
  @extension: { type: [PIXI.ExtensionType.CanvasPipes], name: 'mesh' }

  EPSILON = 1e-9 # (2 triangles with the same transform)

  constructor: (renderer) ->
    @renderer = renderer
    @patterns = new WeakMap() # image => { repeat mode => pattern }
    @matrix   = new Float64Array(6)
    @previous = new Float64Array(6)
    @current  = null # (the pattern of the mesh drawn)

  validateRenderable: (mesh) -> false

  addRenderable: (mesh, instruction_set) ->
    @renderer.renderPipes.batch.break(instruction_set)
    instruction_set.add(mesh)

  updateRenderable: (mesh) ->

  destroy: ->
    @renderer = null

  execute: (mesh) ->
    renderer = @renderer
    canvas   = renderer.canvasContext
    context  = canvas.activeContext
    texture  = mesh.texture
    return if !texture?.source?.resource

    context.save()
    canvas.setBlendMode(mesh.groupBlendMode)

    # Alpha and tint of the mesh and of the world (colors in BGR, as in PixiJS)
    world_color = renderer.globalUniforms.globalUniformData?.worldColor ? 0xFFFFFFFF
    color       = mesh.groupColorAlpha
    alpha       = ((world_color >>> 24) & 255) / 255 * ((color >>> 24) & 255) / 255 * (renderer.filter?.alphaMultiplier ? 1)
    if alpha <= 0
      context.restore()
      return
    context.globalAlpha = alpha

    smooth = texture.source.style.scaleMode != 'nearest'
    context[canvas.smoothProperty] = smooth if context[canvas.smoothProperty] != smooth

    @current = @pattern(context, texture, @rgb(@multiply(color & 0xFFFFFF, world_color & 0xFFFFFF)))
    canvas.setContextTransform(mesh.groupTransform, (renderer._roundPixels | mesh._roundPixels) == 1)
    @fill(context, mesh.geometry, texture.source.pixelWidth, texture.source.pixelHeight)

    context.restore()

  # The pattern of the texture with its tint, repeated like the texture (the
  # blocks, the edges) or not (the parts of the bike)
  pattern: (context, texture, tint) ->
    image    = @tinted_image(texture, tint)
    style    = texture.source.style
    repeat_u = (style.addressModeU ? style.addressMode) != 'clamp-to-edge'
    repeat_v = (style.addressModeV ? style.addressMode) != 'clamp-to-edge'
    repeat   = if repeat_u && repeat_v then 'repeat' else if repeat_u then 'repeat-x' else if repeat_v then 'repeat-y' else 'no-repeat'

    patterns = @patterns.get(image)
    @patterns.set(image, patterns = {}) if !patterns
    patterns[repeat] ?= context.createPattern(image, repeat)

  # The image of the texture with its tint (the image itself if white)
  tinted_image: (texture, tint) ->
    if tint == 0xFFFFFF
      PIXI.canvasUtils.getCanvasSource(texture)
    else
      PIXI.canvasUtils.getTintedCanvas({ texture: texture }, tint)

  # The triangles, by groups of the same transform (texture => mesh)
  fill: (context, geometry, width, height) ->
    positions = geometry.positions
    uvs       = geometry.uvs
    indices   = geometry.indices
    m         = @matrix
    started   = false

    for t in [0...indices.length] by 3
      a = indices[t]
      b = indices[t + 1]
      c = indices[t + 2]
      continue if !@triangle_matrix(m, positions, uvs, a, b, c, width, height)

      if started && !@same_matrix(m, @previous)
        @fill_path(context)
        started = false

      if !started
        @previous.set(m)
        context.beginPath()
        started = true

      context.moveTo(positions[a * 2], positions[a * 2 + 1])
      context.lineTo(positions[b * 2], positions[b * 2 + 1])
      context.lineTo(positions[c * 2], positions[c * 2 + 1])
      context.closePath()

    @fill_path(context) if started

  fill_path: (context) ->
    p = @previous
    @current.setTransform(new DOMMatrix([p[0], p[1], p[2], p[3], p[4], p[5]]))
    context.fillStyle = @current # (after its transform)
    context.fill()

  # The affine transform that takes the pixels of the texture (u * width,
  # v * height) to the points of the triangle; false if it has no area
  triangle_matrix: (m, positions, uvs, a, b, c, width, height) ->
    u0 = uvs[a * 2] * width
    v0 = uvs[a * 2 + 1] * height
    du1 = uvs[b * 2] * width - u0
    dv1 = uvs[b * 2 + 1] * height - v0
    du2 = uvs[c * 2] * width - u0
    dv2 = uvs[c * 2 + 1] * height - v0

    det = du1 * dv2 - du2 * dv1
    return false if det == 0

    x0  = positions[a * 2]
    y0  = positions[a * 2 + 1]
    dx1 = positions[b * 2] - x0
    dy1 = positions[b * 2 + 1] - y0
    dx2 = positions[c * 2] - x0
    dy2 = positions[c * 2 + 1] - y0

    m[0] = (dx1 * dv2 - dx2 * dv1) / det # (x per u)
    m[1] = (dy1 * dv2 - dy2 * dv1) / det # (y per u)
    m[2] = (dx2 * du1 - dx1 * du2) / det # (x per v)
    m[3] = (dy2 * du1 - dy1 * du2) / det # (y per v)
    m[4] = x0 - m[0] * u0 - m[2] * v0
    m[5] = y0 - m[1] * u0 - m[3] * v0
    true

  same_matrix: (m, n) ->
    for i in [0...6]
      return false if Math.abs(m[i] - n[i]) > EPSILON * Math.max(1, Math.abs(m[i]), Math.abs(n[i]))
    true

  # Product of 2 colors (Oe in PixiJS), and BGR => RGB (xe)
  multiply: (a, b) ->
    return b if a == 0xFFFFFF
    return a if b == 0xFFFFFF
    (((a >> 16 & 255) * (b >> 16 & 255) / 255 | 0) << 16) +
    (((a >> 8  & 255) * (b >> 8  & 255) / 255 | 0) << 8) +
     ((a       & 255) * (b       & 255) / 255 | 0)

  rgb: (bgr) ->
    ((bgr & 255) << 16) + (bgr & 0xFF00) + (bgr >> 16 & 255)

PIXI.extensions.add(CanvasMeshPipe)
