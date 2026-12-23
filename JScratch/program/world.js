// The arena, the player body, enemy behavior and the HUD. Every setting you can tune is in "Game: Settings"
// (Player movement column). Keep manual skill scripts in program/characters/.
// @column Arena
// ====================================================================================================
// Scene start and the movement loop
// ====================================================================================================
// This listener starts after the menu has faded out and cleaned up its sprites.
whenBroadcast(
    "World",
    // Every tunable number first, so the other World scripts can read them.
    callFunction("Game: Settings"),
    // Everything is preloaded first (begin.js); a loading screen covers the wait if it is not done yet.
    setVar("Scene", "Loading"),
    callFunction("Loading: Wait For Assets"),
    setVar("Scene", "World"),
    // Mobile: pressing the lower-left shows a movement stick (turned on in the HUD column only on touch-first devices).
    // It walks in any direction (analog) and aims.
    // The floor art is 1024 px at 2 game units per pixel, so it is 2048 units wide; the camera follows the player.
    canvasColor("#35592f"),
    canvasCostume("images/world/arena-floor.png", div(2048, canvasWidth())),
    createSprite("Player"),
    moveTo("Player", 0, -40),
    setSpriteVar("Player", "Facing", "up"),
    setSpriteVar("Player", "Move Angle", 270),
    setSpriteVar("Player", "Moving", false),
    setVar("Camera: Offset Y", 0),
    setVar("HUD: Next Layout", 0),
    callFunction("Player: Create Body"),
    setSpriteVar("Player", "Dashing", false),
    setSpriteVar("Player", "Sprinting", false),
    setSpriteVar("Player", "Speed Boost", 1),
    cameraFollow("Player", 0, 0),
    callFunction("Game Setup: UI"),
    setSpriteVar("Player", "Speed", getVar("Move: Walk Speed")),
    phaseIn(0.3),
    whileBlock(
        equal(getVar("Scene"), "World"),
        withoutScreenRefresh(
            callFunction("Game: Handle Party Defeat"),
            callFunction("Player: Read Movement"),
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
            // Facing is available to manual skill scripts. Touch screens aim with the movement stick, desktops with the
            // mouse, and without either the last movement key decides.
            setSpriteVar("Player", "Moving", or(not(equal(getSpriteVar("Player", "Input X"), 0)), not(equal(getSpriteVar("Player", "Input Y"), 0)))),
            ifBlock(
                and(equal(getVar("Device"), "mobile"), joystickActive()),
                setSpriteVar("Player", "Facing", joystickAngle()),
                "else",
                ifBlock(
                    and(equal(getVar("Device"), "desktop"), mouseOnStage()),
                    // Hold the aim while the pointer is on a skill button or other HUD.
                    ifBlock(
                        not(pointerOverUI()),
                        setSpriteVar("Player", "Facing", angleToPoint("Player", mouseX(), mouseY())),
                    ),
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
            mlSortActorLayers("Player", 0),
        ),
    ),
);

// ====================================================================================================
// Party: switching characters, defeat, quick ultimates
// ====================================================================================================
defineFunction(
    "Game: Update Player Costume",
    [],
    ifBlock(
        equal(characterInfo(getVar("Active Character"), "costume"), ""),
        spriteCostume("Player", "images/world/costume1_idle1.gif", 0.3),
        "else",
        spriteCostume("Player", characterInfo(getVar("Active Character"), "costume"), 0.3),
    ),
    setAnimationSpeed("Player", 1),
);

defineFunction(
    "Game: Switch Party Character",
    ["character"],
    ifBlock(
        and(equal(getVar("Scene"), "World"), and(gThan(activeTeamStats("health", functionValue("character")), 0), not(equal(functionValue("character"), getVar("Active Character"))))),
        ifBlock(
            gThan(activeTeamStats("health", getVar("Active Character")), 0),
            mlSkillEvent("swap out", getVar("Active Character")),
        ),
        setVar("Active Character", functionValue("character")),
        setVar("P1", getVar("Active Character")),
        setVar("HUD: Skill Page", 1),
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

whenKeyPressed("1", callFunction("Game: Switch Party Character", activeTeamCharacter("main 1")));

whenKeyPressed("2", callFunction("Game: Switch Party Character", activeTeamCharacter("main 2")));

whenKeyPressed("3", callFunction("Game: Switch Party Character", activeTeamCharacter("main 3")));

defineFunction(
    "Game: Quick Ultimate",
    ["character"],
    ifBlock(
        and(equal(getVar("Scene"), "World"), equal(mlSkillData(functionValue("character"), "ultimate", "ready"), true)),
        callFunction("Game: Switch Party Character", functionValue("character")),
        callFunction("Game: Use Skill", "ultimate"),
    ),
);

whenClicked(
    "ui-ultimate-party-1",
    callFunction("Game: Quick Ultimate", activeTeamCharacter("main 1")),
);

whenClicked(
    "ui-ultimate-party-2",
    callFunction("Game: Quick Ultimate", activeTeamCharacter("main 2")),
);

whenClicked(
    "ui-ultimate-party-3",
    callFunction("Game: Quick Ultimate", activeTeamCharacter("main 3")),
);

// ====================================================================================================
// Camera
// ====================================================================================================
// Smooth camera: eases toward the player instead of snapping, so movement and dashes glide on screen.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    cameraStopFollowing(),
    whileBlock(
        equal(getVar("Scene"), "World"),
        setVar("Camera: Ease", mult(deltaTime(), 8)),
        ifBlock(
            gThan(getVar("Camera: Ease"), 1),
            setVar("Camera: Ease", 1),
        ),
        cameraTo(add(cameraX(), mult(sub(spriteX("Player"), cameraX()), getVar("Camera: Ease"))), add(cameraY(), mult(sub(add(spriteY("Player"), getVar("Camera: Offset Y")), cameraY()), getVar("Camera: Ease")))),
    ),
);

defineFunction(
    "Game: Deal Click Damage",
    ["target", "attacker", "damage type"],
    ifBlock(
        and(equal(getVar("Scene"), "World"), gThan(activeTeamStats("health", functionValue("attacker")), 0)),
        mlDealScaledDamage(functionValue("target"), functionValue("attacker"), 100, "attack", "light",
            functionValue("damage type"), {canCrit:true}),
        ifBlock(equal(functionValue("target"), functionValue("attacker")),
            mlChangeResource("mana", functionValue("attacker"), -50, "cost"),
        ),
    ),
);

whenClicked(
    "Player",
    callFunction("Game: Deal Click Damage", getVar("Active Character"), getVar("Active Character"), "indirect"),
);

// @column Player movement
// Game: Settings holds every number you can tune, grouped by the prefix of its variable name
// (Move:, Dash:, Stamina:, Aim:, HUD:, Enemy:, Debug:). Below it: the player body, dash, and sprint.
defineFunction(
    "Game: Settings",
    [],
    // Movement. 100% walking speed in units per second; sprinting (after a dash, while moving) adds the bonus.
    setVar("Move: Walk Speed", 128),
    setVar("Move: Sprint Bonus", 25),
    // Smoothing: how quickly the player reaches full speed and how quickly they stop (per second; higher = snappier).
    setVar("Move: Acceleration", 14),
    setVar("Move: Braking", 20),
    // Sprinting survives quick direction changes: it only ends after this long with no movement input.
    setVar("Move: Sprint Grace", 0.15),
    // Dash distance, duration and stamina cost.
    setVar("Dash: Distance", 110),
    setVar("Dash: Time", 0.2),
    setVar("Dash: Cost", 20),
    // Stamina: spent per second while sprinting; it refills by each character's stamina regen stat after a pause.
    setVar("Stamina: Sprint Cost Per Second", 15),
    setVar("Stamina: Regen Delay", 1),
    setVar("Stamina: Last Use", -10),
    // Aim: touch screens without the stick held turn toward the nearest enemy within this range.
    setVar("Aim: Assist Range", 240),
    // HUD: width of the health and mana bars at the bottom middle.
    setVar("HUD: Health Bar Width", 100),
    // Choose "boss" or "above" for the first dummy’s health bar.
    setVar("Enemy: Dummy Bar Style", "boss"),
    // Debug: show the red player hitbox while testing.
    setVar("Debug: Show Hitboxes", false),
);

// ---------- Body: a shadow on the ground and a fixed hitbox ----------
// Manual hitboxes can use "Player Hitbox" (Team "player"). Its "Actor" variable names the active character.
defineFunction(
    "Player: Create Body",
    [],
    // All three party costumes use this ground point.
    setSpriteVar("Player", "Feet Offset", 48),
    createSprite("Player Shadow"),
    spriteCostume("Player Shadow", "images/world/common/shadow.png", 0.275),
    setSpriteVar("Player Shadow", "Depth Owner", "Player"),
    setSpriteVar("Player Shadow", "Depth Offset", -0.4),
    createSprite("Player Hitbox"),
    spriteCostume("Player Hitbox", "images/world/common/hitbox.png", 0.175),
    spriteLayer("Player Hitbox", 9000),
    setSpriteVar("Player Hitbox", "Team", "player"),
    // Use the separate hitbox as the player target.
    setSpriteVar("Player", "Team", "body"),
);

defineFunction(
    "Player: Follow Body",
    [],
    // The shadow sits at the feet (the sprite is 96 units tall); the hitbox covers the torso and legs.
    moveTo("Player Shadow", spriteX("Player"), sub(spriteY("Player"), getSpriteVar("Player", "Feet Offset"))),
    moveTo("Player Hitbox", spriteX("Player"), sub(spriteY("Player"), 6)),
    setSpriteVar("Player Hitbox", "Actor", getVar("Active Character")),
    setSpriteVar("Player Hitbox", "HP", activeTeamStats("health", "active")),
    ifBlock(
        equal(getVar("Active Character"), ""),
        spriteHide("Player Shadow"),
        spriteHide("Player Hitbox"),
        "else",
        spriteShow("Player Shadow"),
        spriteShow("Player Hitbox"),
        // Invisible but still hittable (ghost does not change collisions).
        ifBlock(
            equal(getVar("Debug: Show Hitboxes"), true),
            spriteEffect("Player Hitbox", "ghost", 30),
            "else",
            spriteEffect("Player Hitbox", "ghost", 100),
        ),
    ),
);

// ---------- Smooth movement ----------
// Sample actual held controls, independently of the mouse-facing angle used by attacks.
defineFunction("Player: Read Movement", [],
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
    ifBlock(or(not(equal(getSpriteVar("Player", "Input X"), 0)), not(equal(getSpriteVar("Player", "Input Y"), 0))),
        setSpriteVar("Player", "Move Angle", angleToPoint("Player", add(spriteX("Player"), getSpriteVar("Player", "Input X")), add(spriteY("Player"), getSpriteVar("Player", "Input Y")))),
    ),
);

// The world loop sets "Input X/Y" (-1…1, already scaled by movement effects) and "Move Speed" (units per second).
// Velocity eases toward that target, so starting, turning and stopping glide instead of snapping.
defineFunction(
    "Player: Smooth Move",
    [],
    setFunctionValue("target x", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Move Speed"))),
    setFunctionValue("target y", mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Move Speed"))),
    ifBlock(
        equal(getSpriteVar("Player", "Moving"), true),
        setFunctionValue("ease", mult(deltaTime(), getVar("Move: Acceleration"))),
        "else",
        setFunctionValue("ease", mult(deltaTime(), getVar("Move: Braking"))),
    ),
    ifBlock(
        gThan(functionValue("ease"), 1),
        setFunctionValue("ease", 1),
    ),
    changeSpriteVarBy("Player", "Vel X", mult(sub(functionValue("target x"), getSpriteVar("Player", "Vel X")), functionValue("ease"))),
    changeSpriteVarBy("Player", "Vel Y", mult(sub(functionValue("target y"), getSpriteVar("Player", "Vel Y")), functionValue("ease"))),
    // Settle fully once nearly stopped.
    ifBlock(
        and(not(equal(getSpriteVar("Player", "Moving"), true)), lThan(add(abs(getSpriteVar("Player", "Vel X")), abs(getSpriteVar("Player", "Vel Y"))), 2)),
        setSpriteVar("Player", "Vel X", 0),
        setSpriteVar("Player", "Vel Y", 0),
    ),
    ifBlock(
        and(not(equal(getSpriteVar("Player", "Dashing"), true)), not(equal(getVar("Active Character"), ""))),
        callFunction("Player: Move Step", getVar("Active Character"), mult(getSpriteVar("Player", "Vel X"), deltaTime()), mult(getSpriteVar("Player", "Vel Y"), deltaTime())),
        "else",
        callFunction("Player: Follow Body"),
    ),
);

defineFunction(
    "Player: Move Step",
    ["actor", "dx", "dy"],
    mlMove(functionValue("actor"), "Player", functionValue("dx"), functionValue("dy")),
    callFunction("Player: Follow Body"),
);

// ---------- Dash ----------
// It follows held movement or the last movement direction and costs "Dash: Cost" stamina.
defineFunction(
    "Player: Dash",
    [],
    ifBlock(
        and(equal(getVar("Scene"), "World"), not(equal(getSpriteVar("Player", "Dashing"), true))),
        setFunctionValue("actor", getVar("Active Character")),
        // Check stamina before starting the glide.
        mlWorldDash(functionValue("actor"), 0, getVar("Dash: Cost")),
        ifBlock(
            equal(mlDashResult(), "dash"),
            callFunction("Player: Read Movement"),
            setSpriteVar("Player", "Dash Angle", getSpriteVar("Player", "Move Angle")),
            setSpriteVar("Player", "Dashing", true),
            setVar("Stamina: Last Use", timer()),
            setSpriteVar("Player", "Dash Left", getVar("Dash: Distance")),
            repeatUntil(
                or(not(gThan(getSpriteVar("Player", "Dash Left"), 0)), or(not(equal(functionValue("actor"), getVar("Active Character"))), not(gThan(activeTeamStats("health", functionValue("actor")), 0)))),
                // Fast at the start (1.5×), slowing to 0.5× at the end: about "Dash: Time" in total.
                setFunctionValue("step", mult(deltaTime(), mult(div(getVar("Dash: Distance"), getVar("Dash: Time")), add(0.5, div(getSpriteVar("Player", "Dash Left"), getVar("Dash: Distance")))))),
                ifBlock(
                    gThan(functionValue("step"), getSpriteVar("Player", "Dash Left")),
                    setFunctionValue("step", getSpriteVar("Player", "Dash Left")),
                ),
                callFunction("Player: Move Step", functionValue("actor"), mult(cos(getSpriteVar("Player", "Dash Angle")), functionValue("step")), mult(-1, mult(sin(getSpriteVar("Player", "Dash Angle")), functionValue("step")))),
                changeSpriteVarBy("Player", "Dash Left", mult(-1, functionValue("step"))),
            ),
            setSpriteVar("Player", "Dashing", false),
            // Come out of the dash already running, then sprint while you keep moving ("Player: Sprint and Stamina").
            ifBlock(
                and(equal(functionValue("actor"), getVar("Active Character")), gThan(activeTeamStats("health", functionValue("actor")), 0)),
                setSpriteVar("Player", "Vel X", mult(cos(getSpriteVar("Player", "Dash Angle")), mult(getVar("Move: Walk Speed"), add(1, div(getVar("Move: Sprint Bonus"), 100))))),
                setSpriteVar("Player", "Vel Y", mult(-1, mult(sin(getSpriteVar("Player", "Dash Angle")), mult(getVar("Move: Walk Speed"), add(1, div(getVar("Move: Sprint Bonus"), 100)))))),
                setSpriteVar("Player", "Sprinting", true),
                setSpriteVar("Player", "Still Time", 0),
            ),
        ),
    ),
);

// ---------- Sprint and stamina ----------
// Dash (button, Shift) starts a sprint at +"Move: Sprint Bonus"; see "Player: Sprint and Stamina".
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        callFunction("Player: Sprint and Stamina"),
    ),
);

defineFunction(
    "Player: Sprint and Stamina",
    [],
    // After a dash the player sprints in any direction, through turns, until there is no movement input for
    // "Move: Sprint Grace" seconds or stamina runs out.
    ifBlock(
        equal(getSpriteVar("Player", "Sprinting"), true),
        ifBlock(
            equal(getSpriteVar("Player", "Moving"), true),
            setSpriteVar("Player", "Still Time", 0),
            mlChangeResource("stamina", getVar("Active Character"), mult(-1, mult(getVar("Stamina: Sprint Cost Per Second"), deltaTime())), "cost"),
            setVar("Stamina: Last Use", timer()),
            "else",
            changeSpriteVarBy("Player", "Still Time", deltaTime()),
            ifBlock(
                gThan(getSpriteVar("Player", "Still Time"), getVar("Move: Sprint Grace")),
                setSpriteVar("Player", "Sprinting", false),
            ),
        ),
        ifBlock(
            not(gThan(activeTeamStats("stamina", "active"), 0)),
            setSpriteVar("Player", "Sprinting", false),
        ),
    ),
    ifBlock(
        equal(getSpriteVar("Player", "Sprinting"), true),
        setSpriteVar("Player", "Speed Boost", add(1, div(getVar("Move: Sprint Bonus"), 100))),
        "else",
        setSpriteVar("Player", "Speed Boost", 1),
    ),
    // After a short pause, every main member refills stamina by their own stamina regen stat (per second).
    ifBlock(
        and(not(equal(getSpriteVar("Player", "Dashing"), true)), and(not(equal(getSpriteVar("Player", "Sprinting"), true)), gThan(sub(timer(), getVar("Stamina: Last Use")), getVar("Stamina: Regen Delay")))),
        mlForEachActor(
            "main party",
            ifBlock(
                lThan(activeTeamStats("stamina", mlCurrentActor()), activeTeamStats("max_stamina", mlCurrentActor())),
                mlChangeResource("stamina", mlCurrentActor(), mult(activeTeamStats("stamina_regen", mlCurrentActor()), deltaTime())),
            ),
        ),
    ),
);

// @column Enemies
// Enemies: click-to-hit, health bars, and respawn.
// ====================================================================================================
// Training dummies
// ====================================================================================================
// Training dummies around the arena. Each one comes back 3 seconds after it is defeated.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    makeList("Active Enemies"),
    mlLoadEnemyData(),
    // Wait for the shared costume before creating any visible clones (including slow devices).
    preloadImages([mlEnemyData("training-dummy", "costume")], ""),
    // One hidden enemy template; every visible dummy is an independent clone.
    createSprite("Training Dummy"),
    spriteHide("Training Dummy"),
    spriteCostume("Training Dummy", mlEnemyData("training-dummy", "costume"), mlEnemyData("training-dummy", "scale")),
    setSpriteVar("Training Dummy", "Feet Offset", 45),
    mlEnemyTemplate("Training Dummy", "training-dummy", {}),
    callFunction("Game: Spawn Dummy", "Training Dummy", 0, 90, getVar("Enemy: Dummy Bar Style")),
    callFunction("Game: Spawn Dummy", "Training Dummy 2", -170, 30, "above"),
    callFunction("Game: Spawn Dummy", "Training Dummy 3", 170, -60, "above"),
);

defineFunction(
    "Game: Spawn Dummy",
    ["name", "x", "y", "bar"],
    makeCloneWith("Training Dummy", functionValue("x"), functionValue("y"), {
        "Enemy Name": functionValue("name"), "Enemy Bar": functionValue("bar"),
        "Respawns": true, "Spawn X": functionValue("x"), "Spawn Y": functionValue("y"),
    }),
);

// Each stationary clone senses its own costume. Holding a press deals only one hit.
whenClone(
    "Training Dummy",
    spriteHide("self"),
    spriteCostume("self", mlEnemyData("training-dummy", "costume"), mlEnemyData("training-dummy", "scale")),
    spriteEffect("self", "ghost", 0),
    spriteShow("self"),
    // A newly respawned dummy must not take a leftover held press.
    waitUntil(not(keyPressed("leftclick"))),
    whileBlock(
        equal(getVar("Scene"), "World"),
        ifBlock(
            and(touchingMouse("self"), keyPressed("leftclick")),
            callFunction("Game: Deal Click Damage", "self", getVar("Active Character"), "basic"),
            waitUntil(or(not(keyPressed("leftclick")), not(equal(getVar("Scene"), "World")))),
        ),
        wait(0.02),
    ),
);

whenMLEnemyDefeated(
    ifBlock(
        equal(getVar("Scene"), "World"),
        // Add defeat animations, sounds, or drops here before removing the sprite.
        callFunction("Game: Remove Defeated Enemy", mlDefeatedEnemy()),
    ),
);

defineFunction(
    "Game: Remove Defeated Enemy",
    ["dummy"],
    setFunctionValue("respawns", getSpriteVar(functionValue("dummy"), "Respawns")),
    setFunctionValue("spawn x", getSpriteVar(functionValue("dummy"), "Spawn X")),
    setFunctionValue("spawn y", getSpriteVar(functionValue("dummy"), "Spawn Y")),
    setFunctionValue("bar", getSpriteVar(functionValue("dummy"), "Enemy Bar")),
    setFunctionValue("label", getSpriteVar(functionValue("dummy"), "Enemy Name")),
    phaseOutSprite(functionValue("dummy"), 0.3),
    wait(0.3),
    deleteSprite(functionValue("dummy")),
    ifBlock(
        equal(functionValue("respawns"), true),
        wait(3),
        ifBlock(
            equal(getVar("Scene"), "World"),
            callFunction("Game: Spawn Dummy", functionValue("label"), functionValue("spawn x"), functionValue("spawn y"), functionValue("bar")),
        ),
    ),
);

// @column HUD and inputs
// HUD: health and mana bars, party portraits, skill buttons, desktop key hints and the responsive layout.
// ====================================================================================================
// Bars and party portraits
// ====================================================================================================
defineFunction(
    "Game Setup: UI",
    [],
    // World can also be broadcast directly before the menu runs.
    ifBlock(
        not(equal(getVar("Team Stats Ready"), true)),
        loadActiveTeamStats(),
        setVar("Team Stats Ready", true),
    ),
    // Start with the first main slot. P1 mirrors the active character for the ML engine.
    setVar("Active Character", activeTeamCharacter("main 1")),
    setVar("P1", getVar("Active Character")),
    callFunction("Game: Update Player Costume"),
    mlLoadSkills(),
    // HUD: thin health and mana bars at the bottom center. They track the active character's live health and mana.
    uiHealthBar("ui-hp", 0, 0, getVar("HUD: Health Bar Width"), 5, activeTeamStats("health", getVar("Active Character")), activeTeamStats("max_health", getVar("Active Character")), "{value} / {max}", "#97d23c", join("Lv.", characterInfo(getVar("Active Character"), "level")), { textSize: 5, labelSize: 6, opacity: 0.85 }),
    mlBindEffectBar("ui-hp", getVar("Active Character"), "Player"),
    spriteCoordinateMode("ui-hp", "screen"),
    coordinatePlane("ui-hp", "middle", "bottom"),
    // Middle x: 0 stays centered at any window size.
    moveTo("ui-hp", 0, 30),
    uiManaBar("ui-mp", 0, 0, 95, 3, activeTeamStats("mana", getVar("Active Character")), activeTeamStats("max_mana", getVar("Active Character")), "{value} / {max}", "#88a1ff", "", { textSize: 5, opacity: 0.75 }),
    spriteCoordinateMode("ui-mp", "screen"),
    coordinatePlane("ui-mp", "middle", "bottom"),
    moveTo("ui-mp", 0, 24),
    callFunction("Game Setup: Skill Buttons"),
    uiIconButton("ui-party-1", 21, 52, 24, characterInfo(activeTeamCharacter("main 1"), "profile_image"), { portrait: true, selected: equal(activeTeamCharacter("main 1"), getVar("Active Character")), visible: not(equal(activeTeamCharacter("main 1"), "")), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-party-1", "right", "middle"),
    uiBind("ui-party-1", "touchable", gThan(activeTeamStats("health", activeTeamCharacter("main 1")), 0)),
    uiBind("ui-party-1", "opacity", add(0.3, mult(0.7, gThan(activeTeamStats("health", activeTeamCharacter("main 1")), 0)))),
    uiIconButton("ui-party-2", 21, 22, 24, characterInfo(activeTeamCharacter("main 2"), "profile_image"), { portrait: true, selected: equal(activeTeamCharacter("main 2"), getVar("Active Character")), visible: not(equal(activeTeamCharacter("main 2"), "")), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-party-2", "right", "middle"),
    uiBind("ui-party-2", "touchable", gThan(activeTeamStats("health", activeTeamCharacter("main 2")), 0)),
    uiBind("ui-party-2", "opacity", add(0.3, mult(0.7, gThan(activeTeamStats("health", activeTeamCharacter("main 2")), 0)))),
    uiIconButton("ui-party-3", 21, -8, 24, characterInfo(activeTeamCharacter("main 3"), "profile_image"), { portrait: true, selected: equal(activeTeamCharacter("main 3"), getVar("Active Character")), visible: not(equal(activeTeamCharacter("main 3"), "")), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-party-3", "right", "middle"),
    uiBind("ui-party-3", "touchable", gThan(activeTeamStats("health", activeTeamCharacter("main 3")), 0)),
    uiBind("ui-party-3", "opacity", add(0.3, mult(0.7, gThan(activeTeamStats("health", activeTeamCharacter("main 3")), 0)))),
    uiIconButton("ui-ultimate-party-1", 44, 52, 15, mlSkillData(activeTeamCharacter("main 1"), "ultimate", "icon"), { portrait: true, selected: mlSkillData(activeTeamCharacter("main 1"), "ultimate", "ready"), glowElement: characterInfo(activeTeamCharacter("main 1"), "primary_affinity"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-ultimate-party-1", "right", "middle"),
    uiBind("ui-ultimate-party-1", "visible", mlSkillData(activeTeamCharacter("main 1"), "ultimate", "ready")),
    uiIconButton("ui-ultimate-party-2", 44, 22, 15, mlSkillData(activeTeamCharacter("main 2"), "ultimate", "icon"), { portrait: true, selected: mlSkillData(activeTeamCharacter("main 2"), "ultimate", "ready"), glowElement: characterInfo(activeTeamCharacter("main 2"), "primary_affinity"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-ultimate-party-2", "right", "middle"),
    uiBind("ui-ultimate-party-2", "visible", mlSkillData(activeTeamCharacter("main 2"), "ultimate", "ready")),
    uiIconButton("ui-ultimate-party-3", 44, -8, 15, mlSkillData(activeTeamCharacter("main 3"), "ultimate", "icon"), { portrait: true, selected: mlSkillData(activeTeamCharacter("main 3"), "ultimate", "ready"), glowElement: characterInfo(activeTeamCharacter("main 3"), "primary_affinity"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-ultimate-party-3", "right", "middle"),
    uiBind("ui-ultimate-party-3", "visible", mlSkillData(activeTeamCharacter("main 3"), "ultimate", "ready")),
);

// ====================================================================================================
// Skill buttons and what they do
// ====================================================================================================
defineFunction(
    "Game Setup: Skill Buttons",
    [],
    setVar("HUD: Skill Page", 1),
    uiSkillButton("ui-skill-basic", 33, 38, 39, mlSkillData(getVar("Active Character"), "basic", "icon"), "", 0, 0, 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "basic", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-basic", "right", "bottom"),
    // The green ring around Dash is the active character's stamina.
    uiSkillButton("ui-skill-dash", 20, 107, 18, "", "", 0, 0, activeTeamStats("stamina", "active"), activeTeamStats("max_stamina", "active"), { soft: true, caption: "»", captionSize: 8, captionColor: "rgba(255,255,255,.7)", color: "#8fe07a", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-dash", "right", "bottom"),
    uiIconButton("ui-skill-page", 60, 53, 15, "", { soft: true, caption: "⇄", captionSize: 8, captionColor: "rgba(255,255,255,.7)", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-page", "right", "bottom"),
    // The compact layout switches between two pages; the wide layout shows every skill.
    uiBind("ui-skill-page", "visible", equal(getVar("HUD: Skill Layout"), "compact")),
    uiSkillButton("ui-skill-special1", 50, 79, 26, mlSkillData(getVar("Active Character"), "special1", "icon"), "", mlSkillData(getVar("Active Character"), "special1", "cooldown"), mlSkillData(getVar("Active Character"), "special1", "cooldownMax"), 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "special1", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-special1", "right", "bottom"),
    uiBind("ui-skill-special1", "visible", or(equal(getVar("HUD: Skill Layout"), "row"), equal(getVar("HUD: Skill Page"), 1))),
    uiSkillButton("ui-skill-special2", 25, 79, 26, mlSkillData(getVar("Active Character"), "special2", "icon"), "", mlSkillData(getVar("Active Character"), "special2", "cooldown"), mlSkillData(getVar("Active Character"), "special2", "cooldownMax"), 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "special2", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-special2", "right", "bottom"),
    uiBind("ui-skill-special2", "visible", or(equal(getVar("HUD: Skill Layout"), "row"), equal(getVar("HUD: Skill Page"), 1))),
    uiSkillButton("ui-skill-technical", 50, 79, 23, mlSkillData(getVar("Active Character"), "technical", "icon"), "", 0, 0, 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "technical", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-technical", "right", "bottom"),
    uiBind("ui-skill-technical", "visible", or(equal(getVar("HUD: Skill Layout"), "row"), equal(getVar("HUD: Skill Page"), 2))),
    uiSkillButton("ui-skill-ultimate", 25, 79, 26, mlSkillData(getVar("Active Character"), "ultimate", "icon"), "", 0, 0, activeTeamStats("energy", getVar("Active Character")), activeTeamStats("max_energy", getVar("Active Character")), { soft: true, elements: mlSkillData(getVar("Active Character"), "ultimate", "elements"), color: "#ffdb98", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-ultimate", "right", "bottom"),
    uiBind("ui-skill-ultimate", "visible", or(equal(getVar("HUD: Skill Layout"), "row"), equal(getVar("HUD: Skill Page"), 2))),
    // Desktop key hints under each button (positions are set in "Game: Layout HUD").
    uiKeyCap("ui-key-basic", 0, 0, "Space", 6, { coordinateMode: "screen", layer: 10000 }),
    callFunction("Game: Key Hint", "ui-key-basic"),
    uiKeyCap("ui-key-special1", 0, 0, "E", 6, { coordinateMode: "screen", layer: 10000 }),
    callFunction("Game: Key Hint", "ui-key-special1"),
    uiKeyCap("ui-key-special2", 0, 0, "Q", 6, { coordinateMode: "screen", layer: 10000 }),
    callFunction("Game: Key Hint", "ui-key-special2"),
    uiKeyCap("ui-key-ultimate", 0, 0, "R", 6, { coordinateMode: "screen", layer: 10000 }),
    callFunction("Game: Key Hint", "ui-key-ultimate"),
    uiKeyCap("ui-key-technical", 0, 0, "F", 6, { coordinateMode: "screen", layer: 10000 }),
    callFunction("Game: Key Hint", "ui-key-technical"),
    uiKeyCap("ui-key-dash", 0, 0, "Shift", 6, { coordinateMode: "screen", layer: 10000 }),
    callFunction("Game: Key Hint", "ui-key-dash"),
    // Place everything for this device now; the HUD loop keeps it right after resizes.
    setVar("Device", ""),
    setVar("HUD: Skill Layout", ""),
    callFunction("Game: Layout HUD"),
);

whenClicked(
    "ui-skill-page",
    setVar("HUD: Skill Page", sub(3, getVar("HUD: Skill Page"))),
);

whenClicked(
    "ui-skill-basic",
    callFunction("Game: Use Skill", "basic"),
);

whenClicked(
    "ui-skill-special1",
    callFunction("Game: Use Skill", "special1"),
);

whenClicked(
    "ui-skill-special2",
    callFunction("Game: Use Skill", "special2"),
);

whenClicked(
    "ui-skill-technical",
    callFunction("Game: Use Skill", "technical"),
);

whenClicked(
    "ui-skill-ultimate",
    callFunction("Game: Use Skill", "ultimate"),
);

whenClicked(
    "ui-skill-dash",
    callFunction("Player: Dash"),
);

// ====================================================================================================
// Responsive layout (touch cluster or desktop row with key hints)
// ====================================================================================================
// Responsive HUD. Phones get bigger skill buttons (the small ones reach about 36 screen pixels), and the
// health/mana bars move above the button cluster when the screen is too narrow for them to sit beside it.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        // Apply resizes on the next frame. The timer also catches changes in input mode.
        ifBlock(
            or(not(equal(screenWidth(), getVar("HUD: Last Width"))), not(lThan(timer(), getVar("HUD: Next Layout")))),
            setVar("HUD: Next Layout", add(timer(), 0.25)),
            callFunction("Game: Layout HUD"),
        ),
    ),
);

// Key hints sit under the wide row.
defineFunction(
    "Game: Key Hint",
    ["name"],
    coordinatePlane(functionValue("name"), "right", "bottom"),
    uiBind(functionValue("name"), "visible", equal(getVar("HUD: Skill Layout"), "row")),
);

defineFunction(
    "Game: Layout HUD",
    [],
    setVar("HUD: Last Width", screenWidth()),
    // The input device still decides whether to show the movement stick and assist aim.
    ifBlock(
        isTouchScreen(),
        setFunctionValue("device", "mobile"),
        "else",
        setFunctionValue("device", "desktop"),
    ),
    ifBlock(
        not(equal(functionValue("device"), getVar("Device"))),
        setVar("Device", functionValue("device")),
        callFunction("Game: Switch Device"),
    ),
    // The HUD anchors to the visible screen or the canvas box, whichever is narrower.
    setFunctionValue("width", screenWidth()),
    ifBlock(
        gThan(functionValue("width"), canvasWidth()),
        setFunctionValue("width", canvasWidth()),
    ),
    setFunctionValue("ultimate x", 130),
    // The leftmost button is the Ultimate. Compare the unscaled row against the centered health bar.
    setFunctionValue("row width needed", add(mult(2, functionValue("ultimate x")), add(uiGet("ui-skill-ultimate", "size"), getVar("HUD: Health Bar Width")))),
    ifBlock(
        or(equal(functionValue("device"), "mobile"), lEqThan(functionValue("width"), functionValue("row width needed"))),
        setFunctionValue("layout", "compact"),
        "else",
        setFunctionValue("layout", "row"),
    ),
    ifBlock(
        not(equal(functionValue("layout"), getVar("HUD: Skill Layout"))),
        setVar("HUD: Skill Layout", functionValue("layout")),
        setVar("HUD: Skill Page", 1),
    ),
    // Touch buttons grow until the small ones are about 36 screen pixels.
    ifBlock(
        equal(getVar("Device"), "mobile"),
        setVar("HUD: Scale", div(36, mult(23, screenPixelScale()))),
        ifBlock(
            lThan(getVar("HUD: Scale"), 1),
            setVar("HUD: Scale", 1),
        ),
        ifBlock(
            gThan(getVar("HUD: Scale"), 1.6),
            setVar("HUD: Scale", 1.6),
        ),
        "else",
        setVar("HUD: Scale", 1),
    ),
    ifBlock(
        equal(getVar("HUD: Skill Layout"), "compact"),
        // The ⇄ button swaps Special 1/2 with Technical/Ultimate.
        callFunction("Game: Place Button", "ui-skill-basic", 33, 56),
        callFunction("Game: Place Button", "ui-skill-dash", 20, 125),
        callFunction("Game: Place Button", "ui-skill-page", 60, 71),
        callFunction("Game: Place Button", "ui-skill-special1", 54, 97),
        callFunction("Game: Place Button", "ui-skill-special2", 25, 97),
        callFunction("Game: Place Button", "ui-skill-technical", 50, 97),
        callFunction("Game: Place Button", "ui-skill-ultimate", 25, 97),
        "else",
        // Desktop: one row, right to left Basic · Special 2 · Special 1 · Ultimate, with Technical and Dash above
        // Basic. Keycaps overlap the bottom of each icon by two logical pixels.
        // The lower keycap line is y 14; the upper Technical/Dash line is y 69.
        callFunction("Game: Place Button", "ui-skill-basic", 33, 36.5),
        callFunction("Game: Place Button", "ui-skill-special2", 70, 30),
        callFunction("Game: Place Button", "ui-skill-special1", 99, 30),
        callFunction("Game: Place Button", "ui-skill-ultimate", functionValue("ultimate x"), 30),
        callFunction("Game: Place Button", "ui-skill-technical", 50, 83.5),
        callFunction("Game: Place Button", "ui-skill-dash", 22, 81),
        callFunction("Game: Place Button", "ui-key-basic", 33, 14),
        callFunction("Game: Place Button", "ui-key-special2", 70, 14),
        callFunction("Game: Place Button", "ui-key-special1", 99, 14),
        callFunction("Game: Place Button", "ui-key-ultimate", functionValue("ultimate x"), 14),
        callFunction("Game: Place Button", "ui-key-technical", 50, 69),
        callFunction("Game: Place Button", "ui-key-dash", 22, 69),
    ),
    // The health and mana bars always stay at the bottom middle (set in "Game Setup: UI"), on desktop and mobile.
);

// Turns the movement stick on for touch input.
defineFunction(
    "Game: Switch Device",
    [],
    setVar("HUD: Skill Page", 1),
    ifBlock(
        equal(getVar("Device"), "mobile"),
        touchControls("dpad"),
        "else",
        touchControls("off"),
    ),
);

defineFunction(
    "Game: Place Button",
    ["name", "x", "y"],
    spriteSetSize(functionValue("name"), getVar("HUD: Scale")),
    moveTo(functionValue("name"), mult(functionValue("x"), getVar("HUD: Scale")), mult(functionValue("y"), getVar("HUD: Scale"))),
);

// ====================================================================================================
// Desktop keys, aim assist and casting
// ====================================================================================================
// Desktop keys, so the mouse can stay on the aim: Space basic, E / Q specials, F technical, R ultimate, Shift dash
// (hold Shift to sprint after the dash).
whenKeyPressed(
    "space",
    callFunction("Game: Use Skill", "basic"),
);

whenKeyPressed(
    "e",
    callFunction("Game: Use Skill", "special1"),
);

whenKeyPressed(
    "q",
    callFunction("Game: Use Skill", "special2"),
);

whenKeyPressed(
    "f",
    callFunction("Game: Use Skill", "technical"),
);

whenKeyPressed(
    "r",
    callFunction("Game: Use Skill", "ultimate"),
);

whenKeyPressed(
    "shift",
    callFunction("Player: Dash"),
);

// Skill inputs broadcast to a character’s own blocks. Add a matching when-received block in characters/.
defineFunction(
    "Game: Use Skill",
    ["slot"],
    ifBlock(and(equal(getVar("Scene"), "World"), gThan(activeTeamStats("health", getVar("Active Character")), 0)),
        callFunction("Game: Aim Assist"),
        broadcast(join(join("Skill: ", getVar("Active Character")), join(" ", functionValue("slot")))),
    ),
);

// Touch screens: when the stick is not held, turn toward the nearest enemy in range before casting.
defineFunction(
    "Game: Aim Assist",
    [],
    ifBlock(
        and(equal(getVar("Device"), "mobile"), not(joystickActive())),
        setFunctionValue("target", nearestTarget("enemies", "Player", getVar("Aim: Assist Range"))),
        ifBlock(
            not(equal(functionValue("target"), "")),
            setSpriteVar("Player", "Facing", angleToPoint("Player", spriteX(functionValue("target")), spriteY(functionValue("target")))),
        ),
    ),
);
