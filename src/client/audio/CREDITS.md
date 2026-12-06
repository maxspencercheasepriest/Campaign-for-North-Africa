# Music and sound credits

## What ships with the game

### Recorded music (the default)

| File | Track | Composer | Licence | Source |
| --- | --- | --- | --- | --- |
| `music-map.mp3` | "Downtown Boogie" | Bryan Teoh | Public domain (CC0); the file's own tag says "composed and dedicated to the Public Domain in 2020" | [FreePD](https://freepd.com), via the CC0 mirror [github.com/0lhi/FreePD](https://github.com/0lhi/FreePD) (`Miscellaneous/Downtown Boogie.mp3`) |
| `music-battle.mp3` | "Bar Brawl" | Bryan Teoh | Public domain (CC0); the file's own tag says "composed and dedicated to the Public Domain in 2020" | [FreePD](https://freepd.com), via the CC0 mirror [github.com/0lhi/FreePD](https://github.com/0lhi/FreePD) (`Upbeat/Bar Brawl.mp3`) |

FreePD is Kevin MacLeod's library of public-domain music. No credit is required, but it is given here anyway.

### Generated music and sound effects

These are made live by the game in `src/client/audio.js` (Web Audio API). There are no recordings and no third-party
material, so there is nothing to license. Pick "Game-made tunes" in the sound panel to hear the music.

- **Campaign map: "Wireless Swing".** An original 16-bar swing tune in B-flat (walking bass, brushed drums, piano
  comping, clarinet melody) played through an old-radio filter, in the style of 1940s dance bands.
  Written for Desert Command; covered by the project's own licence.
- **Battles: "Sand and Steel".** An original rock loop in E minor (distorted power-chord riff, bass, rock drums).
  Written for Desert Command; covered by the project's own licence.
- **Sound effects** (rifle, machine gun, tank gun, anti-tank gun, howitzer and shell whistle, explosions, sand hits,
  engines, footsteps, button clicks): synthesised from noise and oscillators. Original.

## Changing the recordings

Replace the files here and the game plays them instead (they loop):

| File | Plays |
| --- | --- |
| `music-map.mp3` or `music-map.ogg` | On the campaign map |
| `music-battle.mp3` or `music-battle.ogg` | During battles |

Only add tracks you are allowed to redistribute with the game, and list each one below with its title, author, source
link and licence. Safe choices:

- **Public domain**: 1940s recordings are mostly still under copyright in the UK and EU, so check each one. US
  recordings published before 1925 are public domain, and Musopen and the Free Music Archive mark public-domain
  pieces clearly.
- **CC0**: no attribution needed (for example tracks marked CC0 on OpenGameArt or Freesound).
- **CC BY**: free to use with a credit line here and in the game's credits (for example Kevin MacLeod's
  incompetech.com tracks, CC BY 4.0, which include swing, big band and rock pieces).

Avoid "NC" (non-commercial) and "ND" licences if the game might ever be sold, and avoid anything ripped from YouTube or
a commercial album.

