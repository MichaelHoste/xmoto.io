class Polygon

  SPLIT_MAX_VERTICES      = 12     # Based on Planck Settings.MaxPolygonVertices value
  DUPLICATE_MAX_DISTANCE  = 0.0025 # based on our Planck Settings.linearSlop value

  # array of {x, y:}
  constructor: (vertices) ->
    @vertices = Array.from(vertices) # Make copy

    if @vertices.length < 3
      console.error("XMoto error: Polygon created with less than 3 segments, it should never happen.")

  length: ->
    @vertices.length

  # Whether all turns go the same way (all left or all right). Near-zero cross products
  # (collinear-ish turns) don't break convexity on their own.
  # cf. https://www.geeksforgeeks.org/dsa/check-if-given-polygon-is-a-convex-polygon-or-not
  is_convex: (epsilon = 1e-9) ->
    return false if @vertices.length < 3

    sign = 0

    for i in [0...@vertices.length]
      a = @vertices[i]
      b = @vertices[(i + 1) % @vertices.length]
      c = @vertices[(i + 2) % @vertices.length]

      cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
      continue if Math.abs(cross) < epsilon

      current_sign = if cross > 0 then 1 else -1

      if sign == 0
        sign = current_sign
      else if current_sign != sign
        return false

    true

  is_concave: (epsilon = 1e-9) ->
    !@is_convex(epsilon)

  # Simple polygons don't intersect themselves
  is_simple: ->
    pairs = @vertices.map((vertex) -> [vertex.x, vertex.y])
    decomp.isSimple(pairs)

  self_intersect: ->
    !@is_simple()

  # Detect if polygon has duplicate vertices
  has_duplicate_vertices: (distance = DUPLICATE_MAX_DISTANCE) ->
    pairs = @vertices.map((vertex) -> [vertex.x, vertex.y])
    decomp.removeDuplicatePoints(pairs, distance)
    @vertices.length != pairs.length

  # Splits the (convex) polygon into smaller convex polygons with a maximal number of vertices, using balanced recursive diagonal splitting.
  # return an array of new Polygon objects,
  split: (max_vertices = SPLIT_MAX_VERTICES) ->
    return [new Polygon(@vertices)] if @vertices.length <= max_vertices

    n   = @vertices.length
    mid = Math.floor(n / 2)

    # Diagonal from vertex 0 to vertex `mid` splits the convex polygon
    # into two convex halves, sharing that edge.
    left  = @vertices.slice(0, mid + 1)
    right = @vertices.slice(mid).concat([@vertices[0]])

    left_polygons  = new Polygon(left).split(max_vertices)
    right_polygons = new Polygon(right).split(max_vertices)

    left_polygons.concat(right_polygons)

  # Decompose a (convex or concave) polygon into convex sub-polygons with poly-decomp's quickDecomp
  # (Mark Penner): fast, non-optimal number of polygons.
  # Returns the original polygon if the polygon intersect with itself (quickDecomp doesn't support it)
  decompose: ->
    if @self_intersect()
      console.warn("XMoto warning: polygon intersects itself, can't be split into convex polygons.")
      return [new Polygon(@vertices)]

    # This algo need CCW vertices
    pairs = @vertices.map((vertex) -> [vertex.x, vertex.y])
    decomp.makeCCW(pairs)

    max_level = Math.max(pairs.length, 100) # Increase max level to be able to finish decomposition without error for big polygons
    polygons  = decomp.quickDecomp(pairs, undefined, undefined, undefined, undefined, max_level)

    polygons = polygons.map((vertices) ->
      vertices = vertices.map((vertex) -> { x: vertex[0], y: vertex[1] })
      new Polygon(vertices)
    )

    # Sanity-check the decomposition output.
    for polygon in polygons
      if polygon.is_concave()
        console.error("XMoto error: decompose produced a concave polygon.")
      if polygon.self_intersect()
        console.error("XMoto error: decompose produced a self-intersecting polygon.")
      if polygon.has_duplicate_vertices() # DUPLICATE_MAX_DISTANCE/2 ?
        console.warn("XMoto warning: decompose produced a polygon with duplicate vertices.")

    polygons
