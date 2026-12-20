class Infos

  constructor: (level) ->
    @level  = level
    @assets = level.assets

  parse: (xml) ->
    xml_level   = $(xml).find('level')
    @identifier = xml_level.attr('id')

    xml_infos    = $(xml).find('level').find('info')
    @name        = xml_infos.find('name').text()
    @description = xml_infos.find('description').text()
    @author      = xml_infos.find('author').text()
    @date        = xml_infos.find('date').text()

    xml_border = xml_infos.find('border')
    @border    = xml_border.attr('texture')

    xml_music = xml_infos.find('music')
    @music    = xml_music.attr('name')

    return this
