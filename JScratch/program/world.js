// World: an empty stage with c1 (Avery) in the default costume.
// This listener starts after the menu has faded out and cleaned up its sprites.
whenBroadcast(
    "World",
    setVar("Scene", "World"),
    touchControls("dpad"),
    // Touch screens: pressing the lower-left shows a movement stick that presses the arrow keys used below.
    canvasCostume("", 1),
    canvasColor("#202833"),
    createSprite("Player"),
    spriteCostume("Player", "images/world/costume1_idle1.gif", 0.3),
    moveTo("Player", 0, 0),
    callFunction("Game Setup: UI"),
    setSpriteVar("Player", "Speed", 160),
    phaseIn(0.3),
    whileBlock(
        equal(getVar("Scene"), "World"),
        withoutScreenRefresh(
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
            setSpriteVar("Player", "Move Step", mult(getSpriteVar("Player", "Speed"), deltaTime())),
            // Normalize diagonal movement; opposite keys cancel each other out.
            ifBlock(
                and(not(equal(getSpriteVar("Player", "Input X"), 0)), not(equal(getSpriteVar("Player", "Input Y"), 0))),
                setSpriteVar("Player", "Move Step", mult(getSpriteVar("Player", "Move Step"), 0.7071067811865476)),
            ),
            ifBlock(
                lThan(getSpriteVar("Player", "Input X"), 0),
                facing("Player", "left"),
                "else",
                ifBlock(
                    gThan(getSpriteVar("Player", "Input X"), 0),
                    facing("Player", "right"),
                ),
            ),
            moveBy("Player", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Move Step")), mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Move Step"))),
        ),
    ),
);

defineFunction(
    "Game Setup: UI",
    [],
    // Party: the player's saved active team (3 main + 1 support), e.g. C1, C2, C3 + C5.
    // Loading it calculates each character's final stats from data-character.json and their saved level/equipment,
    // and gives every character its own active variables: "C1 health", "C1 mana", "C1 attack", "C1 level", …
    // Change those during play; "final stat of" keeps the calculated values (used as the max).
    loadActiveTeamStats(),
    // P1 is the character the player controls: the first main slot of the active team.
    setVar("P1", activeTeamCharacter("main 1")),
    // HUD: thin health and mana bars at the bottom center. They track P1's active health/mana variables.
    uiHealthBar("ui-hp", 0, 0, 100, 5, getVar(join(getVar("P1"), " health")), characterStat(getVar("P1"), "health"), "{value} / {max}", "#97d23c", join("Lv.", characterInfo(getVar("P1"), "level")), { textSize: 5, labelSize: 6, opacity: 0.75 }),
    spriteCoordinateMode("ui-hp", "screen"),
    coordinatePlane("ui-hp", "middle", "bottom"),
    // Middle x: 0 stays centered at any window size.
    moveTo("ui-hp", 0, 30),
    uiManaBar("ui-mp", 0, 0, 95, 3, getVar(join(getVar("P1"), " mana")), characterStat(getVar("P1"), "mana"), "{value} / {max}", "#88a1ff", "", { textSize: 5, opacity: 0.75 }),
    spriteCoordinateMode("ui-mp", "screen"),
    coordinatePlane("ui-mp", "middle", "bottom"),
    moveTo("ui-mp", 0, 24),
);
