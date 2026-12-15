// World: the player and a wooden combat training dummy.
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
        mlApplyEffect("vert", getVar("P1"), "i", "", {percent: 5 }),
        mlApplyEffect("rouge", getVar("P1"), "i", "", {percent: 5 }),
        mlApplyEffect("angel-touch", getVar("P1"), "i", "", {stacks: 25 }),
        mlApplyEffect("angel-touch", getVar("P1"), "i", "", {stacks: 25 }),
    ),
);

whenClicked(
    "Player",
    mlDealScaledDamage(getVar("P1"), getVar("P1"), 100, "attack", "light", "indirect", {canCrit: true}),
    mlChangeResource("mana", getVar("P1"), -50, "cost"),
);

// Start the training dummy independently of the player movement loop.
whenBroadcast(
    "World",
    makeList("Active Enemies"),
    mlLoadEnemyData(),
    createSprite("Training Dummy"),
    spriteCostume("Training Dummy", mlEnemyData("training-dummy", "costume"), mlEnemyData("training-dummy", "scale")),
    moveTo("Training Dummy", 80, -7),
    mlRegisterEnemy("Training Dummy", "training-dummy"),
    // above: on head
    // boss: bossbar
    setVar("Dummy Bar Style", "boss"),
    mlEnemyHealthBar("Training Dummy", getVar("Dummy Bar Style")),
    wait(2),
    mlApplyEffect("shield", "Training Dummy", "i", "", {percent: 30 }),
    mlApplyEffect("burn", "Training Dummy", "i", "", {percent: 0.5}),
    mlApplyEffect("embrace-goddess", "Training Dummy", "i", "", {percent: 30}),
);

// Lower feet are closer to the camera. Update the draw order as actors move.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        mlSortActorLayers("Player", 0),
    ),
);

// Click to attack. Shift-click deals an empowered hit that can break Super Shield.
whenClicked(
    "Training Dummy",
    mlDealScaledDamage("Training Dummy", getVar("P1"), 100, "attack", "light", "basic", {canCrit: true}),
    mlChangeResource("mana", getVar("P1"), -50, "cost"),
);
