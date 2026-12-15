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
    moveTo("Player", 0, 0),
    callFunction("Game Setup: UI"),
    setSpriteVar("Player", "Speed", 160),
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
            setSpriteVar("Player", "Move Step", mult(getSpriteVar("Player", "Speed"), deltaTime())),
            setSpriteVar("Player", "Effect Movement", mlAction("movement", getVar("Active Character"))),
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
            mlMove(getVar("Active Character"), "Player", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Move Step")), mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Move Step"))),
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

defineFunction(
    "Game: Update Player Costume",
    [],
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

// Start the training dummy independently of the player movement loop.
whenBroadcast(
    "World",
    makeList("Active Enemies"),
    mlLoadEnemyData(),
    createSprite("Training Dummy"),
    spriteCostume("Training Dummy", mlEnemyData("training-dummy", "costume"), mlEnemyData("training-dummy", "scale")),
    moveTo("Training Dummy", 0, 45),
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

// Click to attack the dummy with the current party member.
whenClicked(
    "Training Dummy",
    callFunction("Game: Deal Click Damage", "Training Dummy", getVar("Active Character"), "basic"),
);

whenMLEnemyDefeated(
    ifBlock(
        equal(getVar("Scene"), "World"),
        // Add defeat animations, sounds, or drops here before removing the sprite.
        deleteSprite(mlDefeatedEnemy()),
    ),
);

defineFunction(
    "Game Setup: Skill Buttons",
    [],
    setVar("Skill Page", 1),
    uiSkillButton("ui-skill-basic", 33, 38, 39, mlSkillData(getVar("Active Character"), "basic", "icon"), "", 0, 0, 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "basic", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-basic", "right", "bottom"),
    uiIconButton("ui-skill-dash", 20, 107, 18, "", { soft: true, caption: "»", captionSize: 8, captionColor: "rgba(255,255,255,.7)", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-dash", "right", "bottom"),
    uiIconButton("ui-skill-page", 60, 53, 15, "", { soft: true, caption: "⇄", captionSize: 8, captionColor: "rgba(255,255,255,.7)", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-page", "right", "bottom"),
    uiSkillButton("ui-skill-special1", 50, 79, 23, mlSkillData(getVar("Active Character"), "special1", "icon"), "", mlSkillData(getVar("Active Character"), "special1", "cooldown"), mlSkillData(getVar("Active Character"), "special1", "cooldownMax"), 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "special1", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-special1", "right", "bottom"),
    uiBind("ui-skill-special1", "visible", equal(getVar("Skill Page"), 1)),
    uiSkillButton("ui-skill-special2", 25, 79, 23, mlSkillData(getVar("Active Character"), "special2", "icon"), "", mlSkillData(getVar("Active Character"), "special2", "cooldown"), mlSkillData(getVar("Active Character"), "special2", "cooldownMax"), 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "special2", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-special2", "right", "bottom"),
    uiBind("ui-skill-special2", "visible", equal(getVar("Skill Page"), 1)),
    uiSkillButton("ui-skill-technical", 50, 79, 23, mlSkillData(getVar("Active Character"), "technical", "icon"), "", 0, 0, 0, 0, { soft: true, elements: mlSkillData(getVar("Active Character"), "technical", "elements"), coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-technical", "right", "bottom"),
    uiBind("ui-skill-technical", "visible", equal(getVar("Skill Page"), 2)),
    uiSkillButton("ui-skill-ultimate", 25, 79, 26, mlSkillData(getVar("Active Character"), "ultimate", "icon"), "", 0, 0, activeTeamStats("energy", getVar("Active Character")), activeTeamStats("max_energy", getVar("Active Character")), { soft: true, elements: mlSkillData(getVar("Active Character"), "ultimate", "elements"), color: "#ffdb98", coordinateMode: "screen", layer: 10000 }),
    coordinatePlane("ui-skill-ultimate", "right", "bottom"),
    uiBind("ui-skill-ultimate", "visible", equal(getVar("Skill Page"), 2)),
);

whenClicked(
    "ui-skill-page",
    setVar("Skill Page", sub(3, getVar("Skill Page"))),
);

whenClicked(
    "ui-skill-basic",
    callFunction("Skills: Cast", getVar("Active Character"), "basic"),
);

whenClicked(
    "ui-skill-special1",
    callFunction("Skills: Cast", getVar("Active Character"), "special1"),
);

whenClicked(
    "ui-skill-special2",
    callFunction("Skills: Cast", getVar("Active Character"), "special2"),
);

whenClicked(
    "ui-skill-technical",
    callFunction("Skills: Cast", getVar("Active Character"), "technical"),
);

whenClicked(
    "ui-skill-ultimate",
    callFunction("Skills: Cast", getVar("Active Character"), "ultimate"),
);

whenClicked(
    "ui-skill-dash",
    callFunction("Skills: Dash", getVar("Active Character")),
);
