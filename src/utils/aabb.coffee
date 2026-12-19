# A box aligned on the axes (its lower and upper corners): what is drawn is
# what touches the box of the camera (the blocks, edges, entities, limits and
# bikes off the screen are skipped)
class AABB

  constructor: (min_x = 0, min_y = 0, max_x = 0, max_y = 0) ->
    @lowerBound = { x: 0, y: 0 }
    @upperBound = { x: 0, y: 0 }
    @set(min_x, min_y, max_x, max_y)

  set: (min_x, min_y, max_x, max_y) ->
    @lowerBound.x = min_x
    @lowerBound.y = min_y
    @upperBound.x = max_x
    @upperBound.y = max_y
    this

  # The 2 boxes touch (their sides too), like planck.AABB.testOverlap
  @testOverlap: (a, b) ->
    !(b.lowerBound.x - a.upperBound.x > 0 || b.lowerBound.y - a.upperBound.y > 0 ||
      a.lowerBound.x - b.upperBound.x > 0 || a.lowerBound.y - b.upperBound.y > 0)
