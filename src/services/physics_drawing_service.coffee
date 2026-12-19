# Debug drawing of the physics (?debug=true&debug_physics=true), like the
# debug mode of X-Moto (Renderer.cpp): the lines touched by the wheels
# (CollisionSystem, the dynamic blocks where they are now), the circles of the
# entities touched by the bike, and the bikes ("ugly mode")

class PhysicsDrawingService

  BACKGROUND_COLOR = '#222229'
  FILL_ALPHA       = 0.45

  LINE_COLOR         = '127,229,127'
  DYNAMIC_LINE_COLOR = '127,127,229'
  JOINT_COLOR        = '127,204,204'
  BIKE_COLOR         = '229,178,178'
  RIDER_COLOR        = '127,127,229'

  # GameRenderer::_RenderSpriteCircle of X-Moto
  ENTITY_COLORS =
    Strawberry: '255,0,0'
    Wrecker:    '80,255,255'
    EndOfLevel: '255,0,255'

  constructor: (ctx, level) ->
    @ctx   = ctx
    @level = level

    @ctx.lineWidth = 0.03 # thickness of draw lines

  draw: ->
    @ctx.fillStyle = BACKGROUND_COLOR
    @ctx.fillRect(-1e6, -1e6, 2e6, 2e6)

    collision = @level.collision
    @draw_lines(collision.lines, LINE_COLOR)
    @draw_lines(block.lines, DYNAMIC_LINE_COLOR) for block in collision.dynamic_blocks

    for entity in @level.entities.interactive when entity.alive && ENTITY_COLORS[entity.typeid]
      @draw_circle(entity.position, entity.size.r, ENTITY_COLORS[entity.typeid])

  draw_lines: (lines, color) ->
    @ctx.strokeStyle = "rgba(#{color},1)"
    @ctx.beginPath()
    for line in lines
      @ctx.moveTo(line.x1, line.y1)
      @ctx.lineTo(line.x2, line.y2)
    @ctx.stroke()

  draw_circle: (center, radius, color) ->
    @ctx.beginPath()
    @ctx.fillStyle   = "rgba(#{color},#{FILL_ALPHA})"
    @ctx.strokeStyle = "rgba(#{color},1)"
    @ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI)
    @ctx.fill()
    @ctx.stroke()

  draw_polyline: (points, color) ->
    @ctx.beginPath()
    @ctx.strokeStyle = "rgba(#{color},1)"
    @ctx.moveTo(points[0].x, points[0].y)
    @ctx.lineTo(point.x, point.y) for point in points[1..]
    @ctx.stroke()

  # Bike and rider of BikePhysics, like the "ugly mode" of X-Moto
  draw_moto: (moto) ->
    physics = moto.physics
    s       = physics.state
    p       = physics.p
    suffix  = if physics.dir == 1 then '' else '2'

    @ctx.strokeStyle = "rgba(#{BIKE_COLOR},1)"
    @ctx.fillStyle   = "rgba(#{BIKE_COLOR},#{FILL_ALPHA})"

    # wheels (with a cross to see the rotation)
    for [center, rot] in [[s.front_wheel, s.front_wheel_rot], [s.rear_wheel, s.rear_wheel_rot]]
      @ctx.beginPath()
      @ctx.arc(center.x, center.y, p.bike_wheel_radius, 0, 2 * Math.PI)
      @ctx.fill()
      @ctx.stroke()

      for [x, y] in [[1, 0], [0, 1]]
        r = p.bike_wheel_radius
        @ctx.beginPath()
        @ctx.moveTo(center.x - r * (x * rot[0] + y * rot[1]), center.y - r * (x * rot[2] + y * rot[3]))
        @ctx.lineTo(center.x + r * (x * rot[0] + y * rot[1]), center.y + r * (x * rot[2] + y * rot[3]))
        @ctx.stroke()

    # frame: wheels to their suspension anchor
    @draw_polyline([s.rear_wheel,  s["swing_anchor#{suffix}"], s["front_anchor#{suffix}"], s.front_wheel], JOINT_COLOR)

    # rider
    points = (s["#{name}#{suffix}"] for name in ['foot', 'knee', 'lower_body', 'shoulder', 'elbow', 'hand'])
    @draw_polyline(points, RIDER_COLOR)

    head = s["head#{suffix}"]
    @ctx.beginPath()
    @ctx.strokeStyle = "rgba(#{RIDER_COLOR},1)"
    @ctx.arc(head.x, head.y, p.rider_head_size, 0, 2 * Math.PI)
    @ctx.stroke()
