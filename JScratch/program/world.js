// World: the scrolling arena scene. It starts after the menu has faded out (begin.js) and its assets are loaded
// (loading.js). Other parts of the scene live in their own files:
//   player.js  – movement, dash, sprint, stamina, basic rhythm     hud.js    – bars, buttons, layout, keys
//   enemies.js – dummies and enemy attacks                         fx.js     – shared skill effects
//   avery.js / kaden.js / kiara.js – each character's skills       skill.js  – casting and party helpers

// ====================================================================================================
// Scene start and the movement loop
// ====================================================================================================

// This listener starts after the menu has faded out and cleaned up its sprites.
whenBroadcast(
    "World",
    // Everything is preloaded first (loading.js); a loading screen covers the wait if it is not done yet.
    setVar("Scene", "Loading"),
    callFunction("Loading: Wait For Assets"),
    setVar("Scene", "World"),
    // Mobile: pressing the lower-left shows a movement stick (turned on in hud.js only on touch-first devices).
    // It walks in any direction (analog) and aims.
    // The floor art is 1024 px at 2 game units per pixel, so it is 2048 units wide; the camera follows the player.
    canvasColor("#35592f"),
    canvasCostume("images/world/arena-floor.png", div(2048, canvasWidth())),
    createSprite("Player"),
    moveTo("Player", 0, -40),
    setSpriteVar("Player", "Facing", "up"),
    setSpriteVar("Player", "Moving", false),
    setSpriteVar("Player", "Anim", ""),
    setVar("Camera Offset Y", 0),
    setVar("Next HUD Layout", 0),
    // Movement, dash, stamina and basic attack settings live in player.js.
    callFunction("Player: Settings"),
    setSpriteVar("Player", "Dashing", false),
    setSpriteVar("Player", "Sprinting", false),
    setSpriteVar("Player", "Speed Boost", 1),
    // Touch screens without the stick held aim at the nearest enemy within this range.
    setVar("Aim Assist Range", 240),
    cameraFollow("Player", 0, 0),
    callFunction("Game Setup: UI"),
    setSpriteVar("Player", "Speed", getVar("Walk Speed")),
    phaseIn(0.3),
    whileBlock(
        equal(getVar("Scene"), "World"),
        withoutScreenRefresh(
            callFunction("Game: Handle Party Defeat"),
            setSpriteVar("Player", "Input X", 0),
            setSpriteVar("Player", "Input Y", 0),
            ifBlock(
                or(keyPressed("a"), keyPressed("leftarrow")),
                changeSpriteVarBy("Player", "Input X", -1),
            ),
            ifBlock(
                or(keyPressed("d"), keyPressed("rightarrow")),
                changeSpriteVarBy("Player", "Input X", 1),
            ),
            ifBlock(
                or(keyPressed("w"), keyPressed("uparrow")),
                changeSpriteVarBy("Player", "Input Y", 1),
            ),
            ifBlock(
                or(keyPressed("s"), keyPressed("downarrow")),
                changeSpriteVarBy("Player", "Input Y", -1),
            ),
            // The touch stick walks in any direction at the speed it is pushed (keys stay full speed).
            setSpriteVar("Player", "Analog", joystickActive()),
            ifBlock(
                equal(getSpriteVar("Player", "Analog"), true),
                setSpriteVar("Player", "Input X", mult(cos(joystickAngle()), joystickStrength())),
                setSpriteVar("Player", "Input Y", mult(-1, mult(sin(joystickAngle()), joystickStrength()))),
            ),
            // While dashing the glide moves the player; sprinting multiplies the walk speed.
            ifBlock(
                equal(getSpriteVar("Player", "Dashing"), true),
                setSpriteVar("Player", "Input X", 0),
                setSpriteVar("Player", "Input Y", 0),
            ),
            setSpriteVar("Player", "Move Speed", mult(getSpriteVar("Player", "Speed"), getSpriteVar("Player", "Speed Boost"))),
            setSpriteVar("Player", "Effect Movement", mlAction("movement", getVar("Active Character"))),
            setSpriteVar("Player", "Input X", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Effect Movement"))),
            setSpriteVar("Player", "Input Y", mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Effect Movement"))),
            // Normalize diagonal movement; opposite keys cancel each other out.
            ifBlock(
                and(not(equal(getSpriteVar("Player", "Analog"), true)), and(not(equal(getSpriteVar("Player", "Input X"), 0)), not(equal(getSpriteVar("Player", "Input Y"), 0)))),
                setSpriteVar("Player", "Move Speed", mult(getSpriteVar("Player", "Move Speed"), 0.7071067811865476)),
            ),
            // 360° aim. "Facing" (degrees: 0 right, 90 down, 180 left, 270 up) decides where skills appear and fly,
            // beams turn with it, and dashes follow it. Touch screens aim with the movement stick, desktops with the
            // mouse, and without either the last movement key decides.
            setSpriteVar("Player", "Moving", or(not(equal(getSpriteVar("Player", "Input X"), 0)), not(equal(getSpriteVar("Player", "Input Y"), 0)))),
            ifBlock(
                and(equal(getVar("Device"), "mobile"), joystickActive()),
                setSpriteVar("Player", "Facing", joystickAngle()),
                "else",
                ifBlock(
                    and(equal(getVar("Device"), "desktop"), mouseOnStage()),
                    // Hold the aim while the pointer is on a skill button or other HUD.
                    ifBlock(not(pointerOverUI()), setSpriteVar("Player", "Facing", angleToPoint("Player", mouseX(), mouseY()))),
                    "else",
                    ifBlock(
                        lThan(getSpriteVar("Player", "Input X"), 0),
                        setSpriteVar("Player", "Facing", "left"),
                        "else",
                        ifBlock(
                            gThan(getSpriteVar("Player", "Input X"), 0),
                            setSpriteVar("Player", "Facing", "right"),
                            "else",
                            ifBlock(
                                gThan(getSpriteVar("Player", "Input Y"), 0),
                                setSpriteVar("Player", "Facing", "up"),
                                "else",
                                ifBlock(
                                    lThan(getSpriteVar("Player", "Input Y"), 0),
                                    setSpriteVar("Player", "Facing", "down"),
                                ),
                            ),
                        ),
                    ),
                ),
            ),
            callFunction("Player: Smooth Move"),
        ),
    ),
);

// ====================================================================================================
// Party: switching characters, defeat, quick ultimates
// ====================================================================================================

defineFunction(
    "Game: Update Player Costume",
    [],
    // Clears the animator's memory so the new character's frames start fresh.
    setSpriteVar("Player", "Anim", ""),
    ifBlock(
        equal(characterInfo(getVar("Active Character"), "costume"), ""),
        spriteCostume("Player", "images/world/costume1_idle1.gif", 0.3),
        "else",
        spriteCostume("Player", characterInfo(getVar("Active Character"), "costume"), 0.3),
    ),
);

defineFunction(
    "Game: Switch Party Character",
    ["character"],
    ifBlock(
        and(
            equal(getVar("Scene"), "World"),
            and(gThan(activeTeamStats("health", functionValue("character")), 0), not(equal(functionValue("character"), getVar("Active Character")))),
        ),
        ifBlock(
            gThan(activeTeamStats("health", getVar("Active Character")), 0),
            mlSkillEvent("swap out", getVar("Active Character")),
        ),
        setVar("Active Character", functionValue("character")),
        setVar("P1", getVar("Active Character")),
        setVar("Skill Page", 1),
        callFunction("Game: Update Player Costume"),
        spriteShow("Player"),
    ),
);

defineFunction(
    "Game: Handle Party Defeat",
    [],
    ifBlock(
        not(gThan(activeTeamStats("health", getVar("Active Character")), 0)),
        setFunctionValue("next character", mlNextLivingPartyCharacter(getVar("Active Character"))),
        ifBlock(
            not(equal(functionValue("next character"), "")),
            callFunction("Game: Switch Party Character", functionValue("next character")),
            "else",
            ifBlock(
                not(equal(getVar("Active Character"), "")),
                setVar("Active Character", ""),
                setVar("P1", ""),
                spriteHide("Player"),
            ),
        ),
    ),
);

whenClicked(
    "ui-party-1",
    callFunction("Game: Switch Party Character", activeTeamCharacter("main 1")),
);

whenClicked(
    "ui-party-2",
    callFunction("Game: Switch Party Character", activeTeamCharacter("main 2")),
);

whenClicked(
    "ui-party-3",
    callFunction("Game: Switch Party Character", activeTeamCharacter("main 3")),
);

defineFunction(
    "Game: Quick Ultimate",
    ["character"],
    ifBlock(
        and(equal(getVar("Scene"), "World"), equal(mlSkillData(functionValue("character"), "ultimate", "ready"), true)),
        callFunction("Game: Switch Party Character", functionValue("character")),
        callFunction("Skills: Cast", functionValue("character"), "ultimate"),
    ),
);

whenClicked("ui-ultimate-party-1", callFunction("Game: Quick Ultimate", activeTeamCharacter("main 1")));

whenClicked("ui-ultimate-party-2", callFunction("Game: Quick Ultimate", activeTeamCharacter("main 2")));

whenClicked("ui-ultimate-party-3", callFunction("Game: Quick Ultimate", activeTeamCharacter("main 3")));

// ====================================================================================================
// Animation and camera
// ====================================================================================================

// Avery's front idle plays at "Avery Idle FPS" (set in avery.js; change it any time). Frames restart only
// when another costume replaced them, for example after a party swap.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        ifBlock(
            and(equal(getVar("Active Character"), "C1"), not(equal(getSpriteVar("Player", "Anim"), "idle"))),
            setSpriteVar("Player", "Anim", "idle"),
            playFrames("Player", "images/world/avery/idle_down_{n}.png", 6, getVar("Avery Idle FPS"), "loop"),
        ),
    ),
);

// Smooth camera: eases toward the player instead of snapping, so movement and dashes glide on screen.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    cameraStopFollowing(),
    whileBlock(
        equal(getVar("Scene"), "World"),
        setVar("Camera Ease", mult(deltaTime(), 8)),
        ifBlock(gThan(getVar("Camera Ease"), 1), setVar("Camera Ease", 1)),
        cameraTo(
            add(cameraX(), mult(sub(spriteX("Player"), cameraX()), getVar("Camera Ease"))),
            add(cameraY(), mult(sub(add(spriteY("Player"), getVar("Camera Offset Y")), cameraY()), getVar("Camera Ease"))),
        ),
    ),
);

// ====================================================================================================
// Demo: effects on the player and click damage (for testing)
// ====================================================================================================

whenBroadcast(
    "World",
    wait(3),
    ifBlock(
        and(equal(getVar("Scene"), "World"), not(equal(getVar("Active Character"), ""))),
        mlApplyEffect("vert", getVar("Active Character"), "i", "", {percent: 5 }),
        mlApplyEffect("rouge", getVar("Active Character"), "i", "", {percent: 5 }),
        mlApplyEffect("angel-touch", getVar("Active Character"), "i", "", {stacks: 25 }),
    ),
);

defineFunction(
    "Game: Deal Click Damage",
    ["target", "attacker", "damage type"],
    ifBlock(
        and(equal(getVar("Scene"), "World"), not(equal(functionValue("attacker"), ""))),
        mlDealScaledDamage(functionValue("target"), functionValue("attacker"), 100, "attack", "light", functionValue("damage type"), {canCrit: true}),
        mlChangeResource("mana", functionValue("attacker"), -50, "cost"),
    ),
);

whenClicked(
    "Player",
    callFunction("Game: Deal Click Damage", getVar("Active Character"), getVar("Active Character"), "indirect"),
);
