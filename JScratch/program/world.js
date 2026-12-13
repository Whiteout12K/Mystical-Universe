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
            setSpriteVar("Player", "Effect Movement", mlAction("movement", getVar("P1"))),
            setSpriteVar("Player", "Input X", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Effect Movement"))),
            setSpriteVar("Player", "Input Y", mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Effect Movement"))),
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
            mlMove(getVar("P1"), "Player", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Move Step")), mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Move Step"))),
        ),
    ),
);

defineFunction(
    "Game Setup: UI",
    [],
    // World can also be broadcast directly before the menu runs.
    ifBlock(
        not(equal(getVar("Team Stats Ready"), true)),
        loadActiveTeamStats(),
        setVar("Team Stats Ready", true),
    ),
    // P1 is the character the player controls: the first main slot of the active team.
    setVar("P1", activeTeamCharacter("main 1")),
    // HUD: thin health and mana bars at the bottom center. They track P1's live health and mana.
    uiHealthBar("ui-hp", 0, 0, 100, 5, activeTeamStats("health", getVar("P1")), activeTeamStats("max_health", getVar("P1")), "{value} / {max}", "#97d23c", join("Lv.", characterInfo(getVar("P1"), "level")), { textSize: 5, labelSize: 6, opacity: 0.85 }),
    mlBindEffectBar("ui-hp", getVar("P1"), "Player"),
    spriteCoordinateMode("ui-hp", "screen"),
    coordinatePlane("ui-hp", "middle", "bottom"),
    // Middle x: 0 stays centered at any window size.
    moveTo("ui-hp", 0, 30),
    uiManaBar("ui-mp", 0, 0, 95, 3, activeTeamStats("mana", getVar("P1")), activeTeamStats("max_mana", getVar("P1")), "{value} / {max}", "#88a1ff", "", { textSize: 5, opacity: 0.75 }),
    spriteCoordinateMode("ui-mp", "screen"),
    coordinatePlane("ui-mp", "middle", "bottom"),
    moveTo("ui-mp", 0, 24),
);

whenBroadcast(
    "World",
    wait(3),
    ifBlock(
        and(equal(getVar("Scene"), "World"), not(equal(getVar("P1"), ""))),
        mlApplyEffect("enlightened", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("shield", getVar("P1"), "i", getVar("P1"), {stat: "health", percent: 40 }),
        mlApplyEffect("angel-touch", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("angel-touch", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("infinity-beans", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("embrace-goddess", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("ice-prince", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("inferno", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("mana-recovery", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("invention", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("letm-cook", getVar("P1"), "i", getVar("P1")),
        mlApplyEffect("super-shield", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("blind", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("charged", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("magni-mage", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("flash", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("bandage", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("fatigue", getVar("P1"), "i", getVar("P1"), {stacks: 99, percent: 5 }),
        mlApplyEffect("icengon", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("rouge", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("jaune", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
        mlApplyEffect("vert", getVar("P1"), "i", getVar("P1"), {percent: 5 }),
    ),
);
