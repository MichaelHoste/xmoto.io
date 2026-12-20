class Math2D

  # Rotate point from angle around axe
  @rotate_point: (point, angle, rotation_axe) ->
    new_point =
      x: rotation_axe.x + point.x * Math.cos(angle) - point.y * Math.sin(angle)
      y: rotation_axe.y + point.x * Math.sin(angle) + point.y * Math.cos(angle)
