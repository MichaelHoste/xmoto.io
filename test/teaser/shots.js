// The shots of the teaser, in order. The music has 120 beats per
// minute (music.js): a shot starts on a beat, every half second.
//
//   length:      seconds in the video
//   level:       its number; from: the second of its world record it starts at
//   scene:       a scene of record.js, instead of a plain world record
//   zoom:        closer than the game (hide_record: without the name of the
//                player under the time)
//   frame:       'window' or 'phone': the game in it, smaller
//                ('home': the home screen of a phone, 'end': the last image)
//   titles:      [second of the shot, text], shown once, for 1.7s: it's the
//                subject until the next one
//   keys, turns: a ride of the player instead of a record (record.js)
//   behind:      the ghost of the best run, late (hundredths)
//   switches:    [second, ghost]: the clicks on the switches of the ghosts
//   bigger:      the bar of the ghosts grows, to be read: from, there, until,
//                back (seconds)
//   background:  the shot blurred behind (drawn: nothing else is filmed)
module.exports = [
  { id: 'hook',      length: 6, level: 943,   from: 25.7,  titles: [[0.4, 'X-Moto is back.'], [2.4, 'In your browser.']], logo: 4.5 },

  { id: 'island',    length: 3, level: 9158,  from: 16.9,  titles: [[0, 'The original graphics.']] },
  { id: 'valley',    length: 2, level: 9162,  from: 6.0 },
  { id: 'far_away',  length: 2, level: 6948,  from: 25.2 },

  { id: 'ball',      length: 4, level: 4304,  from: 18.9,  hide_record: true, titles: [[0, 'The original physics.']] },
  { id: 'bricks',    length: 2, level: 4129,  from: 16.9,  zoom: 1.6 },
  { id: 'avalanche', length: 3, level: 4154,  from: 5.6 },
  { id: 'lava',      length: 2, level: 6392,  from: 23.8 },

  { id: 'fish',      length: 2, level: 6322,  from: 16.6,  titles: [[0, 'The original scripts.']] },
  { id: 'shuttle',   length: 2, level: 3110,  from: 37.6 },
  { id: 'mario',     length: 4, level: 11600, from: 31.0,  titles: [[0, 'Even the crazy ones.']] },
  { id: 'teddy',     length: 2, level: 11187, from: 72.6 },
  { id: 'snake',     length: 2, level: 13512, from: 127.0 },

  { id: 'race',      length: 9, scene: 'race',   level: 943, from: 8.2, behind: 55, bigger: [0.4, 1.2, 7.2, 7.9],
    titles: [[0, 'Race the world record.'], [2.9, 'Or your best time.']], switches: [[1.9, 'record'], [4.1, 'personal'], [6.3, 'record']] },
  { id: 'replay',    length: 6, scene: 'replay', level: 943, from: 27.2, frame: 'window', titles: [[0, 'Rewind the world records.']] },
  { id: 'levels',    length: 5, scene: 'levels', level: 943, frame: 'window', titles: [[0, 'The original 3,300 levels.']] },

  { id: 'phone_ride',   length: 3, scene: 'phone_ride', level: 943,  from: 19.8, frame: 'phone', titles: [[0, 'Play on your phone.']] },
  { id: 'phone_inputs', length: 5, scene: 'phone_ride', level: 7388, frame: 'phone', turns: [1.85, 3.55],
    keys: [[0, 1, 0], [0.6, 1, 1], [1, 1, -1], [1.3, -1, 0], [1.9, 1, 0], [2.4, 1, 1], [2.7, 1, -1], [3, -1, 0], [3.6, 1, 0], [4.2, 1, 1], [4.5, 1, -1]] },
  { id: 'phone_replay', length: 4, scene: 'phone_replay', level: 9158, from: 5.6, frame: 'phone' },
  { id: 'install',      length: 4, scene: 'phone_start',  level: 943, frame: 'home', background: 'island', titles: [[0, 'Install it like an app.']] },

  { id: 'end', length: 5, drawn: true, background: 'island', frame: 'end', logo: 0 },
];
