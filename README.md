# Train Ride

Collect train cars, build routes between cities, and finish your tickets. Two maps: USA and Michigan.
For 2 to 4 players: against the computer (Easy, Medium, Hard), passing one device around, or online with each player on their own device.
Plain HTML, CSS and JavaScript, no build step to play, works offline once loaded, and can be added to a phone's home screen.

## Run it

```
python3 serve.py
```

then open http://localhost:8776. In Safari, a hard refresh is Cmd+Option+R.

## Rules in short

- Each turn, do one thing: take 2 cards, build a route, or draw tickets.
- A face-up engine (the wild card) uses the whole turn.
- Routes score 1, 2, 4, 7, 11 or 16 points for 1 to 6 cars.
- Finished tickets add their value, unfinished ones subtract it. The longest unbroken line earns 10.
- Tap a ticket to shade the ways to finish it. The darkest is the most direct; lighter ones take more cars.
- At the start of your turn you see what the others did since your last one. `Skip` cuts it short and `Replay` shows it again.
- When someone has 2 or fewer train cars left, everyone gets one last turn.
- Double tracks: with 2 or 3 players, only one of the pair can be used.

## How the code is organized

```
content/usa.py        the USA map: cities, routes and tickets. Edit this to change it
content/michigan.py   the Michigan map, same layout
content/build.py      turns both into map-data.js (python3 content/build.py)
content/*.json        state and county outlines (US Census, from the us-atlas package, ISC license)
map-data.js           made by build.py, don't edit
rules.js              the rules, with no drawing code
ai.js                 the computer players
art.js                the colors and train car drawings
map-view.js           draws the map; drag, zoom, tap, and the train that rides a finished ticket
game.js               the screen: turns, panels, saving
online.js             sharing a game through Firebase: sign-in, joining, sending moves
online-home.js        the online part of the home screen, and the waiting room
firestore.rules       who may do what online, for ALL of DK's games (paste into the Firebase console)
vendor/firebase/      Firebase library, loaded only for online play
tools/check.js        rule tests and computer-only games: node tools/check.js
tools/icon.html       source for the app icon
sw.js                 offline cache (network first, so updates show right away)
```

### Python analogies

- **`state`** is the whole game as one plain object, like a nested dict. Saving is `JSON.stringify(state)`, the same idea as `json.dumps`.
- **`rules.js`** is like a Python module of functions that all take `state` first. It never touches the screen, so Node can test it.
- **`render()`** redraws everything from `state` after each move, so the screen can't drift out of step with the game.
- **`async` / `await`** work like `asyncio`: `await sleep(650)` gives a computer player a beat to "think".

## Online play

Each game is one Firestore document, `trainRide/{CODE}`, holding `JSON.stringify(state)`. The player whose turn it is
writes the new state after each action, and Firebase sends it to everyone else. `firestore.rules` enforces:

- Only people in the `approved` list can start a game. Anyone signed in can join one if they have its code.
- Only the player whose turn it is can write, one numbered move at a time. Only the host can delete a game.

**Known limit:** every player's device holds the whole game, including other hands and the order of the pile. The screen
never shows them, but someone who knows browser developer tools could look. Hiding them properly needs a server that
deals the cards.

To try it on one computer without touching the real database: run `firebase emulators:start --only auth,firestore`, open
http://localhost:8776/?emu, and run `Online.testSignIn('ann')` in the browser console.

## Changing the map

Edit `content/usa.py` or `content/michigan.py` and run `python3 content/build.py`. Route lengths and ticket values come from real distances.
It stops with a message if tracks cross, a route is listed twice, or a color is misspelled.

The Michigan map isn't quite to scale. `MAGNIFY` in `michigan.py` swells the area around metro Detroit a little so Plymouth, Ann Arbor
and Detroit have room for track, a few dots are nudged apart, and Isle Royale is left out.
Manistique to Northport and Alpena to Drummond Island are made-up lake crossings, so the bridge isn't the only way north.

`UNITS_PER_CAR` in each map file sets how long routes come out: a smaller number means more cars per route.

To add another map, copy one of those files and add it to `MAPS` in `build.py` and to the Map choice in `index.html`.

## Computer players

They only see what a person in that seat would see. Each turn they work out the cheapest set of routes that finishes
their tickets, build one if they can, and otherwise pick up cards they need. The numbers in `LEVELS` at the top of `ai.js`
set how often they get distracted, how well they choose tickets, and how much they chase long routes.

## Changing things

Bump `VERSION` in `sw.js` whenever you change a file, so installed copies pick up the update.
