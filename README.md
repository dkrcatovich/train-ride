# Train Ride

Collect train cars, build routes between US cities, and finish your tickets.
For 2 to 4 players, against the computer (Easy, Medium, Hard) or passing one device around.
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
- When someone has 2 or fewer train cars left, everyone gets one last turn.
- Double tracks: with 2 or 3 players, only one of the pair can be used.

## How the code is organized

```
content/board.py      cities, routes and tickets. Edit this to change the map
content/build.py      turns board.py into map-data.js (python3 content/build.py)
content/us-states.json  state outlines (US Census, from the us-atlas package, ISC license)
map-data.js           made by build.py, don't edit
rules.js              the rules, with no drawing code
ai.js                 the computer players
art.js                the train car drawings and the shape for each color
map-view.js           draws the map; drag, zoom, tap, and the train that rides a finished ticket
game.js               the screen: turns, panels, saving
tools/check.js        rule tests and computer-only games: node tools/check.js
tools/icon.html       source for the app icon
sw.js                 offline cache (network first, so updates show right away)
```

### Python analogies

- **`state`** is the whole game as one plain object, like a nested dict. Saving is `JSON.stringify(state)`, the same idea as `json.dumps`.
- **`rules.js`** is like a Python module of functions that all take `state` first. It never touches the screen, so Node can test it.
- **`render()`** redraws everything from `state` after each move, so the screen can't drift out of step with the game.
- **`async` / `await`** work like `asyncio`: `await sleep(650)` gives a computer player a beat to "think".

## Changing the map

Edit `content/board.py` and run `python3 content/build.py`. Route lengths and ticket values come from real distances.
It stops with a message if tracks cross, a route is listed twice, or a color is misspelled.

## Computer players

They only see what a person in that seat would see. Each turn they work out the cheapest set of routes that finishes
their tickets, build one if they can, and otherwise pick up cards they need. The numbers in `LEVELS` at the top of `ai.js`
set how often they get distracted, how well they choose tickets, and how much they chase long routes.

## Changing things

Bump `VERSION` in `sw.js` whenever you change a file, so installed copies pick up the update.
