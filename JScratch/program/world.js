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
    setSpriteVar("Player", "Speed", 160),
    // Game units per second.
    // HUD: thin health and mana bars at the bottom center of the screen.
    // They keep tracking these variables, so changing HP or MP updates the bars.
    setVar("Level", 1),
    setVar("Max HP", 1000),
    setVar("HP", getVar("Max HP")),
    setVar("Max MP", 100),
    setVar("MP", getVar("Max MP")),
    uiHealthBar("ui-hp", 0, 0, 150, 5, getVar("HP"), getVar("Max HP"), "{value} / {max}", "#97d23c", join("Lv.", getVar("Level"))),
    spriteCoordinateMode("ui-hp", "screen"),
    coordinatePlane("ui-hp", "middle", "bottom"),
    // Middle x: 0 stays centered at any window size.
    moveTo("ui-hp", 0, 30),
    uiManaBar("ui-mp", 0, 0, 150, 3, getVar("MP"), getVar("Max MP"), "", "#5ab8ff", ""),
    spriteCoordinateMode("ui-mp", "screen"),
    coordinatePlane("ui-mp", "middle", "bottom"),
    moveTo("ui-mp", 0, 18),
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
