# Sona Arcade

Seven original games in one app, made for blind and sighted players. For Linux (NixOS,
GTK 3), Android and Windows.

* **Lantern Keep**, an adventure. Rowan the red panda, ranger of the valley lantern, explores a valley
  and three dungeons, finds keys and bombs, fights puddle blobs, flitter moths and thornlings with a lantern staff, and beats three
  bosses to win back the crystals.
* **Starfall Party**, a party board game for one to four people. Roll the dice, gather
  coins, buy stars, and play a sound game after every round: Quick Draw, Echo Notes,
  Coin Count and Star Catch.
* **Boulder Peak**, a climbing game. Tuck the pika climbs ladders up four mountains and
  jumps over the boulders that Rumbold the stone giant rolls down.
* **Comet Run**, a speed game. Skye the swift races down a three-lane sky track,
  jumping spikes, ducking bars, dodging walls and gathering sparks.
* **Moonberry Maze**, a maze chase. Kip the hamster eats glowberries in three garden
  mazes while four night beetles, Snip, Clatter, Bumble and Whirr, hunt him. A sunseed
  makes the beetles sleepy, so Kip can shoo them home.
* **Stack Fall**, falling blocks. Shapes of four squares fall into a well; fill whole rows
  to clear them, and clear 100 rows to win. Bea the beaver builder cheers you on.
* **Moon Tiles**, mahjong tile matching. Take away matching pairs of free mahjong tiles
  from piles in three gardens, with Lotus the crane.

## Profiles, saving, settings and scores

* When the app opens, choose your profile, make one (a password is optional), or play as
  a guest. Each profile keeps its own settings, scores and saved games.
* Pause any game and choose **Save and quit**; next time choose **Continue your saved
  game**. Closing the app in the middle of a game saves it too.
* **Settings** has everything: speech on or off and its speed, character voices, sound
  effects, music and background sounds each with their own volume, difficulty, the
  helpers in each game, party choices, high contrast and large text, and a button to
  put every setting back to normal.
* The **Scoreboard** shows the ten best scores in every game on this computer.

## Simple keys, the same in every game

Arrow keys move. Space or Enter does the main action. Escape or P pauses. H or F1 tells
the keys for the game. L looks around, S tells the score, Q tells your quests, R repeats
the last message, W tells what is around you. On Android, big buttons sit under every
game, and with TalkBack off you can swipe on the game to move, tap for the main action
and hold to look.

All characters, places, pictures, sounds and music are original and were made for this
app. The music and sound effects are made by the app itself from simple waves.

## Quests and levels

Press Q in any game to hear your quests.

* Lantern Keep: side quests from Old Thistle: find his lost lantern wick, rescue
  Pipkin the mouse, and collect six gems. Each brings a reward.
* Starfall Party: three boards (Moonlit Garden, Frosty Pier with icy spaces, Ember
  Picnic with steam vents), five sound games including Rhythm Tap, and bonus stars at
  the end for the sound game champion, the coin collector and the luckiest friend.
* Boulder Peak: eight mountains. The last four have fast boulders and double throws.
  Every mountain has a gem quest.
* Comet Run: six zones, with bubbles, lightning and gusts of wind in the new ones. Each
  zone has a spark quest.
* Moonberry Maze: six gardens. The new ones have magic gates at the sides, and every
  garden has a golden acorn quest.

## Made to be played by ear

* Every game speaks: rooms and what is in them, whose turn it is, what just happened.
* Every character has its own voice, with its own pitch and speed and a little sound
  before it speaks: Rowan, Old Thistle and the three bosses, Maple, Sprout, Tango and
  Willow, Tuck, Dot and Rumbold, Skye, and Kip.
* Thirteen original tunes: the music changes for dungeons, boss fights, sound games,
  sleepy beetles and each zone of Comet Run. Quiet background sounds (birds, drips,
  wind, crickets) tell you where you are. Each can be turned off in Settings.
* Sounds come from the left or right to show where things are: monsters, boulders,
  ladders, things on the track, the beetles in the maze. Louder means closer. Use headphones if you can.
* Every game has **Learn the sounds**, to hear each sound with its meaning.
* L looks around, S tells the score, R repeats the last message, F1 tells the keys.
* Easy, Normal and Hard. Easy aim in Lantern Keep, a ladder beacon in Boulder Peak and a berry beacon in Moonberry Maze.
* High contrast and large text. On Linux it speaks with the voice chosen for all your
  apps, and the menus work with your screen reader.

## Run it

* Linux (NixOS): `nix-build` then `result/bin/sona-arcade`.
* Android: install `SonaArcade.apk` from the releases page.
* Windows: unzip `SonaArcade-Windows.zip` and run `SonaArcade.exe`.

## Build and test

* Game rules, sounds and pictures: `www/games.js`, `www/sounds.js`, `www/draw.js`,
  shared by all three versions. Linux app: `linux/main.js` (GJS). Phone and Windows:
  `www/app.js`.
* `node tests/test_games.js` plays every game with computer players (they win Lantern
  Keep and Comet Run every time and clear Moonberry Maze) and checks every sound exists.
* `electron tests/web_smoke.js` (on a hidden display) tests the phone and Windows app.
* Android: `cd mobile/android && nix-shell sdk.nix --run ./build.sh`.
* Windows: `nix-shell -p curl unzip zip nsis librsvg imagemagick python3 --run windows/build.sh`.

## License

Sona Arcade is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License, version 3 or (at your option) any later version.
See [LICENSE](LICENSE).
