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
    callFunction("Game Setup: Skill Buttons"),
    // HUD: thin health and mana bars at the bottom center. They track the active character's live health and mana.
    uiHealthBar("ui-hp", 0, 0, 100, 5, activeTeamStats("health", getVar("Active Character")), activeTeamStats("max_health", getVar("Active Character")), "{value} / {max}", "#97d23c", join("Lv.", characterInfo(getVar("Active Character"), "level")), { textSize: 5, labelSize: 6, opacity: 0.85 }),
    mlBindEffectBar("ui-hp", getVar("Active Character"), "Player"),
    spriteCoordinateMode("ui-hp", "screen"),
    coordinatePlane("ui-hp", "middle", "bottom"),
    // Middle x: 0 stays centered at any window size.
    moveTo("ui-hp", 0, 30),
    uiManaBar("ui-mp", 0, 0, 95, 3, activeTeamStats("mana", getVar("Active Character")), activeTeamStats("max_mana", getVar("Active Character")), "{value} / {max}", "#88a1ff", "", { textSize: 5, opacity: 0.75 }),
    spriteCoordinateMode("ui-mp", "screen"),
    coordinatePlane("ui-mp", "middle", "bottom"),
    moveTo("ui-mp", 0, 24),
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
    setVar("Skill Page", 1),
    uiSkillButton("ui-skill-basic", 33, 38, 39, mlSkillData(getVar("Active Character"), "basic", "icon"), "", 0, 0, 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "basic", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-basic", "right", "bottom"),
    // The green ring around Dash is the active character's stamina.
    uiSkillButton("ui-skill-dash", 20, 107, 18, "", "", 0, 0, activeTeamStats("stamina", "active"), activeTeamStats("max_stamina", "active"), { soft: true, caption: "»", captionSize: 8, captionColor: "rgba(255,255,255,.7)", color: "#8fe07a", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-dash", "right", "bottom"),
    uiIconButton("ui-skill-page", 60, 53, 15, "", { soft: true, caption: "⇄", captionSize: 8, captionColor: "rgba(255,255,255,.7)", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-page", "right", "bottom"),
    // Touch screens switch between two pages; desktops show every skill in one row.
    uiBind("ui-skill-page", "visible", equal(getVar("Device"), "mobile")),
    uiSkillButton("ui-skill-special1", 50, 79, 23, mlSkillData(getVar("Active Character"), "special1", "icon"), "", mlSkillData(getVar("Active Character"), "special1", "cooldown"), mlSkillData(getVar("Active Character"), "special1", "cooldownMax"), 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "special1", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-special1", "right", "bottom"),
    uiBind("ui-skill-special1", "visible", or(equal(getVar("Device"), "desktop"), equal(getVar("Skill Page"), 1))),
    uiSkillButton("ui-skill-special2", 25, 79, 23, mlSkillData(getVar("Active Character"), "special2", "icon"), "", mlSkillData(getVar("Active Character"), "special2", "cooldown"), mlSkillData(getVar("Active Character"), "special2", "cooldownMax"), 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "special2", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-special2", "right", "bottom"),
    uiBind("ui-skill-special2", "visible", or(equal(getVar("Device"), "desktop"), equal(getVar("Skill Page"), 1))),
    uiSkillButton("ui-skill-technical", 50, 79, 23, mlSkillData(getVar("Active Character"), "technical", "icon"), "", 0, 0, 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "technical", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-technical", "right", "bottom"),
    uiBind("ui-skill-technical", "visible", or(equal(getVar("Device"), "desktop"), equal(getVar("Skill Page"), 2))),
    uiSkillButton("ui-skill-ultimate", 25, 79, 26, mlSkillData(getVar("Active Character"), "ultimate", "icon"), "", 0, 0, activeTeamStats("energy", getVar("Active Character")), activeTeamStats("max_energy", getVar("Active Character")), { soft: true, elements: mlSkillData(getVar("Active Character"), "ultimate", "elements"), color: "#ffdb98", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-ultimate", "right", "bottom"),
    uiBind("ui-skill-ultimate", "visible", or(equal(getVar("Device"), "desktop"), equal(getVar("Skill Page"), 2))),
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
    callFunction("Game: Layout HUD"),
);

whenClicked(
    "ui-skill-page",
    setVar("Skill Page", sub(3, getVar("Skill Page"))),
);

whenClicked(
    "ui-skill-basic",
    callFunction("Game: Basic Attack"),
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
        // Four times a second, without waiting, so the loop ends as soon as the scene does.
        ifBlock(
            not(lThan(timer(), getVar("Next HUD Layout"))),
            setVar("Next HUD Layout", add(timer(), 0.25)),
            callFunction("Game: Layout HUD"),
        ),
    ),
);

// Key hints sit on the right-bottom plane and only show on desktop.
defineFunction(
    "Game: Key Hint",
    ["name"],
    coordinatePlane(functionValue("name"), "right", "bottom"),
    uiBind(functionValue("name"), "visible", equal(getVar("Device"), "desktop")),
);

defineFunction(
    "Game: Layout HUD",
    [],
    // Desktop (mouse or trackpad) or mobile (touch-first phone or tablet). Only one layout is ever active; if the
    // device changes (for example a tablet keyboard dock), the controls switch over.
    ifBlock(isTouchScreen(), setFunctionValue("device", "mobile"), "else", setFunctionValue("device", "desktop")),
    ifBlock(
        not(equal(functionValue("device"), getVar("Device"))),
        setVar("Device", functionValue("device")),
        callFunction("Game: Switch Device"),
    ),
    // Mobile buttons grow until the small ones are about 36 screen pixels; desktop buttons keep their size.
    ifBlock(
        equal(getVar("Device"), "mobile"),
        setVar("HUD Scale", div(36, mult(23, screenPixelScale()))),
        ifBlock(lThan(getVar("HUD Scale"), 1), setVar("HUD Scale", 1)),
        ifBlock(gThan(getVar("HUD Scale"), 1.6), setVar("HUD Scale", 1.6)),
        "else",
        setVar("HUD Scale", 1),
    ),
    ifBlock(
        equal(getVar("Device"), "mobile"),
        // Touch: a compact cluster; the ⇄ button swaps Special 1/2 with Technical/Ultimate.
        callFunction("Game: Place Button", "ui-skill-basic", 33, 38),
        callFunction("Game: Place Button", "ui-skill-dash", 20, 107),
        callFunction("Game: Place Button", "ui-skill-page", 60, 53),
        callFunction("Game: Place Button", "ui-skill-special1", 50, 79),
        callFunction("Game: Place Button", "ui-skill-special2", 25, 79),
        callFunction("Game: Place Button", "ui-skill-technical", 50, 79),
        callFunction("Game: Place Button", "ui-skill-ultimate", 25, 79),
        setVar("HUD Cluster Width", 70),
        "else",
        // Desktop: one row, right to left Basic · Special 2 · Special 1 · Ultimate, with Technical and Dash above
        // Basic. Every key hint sits on the same line (y 9), each button just above its hint; the upper pair
        // has its own hint line (y 64).
        callFunction("Game: Place Button", "ui-skill-basic", 33, 36.5),
        callFunction("Game: Place Button", "ui-skill-special2", 70, 28.5),
        callFunction("Game: Place Button", "ui-skill-special1", 99, 28.5),
        callFunction("Game: Place Button", "ui-skill-ultimate", 130, 30),
        callFunction("Game: Place Button", "ui-skill-technical", 50, 83.5),
        callFunction("Game: Place Button", "ui-skill-dash", 22, 81),
        callFunction("Game: Place Button", "ui-key-basic", 33, 9),
        callFunction("Game: Place Button", "ui-key-special2", 70, 9),
        callFunction("Game: Place Button", "ui-key-special1", 99, 9),
        callFunction("Game: Place Button", "ui-key-ultimate", 130, 9),
        callFunction("Game: Place Button", "ui-key-technical", 50, 64),
        callFunction("Game: Place Button", "ui-key-dash", 22, 64),
        setVar("HUD Cluster Width", 145),
    ),
    // The health bar is 100 wide: keep it beside the buttons when there is room, otherwise above them.
    ifBlock(
        gThan(screenWidth(), add(mult(2, add(mult(getVar("HUD Cluster Width"), getVar("HUD Scale")), 8)), 100)),
        moveTo("ui-hp", 0, 30),
        moveTo("ui-mp", 0, 24),
        setVar("Camera Offset Y", 0),
        "else",
        moveTo("ui-hp", 0, add(mult(118, getVar("HUD Scale")), 16)),
        moveTo("ui-mp", 0, add(mult(118, getVar("HUD Scale")), 10)),
        // Keep the player above the raised bars.
        setVar("Camera Offset Y", -50),
    ),
);

// Turns the mobile-only controls on or off: the movement stick and the ⇄ page of skills.
defineFunction(
    "Game: Switch Device",
    [],
    setVar("Skill Page", 1),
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
    spriteSetSize(functionValue("name"), getVar("HUD Scale")),
    moveTo(functionValue("name"), mult(functionValue("x"), getVar("HUD Scale")), mult(functionValue("y"), getVar("HUD Scale"))),
);

// ====================================================================================================
// Desktop keys, aim assist and casting
// ====================================================================================================

// Desktop keys, so the mouse can stay on the aim: Space basic, E / Q specials, F technical, R ultimate, Shift dash
// (hold Shift to sprint after the dash).
whenKeyPressed("space", callFunction("Game: Basic Attack"));

whenKeyPressed("e", callFunction("Game: Use Skill", "special1"));

whenKeyPressed("q", callFunction("Game: Use Skill", "special2"));

whenKeyPressed("f", callFunction("Game: Use Skill", "technical"));

whenKeyPressed("r", callFunction("Game: Use Skill", "ultimate"));

whenKeyPressed("shift", callFunction("Player: Dash"));

// Every skill press: aim help on touch screens, then cast.
defineFunction(
    "Game: Use Skill",
    ["slot"],
    callFunction("Game: Aim Assist"),
    callFunction("Skills: Cast", getVar("Active Character"), functionValue("slot")),
);

// Touch screens: when the stick is not held, turn toward the nearest enemy in range before casting.
defineFunction(
    "Game: Aim Assist",
    [],
    ifBlock(
        and(equal(getVar("Device"), "mobile"), not(joystickActive())),
        setFunctionValue("target", nearestTarget("enemies", "Player", getVar("Aim Assist Range"))),
        ifBlock(
            not(equal(functionValue("target"), "")),
            setSpriteVar("Player", "Facing", angleToPoint("Player", spriteX(functionValue("target")), spriteY(functionValue("target")))),
        ),
    ),
);
