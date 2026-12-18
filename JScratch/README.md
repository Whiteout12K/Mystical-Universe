# JScratch: JavaScript Scratch-style blocks

This document is the starting reference for AI assistants and developers working on JScratch. It describes the current implementation, including limitations, rather than promising complete Scratch compatibility.

## Purpose and project boundaries

JScratch is a browser canvas game engine with JavaScript functions that compose Scratch-style command blocks and reporters. The user's game is authored in event scripts under `program/`, with startup/menu flow in `program/begin.js`. The Start button fades out the menu and broadcasts `World`; `program/world.js` defines an empty world with c1's default GIF costume and WASD/arrow movement. The player can move fully off stage; its position is not clamped to the visible canvas.

The entry page is `/JScratch/canvas.html` (capitalization matters). The engine previously lived at `/ml-game/`; root `_redirects` preserves old URLs. Website tools such as the team builder, map, and profile viewer are separate and live in `/webpages/apps/`. Their shared skill stylesheet is `/assets/css/mlg-skill.css`.

## Files and loading

| File | Responsibility |
| --- | --- |
| `canvas.html` | Canvas, ordered classic script tags, variable monitor |
| `js/back-process.js` | ENGINE state, block registration, execution, scheduling, rendering, Sprite class, assets, broadcasts, lifecycle |
| `js/media.js` | Pixel rendering settings, shared GIF timelines, source alpha masks, media blocks |
| `js/camera.js` | Camera movement/follow/zoom blocks, viewport transforms, off-screen culling |
| `camera.json` | Default camera position, zoom, follow target, and culling |
| `js/vendor/gifuct.js` | Bundled GIF parser/decoder; MIT license and pinned versions in `gifuct.LICENSE.txt` |
| `js/control.js` | Control and broadcast block constructors |
| `js/lists.js` | Named, mutable, one-based lists and live list reporters |
| `js/solid.js` | Opt-in directional solid response, target selection, swept movement and sliding |
| `js/operator.js` | Variables, arithmetic, conditions, strings |
| `js/sprite.js`, `js/motion.js`, `js/clone.js` | Sprites, movement, clone creation and clone events |
| `js/sensing.js`, `js/sound.js` | Pointer/keyboard, collision reporters, Web Audio |
| `js/canvas.js` | Background color and costume blocks |
| `js/json.js`, `js/data.js` | Named JSON documents and website player-data integration |
| `js/combat.js`, `js/effects.js` | Shared Mystical Legends combat and status engine, with JScratch actor and HUD bindings |
| `js/ui.js` | Procedural Sprite subclass: text, bars, shapes, live bindings, and image UI |
| `js/block-api.js`, `js/extensions.js` | Declarative runtime block definitions and extension constructors |
| `js/program-loader.js`, `program/project.json` | Recursive program discovery and startup registration barrier |
| `BLOCKS.md` | AI/developer guidance for adding blocks safely |
| `program/begin.js` | Startup, main menu, and transition into World |
| `program/world.js` | World listener, player costume, and keyboard movement |
| `program/sample.js` | Flat, commented examples for every public block; not loaded by the entry page |
| `images/` | Assets local to the engine/game |

Keep script order in `canvas.html`: the bundled GIF decoder first, back-process next, media and camera next, other block libraries next, and extensions plus the program loader last. These are classic scripts sharing global lexical bindings, not ES modules. `js/block-api.js` supplies extension metadata validation before the engine loads; `js/extensions.js` installs custom blocks before `js/program-loader.js` loads the recursive program manifest. Relative asset URLs such as `images/menu/BG1-1.svg` resolve against the page URL, not the JavaScript file URL. Root-relative website assets remain under `/images/`.

Serve the repository root over HTTP for local use, for example `python3 -m http.server 8000`, then visit `/JScratch/canvas.html`. Static serving does not provide the website's `/api/me` or player-save endpoints.

## Running and exporting the game

Keep `canvas.html`, `camera.json`, `js/` (including its vendor files), `program/` (including `project.json`), and all assets referenced by your scripts. Serve these files over HTTP/static hosting and open `canvas.html`; fetching program files and configuration requires HTTP rather than opening the page with `file://`. The runtime executes raw JavaScript directly without a build step.

`program/project.json` explicitly lists executable files. For example:

```json
{
  "version": 1,
  "files": ["begin.js", "world.js", "scenes/battle.js"],
  "references": ["sample.js"],
  "folders": ["scenes"]
}
```

When adding scripts by hand, update `files`; a folder is not automatically scanned by the browser. Keep paths relative to `program/`. All executable files finish event/function registration before startup. Put game work inside event bodies and use explicit synchronization for dependencies. `sample.js` and `reference/` examples are excluded from execution.

Keep `js/block-api.js` and `js/extensions.js`: both supply runtime behavior, including custom functions. Preserve script-tag loading order in `canvas.html`; the tags use `defer`, so they download in parallel and still execute in that order before the window load event. The included game uses project-relative assets and runs from a subdirectory on a static host. Other projects should ship their referenced assets alongside the game or provide reachable URLs. The player account integration remains optional for other projects. This website's canvas.html opts into js/player-gate.js and requires a signed-in server or offline browser profile before gameplay.

## Construction happens before execution

Most command functions create a plain block object and call `ENGINE.recordBlock()`. They do not immediately change the game. For example, `setVar("score", 10)` constructs a command to execute later. Blocks have a `type`, `_id`, and parameters.

JavaScript evaluates child arguments before calling their parent. A container such as `repeat()` absorbs its children from the top-level program so they execute only inside that container. `ENGINE.absorbBlocks()` and `absorbNested()` support this bookkeeping; `compactProgram()` removes absorbed entries before execution. Do not manually push nested blocks into `ENGINE.scripts` or `ENGINE.program`.

Reporters such as `getVar("score")` and `add(...)` construct descriptions of values. `resolveValue(reporter, context)` evaluates them at execution time. Use reporters inside conditions and arithmetic; native JavaScript `if (getVar(...))` tests the reporter object, and native `+` does not perform reporter arithmetic.

```js
makeVar("score");
setVar("score", 0);
repeat(2,
    repeat(3,
        changeVarBy("score", 1),
    ),
);
// score becomes 6 when the program executes.
```

Use rest arguments for child commands: `repeat(3, firstBlock, secondBlock)`. Passing one array as a child is not equivalent; use `repeat(3, ...blocks)` when assembling an array yourself. Do not put arbitrary values, functions, or strings in command lists. The special string `"else"` is supported only as the separator in `ifBlock()`.

## Startup scripts

Use `whenStart(...blocks)` to define a startup script instead of leaving game commands at the top level:

```js
whenStart(
    loadPlayerData(),
    setVar("Scene", "Main Menu"),
    broadcast("Main Menu"),
);
```

Children are absorbed from the top-level program during construction and execute on every start/restart. Multiple startup hats run independently and concurrently, just like matching broadcast listeners. They obey the same waits, cancellation, frame budgets, and nesting rules. Legacy top-level commands remain supported for existing programs. Keep event declarations at the top level, with commands inside their bodies.

## Control flow and nesting

| API | Current behavior |
| --- | --- |
| `repeat(times, ...blocks)` | Floors finite counts, clamps below zero, executes sequentially and yields between iterations |
| `forever(...blocks)` | Repeats while its context is active and yields a frame after each body |
| `whileBlock(condition, ...blocks)` | Tests before every body, yields a frame after each body |
| `repeatUntil(condition, ...blocks)` | Runs while the condition is false, yields a frame after each body |
| `ifBlock(condition, ...thenBlocks, "else", ...elseBlocks)` | Executes one branch; else is optional |
| `wait(seconds)` | Waits using the runtime clock; decimal seconds supported |
| `waitUntil(condition)` | Polls until true, using runtime waits |
| `endScript()` | Ends the entire current script context, including enclosing loops |
| `breakLoop()` / `continueLoop()` | Exits / advances the innermost loop without ending the script |
| `withoutScreenRefresh(...blocks)` | Runs computation loops without an iteration-frame delay, still respecting the shared execution budget |
| `stopScripts(message)` | Cancels active listeners in the named broadcast group, including their nested loops and waits |

Every command in a script is awaited before the next command. A top-level infinite loop prevents later top-level commands from running. Start independent behavior using separate broadcast listeners or clone listeners.

Conditions are re-evaluated when a loop reaches its test. An outer scene condition does not interrupt an inner repeat or glide. This is expected sequential behavior; add inner checks or explicitly design cancellation if the game needs immediate scene exit.

```js
whenBroadcast("Play",
    repeatUntil(gEqThan(getVar("score"), 10),
        ifBlock(keyPressed("space"),
            changeVarBy("score", 1),
            "else",
            wait(0.05),
        ),
    ),
);
setVar("score", 0);
broadcast("Play");
```

Use `equal`, `gThan`, `lThan`, `gEqThan`, `lEqThan`, `and`, `or`, and `not` for reporter conditions. `equal()` uses strict JavaScript equality; numeric-looking strings assigned through variable setters are normalized to numbers. Most conditions use JavaScript truthiness. `whileBlock()` additionally converts literal strings `"true"` and `"false"` to booleans. Avoid relying on string truthiness for boolean conditions.

## Broadcasts, clones, and scope

`whenBroadcast(message, ...blocks)` registers a listener during program construction and absorbs its body. It does not run the body on registration. `broadcast(message)` starts each listener independently and continues; `broadcastAndWait(message)` waits for all matching listeners. Waiting for an infinite listener never finishes. Every matching listener starts independently, including multiple listeners with the same name. Broadcasting again starts another independent set; existing listeners are not cancelled or serialized. There is no default script concurrency cap. All scripts share a cooperative per-frame execution budget, including recursive broadcasts. A recursive broadcast can still grow memory indefinitely; inspect active script counts and use explicit cancellation when its work is no longer needed.

Each broadcast listener receives a fresh script context. Broadcasts started from clones do not automatically retain the originating clone context. Global variables are shared across all scripts. Sprite variables belong to the targeted sprite. Script contexts also have `privateVariables`; do not invent a public private-variable API without checking the source.

`makeClone(name)` copies the sprite's current state and starts registered `whenClone(name, ...blocks)` listeners. In clone contexts, the source sprite name or `"self"` targets that clone through context-aware sprite helpers. Use `getCloneName()`, `getCloneId()`, or the equivalent `cloneName()` / `cloneId()` reporters for clone identity.

```js
whenClone("Particle",
    repeat(10,
        moveBy("self", 2, 0),
        wait(0.02),
    ),
    deleteClone(),
);
createSprite("Particle");
spriteCostume("Particle", "images/menu/torch_full.png", 0.2);
makeClone("Particle");
```

`deleteClone()` deletes the current clone and ends its executing context; its constructor accepts no target argument. `deleteClonesOf(name)` deletes matching clones, or all clones for `"all"`. Deletion makes all contexts for those clones inactive. Clone IDs are allocated in constant time and are not reused within a run. There is no default clone cap; an optional `maxClones` setting is available. Device memory, rendering, and script workload still determine practical capacity.

## Coordinates, assets, and reporters

World-coordinate sprite x/y are their center, with positive y upward. Scale 1 gives a sprite width of 160 game units, preserving image aspect ratio. The default logical canvas is 540 by 360 stage units. Its declared box stays fixed while its height fills the container and its centered visible horizontal span responds to the screen aspect ratio; the backing buffer accounts for device pixel ratio. Motion rotation is in degrees; `sin()` and `cos()` take degrees too. `glideTo()` and `glideToSprite()` use seconds and the runtime clock. The latter captures the target position at glide start.

Costume loading is asynchronous. Assigning a costume does not await image readiness. `MLGame.preloadAssets(paths)` can preload images through the developer API. Sound requires browser audio activation through user interaction.

Sensing reporters include `keyPressed`, `touchingMouse`, `touchingSprite`, `distanceMouse`, `distanceSprite`, mouse coordinates, and date/time values. Pointer and sprite collision tests use the current costume frame's source alpha, not the full image rectangle. Fully transparent pixels (alpha 0) never collide; every nonzero alpha, including partially transparent pixels, counts. Sprite masks are cached per decoded frame, merged into opaque row rectangles, transformed with sprite size/rotation/flips, and tested for positive-area overlap. Transparent margins and interior holes remain non-colliding. Sensing reporters alone do not block movement. Opt-in solid response, described below, uses the same costume masks to constrain motion.

Ghost effects and visual opacity do not change collision masks: a 100% ghosted costume collides exactly as the same non-ghosted costume would. Explicitly hidden, deleted, unloaded, or untouchable sprites remain excluded. Pixel masks require same-origin or CORS-enabled readable images.

`touchingColor(sprite, color)` retains its existing own-costume meaning; `spriteHasColor(sprite, color)` is the clearer equivalent. Image color scans are cached per decoded costume frame. `touchingStageColor(sprite, color)` checks other sprites and the backdrop through the target's source-alpha mask, using a reusable offscreen buffer at game-unit resolution. Ghost/opacity effects are ignored for these sprite color contacts as well. Stage-color sensing is more expensive than bounds tests and requires readable same-origin or CORS-enabled images. Procedural UI uses the same source masks and participates in stage-color sensing. Effect-bound health bars draw on a separate HUD layer and are excluded from the stage color sample.

`deltaTime()` reports seconds elapsed in the latest simulation frame. Use `moveBy("Player", mult(120, deltaTime()), 0)` inside a normal `forever()` to move at approximately 120 game units per second, rather than tying movement speed to the display refresh rate. Script frames are fixed-rate ticks (60 per second by default) shared with rendering: on 90/120/144 Hz screens the extra browser animation callbacks only advance clocks, so per-frame movement runs at the same speed as on 60 Hz screens.

`touchControls("dpad")` turns on a floating movement stick on touch screens (nothing on mouse/keyboard devices): an invisible zone covers the lower-left of the screen (up to half its width and height), and pressing anywhere in it shows a translucent stick centred under that finger until it lifts. `touchControls("off")` turns it off, and stop/restart always turn it off. Touches inside that zone go only to the stick, so keep tappable game buttons out of the lower-left while it is on. It presses `arrowleft/right/up/down`, so existing `keyPressed("leftarrow")` scripts work unchanged. Its touches never move the mouse or count as `leftclick`. Any other screen touch counts as `leftclick`, including a second finger while the d-pad is held, and touch hover (`touchingMouse`) ends when the last finger lifts.

JSON APIs include `getJson(name, path)`, `jsonLoaded(name)`, `jsonValue(name, path)`, `jsonExists`, `jsonKeys`, `jsonLength`, `jsonType`, and `removeJson`. Objects/arrays returned through JSON value reporters are serialized strings; `jsonKeys()` returns a comma-separated string. Player-data blocks depend on website authentication and server endpoints; read `data.js` before changing save behavior.

## Procedural UI sprites and canvas coordinates

UI elements are `UISprite` objects extending `Sprite`, stored in the same named sprite registry and rendered in the same layer order. Text, boxes/panels, circles, lines, buttons, and bars generate their own image pixels. They do not need a user-created costume for every value or progress state. Existing `uiText`, `uiProgressBar`, `uiBox`, and other constructors retain their argument signatures. `uiImage` remains available when an actual image is wanted.

World space is the default, including for UI. Positions are sprite centers. The usual movement, glides, scale, rotation, facing/flips, visibility, opacity, effects, variables, layering, cloning, alpha sensing, and opt-in solid response work with UI names. For UI, scale `1` is the generated element's configured dimensions (not the image-sprite 160-unit width). `uiSetSize()` changes those base dimensions; `spriteSetSize()` / `uiSetScale()` multiply them. Text measures its content automatically unless width/height are explicitly supplied. Lines are centered sprites; their `toX`/`toY` arguments describe the local line vector, with `width` as stroke thickness.

```js
uiText("Scoreboard", join("Score: ", getVar("Score")), 0, 120, 24, "#fff");
uiProgressBar("Health", 0, 100, 200, 20,
    getSpriteVar("Player", "Health"), getSpriteVar("Player", "Max Health"),
    "#333", "#2b5");
moveBy("Health", 10, 0);
spriteEffect("Scoreboard", "brightness", 20);
setSpriteVar("Health", "Owner", "Player");
```

Visual reporters such as text, bar value/max, color, and generated dimensions stay live; no `forever(uiSetText(...))` refresh loop is required. Changed visual values regenerate the cached bitmap and alpha mask; unchanged values reuse the same image. Transforms do not regenerate the bitmap. Off-screen UI defers rasterization until drawing or sensing actually needs the pixels.

| UI updater | Usage |
| --- | --- |
| `uiSetValue(id, value)` / `uiSetMax(id, max)` | Set or bind a bar's value / maximum |
| `uiSet(id, property, value)` | Set a shared transform property or generated visual style field |
| `uiBind(id, property, reporter)` | Explicitly bind a transform or visual property to a live value |
| `uiUnbind(id, property)` | Keep the current resolved value and remove its binding |
| `uiGet(id, property)` / `uiExists(id)` | Read a current property / check the UI object exists |

For example, `uiBind("Health", "x", spriteX("Player"))` follows the player's x coordinate. A bound transform owns that property; unbind it before moving it independently. Clone-scoped values retain their context, and cloned UI rebinds `"self"`/family-name reporters to that UI clone's own variables. UI and ordinary sprites share unique names. Generic `deleteSprite()` and `deleteAllSprites()` also remove UI; `uiClear()` removes only UI originals and clones. `goFront()` / `goBack()` and `uiSetLayer()` use the common sprite layer order, so fixed HUDs can be brought above world objects explicitly.

### UI names, glass widgets, input and animation

- **Names.** Every UI sprite is named `ui-…`; the prefix is added automatically (`uiText("Score")` creates `ui-Score`). Re-running the same kind of UI block updates it; using the same name for a different kind is an error, so UI names stay unique. Ordinary sprites cannot start with `ui-`. Sprite blocks accept either form (`moveTo("Score")` finds `ui-Score` when no sprite is named `Score`), so UI moves, scales, fades, clones, layers and collides like any sprite. `spriteByName(name)` is the shared lookup.
- **Layers.** UI and sprites share one layer order, so a sprite can stand in front of or behind a panel. UI is rasterized at its on-screen resolution (`uiRasterScale`) to keep text sharp on zoomed/high-DPI screens.
- **Glass widgets** (`js/ui.js`, metadata in `js/extensions.js`): `uiHealthBar`, `uiManaBar` (very thin flat 2D bars with an optional level tag such as `Lv.70`, centered `{value} / {max}` text, instant damage with a draining white chunk, smooth heals; health turns yellow/orange/red at `lowAt`/`warnAt`/`criticalAt`), `uiGlassPanel`, `uiGlassButton`, `uiSkillButton` (white glyph icon, key hint, cooldown sweep, optional energy ring), `uiIconButton` (round jump/sprint-style button), `uiSlider`, `uiToggle`, `uiTextInput` (hidden real `<input>` so phone keyboards open and game keys pause), `uiLabel` (word wrap), `uiNineSlice`, `uiDialog` (typewriter, waits for click/Enter/Space), `uiArrange`, `uiTooltip`. Inputs take reporters and stay live. Animated state is computed in `uiDerive` and is part of the raster key, so unchanged widgets are not redrawn.
- **Style object (⚙).** Every UI creation block (and `damageNumber`) accepts one optional trailing object with extra settings, e.g. `uiHealthBar(…, { border: 0, textOutline: 1, caption: "Boss" })`. Keys: `caption`/`captionSize`/`captionColor`/`captionX`/`captionY` (text on top of any widget), `textSize`, `textColor`, `textOutline`, `textOutlineColor`, `textShadow` (blur), `textShadowColor`, `textShadowX/Y`, bar keys (`label`, `border`, `borderColor`, `track`, `trailColor`, `lowAt`…), `tint`, `radius`, `iconTint`, `layer`, `opacity`, or any `uiSet` property. Values may be reporters. The editor shows it as a ⚙ panel instead of an input. `uiDefaultTextStyle` sets the text look for all UI without its own (-1/"" = widget default). Metadata blocks opt in with `style:true`; legacy constructors take it as a rest argument so their catalog signatures stay unchanged.
- **Damage numbers.** `damageNumber(sprite, amount, element, size, crit)` spawns a `ui-damage-N` world-space sprite with bold italic digits, a lighter gradient over the element color from `assets/css/mlg.css`, and a dark outline. The number pops, rises, fades, and removes itself.
- **Events and input.** `whenClicked(name)` and `whenKeyPressed(key)` are hat metadata (`hat:true`) registered like `whenBroadcast`. Clicks go to the topmost visible, non-ghosted sprite (`uiPointerTarget`), so things in front block things behind. `spriteHovered`/`spritePressed` use the same test. Per-frame work runs through `ENGINE.frameHooks`; runtime resets run `ENGINE.resetHooks`.
- **Animation and bubbles.** `tween(name, property, to, seconds, easing, wait)` animates x/y/size/rotation/opacity/effects or any numeric UI field; `wait=false` continues immediately. `phaseInSprite`/`phaseOutSprite` fade one sprite without waiting. `say`/`think`/`sayFor` create `ui-bubble-…` sprites that follow their owner. `timer`/`resetTimer`, `ask`/`answer` are in Sensing. `MLGame.UI.press/type/submit/pointerTarget` drive input from tests.

### Canvas-fixed coordinate mode

`spriteCoordinateMode(name, "canvas")` works for **any** sprite, including procedural UI. Canvas mode uses declared logical stage units from the canvas's top-left corner, x rightward and y downward. Positions measure the distance from the chosen canvas sides to the sprite's center. `(0, 0)` puts that center on the selected corner; the default sides are left/top. Width/height use the same logical stage units as edge gaps. Browser/container resizing scales the complete canvas, including sprite sizes and edge gaps, proportionally. Camera pan/zoom affects only world sprites; it does not resize canvas-mode sprites relative to the stage. Device-pixel-ratio scaling is applied internally.

```js
spriteCoordinateMode("Scoreboard", "canvas");
moveTo("Scoreboard", 100, 30); // Sprite center sits 100 stage units from left, 30 from top.
goFront("Scoreboard");
spriteCoordinateMode("Start Button", true); // true = canvas; false = world.
coordinatePlane("Start Button", "right", "bottom");
moveTo("Start Button", 80, 30); // Sprite center sits 80 stage units from right, 30 from bottom.
```

Sides can also be `"middle"`: x/y are then offsets from the center of the box or screen (x positive right, y positive up), so `moveTo(name, 0, 30)` with `coordinatePlane(name, "middle", "bottom")` stays horizontally centered at any window size. `"world"` restores normal world coordinates. `"canvas"` anchors to the full declared box; `"screen"` anchors to the visible screen edges, bounded by the declared canvas box on wider screens. Screen mode is distinct from canvas mode, not an alias. `coordinateModeOfSprite(name)` reports the normalized mode. Switching modes retains the numeric position/size and reinterprets them in the selected space; it does not automatically convert the previous on-screen position. `coordinatePlane(name, horizontal = "left", vertical = "top")` chooses left/right and top/bottom axes. It selects canvas mode for world sprites and preserves screen mode for sprites already in screen mode. Positions and x/y reporters become inward distances from those sides to the sprite center; positive movement increases that distance. Offsets survive resizing, cloning, and movement. Negative distances allow off-screen placement. Switching planes keeps the numeric distances. `moveToEdge` has been removed. Mouse hits, mixed-mode sprite contacts, and directional solid response use the same projected positions the renderer displays. `moveToSprite()` / `glideToSprite()` convert target centers between spaces; x/y reporters report the sprite's native mode, and distance reporters use the first sprite's units. Camera following is for world sprites; switching a followed sprite to canvas or screen mode stops following it.

## Lists and directional solid collision

Solid response is off by default. It is designed for top-down movement: there is no gravity, automatic velocity, jumping, bouncing, or pushing other sprites. Each moving sprite independently chooses whether to use response and which names to interact with. Other enabled sprites do not become global obstacles automatically.

```js
// After creating/positioning Player, Wall, Rock and Door:
makeList("World Solids", ["Wall", "Rock"]);
spriteCollisionTargets("Player", getList("World Solids"));
spriteSolid("Player", true);
moveBy("Player", 100, 0); // Stops short if one of those costume shapes blocks the path.
addToList("World Solids", "Door"); // Player now also interacts with Door.
spriteSolid("Player", false); // Its movement is unrestricted again; the target list is retained.
```

The selection is directional: if Player selects Wall, Player is blocked by Wall even if Wall has no response enabled. Wall's own movement checks only Wall's enabled flag and target list. To block both sprites, enable both and select each other. Disabling a sprite's own response does not remove it from another sprite's list of obstacles; remove its name from that other list when that is desired.

`spriteCollisionTargets(name, targets)` accepts a single sprite name, an array of names, or a reporter returning an array. `getList()` and array-valued `getVar()` / `getSpriteVar()` arguments are retained as live reporters and resolved at each movement, so selections can change without reassigning the sprite. A source name matches the original and all its clones; a clone ID name such as `"Wall#42"` selects only that clone. The moving sprite never blocks itself. Missing/deleted/unloaded/hidden/untouchable targets are skipped, and they do not need their own solid response enabled. Ghost=100 and opacity=0 do not remove source-alpha collision.

| Solid command / reporter | Usage |
| --- | --- |
| `spriteSolid(name, enabled = true)` | Enable/disable that sprite's own movement response |
| `spriteCollisionTargets(name, targets)` | Select literal names or a live list/array reporter |
| `solidEnabled(name)` | Report whether its response is enabled |
| `solidTargets(name)` | Report its currently resolved name array |
| `solidBlocked(name)` | Report whether the last movement was obstructed |
| `solidContacts(name)` | Report the last movement's hit names / clone ID names as an array |

`moveBy`, `moveTo`, `moveToSprite`, `glideTo`, `glideToSprite`, and explicit edge anchoring obey enabled response. Continuous swept checks prevent a single long move from skipping through thin selected obstacles. The remaining motion slides along the first contact surface and is swept again against the selected targets to stop at corners. Zoom and off-screen culling do not affect collision geometry. Glides keep their original duration and may finish short of their destination when blocked.

Collision response constrains movement, not costume, scale, rotation, or raw developer assignments to `.x` / `.y`. Those changes can create an existing overlap; the solver allows escape/tangential movement and blocks movement deeper into the overlap, without automatically pushing bodies apart. Disable response before intentional teleport placement and enable it afterward. Clones copy the source's enabled state and target selection, while live target reporters resolve in the moving clone's context. Last-contact state starts empty on a new clone.

Lists are global within the runtime and reset on restart. Item positions are **1-based**; `"last"`, `"random"` / `"any"` work where an item index is accepted, and deletion additionally accepts `"all"`. Invalid indices do nothing (or report an empty string for `listItem()`). These commands do not write website saves.

| List command / reporter | Usage |
| --- | --- |
| `makeList(name, items = [])` | Create only if missing |
| `setList(name, items)` | Replace with a copy of an array or array reporter |
| `addToList(name, item)` | Append; creates missing lists |
| `insertInList(name, index, item)` | Insert before a one-based index; length+1 appends |
| `replaceInList(name, index, item)` | Replace an existing item |
| `deleteFromList(name, index)` | Remove one item, or `"all"` |
| `clearList(name)` | Empty the list without deleting its name |
| `deleteList(name)` | Delete the named list |
| `getList(name)` | Report the live item array; missing names report `[]` |
| `listItem(name, index)` | Report an item or `""` for invalid positions |
| `listLength(name)` | Report item count |
| `listContains(name, item)` | Strict-equality item membership |

[`program/sample.js`](program/sample.js) uses flat examples grouped under `// <----- ... Blocks ----->` headings, with inline descriptions and bare reporter calls. It covers every registered block and reporter, including camera, media compatibility, lists, solids, UI, JSON, data, and custom blocks. Copy the individual examples into your game. This file constructs independent example commands and contains destructive commands and infinite loops; it is a reference, not a complete program to load alongside `begin.js`. The regular entry page continues to load the user's menu and World.

## Camera and off-screen rendering

[`camera.json`](camera.json) supplies the camera defaults. It is loaded once before the program starts; invalid or unavailable configuration falls back to `(0, 0)`, zoom `1`, and culling enabled. Restart and `cameraReset()` restore the loaded defaults. JSON stores settings; executable blocks are implemented separately in `js/camera.js`.

```json
{
  "x": 0,
  "y": 0,
  "zoom": 1,
  "follow": null,
  "offsetX": 0,
  "offsetY": 0,
  "offscreenCulling": true
}
```

Set `follow` to a sprite name such as `"Player"` to follow it as soon as it exists. Defaults do not enable following automatically. Coordinates are world units, with positive y upward. Zoom is a positive multiplier: `2` is twice as close, `.5` shows twice as much world. Neither zoom nor camera movement changes sprite positions, costume scales, dimensions, or collision shapes. Procedural UI defaults to world space and pans/zooms like sprites. Any sprite can opt into canvas mode to keep its logical stage-relative position and size independent of the camera.

| Block / reporter | Behavior |
| --- | --- |
| `cameraTo(x, y)` | Sets the view center and stops following |
| `cameraBy(x, y)` | Moves the view center by an offset and stops following |
| `cameraToSprite(name)` | Captures the sprite's position once, including clone-context `"self"` |
| `cameraFollow(name, offsetX = 0, offsetY = 0)` | Continuously follows a named sprite or current clone |
| `cameraStopFollowing()` | Keeps the current view center and stops following |
| `cameraZoom(multiplier)` | Sets the camera zoom without resizing sprites |
| `cameraX()`, `cameraY()`, `cameraZoom()` | Report current camera coordinates / zoom |
| `cameraReset()` | Restores the JSON defaults |

```js
// Place these inside a scene listener after creating Player.
cameraTo(0, 0);
cameraTo(spriteX("Player"), spriteY("Player")); // One-time position.
cameraFollow("Player");                        // Or continuously follow.
cameraZoom(2);
```

Sprite and background drawing, mouse-to-world coordinates, and edge anchoring use the zoomed viewport. Background costumes occupy world space centered at `(0, 0)` and pan/zoom with the camera; the background color still fills the entire view. Responsive resizing preserves camera position and zoom.

Off-screen culling rejects sprites using their rotated/scaled bounds before effects, GIF compositing for drawing, or canvas draw calls. Partly visible sprites remain visible. It also skips fully off-screen background images. This is a drawing optimization only: off-screen sprites and clones retain their scripts, positions, animation timelines, and collisions. Returning sprites use the current GIF timeline rather than restarting animation. `MLGame.inspect()` exposes `camera` and per-render `render.drawn` / `render.culled` counts. Culling can be disabled through the JSON config for debugging.

## Media settings and GIF animation

Crisp pixels and GIF autoplay are always enabled. There is no settings button and saved media preferences from older versions are ignored. Canvas resizing and rendering always disable image smoothing and use CSS `pixelated` rendering.

GIF costume URLs ending in `.gif` (including query/fragment suffixes) and GIF data URLs are parsed with the bundled decoder, rather than relying on native `drawImage()` playback. Sprite, background, and UI images share decoded assets and animation clocks. Frame delays, transparency, disposal modes, and GIF loop counts are respected; only a small patch cache is retained, not a canvas copy of every frame. Effects and collision masks refresh when the decoded frame changes. GIF asset readiness includes preparing the decoder. On a load/decode failure the native image remains available and a console warning explains why animation could not start.

GIF playback advances whenever the runtime is running and unpaused. Restart resets GIF timelines. Decode assets are shared across scenes and clones; clones using the same GIF share its animation phase. Legacy `setPixelCrisp()` / `setGifAutoPlay()` commands and matching `MLGame.configure()` options remain accepted for compatibility, but cannot disable these features.

The standalone runtime serves its bundled decoder locally; it requires no CDN or runtime package installation. The decoder is gifuct-js 2.1.2 with js-binary-schema-parser 2.0.3; copyright/license notices are retained under `js/vendor/`.

## Scheduler and developer API

The browser load handler resizes the stage, initializes audio, and starts the program after a 200 ms delay. `executeBlocks()` runs commands sequentially; `executeBlock()` resolves registered handlers and reports unknown block types or thrown handler errors, then ends the affected context.

Control execution uses an explicit stack so deeply nested command containers do not consume the JavaScript call stack. Program trees are validated for malformed commands, unknown reporters, and cycles before execution. Reporter evaluation also detects runtime cycles; custom reporter functions must return promptly.

The scheduler shares a configurable per-frame budget: by default 500 execution turns or 6 ms before yielding. Waking scripts recheck the shared budget instead of all executing in one burst. `runtimeWait()` stores waiters against `ENGINE.clock` and `frameNumber`. The animation loop advances the clock only while running and unpaused, clamps a frame's time advance to 100 ms, and on each fixed-rate tick resolves eligible waiters and renders. Valid script bodies are validated once and then reused. This is cooperative scheduling, not a Worker or background thread. Custom code must yield rather than blocking the main thread.

The public API is currently named `window.MLGame`, despite the folder being named JScratch. Preserve this compatibility unless an API migration is explicitly requested. It exposes `start`, `restart`, `stop`, `pause`, `resume`, `step`, `inspect`, block/reporter registration, execution helpers, context helpers, broadcasts, and asset preloading. Runtime events are `mlgame-state` and `mlgame-error`; their names also remain unchanged.

Stopping invalidates existing contexts using a run ID and releases waiters. Restart resets sprites, clones, variables, sounds, background, input, and UI before replaying the constructed program. It does not re-run the JavaScript source files or clear every external cache/store; broadcast registrations and JSON/player stores have separate lifetimes.

## Player accounts and saves

Sign in through the website or Account with your existing D1 username and password. The browser prepares a copy of that account for offline play after a successful sign-in. Local Wrangler uses the D1 binding configured for that server. The hosted website uses its own binding. Browser copies belong to the current hostname and port.

- `loadPlayerData()` selects the signed-in account. `getUsername()`, `getLoggedIn()` and `getData(key)` read its working copy. `updateData(key, value)` and `changeDataBy(key, amount)` save in the browser. `refreshPlayerData()` pulls reachable updates while preserving pending changes.
- The website tries D1 automatically. If D1 is unavailable, this browser can reopen a previously prepared account using the same credentials. The browser stores a salted verifier and reconnects with the current website session cookie. Create User registers with D1 when reachable. When D1 is unavailable, it creates a browser account with the same starting data, an email address, and a password of at least eight characters including one number. Later, use **Register with D1** in Account with the same username and password. If that username is already taken in D1, the browser account stays available.
- **Account → Player saves** checks and restores local backups when offline. When connected, it exports the current D1 save and restores only original, unchanged exports issued for the signed-in account.
- Website profile tools use the browser copy offline. Normal Account appearance edits save to D1 when connected, and edits made offline are sent when Account reconnects. Appearance preferences are separate from game progress.
- Game loads and window focus pull the latest reachable D1 save. Changes to separate top-level save fields can be combined. If both sides changed the same field, an upload leaves both copies intact. Game changes upload through `saveToD1()`. Use `addField("current_team.members", [])` to initialize a missing field and create its parent keys. It saves in the browser and preserves existing values. The next `saveToD1()` includes the new field with your other changes.
- An unsuccessful upload or restore leaves the browser copy intact. Export any browser progress you want to keep before replacing your D1 save. Backups contain game progress and the username. Account credentials and website appearance preferences stay with the account.

## Extending the engine

Read [BLOCKS.md](BLOCKS.md) before adding public blocks. Declare them in `js/extensions.js` with `defineJScratchBlock(metadata, handler)`. The runtime helper creates the JavaScript constructor, records commands for later execution, and registers handlers. Reporters construct live value descriptions. Containers absorb their trailing child commands.

```js
defineJScratchBlock({
    name: "awardPoints",
    kind: "command",
    category: "operator",
    params: [{name: "amount", default: 1}],
}, (block, context) => {
    const amount = Number(resolveValue(block.amount, context));
    if (Number.isFinite(amount)) {
        ENGINE.variables.Score = (Number(ENGINE.variables.Score) || 0) + amount;
    }
});
// In a game event: awardPoints(10)
```

Resolve reporter arguments with the current context. Async handlers must check `contextActive(context)` after external work before applying results. Use `runtimeWait(milliseconds, context)` for pause-aware timing. New ordinary containers execute their absorbed children with `executeBlocks(children, context)` so cancellation and clone context propagate. Custom containers have their own executor frame; break/continue target loops in that invocation. New loops and custom-method calls must integrate with the explicit execution stack rather than recursively calling JavaScript. Add examples to the flat `program/sample.js` reference.

## UI, cancellation, loading, and debugging

UI convenience functions construct recorded commands, just like sprite and variable commands. They run only when reached, so conditions, repeats, broadcasts, and clone contexts work consistently. Visual reporter values remain live, while transform arguments are resolved when the command executes unless explicitly bound. UI objects are drawn once in the shared sprite layer order; they do not use a second automatic overlay pass. The lower-level `MLGame.UI.create/get/delete/clear` developer methods remain immediate; `MLGame.UI.render()` is only a manual compatibility helper and normally should not be called.

`stopScripts("Scene name")` or `MLGame.cancelScripts("Scene name")` ends all active broadcast contexts in that group. This is optional; changing a variable named `Scene` does not implicitly cancel anything. Clone listeners are grouped by their source sprite name. Stop/restart invalidates all script contexts and aborts pending JSON/player requests. JSON/player loads have a configurable 30-second deadline covering the response body; obsolete results cannot update the next run. Player-save writes are ordered within each run to preserve concurrent increments, while other scripts continue. Aborting a save cannot undo a change the server already accepted.

Pause freezes the game clock. A debugger step selects one executable command across concurrent scripts. Stepped timed waits, glides, and fades complete immediately without advancing other scripts' clocks; the next command parks until another step or resume. A stepped `waitUntil()` polls once and stays blocked if false. An empty loop can be advanced with further steps. `broadcastAndWait()` still depends on its receiver scripts completing; step those receivers or resume to finish it.

Fades use elapsed runtime time, including the zero-duration case. Sprite effect pixels are cached at natural image size, independent of display size and ghost opacity. Stop Sound invalidates pending playback as well as existing instances. Sound files over 1 MB (by a HEAD request's Content-Length) stream through an audio element instead of being decoded into memory; pitch and speed combine into its playback rate, and volume/pan work as usual. Smaller sounds keep decoded buffers. Sprites and clones showing the same costume frame with the same brightness/color values share one processed effect canvas.

Open `canvas.html?debug` to show the `DEBUG_VARIABLES` panel defined in `canvas.html`; normal visits never create it or poll it. The page shows a loading message until the runtime starts and replaces it with a notice if startup fails. Pausing or hiding the page (switching tabs/apps) also pauses game audio.

Runtime errors include script/listener name, clone ID when present, and enclosing block IDs. `MLGame.inspect()` includes active-script and waiter counts. There is no promise of unlimited performance: commands and reporters run on the main browser thread, and a custom blocking handler cannot be preempted by this scheduler.

```js
// Developer configuration; omitted limits retain these defaults.
MLGame.configure({
    maxClones: Infinity,
    budgetLimit: 500,
    budgetMs: 6,
    requestTimeout: 30000,
    maxPixelRatio: Infinity, // Opt-in: 2 caps 3x phones to ~2.25x fewer pixels; layout is unchanged.
});

// Bulk computation can run quickly while still letting other scripts/rendering run.
withoutScreenRefresh(
    repeat(10000, changeVarBy("total", 1)),
);
```

This API remains Scratch-inspired rather than fully Scratch-compatible. Existing strict equality, arithmetic/random-number behavior, and global broadcast scope remain explicit differences.

## ML Game Specific (Mystical Legends website)

The palette category **ML Game Specific** (`mlgame`) reads the player's saved active team and character progress. The default party is C1, C2 and C10, with C3 as support. World shows the three main characters as clickable portraits on the right. The active portrait stays brighter as the others fade. Swapping updates the player costume and HUD while each character keeps their own resources and effects.

In World, the arrow swaps Special 1 and 2 for Technical and Ultimate. Basic and Dash stay available on either page. The Ultimate ring tracks the active member’s own energy. The playable files are listed in `program/project.json`.

| File | What it holds |
|---|---|
| `begin.js` | Startup, main menu, asset preload and loading screen |
| `world.js` | Arena, player movement, enemies, HUD and inputs |
| `characters/c1.js`, `c2.js`, `c10.js` | One file (and Blocks-editor column) per character: setup, skill scripts, effect scripts |
| `skills.js` | Shared casting (`Skills: Cast`) and the effect blocks every character uses |

Every skill deals damage only through effect sprites that touch their targets (see **Combat & Animation** below). The character JSON supplies the damage values, stat basis, costs, cooldowns, and elemental order. A colored asterisk marks each secondary element on the skill icon and damage number.

- `loadCharacterStats("C1")` calculates final stats with `/data/character-stats.mjs` — the same code as the Character Stats page: `data-character.json` base stats grown by the saved level, plus the saved weapon, accessory and artifacts. It sets active variables `C1 health`, `C1 attack`, `C1 mana`, … plus `C1 level` and `C1 name`. They are ordinary global variables the game can change.
- `loadActiveTeamStats()` does this for every main and support character. `resetCharacterStats("C1")` restores the active variables from the final values.
- Reporters: `characterStat("C1","health")` (the fixed calculated value, e.g. a max), `characterInfo("C1","level"|"name"|"rarity"|"profile_image"|"costume")`, and `activeTeamCharacter("main 1"|"main 2"|"main 3"|"support 1")`, which returns a label like `"C1"`.
- Data is loaded with a dynamic import and fetches the first time it is used (website only). `MLGame.ML.setLibrary(stats, dbs)` lets tests inject it.

`activeTeamStats("health", "active")` reports current HP. Use `max_health` for the live maximum, or `attack` for attack after effects. The same current and maximum options exist for mana, stamina and energy. `teamStats("health", "active")` reports the level-and-equipment maximum used as the reference for stat modifiers and stat-scaled effects. For sprites, the reference comes from their stat and maximum-resource variables. Both reporters accept a specific character ID or a live actor reporter. The default actor follows P1 and falls back to the first main team slot. The game loads the starting team's stats before its first scene. When an effect changes a resource maximum, JScratch keeps the same fill percentage through application and expiry. For example, 95% HP stays at 95% after a max-HP buff. Negative Shield still locks and releases health capacity according to its own rules.

### Timed combat effects

Life Drain bypasses shields and heals the caster for the HP lost. Use `{healthOnly: true}` in an ML damage block when a hit should go directly to HP.

The World demo applies several effects to the active character three seconds after the HUD is set up. In the editor, open **ML Game Specific** and press **?** on an effect block. The **Effect guide** reads the shared catalog and explains the selected effect, including its stack rules and special inputs.

- Apply effects with `mlApplyEffect(effect, target, seconds, source, details)`. Use a catalog ID, a display name, or a bracketed name like `"[Burn]"`. Type **i** in the duration field for an indefinite effect, or **0** to use the catalog duration. In JavaScript, pass `"i"` as a string. Existing JavaScript that passes `-1` still works. Reapplying refreshes the timer and adds stacks as allowed by the effect. Use `mlEffectStacks` to read stacks and `mlRemoveEffect` to clear an effect.
- In effect, resource, damage and shield-spending blocks, choose **all party members**, **main party**, **support party** or **all enemies** in the target dropdown. **All party members** includes off-field and support characters. **All enemies** reaches every living registered enemy anywhere in the scene. Use **for each hit** when an attack needs to touch its targets. Use **for each ML actor** with **current ML actor** when the enclosed actions depend on each actor’s own stats or conditions.
- Selecting Shield or another stat-scaled effect reveals **based on**, **%**, and **stat of**. For example, `mlApplyEffect("shield", "C1", "i", "C2", {stat:"defense", percent:50, basis:"source"})` gives C1 a shield equal to half of C2’s defense. Pool stats such as health and mana use the level-and-equipment maxima. Use `{amount:100}` for a flat amount. An explicit scaling field takes precedence over a flat amount.
- A character target is a loaded ID such as `"C1"` or a team reporter such as `activeTeamCharacter("support 1")`. Effects follow the character across swaps. Enemy sprites and clones use their own variables. Set `health` and `max_health` on an enemy sprite, then use the same naming for any available mana, stamina or energy pools. Set other combat stats such as `attack`, `defense` and `speed` as ordinary sprite variables.
- Use `mlEffectiveStat` for effect-adjusted combat stats and resource maxima. Use regular variables for the current health, mana, stamina and energy, and use `mlChangeResource` and `mlDealDamage` to change them with effects applied. `characterStat` still reports the calculated character sheet value. `mlDealDamage` accepts event details including `element`, `skill`, `crit`, `empowered`, `backside`, `advantage` (multiplier), and `useDefense` (apply defense with piercing to raw damage). Apply running cooldown changes such as Goddess' Blessing through the actor's `special_cooldown` variable in seconds. Read `cooldown_red` for a new Special cooldown and `mana_regen` for regeneration.
- Actors with a mana pool passively restore their modified `mana_regen` in MP each game second while alive, up to their current maximum. Pausing freezes regeneration.
- Use `mlDealScaledDamage(target, source, percent, stat, element, damageType, details)` to scale a hit from the source’s modified stat. Resource stats use their maxima. `mlDealDamage` still accepts a raw amount. The popup shows the rounded hit after defense and effect modifiers, including damage absorbed by shields. Dodged or blocked hits show 0. It draws above sprites and below UI. For a character ID, bind the body sprite with `mlBindEffectBar`.
- The website's [Damage Tester](../webpages/apps/damage_test.html) uses the same character stat calculator, effect catalog and combat engine. Direct hits apply the attacker's `ATK / (ATK + effective DEF)` to the hit after crit. Each effective piercing point subtracts 0.5% of the original defense, including past 200 piercing when effective defense becomes negative. The divisor has a minimum of 1% of ATK, which limits damage amplification from defense to 100×. Use `useDefense:false` to skip the defense calculation or `usePiercing:false` to use full defense. Each scenario starts with fresh resources and previews one hit. The average weights normal and critical HP damage by crit chance, then accounts for dodge.
- Incoming damage reduction uses percentage points from `stat_modifiers`. For example, 30% reduces a 1,000-point hit to 700 before it is split between shield capacity and HP. Use the `add` operation to grant percentage points and `requires_any_effects` to make a modifier conditional on one of the listed effects being active.
- Direct hits roll against the source’s crit rate after the target’s incoming crit reduction, clamped to 0–100%. A crit multiplies damage by `1 + crit_dmg / 100`. Use `canCrit:true` to roll for crit on an indirect hit, `crit:true` to force a crit, or `crit:false` to force a normal hit. `canCrit:false` disables crits. Supply a player character or enemy sprite as the damage source to use that actor’s crit stats.
- Combat Power weights ATK at 120%, DEF at 20%, max MP at 10%, and max HP at 50%. Use `teamStats("combat_power")` for the base rating or `mlEffectiveStat("combat_power")` for the value after effects.
- Bind a UI health bar with `mlBindEffectBar("ui-hp", getVar("P1"), "Player")`. The target input stays live. The optional body sprite provides position for character effects such as knockback or auras. An enemy sprite target already provides its own position. Ordinary shields and Ultimate Shield fill the bar in light blue in proportion to remaining shield divided by max HP, with a small visible minimum. The blue-outlined numerator includes HP plus remaining shield capacity. Super Shield overlays the health bar with a softly pulsing orange fill and a glowing outline. The fill drains from right to left. Effect icons wrap into additional rows. Effects and their bound health bars use a separate transparent HUD layer that matches the stage dimensions without changing the stage canvas. Effects without usable artwork get an initials badge.
- Edit [data-enemy.json](../images/mlg-assets/data-enemy.json) to define enemies by ID. Each profile can supply a name, level, costume path relative to JScratch, scale, and a `stats` object using the same stat keys as player characters. Register a sprite with `mlRegisterEnemy(sprite, template, stats)`, where the template is a catalog ID or a player character ID and the optional stats object overrides individual values. Use `mlLoadEnemyData()` followed by `mlEnemyData("training-dummy", "stats.health")` to read fields before spawning.
- Use `mlSpawnEnemyWave([{enemy:"training-dummy", x:80, y:-7}, {enemy:"training-dummy", x:-80, y:-7, bar:"boss"}])` to spawn multiple enemies. Pass an array or a Scratch list. Each entry accepts an optional `sprite` name and `stats` overrides. Entries without names use the catalog name, with a number appended as needed. `mlEnemyHealthBar(sprite, "above")` follows the enemy. Use `"boss"` for a top-screen bar with icons below, or `"none"` to hide it.
- The read-only **Active Enemies** list contains each living enemy’s sprite name, catalog ID, base and modified stats, current resources, shields, and effects. Read a field with `mlEnemyInfo(1, "current.health")` or use a sprite name or list item in place of the index. Use `base.defense` for base defense and `stats.defense` for defense after modifiers. The list name also works as a target group in combat blocks such as `forEachHit`.
- In World, tapping a Training Dummy swings the active character's Basic Skill; it still has to reach. Three dummies stand in the arena and each respawns at its spot after defeat. Edit `Game: Spawn Dummy` and `Game: Remove Defeated Enemy` in the Enemies column of `world.js` to customize this behavior.
- Run `mlSortActorLayers("Player", 0)` after movement for top-down depth ordering. Lower feet draw in front. `Feet Offset` is the distance below an actor’s center to its ground point. The player’s shadow, auras, and enemy overhead bars follow their owner’s layer. Boss bars and the player HUD stay screen overlays.
- Use `mlAction` for action gates and values such as movement, attack size, forced Basic stage, stealth and affinity. Use `mlMove` with effect-scaled steps to respect movement restrictions and solids. Bind actors to their body sprites for positional effects. One logical stage unit represents one meter for effect distances.
- Use `mlSkillEvent` to pass a dash, swap or Light Skill event, with `details.amount` and `details.targets` from the authored skill or collision script. It supplies the effect behavior for Inferno and Caela's divine form. Passing a swap event before changing the active character preserves the outgoing actor's positioning. Details such as equipment level, shield strength, aura type and shard count come from the gameplay script.

The shared [effect catalog](../images/mlg-assets/data-effects.json) drives the editor picker, help and named inputs. Edit an effect’s optional `jscratch` record through **Effect JSON · Advanced Fields** in the website’s Effect Editor or in the file. `duration` is seconds or `"i"`, `interval` is the tick interval in seconds, and `stackLimit` is a count or `"unlimited"`. `scale` supplies `stat`, `percent` and optional `basis` (`"target"` or `"source"`). Each custom `inputs` entry declares a `key`, `label`, `default` and optional `options`. The editor reads catalog changes when it regains focus and every 30 seconds while visible. A new game preview reads the current catalog. A new mechanic can use the existing stat modifiers or add a rule in `js/effects.js` that consumes its catalog fields.

### Loading and performance

- `preloadImages([...], "Loading Progress")` loads and decodes paths, lists and `framePaths(pattern, count)` six at a time. It sets the progress variable from 0 to 1, and pins the images so the cache never drops them.
- `begin.js` starts preloading from `whenStart` so the arena's images load while the main menu is open. Add new art to `Loading: Preload`.
- `setMaxPixelRatio(2)` caps render resolution on touch screens.

### Combat & Animation

The **Combat & Animation** palette builds skills from blocks instead of engine code:

- `playFrames(sprite, "images/world/avery/fx/swing_{n}.png", 4, getVar("Avery: Swing FPS"), "once")` plays numbered images (`{n}` = 1…frames) once, once-and-wait, or looping. Setting any other costume stops it; `animationPlaying(sprite)` reports whether it is still running. The fps is read every frame, so a variable there changes the speed live.
- `setAnimationSpeed(sprite, 1.5)` multiplies a sprite's animation speed (1 normal, 0 frozen). It applies to GIF costumes and to `playFrames`, and clones copy it; `animationSpeed(sprite)` reads it.
- **Player body and movement (`program/world.js`).** All numbers are variables in `Game: Settings`.
  - A `Player Shadow` follows the feet.
  - `Player Hitbox` is a fixed box with `Team` = `player` and `Actor` = the active character. Enemy attacks hit it, not the animated costume, so a hit lands the same on every frame. Damage the character with `mlDealScaledDamage(getSpriteVar(hitTarget(), "Actor"), …)`. Set `Debug: Show Hitboxes` to true to see it.
  - Training Dummy 3 uses `Enemy: Slam` (660% of its attack) when you come close. Set `Enemy: Dummies Fight Back` to false to stop it.
  - Walking is `Move: Walk Speed` = 128 (100%).
  - `Player: Dash` (Shift or the » button) glides `Dash: Distance` = 110 in `Dash: Time` = 0.2 s with afterimages, the way you move (or aim when standing still), for `Dash: Cost` = 20 stamina. `mlWorldDash(actor, 0, cost)` handles portals and stamina, and `mlDashResult()` reports `"dash"`, `"portal"` or `""`. `Player: Dash Contact` applies Aqua Mode damage and Inferno on contact with each enemy.
  - After a dash the player sprints at +`Move: Sprint Bonus` (25%) in any direction, through turns, spending `Stamina: Sprint Cost Per Second` = 15; it ends only after `Move: Sprint Grace` (0.15 s) with no movement input or when stamina runs out. Movement is smoothed by `Player: Smooth Move`: velocity eases toward the input (`Move: Acceleration` 14, `Move: Braking` 20), and a dash hands its speed to the sprint.
  - Stamina refills by each main member's `stamina_regen` stat after `Stamina: Regen Delay`. The green ring around the dash button is the active character's stamina out of `max_stamina`.
  - Any skill can cost stamina: add `"stamina": 30` to its JSON combat record, or set the variable `Stamina: Cost special1` (any slot).
- **Skill buttons.** `Game: Layout HUD` uses the compact cluster with the ⇄ page button on touch screens and whenever the leftmost desktop skill would touch the health bar. Widening a desktop window brings back the row and key hints. Mouse and keyboard controls still work in the compact layout. `Game: Switch Device` enables the movement stick for touch input.
- **Basic attack rhythm.** The time between swings is `Basic: Base Interval` (0.4 s) ÷ (attack speed / 100). Attack speed is 100% plus the `attack_speed` stat from effects; landing hits never changes it.
  - Stages run 1, 2, 3 in order (`Basic: Stage`, passed as `mlUseSkill(character, "basic", stage)`) and restart after a `Basic: Combo Reset` pause.
  - Avery's B1 stage 2 swings the other way and knocks back, and stage 3 is a wider finisher. B2's stage 3 fires three bolts.
  - The U1 beam is 1120 units long. `Impact` names a custom animation block, such as `Avery: Beam Impact`, to play where the hit lands.
- **Touch and smoothness.** The touch stick walks in any direction at the speed it is pushed (`joystickStrength()`). With the stick released, a skill press turns toward the nearest enemy within `Aim: Assist Range` (`Game: Aim Assist`). An early basic tap is queued, and holding the basic button or Space keeps swinging at the steady rhythm. The camera eases toward the player instead of snapping (`Camera: Offset Y` lifts it above raised HUD bars on narrow screens).
- Mythical Healing (S2) is a field of light flowers (`fx/field_bloom_1…3`, `fx/field_sway_1…6`) that blooms at Avery's feet, sways for its duration and fades out.
- **360° aim.** World sets Player's **Facing** to a degree angle every frame: on touch screens from the movement stick (`joystickActive()`, `joystickAngle()`), on desktops toward the mouse (`mouseOnStage()`, `angleToPoint("Player", mouseX(), mouseY())`), held while `pointerOverUI()` so clicking a skill button does not turn Avery. Without either, the last movement key decides. Slashes, swings, bolts and the beam all point along it, and the beam sweeps while you aim. Desktop keys: Space basic, E/Q specials, F technical, R ultimate, Shift dash. `isTouchScreen()` tells the two apart.
- Directions use the sprite variable **Facing** (`up`, `down`, `left`, `right` or degrees), falling back to the sprite's direction. `facingAngle` reads it (0 right, 90 down, 180 left, 270 up). `placeInFront(effect, of, distance, side)` moves an effect in front of a sprite and turns it the same way; `pointTowards` aims it; `moveSteps` moves it the way it points.
- `forEachHit(hitbox, who, once, …)` runs its blocks for every target the hitbox touches (pixel accurate); `hitTarget()` names the target inside. **who** is `enemies` (registered ML enemies or sprites with `Team` = `enemy`), `players`/`allies` (Player or `Team` = `player`), `anyone`, any other Team name, or a list of sprite names. Targets with a sprite variable `HP` of 0 or less are skipped. With **once each**, a target is hit once per hitbox until `clearHits(hitbox)` — call it every tick for beams and fields.
- `nearestTarget(who, from, range)` and `targetsInRange(who, from, range)` give range checks for aiming and AI.
- **Skill scripts.** Each character file stores its skills with **define ML skill script**, one per skill, inside `<Name>: Skills`. `Skills: Cast` plays the stored script with **run ML skill script**: `start`, then the entry for the cast's stage from `stages` (stage 1 uses the first), then `steps`.
  ```js
  mlDefineSkillScript("C2", "B1", {
      stages: [
          {pattern:"sweep", art:"images/world/kaden/fx/ice_spike_{n}.png", frames:4, fps:"Kaden: Spike FPS", size:0.6, value:"value1", offset:34},
          {pattern:"sweep", art:"images/world/kaden/fx/ice_spike_{n}.png", frames:4, fps:"Kaden: Spike FPS", size:0.6, value:"value2", offset:34, effect:"freeze"},
          {pattern:"area", art:"images/world/kaden/fx/ice_ring_{n}.png", frames:4, fps:"Kaden: Ring FPS", size:1.2, value:"value3"},
      ],
  }),
  ```
  A step is a custom block name or one of: a hit pattern `{pattern, art, frames, fps, size, value, …cast ML hit pattern options}`, an effect script `{fx, value, variant, vars}`, `{run, with}`, `{apply, to, seconds, details}`, `{technique}`, `{wait}`. Add `repeat` and `gap` to run a step several times; `mlSkillCast("step")` counts the repeats from 0. Reporters in a step are read each time it runs. `boost: {effect, size, offset}` adds to every hit pattern while the caster has that effect. A custom block named `Skills: C# <skill id>` still works for a skill written entirely as blocks.
- **cast ML hit pattern** runs a sweep, one-shot area, projectile or pulsing field from a skill's animation frames and JSON damage key, for example `mlCastPattern("projectile", "images/world/kaden/fx/ice_dagger_{n}.png", 2, "Kaden: Dagger FPS", 0.3, "value1", {speed:420, range:220, effect:"freeze"})`.
- For a bespoke move such as a homing projectile or summon, call `FX: Cast` with an animation block name and a JSON damage key. Set the look with `FX: Appearance`, play frames, and use `FX: Hit` inside `forEachHit` during the damage window. `FX: Timed Hits` shares pulse timing between fields and beams. Add new frame paths to `Loading: Preload` in `begin.js`.
- Each character’s `Setup` block sets the editable frame rates (`Avery: Slash FPS`, `Kaden: Spike FPS`, …). Avery's idle is 2 fps, matching the original GIF. Art is drawn at 2 game units per pixel, so a sprite's scale is its pixel width ÷ 80.
- The World HUD re-lays itself out every 0.25 s (`Game: Layout HUD`). `screenPixelScale()` reports screen pixels per stage unit; on phones the skill buttons grow until the small ones are about 36 screen pixels. The health and mana bars always stay at the bottom middle.

## Custom functions

Use `defineFunction(name, parameters, ...body)` at the top level to define a reusable method. `callFunction(name, ...values)` waits for its body, resolves argument reporters in the caller's context, and retains the caller's clone context. Each call has private parameter/local values; recursive and simultaneous calls use independent scheduler frames.

```js
defineFunction("Damage", ["target", "amount"],
    setSpriteVar(functionValue("target"), "HP",
        sub(getSpriteVar(functionValue("target"), "HP"), functionValue("amount"))),
    returnFunction(getSpriteVar(functionValue("target"), "HP")),
);
whenBroadcast("Hit",
    callFunction("Damage", "Enemy", 10),
    setVar("Remaining HP", functionResult()),
);
```

`functionValue(name)` reads a parameter/local; `setFunctionValue(name, value)` writes one. `returnFunction(value)` exits the nearest custom call, including nested loops. A call that reaches the end returns an empty string. `functionResult()` reads this script's last completed call result; copy it before another call replaces it. Custom blocks are commands with optional return values, rather than asynchronous reporter expressions. Parameters are passed in declaration order and counts must match. Definitions register before startup regardless of file order; duplicate definitions produce a runtime error. Break/continue cannot escape a call into its caller's loop. Stop, restart, waits and debugger stepping retain the existing scheduler behavior.

## Starting at a broadcast

Open `canvas.html?startBroadcast=World`, call `MLGame.startAtBroadcast("World")`, or use `beginGameAtBroadcast("World")` in a game script to perform a clean reset and enter a chosen broadcast. The runtime completes all startup commands with broadcasts suppressed, then launches all matching listeners concurrently and restores ordinary broadcast behavior. Both broadcast and broadcast-and-wait are skipped during initialization. Setup errors or stopping the runtime prevent entry launch; a missing entry reports an error.

Put shared sprite/variable setup in finite startup blocks. Setup hidden in a skipped scene listener cannot be inferred or replayed automatically. A startup loop or a wait depending on a suppressed listener prevents initialization from finishing; put ongoing behavior in scene listeners. Normal startup retains the game's existing behavior.

`beginGameAtBroadcast("World")` provides the same clean development restart from a block, and `MLGame.startAtBroadcast("World")` is available to JavaScript integrations. During suppressed startup the restart block is skipped so replaying it cannot create a restart loop. This controls the first scene only; it does not permanently restrict later broadcasts.

## Verification

From the repository root, run `node --test tests/test-jscratch-engine.mjs` for focused runtime coverage or `node --test tests/*.mjs` for the complete repository suite. The engine harness covers concurrent broadcasts, deep nesting, clone scope, live reporters/lists, custom functions, GIFs, UI, camera/coordinate modes, collisions, cancellation, loading and debugger stepping.

For runtime changes, check nested loops/branches, waits, pause/resume, stop/restart, same-name broadcast concurrency and clone deletion through `/JScratch/canvas.html` or the DOM-stubbed engine harness. Inspect `MLGame.inspect().errors` and the console. Verify relative asset URLs with the exact `JScratch` capitalization, and run `git diff --check` before finishing.

### Declared canvas box and height-filled view

Put `canvasSize(width, height)` first in `whenStart(...)`. The default declared box is **540 × 360**. `canvasWidth()` and `canvasHeight()` report that fixed logical box, not browser dimensions. Positive finite sizes are required. Clean restarts restore the default then replay startup declarations. Changing the box size does not move the camera or change its zoom.

The declared height always fills the browser/container height. Horizontal visible span is `containerWidth / (containerHeight / declaredHeight)` stage units. The view stays centered on the current camera position (default `(0, 0)`): narrow portrait screens crop the box's sides; wide screens show the full box with black side bars beyond it. Neither case changes the declared 540 × 360 box. Rendering uses a viewport-sized backing buffer rather than stretching the logical box. The height is always filled; only wider-than-box screens have horizontal side bars. There is no horizontal scroll.

For a 540 × 360 box, a 1080 × 720 browser shows 540 stage units across; a 360 × 720 phone shows the middle 180 units; a 1440 × 720 browser spans 720 logical screen units, of which the central 540 belong to the game box and the rest are side bars. The vertical span remains 360 at zoom 1. Camera zoom changes visible world extents, but never the declared box or HUD scale. `screenWidth()` and `screenHeight()` report the browser/container span in logical stage units before camera zoom (including any side bars), while canvasWidth/canvasHeight always report the declared box.

| Sprite mode | Position and size behavior |
| --- | --- |
| `world` | Center coordinates relative to the camera, transformed by camera pan/zoom |
| `canvas` | Edge gaps relative to the full declared box, centered within the view; box-edge HUDs may be cropped on phones |
| `screen` | Edge gaps relative to the intersection of the visible viewport and declared box: follows portrait crops but stops at box edges on wider screens |

Both fixed modes use logical stage units and scale with the height. An 80-unit-wide button is 160 display pixels wide when a 360-unit stage fills a 720-pixel-high browser. A 10-unit gap is then 20 display pixels. Browser width changes the edge reference for screen mode, not the button's native size. Camera pan/zoom affects neither fixed mode.

```js
whenStart(
    canvasSize(540, 360),
    uiBox("HUD", 0, 0, 80, 30, "#2d5"),
    coordinatePlane("HUD", "right", "bottom"),
    spriteCoordinateMode("HUD", "screen"),
    moveTo("HUD", 10, 12),
);
```

Use `"canvas"` instead of `"screen"` to keep those gaps relative to the full desktop-designed box. Chosen sides survive mode changes and cloning; selecting sides after screen mode preserves screen mode. All coordinates, go-to targets and distance reporters use sprite centers. Size and rotation changes do not move that center; the costume expands/contracts equally in all directions. World coordinates remain centered at `(0, 0)` when the camera is at its default; the fixed box and visible screen share that center.

A ResizeObserver watches the container. Pointer mapping, hit tests, solids and culling use the visible viewport, including its page offset and DPI. Hidden containers keep valid metrics until shown. Source-alpha collision rules, intentional negative/excessive offsets, and off-stage world movement remain supported. Camera configuration remains page-relative.

### Sprite detail and rendering resolution

Declared canvas units control layout and camera behavior, not image resolution. The backing buffer matches the displayed canvas width/height multiplied by the actual device pixel ratio. The only exception is the opt-in `MLGame.configure({maxPixelRatio})` cap, which lowers raster resolution without changing logical layout. World and fixed-mode sprites draw directly from their original-resolution image/GIF frame into that buffer; no low-resolution stage-sized image is enlarged afterward. Small logical canvas dimensions therefore do not impose a coarse pixel grid or discard source detail before display.

Rendering remains nearest-neighbor/crisp, as requested for pixel art. Actual displayed size and source-asset resolution still determine how much detail can be visible; changing raster resolution does not change sprite dimensions, edge gaps, camera zoom, collisions or movement units.

Screen-mode anchor width is `min(screenWidth(), canvasWidth())`, centered in the view. Thus a right-edge gap follows the phone's right edge while cropped, but follows the declared canvas right edge once the full box is visible. Left-edge gaps behave symmetrically. Top/bottom are shared because the declared height fills the view. The stored offsets, sprite sizes, rotation, camera behavior and rendering resolution are unchanged. `screenWidth()` still reports the full visible span, not this bounded anchoring width.

### Center origin and resizing

Every sprite's own `(0, 0)` is the center of its costume/UI rectangle, in every coordinate mode. Canvas/screen side offsets also measure to this center, not to the outer bounds. A sprite 40 units from the right edge stays centered 40 units from that edge when its width or rotation changes. Its outer-edge gap consequently changes as it grows or shrinks; an object whose center is very near a boundary may extend across that boundary.

Screen mode still chooses the intersection of the visible screen and the declared canvas box for its reference edges. Canvas mode always uses the full box. At an exact-fit browser aspect ratio, their edges and center distances coincide. Portrait screen mode follows the cropped visible sides; widescreen screen mode stops at the declared box's sides. Go-to-sprite aligns centers even for different costume sizes or coordinate modes, and distance-to-sprite/mouse measures from the same center.

### Exact screen offsets and visible box edges

Screen-mode rendering and center-offset calculations share `stageVisibleArea()`: the intersection of the centered declared box and the logical browser viewport. All game drawing is clipped to that region, so oversized background sprites cannot move the apparent boundary where black bars begin. At `(50, 50)` on left/top axes, the sprite center is exactly 50 logical units inward from that same region's left/top edges. On narrow screens that region starts at the browser edge; on wide screens it starts at the canvas-box edge. Scale to display pixels by multiplying by `displayScale`; stored offsets and all width reporters remain logical units.

The camera's drawable width/culling extent is capped by the declared box as well as the screen. Off-box sprites still run their scripts and collisions, but do not paint or receive pointer hits in black side bars.

New sprites, UI sprites and clones created by blocks are presented after their creating script reaches an intentional wait, a normal loop frame boundary, or finishes. Scheduler budget yields preserve this setup barrier, so loading a costume before a hide or ghost block cannot briefly reveal a partially configured sprite on slower devices. Changing a costume preserves the sprite’s current visibility. Use `spriteShow(name)` to reveal a hidden sprite.
