import {styleable} from './style-fields.mjs';
// Plain-language help shown when a palette block is clicked. Presentation only: never executed.
const SPRITE='The sprite to use. UI sprites start with "ui-". Inside a clone script, "self" means this clone.';
const POS='Position of the center. In world mode x goes right and y goes up from the stage center; in canvas/screen mode they are distances from the chosen edges.';
export const PARAM_HELP={
    name:SPRITE,id:'The UI sprite name. "ui-" is added automatically, and each UI needs its own unique name.',sprite:SPRITE,sprite2:'The other sprite to check against.',spriteName:SPRITE,target:'The sprite to move toward or look at.',
    x:POS,y:POS,dx:'How far to move left/right.',dy:'How far to move up/down.',width:'Width in stage units.',height:'Height in stage units.',radius:'How round the corners are (0 = square).',
    color:'A color. Click the field to open the color picker (with opacity).',textColor:'Color of the text.',background:'Color of the empty part of the bar.',foreground:'Color of the filled part of the bar.',
    value:'A number, text or a reporter such as getVar("Score"). Reporters update every frame.',value2:'The second value.',max:'The value that means "full".',text:'Text to show. You can join() values, for example join("HP ", getVar("HP")).',
    time:'Seconds the effect takes.',seconds:'How many seconds.',message:'The broadcast message name.',condition:'A true/false (Boolean) block.',times:'How many times to repeat.',
    variable:'The name of a global variable. The widget reads and writes this variable.',varName:'The name of a sprite-local variable.',path:'Image file path, for example images/menu/BG1-5.png.',
    scale:'Size multiplier: 1 = normal, 2 = double, 0.5 = half.',amount:'How much to change by (negative numbers go down).',layer:'Layer number. Higher layers draw in front of lower ones.',
    key:'Keyboard key name, such as space, enter, w or uparrow.',property:'Which property to read or change.',effect:'brightness, ghost (see-through) or color (hue shift).',
    mode:'Coordinate mode: world (moves with the camera), canvas (fixed to the full stage box) or screen (fixed to visible edges).',items:'A list of values in square brackets, like ["a","b"].',index:'Position in the list, starting at 1.',item:'The value to add or find.',
    min:'Lowest value.',step:'The value snaps to steps of this size (0 = smooth).',label:'Text shown next to it — for bars, a small tag on the left such as "Lv.70".',placeholder:'Grey hint text shown while the field is empty.',size:'Size in stage units (or font size for text).',
    speed:'Letters revealed per second (0 shows everything at once).',speaker:'Name shown in the gold tag above the text.',portrait:'Optional image path for a round portrait on the left.',
    icon:'Image path for the skill icon.',cooldown:'Seconds left on the cooldown. 0 means ready. Use a reporter such as getVar("E Cooldown").',cooldownMax:'The full cooldown length, used for the dark sweep.',
    border:'Size of the image border that must not stretch.',names:'A list of sprite/UI names, like ["ui-a","ui-b"].',layout:'row (left to right), column (top to bottom) or grid.',gap:'Space between items.',columns:'Items per row in grid layout.',
    energy:'Current energy for the ring around the button (0 hides nothing; set energy max to 0 for no ring).',energyMax:'Energy needed to fill the ring. 0 means no energy ring.',
    outline:'Outline thickness around the letters (0 = none, -1 = widget default).',outlineColor:'Color of the letter outline.',shadow:'Shadow blur size (0 = no shadow, -1 = widget default).',shadowColor:'Color of the shadow.',
    amount:'The number or text to show, such as 1250 or join("+", getVar("Heal")).',element:'Element name (fire, water, wind, lightning, nature, ice, earth, light, dark, heal, physical) or any color like "#ff4040".',crit:'true makes the number bigger for a critical hit.',
    character:'Which character, like C1, C2 or C20b (C1 = c1 in the character data). A reporter like active team main 1 also works.',stat:'Stat name: health, attack, defense, mana, speed, crit_rate, crit_dmg and so on.',field:'level, name or rarity.',slot:'main 1, main 2, main 3 or support 1.',
    to:'The value to animate to.',easing:'How the motion speeds up and slows down. easeOut starts fast and lands softly.',wait:'true waits for the animation to finish; false starts it and continues with the next block at once.',
    question:'The question shown to the player.',align:'left, center or right.',enabled:'true or false.',zoom:'Camera zoom: 1 = normal, 2 = twice as close.',offsetX:'Extra x offset from the target.',offsetY:'Extra y offset from the target.',
    horizontal:'Where x is measured from: left, middle (center, positive right) or right.',vertical:'Where y is measured from: top, middle (center, positive up) or bottom.',parameters:'Names of the inputs your block takes, like ["amount"].',
    start_range:'Lowest possible number.',end_range:'Highest possible number.',color_hex:'A hex color like "#ff0000".',toX:'Line end x, relative to its start.',toY:'Line end y, relative to its start.',
    data:'The player-data key (dots go into nested values, like "stats.level").',targets:'Names of the sprites this sprite collides with, like ["Wall"].',num:'Which letter (1 = first).',val:'The text to search in.'
};
export const BLOCK_HELP={
    // Events & loops
    whenStart:'Runs the blocks inside when the game starts or restarts. Several "when game starts" scripts run at the same time.',
    whenBroadcast:'Runs the blocks inside every time this message is broadcast. Every listener with the same message starts together.',
    whenClicked:'Runs the blocks inside when the player clicks or taps this sprite or UI. Only the sprite in front receives the click, so a panel on top blocks buttons behind it. Clones of the sprite run it too, with "self" meaning the clicked clone.',
    whenKeyPressed:'Runs the blocks inside once each time the key goes down (holding the key does not repeat). Choose "any" to react to every key. It does not fire while the player types in a text input.',
    broadcast:'Sends a message to every "when I receive" script with that name and keeps going right away.',
    broadcastAndWait:'Sends a message and waits until every script that received it has finished.',
    wait:'Pauses this script for the given number of seconds. Other scripts keep running.',
    waitUntil:'Pauses this script until the condition becomes true.',
    repeat:'Runs the blocks inside the given number of times, one pass per frame.',
    forever:'Runs the blocks inside over and over until the script is stopped.',
    ifBlock:'Runs the first group of blocks when the condition is true. Add an else part for when it is false.',
    repeatUntil:'Repeats the blocks inside until the condition becomes true.',
    whileBlock:'Repeats the blocks inside as long as the condition stays true.',
    endScript:'Stops this script immediately.',
    breakLoop:'Leaves the loop it is inside right away.',continueLoop:'Skips the rest of this pass and starts the next pass of the loop.',
    stopScripts:'Stops every running script that was started by this broadcast message.',
    withoutScreenRefresh:'Runs the blocks inside as fast as possible without drawing in between (like Scratch "run without screen refresh").',
    beginGameAtBroadcast:'Restarts the game and jumps straight to this broadcast after startup. Handy for testing a later scene.',
    // Movement
    moveTo:'Moves the sprite\'s center to an exact x/y position.',moveBy:'Moves the sprite by x/y from where it is now.',
    glideTo:'Smoothly slides the sprite to x/y over the given seconds, then continues.',glideToSprite:'Smoothly slides the sprite to another sprite\'s position.',
    moveToSprite:'Jumps the sprite to another sprite\'s position.',turn:'Rotates the sprite by this many degrees.',direction:'Points the sprite at an exact angle in degrees.',
    facing:'Flips the sprite to face left, right, up or down.',spriteCoordinateMode:'Chooses how x/y work: world moves with the camera; canvas sticks to the stage box; screen sticks to the visible screen edges (good for HUDs).',
    coordinatePlane:'Chooses where x and y are measured from: left/right and top/bottom measure inward from that edge (right + bottom for a HUD in the corner); middle measures from the center of the screen (x positive to the right, y positive upward), so x 0 stays centered at any window size. Switches the sprite to canvas mode, or keeps screen mode.',
    tween:'Smoothly animates a number property (x, y, size, rotation, opacity, ghost, brightness, color, or UI width/height/value) to a new value with an easing curve. Set wait to false to keep running the next blocks while it animates.',
    spriteX:'The sprite\'s current x position.',spriteY:'The sprite\'s current y position.',spriteDirection:'The sprite\'s current rotation in degrees.',coordinateModeOfSprite:'The sprite\'s coordinate mode: world, canvas or screen.',isMobile:'True when the game runs on a small touch screen.',
    // Sprites
    createSprite:'Creates a new sprite with this name (names starting with "ui-" are reserved for UI). If it already exists, nothing changes.',
    spriteCostume:'Sets the sprite\'s picture (PNG, SVG or animated GIF) and its size.',spriteSetSize:'Sets the sprite\'s size multiplier. Works on UI too.',spriteChangeSize:'Grows or shrinks the sprite by an amount.',
    spriteEffect:'Sets an effect: brightness (−100…100), ghost (0 = solid, 100 = invisible) or color (hue shift 0…100). Works on UI too.',spriteChangeEffect:'Changes an effect by an amount.',
    spriteShow:'Makes the sprite visible.',spriteHide:'Hides the sprite.',spriteLayer:'Sets the layer. Higher layers draw in front. Sprites and UI share the same layers, so a sprite can stand in front of or behind a UI panel.',
    goFront:'Puts the sprite in front of every other sprite and UI.',goBack:'Puts the sprite behind every other sprite and UI.',deleteSprite:'Removes the sprite.',deleteAllSprites:'Removes every sprite, clone and UI.',hideAllSprites:'Hides every sprite, clone and UI.',
    phaseIn:'Fades every sprite in over the given seconds and waits until it is done.',phaseOut:'Fades every sprite out over the given seconds and waits until it is done.',
    phaseInSprite:'Fades just this sprite in. It does not wait: the next block runs immediately while the fade plays, like a broadcast.',phaseOutSprite:'Fades just this sprite out without waiting; the next block runs immediately.',
    say:'Shows a speech bubble above the sprite that follows it around. Use empty text to remove it.',think:'Shows a thought bubble above the sprite. Use empty text to remove it.',sayFor:'Shows a speech bubble for some seconds, waits, then removes it.',
    costumeOfSprite:'The picture path the sprite is using.',sizeOfSprite:'The sprite\'s size multiplier.',
    // UI
    uiText:'Creates a text UI sprite. The text can be a reporter, so it updates live (for example a score).',uiPanel:'Creates a rounded rectangle panel.',uiBox:'Creates a rectangle.',uiLine:'Creates a straight line.',uiCircle:'Creates a circle.',
    uiProgressBar:'Creates a simple bar that fills from value/max. Values can be reporters, so it updates live.',uiBar:'Same as progress bar.',uiButton:'Creates a simple button with a label. Use "when sprite clicked" to react to it.',uiImage:'Creates a UI sprite from an image.',
    uiHealthBar:'Creates a very thin, flat health bar (like Genshin\'s HUD) with an optional level tag on the left (label). It is a thin bar with the value text centered on it. Give value a reporter like getVar("HP") and it keeps tracking that variable. Damage drops instantly and leaves a white chunk that drains; healing grows smoothly. The fill turns yellow at 50%, orange at 30% and red (with a pulsing edge) at 15%. Text can use {value}, {max} and {percent}, or any joined text.',
    uiManaBar:'Creates a thin blue glass bar like the health bar, without low-value colors. Use it for mana, energy or stamina.',
    uiGlassPanel:'Creates a frosted, translucent glass panel with a bright edge and a soft holographic sheen — good behind menus and HUD groups.',
    uiGlassButton:'Creates a pill-shaped HUD button: dark see-through fill, thin white edge and white text. It brightens when the pointer is over it and dips when pressed. React to it with "when sprite clicked".',
    uiIconButton:'Creates a round HUD button like the jump or sprint buttons: a dark see-through circle with a thin white ring and the icon drawn as a white glyph. React to it with "when sprite clicked".',
    uiSkillButton:'Creates a round skill button: dark see-through circle, thin white ring and the icon as a white glyph, with an optional key hint. While cooldown is above 0 the icon dims and shows a dark sweep and the seconds left. Give energy/of a value (like a burst) to draw an energy ring that glows when full.',
    uiSlider:'Creates a glass slider. Dragging the knob writes a number between min and max into the variable, and changing the variable moves the knob.',
    uiToggle:'Creates a glass on/off switch. Clicking it flips the variable between true and false.',
    uiTextInput:'Creates a glass text field. Click it and type; the text is stored in the variable. Enter or clicking elsewhere finishes. Game key blocks pause while typing.',
    uiLabel:'Creates text that wraps onto new lines when it is wider than the width.',
    uiNineSlice:'Draws an image as a frame that can stretch to any size without stretching its corners and edges.',
    uiDialog:'Shows a glass dialog box at the bottom of the screen and types the text out letter by letter. The script waits until the player clicks, taps or presses Enter/Space (the first press finishes the typing).',
    uiArrange:'Lines sprites or UI up in a row, column or grid starting at x/y, with a gap between them.',
    uiTooltip:'Shows a small glass tooltip next to the pointer while it is over this sprite. Empty text removes it.',
    uiDefaultTextStyle:'Sets the outline and shadow for all UI text that has no style of its own (set per UI with the ⚙ on its block), including damage numbers and speech bubbles. Use -1 / empty to keep each widget\'s built-in look.',
    damageNumber:'Pops a damage number above the sprite. The digits are bold and close together, with a light top that fades into the element color, a dark outline, a quick pop, then they float up and fade out. Pick an element (fire, water, wind, lightning, nature, ice, earth, light, dark, heal, physical) or type any color. Crit makes it bigger. Several hits spread out a little so they stay readable.',
    uiDelete:'Removes one UI sprite.',uiClear:'Removes every UI sprite.',uiShow:'Shows a UI sprite.',uiHide:'Hides a UI sprite.',uiSetVisible:'Shows (true) or hides (false) a UI sprite.',uiSetOpacity:'Sets see-through amount from 0 (invisible) to 1 (solid).',
    uiSetText:'Changes the text of a UI sprite.',uiSetPosition:'Moves a UI sprite to x/y.',uiMove:'Moves a UI sprite by dx/dy.',uiSetSize:'Changes a UI sprite\'s width and height.',uiSetColor:'Changes a UI sprite\'s main color.',
    uiSetLayer:'Sets a UI sprite\'s layer (shared with ordinary sprites).',uiSetRotation:'Rotates a UI sprite.',uiSetScale:'Scales a UI sprite.',uiBringToFront:'Puts a UI sprite in front of everything.',uiSendToBack:'Puts a UI sprite behind everything.',
    uiSetValue:'Sets a bar\'s value. A reporter keeps it updating live.',uiSetMax:'Sets a bar\'s maximum.',uiSet:'Sets any UI property, such as text, color, criticalAt or textSize.',uiBind:'Links a property to a reporter so it updates every frame.',uiUnbind:'Stops a live link and keeps the current value.',
    uiExists:'True if a UI sprite with this name exists.',uiGet:'Reads one property of a UI sprite.',uiRun:'Advanced: runs a UI command with a data object.',
    // Sensing
    touchingMouse:'True when the pointer is over the visible pixels of the sprite.',touchingSprite:'True when the two sprites\' visible pixels overlap.',spriteHasColor:'True if the sprite\'s own picture contains this exact color.',touchingStageColor:'True if the sprite is touching this color on the stage.',
    distanceMouse:'Distance from the sprite to the pointer.',distanceSprite:'Distance between two sprites\' centers.',keyPressed:'True while the key is held down. Also works with leftclick and rightclick.',mouseX:'Pointer x in world units.',mouseY:'Pointer y in world units.',
    spriteHovered:'True when the pointer is over this sprite and nothing is in front of it.',spritePressed:'True while this sprite is hovered and the mouse button or finger is down.',
    timer:'Seconds since the game started or since "reset timer".',resetTimer:'Sets the timer back to 0.',
    ask:'Shows a glass question box with a text field and waits until the player presses Enter. Read the reply with "answer".',answer:'The text the player typed for the latest "ask".',
    deltaTime:'Seconds since the last frame. Multiply speeds by it for smooth movement on any screen.',touchControls:'Shows a floating movement stick on touch screens that presses the arrow keys.',
    currentYear:'This year.',currentMonth:'This month (1–12).',currentDay:'Today\'s day of the month.',currentHour:'The current hour (0–23).',currentMin:'The current minute.',
    // Variables & math
    makeVar:'Creates a global variable.',setVar:'Sets a global variable to a value.',changeVarBy:'Adds to a global variable (use a negative number to subtract).',getVar:'Reads a global variable.',deleteVar:'Deletes a global variable.',
    makeSpriteVar:'Creates a variable that belongs to one sprite.',setSpriteVar:'Sets a sprite\'s own variable.',changeSpriteVarBy:'Adds to a sprite\'s own variable.',getSpriteVar:'Reads a sprite\'s own variable.',
    add:'Adds two numbers.',sub:'Subtracts the second number from the first.',mult:'Multiplies two numbers.',div:'Divides the first number by the second.',mod:'The remainder after dividing.',
    equal:'True if both values are equal.',gThan:'True if the first is bigger.',lThan:'True if the first is smaller.',gEqThan:'True if the first is bigger or equal.',lEqThan:'True if the first is smaller or equal.',
    and:'True only if both are true.',or:'True if either is true.',not:'Turns true into false and false into true.',join:'Joins values into one piece of text.',length:'How many letters the text has.',letter:'One letter from the text.',contain:'True if the text contains the other text.',
    randomNum:'A random number between the two values (whole numbers stay whole).',round:'Rounds to the nearest whole number.',abs:'The number without its minus sign.',sin:'Sine of an angle in degrees.',cos:'Cosine of an angle in degrees.',operator:'Advanced: a custom reporter.',
    // Clones
    makeClone:'Makes a copy of the sprite (or UI). The copy runs "when I start as a clone" scripts.',whenClone:'Runs the blocks inside in each new clone of this sprite. "self" means that clone.',deleteClone:'Deletes the clone running this script.',deleteClonesOf:'Deletes every clone of this sprite.',
    isClone:'True inside a clone script.',cloneId:'This clone\'s number.',cloneName:'The name of the sprite this clone came from.',getCloneId:'This clone\'s number.',getCloneName:'The name of the sprite this clone came from.',
    // Camera, stage, media
    cameraTo:'Moves the camera center to x/y.',cameraBy:'Moves the camera by x/y.',cameraToSprite:'Centers the camera on a sprite once.',cameraFollow:'Makes the camera follow a sprite every frame.',cameraStopFollowing:'Stops following.',cameraReset:'Puts the camera back to the start.',cameraZoom:'Sets (or reports) the camera zoom.',cameraX:'Camera x.',cameraY:'Camera y.',
    canvasColor:'Sets the stage background color.',canvasCostume:'Sets the stage background image.',canvasSize:'Sets the stage size in stage units. Put it first in "when game starts".',canvasWidth:'The declared stage width.',canvasHeight:'The declared stage height.',screenWidth:'The visible width right now.',screenHeight:'The visible height.',
    setPixelCrisp:'Keeps pixel art sharp.',setGifAutoPlay:'Lets GIF costumes animate.',
    // ML Game Specific
    loadCharacterStats:'Calculates this character\'s final stats exactly like the website\'s Character Stats page: base stats from data-character.json grown by the level saved in the player\'s profile, plus their equipped weapon, accessory and artifacts. Then it fills active variables you can use and change during the game, named like "C1 health", "C1 attack", "C1 mana", plus "C1 level" and "C1 name". Each character has its own set. Waits until the data is loaded.',
    loadActiveTeamStats:'Loads the final stats of every character in the player\'s active team (3 main + 1 support, saved in their profile), filling each one\'s "C1 health"-style active variables.',
    resetCharacterStats:'Puts a character\'s active variables ("C1 health", "C1 attack", …) back to their calculated final values — for example a full heal. Load the character first.',
    characterStat:'The calculated final value of one stat (it never changes during play), such as the max health to use next to the changing "C1 health" variable. Load the character first.',
    characterInfo:'A loaded character\'s level (from the save), name or rarity.',
    activeTeamCharacter:'Which character is in a slot of the player\'s active team: "main 1", "main 2", "main 3" or "support 1". Gives a name like "C1" that you can pass to the other ML Game blocks.',
    // Lists, JSON, sound, data, collision, custom
    makeList:'Creates a list with starting items.',setList:'Replaces a list\'s items.',addToList:'Adds an item to the end of a list.',insertInList:'Inserts an item at a position.',replaceInList:'Replaces the item at a position.',deleteFromList:'Removes the item at a position.',clearList:'Empties a list.',deleteList:'Deletes a list.',
    getList:'The whole list.',listItem:'The item at a position.',listLength:'How many items the list has.',listContains:'True if the list has this item.',
    getJson:'Loads a JSON file under a name.',removeJson:'Forgets a loaded JSON document.',jsonValue:'Reads a value from loaded JSON.',jsonExists:'True if the path exists.',jsonKeys:'The keys at a path.',jsonLength:'How many items are at a path.',jsonLoaded:'True when the JSON has loaded.',jsonType:'The kind of value at a path.',
    makeSound:'Loads a sound under a name.',playSound:'Plays a sound.',stopSound:'Stops a sound.',stopAllSound:'Stops every sound.',setVolume:'Sets a sound\'s volume (0–100).',changeVolume:'Changes a sound\'s volume.',setPitch:'Sets a sound\'s pitch.',changePitch:'Changes a sound\'s pitch.',setPan:'Sets left/right balance.',changePan:'Changes left/right balance.',volumeOfSound:'A sound\'s volume.',
    loadPlayerData:'Loads the signed-in player\'s save.',refreshPlayerData:'Reloads the player\'s save.',getData:'Reads a value from the player\'s save.',updateData:'Changes a value in the player\'s save.',changeDataBy:'Adds to a number in the player\'s save.',addField:'Adds a new field to the player\'s save.',saveToD1:'Uploads the save to the website account.',getLoggedIn:'True if a player is signed in.',getUsername:'The signed-in player\'s name.',
    spriteSolid:'Turns solid collision on or off for this sprite.',spriteCollisionTargets:'Chooses which sprites block this sprite.',solidBlocked:'True if the last move was blocked.',solidContacts:'Sprites touched during the last move.',solidEnabled:'True if solid collision is on.',solidTargets:'The sprites this sprite collides with.',
    defineFunction:'Defines your own block. Put the commands it runs inside, and drag its parameter pills into the body.',callFunction:'Runs one of your own blocks and waits for it to finish.',functionValue:'Reads a parameter or local value inside your block.',setFunctionValue:'Sets a local value inside your block.',returnFunction:'Ends your block and gives back a value.',functionResult:'The value your last block call gave back.',
    createBlock:'Advanced engine function.',registerBlock:'Advanced engine function.',registerReporter:'Advanced engine function.',resolveValue:'Advanced engine function.',createReporter:'Advanced engine function.'
};
export function blockHelp(definition,title=definition.name){
    let text=BLOCK_HELP[definition.name]??(definition.reporter?'Reports a value you can drop into other blocks.':'Runs a command when the script reaches it.');
    if(styleable(definition))text+=' Click the ⚙ on the block to add text on top or change the text outline, shadow, border, colors and layer — no extra blocks needed.';
    const params=definition.params.map(p=>({name:p.label??p.name,text:PARAM_HELP[p.name]??'A value for this block. Reporters can be dropped in.'}));
    const kind=definition.hat?'Event — starts a script':definition.reporter?(definition.output==='boolean'?'True/false reporter':'Reporter — gives a value'):definition.container?'Holds blocks inside':'Command';
    return {title,kind,text,params};
}
