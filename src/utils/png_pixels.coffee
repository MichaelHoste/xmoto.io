# The pixels of a PNG image as written in the file, the colors under the
# transparent pixels too: a browser multiplies the colors by their alpha when
# it reads an image (the color under an alpha of 0 is lost). X-Moto draws the
# sky without blending (BLEND_MODE_NONE): it shows these colors (the white
# paper of Notebook_534.png is transparent). See Sky.opaque_texture.
#
# 8-bit RGB or RGBA, not interlaced (the transparent skies of the theme), else
# null: the image is then read by the browser.
class PngPixels

  # A promise of { width, height, data } (data: RGBA, 4 bytes a pixel), or of null
  @load: (url) ->
    fetch(url)
      .then((response) -> response.arrayBuffer())
      .then((buffer) => @decode(new Uint8Array(buffer)))
      .catch(-> null) # (no DecompressionStream in the browser...)

  @decode: (bytes) ->
    view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    return null if bytes.length < 8 || view.getUint32(0) != 0x89504E47 # (signature)

    chunks = []
    offset = 8
    while offset + 8 <= bytes.length
      length = view.getUint32(offset)
      type   = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7])
      data   = bytes.subarray(offset + 8, offset + 8 + length)
      if type == 'IHDR'
        width      = view.getUint32(offset + 8)
        height     = view.getUint32(offset + 12)
        depth      = data[8]
        color_type = data[9]
        interlace  = data[12]
      else if type == 'IDAT'
        chunks.push(data)
      else if type == 'IEND'
        break
      offset += 12 + length

    return null if depth != 8 || interlace != 0 || color_type not in [2, 6] # (2: RGB, 6: RGBA)
    channels = if color_type == 6 then 4 else 3
    @inflate(chunks).then((raw) => @unfilter(raw, width, height, channels))

  # The image data (zlib)
  @inflate: (chunks) ->
    stream = new Blob(chunks).stream().pipeThrough(new DecompressionStream('deflate'))
    new Response(stream).arrayBuffer().then((buffer) -> new Uint8Array(buffer))

  # Each line starts with its filter (none, sub, up, average, Paeth): RGBA pixels
  @unfilter: (raw, width, height, channels) ->
    stride   = width * channels
    line     = new Uint8Array(stride)
    previous = new Uint8Array(stride) # (the line above, 0 for the first one)
    data     = new Uint8ClampedArray(width * height * 4)

    for y in [0...height]
      start  = y * (stride + 1)
      filter = raw[start]
      for x in [0...stride]
        a     = if x >= channels then line[x - channels] else 0     # left
        b     = previous[x]                                         # up
        c     = if x >= channels then previous[x - channels] else 0 # up left
        value = raw[start + 1 + x]
        switch filter
          when 1 then value += a
          when 2 then value += b
          when 3 then value += (a + b) >> 1
          when 4
            p  = a + b - c
            pa = Math.abs(p - a)
            pb = Math.abs(p - b)
            pc = Math.abs(p - c)
            value += if pa <= pb && pa <= pc then a else if pb <= pc then b else c
        line[x] = value & 255

      for x in [0...width]
        i = (y * width + x) * 4
        j = x * channels
        data[i]     = line[j]
        data[i + 1] = line[j + 1]
        data[i + 2] = line[j + 2]
        data[i + 3] = if channels == 4 then line[j + 3] else 255

      [line, previous] = [previous, line]

    { width: width, height: height, data: data }
