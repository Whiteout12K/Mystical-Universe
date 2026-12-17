// Avery (C1): his front idle animation, a light-sword swing and every skill as visible blocks (see fx.js).

// ====================================================================================================
// Setup: animation speeds and effect templates
// ====================================================================================================

whenBroadcast(
    "World",
    callFunction("Avery: Animation Speeds"),
    callFunction("Avery: Create Effects"),
);

// Animation speeds in frames per second, one per animation. Change them here or with "set variable" during play:
// running animations pick the new speed up right away. "set animation speed" multiplies a whole sprite's speed.
defineFunction(
    "Avery: Animation Speeds",
    [],
    // 2 fps is the original GIF timing of Avery's front idle (500 ms per frame).
    setVar("Avery Idle FPS", 2),
    setVar("FX Swing FPS", 16),
    setVar("FX Slash FPS", 20),
    setVar("FX Bolt FPS", 16),
    setVar("FX Burst FPS", 20),
    setVar("FX Orb FPS", 10),
    setVar("FX Field FPS", 6),
    setVar("FX Beam FPS", 14),
    setVar("FX Impact FPS", 18),
    setVar("FX Nova FPS", 12),
    setVar("FX Spear FPS", 12),
    setVar("FX Spark FPS", 20),
    setVar("Avery Aqua FPS", 8),
    setVar("Lynnhera FPS", 6),
);

// Hidden effect templates. Every cast clones one of these; effect art is 2 game units per pixel (scale = pixels / 80).
defineFunction(
    "Avery: Create Effects",
    [],
    callFunction("Avery: Template", "FX Swing", "images/world/avery/fx/swing_1.png", 0.5, 55),
    callFunction("Avery: Template", "FX Slash", "images/world/avery/fx/slash_1.png", 0.5, 50),
    callFunction("Avery: Template", "FX Bolt", "images/world/avery/fx/bolt_1.png", 0.275, 50),
    callFunction("Avery: Template", "FX Orb", "images/world/avery/fx/orb_1.png", 0.175, 50),
    callFunction("Avery: Template", "FX Field", "images/world/avery/fx/field_bloom_1.png", 1.4, -10),
    // 560 px beam = 1120 game units: it runs past the edge of any screen.
    callFunction("Avery: Template", "FX Beam", "images/world/avery/fx/beam_long_1.png", 7, 50),
    callFunction("Avery: Template", "FX Impact", "images/world/avery/fx/impact_1.png", 0.3, 60),
    callFunction("Avery: Template", "FX Nova", "images/world/avery/fx/nova_1.png", 1.6, 50),
    callFunction("Avery: Template", "FX Spear", "images/world/avery/fx/spear_1.png", 0.575, 50),
    callFunction("Avery: Template", "Avery Aqua", "images/world/avery/fx/aqua_1.png", 0.425, -5),
    callFunction("Avery: Template", "Lynnhera", "images/world/avery/fx/goddess_1.png", 0.275, 40),
);

// Avery's light art: FX: Show tints it blue while his element is water (T1 Transformation).
defineFunction(
    "Avery: Template",
    ["name", "costume", "size", "layer"],
    callFunction("FX: Template", functionValue("name"), functionValue("costume"), functionValue("size"), functionValue("layer")),
    setSpriteVar(functionValue("name"), "Light Art", true),
);

// ====================================================================================================
// Shared moves: sword swing and cast glow
// ====================================================================================================

// The light sword swing is its own skill effect sprite: it sweeps across the way Avery faces and follows him.
// Avery himself keeps his front idle animation.
defineFunction(
    "Avery: Swing",
    [],
    setSpriteVar("FX Swing", "Element", mlSkillCast("element")),
    setSpriteVar("FX Swing", "Stage", mlSkillCast("stage")),
    ifBlock(and(equal(mlSkillCast("slot"), "basic"), equal(mlSkillCast("stage"), 3)), spriteSetSize("FX Swing", 0.62), "else", spriteSetSize("FX Swing", 0.5)),
    moveToSprite("FX Swing", "Player"),
    makeClone("FX Swing"),
);

whenClone("FX Swing",
    placeInFront("self", "Player", 30, 0),
    // The middle stage sweeps back the other way.
    ifBlock(equal(getSpriteVar("self", "Stage"), 2), facing("self", "down")),
    callFunction("FX: Show"),
    playFrames("self", "images/world/avery/fx/swing_{n}.png", 4, getVar("FX Swing FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        placeInFront("self", "Player", 30, 0),
    ),
    deleteClone(),
);

// A burst of light at Avery's hand for spell-like casts.
defineFunction(
    "Avery: Cast Glow",
    [],
    moveToSprite("FX Spark", "Player"),
    makeClone("FX Spark"),
);

// ====================================================================================================
// B1 Light Sword
// ====================================================================================================

// Stage 1 slashes one way, stage 2 the other way and knocks back, stage 3 is a wider, longer finishing slash.
// Light Compression (S3) lengthens every stage.
defineFunction("Skills: C1 B1", [],
    callFunction("FX: From Cast", "FX Slash", join("value", mlSkillCast("stage"))),
    setSpriteVar("FX Slash", "Reach", 26),
    setSpriteVar("FX Slash", "Size", 0.5),
    ifBlock(equal(mlSkillCast("stage"), 3),
        changeSpriteVarBy("FX Slash", "Reach", 8),
        changeSpriteVarBy("FX Slash", "Size", 0.15),
    ),
    ifBlock(gThan(mlEffectStacks("compressed-light-sword", mlSkillCast("actor")), 0),
        changeSpriteVarBy("FX Slash", "Reach", 8),
        changeSpriteVarBy("FX Slash", "Size", 0.15),
    ),
    spriteSetSize("FX Slash", getSpriteVar("FX Slash", "Size")),
    callFunction("Avery: Swing"),
    makeClone("FX Slash"),
);

whenClone("FX Slash",
    placeInFront("self", "Player", getSpriteVar("self", "Reach"), 0),
    // Stage 2 swings the other way.
    ifBlock(equal(getSpriteVar("self", "Stage"), 2), facing("self", "down")),
    callFunction("FX: Show"),
    playFrames("self", "images/world/avery/fx/slash_{n}.png", 4, getVar("FX Slash FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        placeInFront("self", "Player", getSpriteVar("self", "Reach"), 0),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            ifBlock(equal(getSpriteVar("self", "Stage"), 2), mlApplyEffect("knockback", hitTarget(), 0, getSpriteVar("self", "Actor"))),
        ),
    ),
    deleteClone(),
);

// ====================================================================================================
// B2 Light Discharge
// ====================================================================================================

// Stages 1 and 2 fire one bolt (stage 1 blinds); stage 3 fires a fan of three that burn.
defineFunction("Skills: C1 B2", [],
    callFunction("FX: From Cast", "FX Bolt", join("value", mlSkillCast("stage"))),
    callFunction("Avery: Swing"),
    ifBlock(equal(mlSkillCast("stage"), 3),
        setSpriteVar("FX Bolt", "Spread", -14),
        makeClone("FX Bolt"),
        setSpriteVar("FX Bolt", "Spread", 14),
        makeClone("FX Bolt"),
    ),
    setSpriteVar("FX Bolt", "Spread", 0),
    makeClone("FX Bolt"),
);

whenClone("FX Bolt",
    // Flies the way Avery aims (mouse or stick). For auto-aim, add: pointTowards("self", nearestTarget("enemies", "Player", 170)).
    placeInFront("self", "Player", 16, 0),
    turn("self", getSpriteVar("self", "Spread")),
    callFunction("FX: Show"),
    playFrames("self", "images/world/avery/fx/bolt_{n}.png", 3, getVar("FX Bolt FPS"), "loop"),
    setSpriteVar("self", "Travel", 0),
    repeatUntil(gThan(getSpriteVar("self", "Travel"), 170),
        moveSteps("self", mult(deltaTime(), 360)),
        changeSpriteVarBy("self", "Travel", mult(deltaTime(), 360)),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            ifBlock(equal(getSpriteVar("self", "Stage"), 1), mlApplyEffect("blind", hitTarget(), 0, getSpriteVar("self", "Actor"))),
            ifBlock(equal(getSpriteVar("self", "Stage"), 3), mlApplyEffect("burn", hitTarget(), 0, getSpriteVar("self", "Actor"))),
            setSpriteVar("self", "Travel", 999),
        ),
    ),
    spriteSetSize("self", 0.3),
    playFrames("self", "images/world/avery/fx/burst_{n}.png", 4, getVar("FX Burst FPS"), "once and wait"),
    deleteClone(),
);

// ====================================================================================================
// S1 Light Searching Spheres
// ====================================================================================================

defineFunction("Skills: C1 S1", [],
    callFunction("FX: From Cast", "FX Orb", "value1"),
    callFunction("Avery: Cast Glow"),
    repeat(mlSkillCast("hits"),
        setSpriteVar("FX Orb", "Spread", randomNum(-70, 70)),
        makeClone("FX Orb"),
        wait(0.08),
    ),
);

whenClone("FX Orb",
    placeInFront("self", "Player", 12, 0),
    direction("self", add(facingAngle("Player"), getSpriteVar("self", "Spread"))),
    callFunction("FX: Show"),
    playFrames("self", "images/world/avery/fx/orb_{n}.png", 4, getVar("FX Orb FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    repeatUntil(gThan(getSpriteVar("self", "Life"), 2.6),
        // After a short spread the orb turns toward the nearest enemy in range.
        ifBlock(gThan(getSpriteVar("self", "Life"), 0.18),
            setSpriteVar("self", "Aim", nearestTarget("enemies", "self", 160)),
            ifBlock(not(equal(getSpriteVar("self", "Aim"), "")), pointTowards("self", getSpriteVar("self", "Aim"))),
        ),
        moveSteps("self", mult(deltaTime(), 220)),
        changeSpriteVarBy("self", "Life", deltaTime()),
        forEachHit("self", "enemies", true, setSpriteVar("self", "Life", 99)),
    ),
    // Implode: a small area burst that damages every enemy it touches once.
    clearHits("self"),
    spriteSetSize("self", 0.4),
    playFrames("self", "images/world/avery/fx/burst_{n}.png", 4, getVar("FX Burst FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(gThan(getSpriteVar("self", "Life"), 50),
            forEachHit("self", "enemies", true,
                callFunction("FX: Hit", hitTarget()),
                mlApplyEffect("blind", hitTarget(), 0, getSpriteVar("self", "Actor")),
            ),
        ),
    ),
    deleteClone(),
);

// ====================================================================================================
// S2 Mythical Healing
// ====================================================================================================

// Allies are healed every second; enemies standing in the field take light damage and feed the party energy.
defineFunction("Skills: C1 S2", [],
    callFunction("Skills: Avery Shield Party"),
    callFunction("FX: From Cast", "FX Field", "value4"),
    setSpriteVar("FX Field", "Duration", mlSkillCast("duration")),
    setSpriteVar("FX Field", "Heal", mlSkillCast("value1")),
    setSpriteVar("FX Field", "Self Shield", mlSkillCast("value3")),
    setSpriteVar("FX Field", "Field Energy", mlSkillCast("value5")),
    callFunction("Avery: Cast Glow"),
    makeClone("FX Field"),
);

whenClone("FX Field",
    // Centered on Avery's feet (his sprite is 96 units tall).
    moveBy("self", 0, -40),
    phaseInSprite("self", 0.5),
    callFunction("FX: Show"),
    // Buds open, then the flowers sway while motes of light drift up.
    playFrames("self", "images/world/avery/fx/field_bloom_{n}.png", 3, getVar("FX Field FPS"), "once and wait"),
    playFrames("self", "images/world/avery/fx/field_sway_{n}.png", 6, getVar("FX Field FPS"), "loop"),
    repeat(getSpriteVar("self", "Duration"),
        clearHits("self"),
        setSpriteVar("self", "Hit Any", false),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            mlApplyEffect("mythical-healing-field", hitTarget(), 1.2, getSpriteVar("self", "Actor")),
            setSpriteVar("self", "Hit Any", true),
        ),
        ifBlock(equal(getSpriteVar("self", "Hit Any"), true),
            callFunction("Avery: Field Energy", getSpriteVar("self", "Field Energy")),
        ),
        callFunction("Avery: Heal Party", getSpriteVar("self", "Actor"), getSpriteVar("self", "Heal"), getSpriteVar("self", "Self Shield")),
        wait(1),
    ),
    // The flowers fade away gently.
    phaseOutSprite("self", 0.8),
    wait(0.8),
    deleteClone(),
);

defineFunction("Avery: Heal Party", ["healer", "heal percent", "shield percent"],
    mlChangeResource("health", activeTeamCharacter("main 1"), mult(teamStats("health", functionValue("healer")), div(functionValue("heal percent"), 100))),
    mlChangeResource("health", activeTeamCharacter("main 2"), mult(teamStats("health", functionValue("healer")), div(functionValue("heal percent"), 100))),
    mlChangeResource("health", activeTeamCharacter("main 3"), mult(teamStats("health", functionValue("healer")), div(functionValue("heal percent"), 100))),
    mlChangeResource("health", activeTeamCharacter("support 1"), mult(teamStats("health", functionValue("healer")), div(functionValue("heal percent"), 100))),
    mlApplyEffect("shield", functionValue("healer"), 1, functionValue("healer"), {stat:"health", percent:functionValue("shield percent")}),
);

defineFunction("Avery: Field Energy", ["amount"],
    mlChangeResource("energy", activeTeamCharacter("main 1"), functionValue("amount")),
    mlChangeResource("energy", activeTeamCharacter("main 2"), functionValue("amount")),
    mlChangeResource("energy", activeTeamCharacter("main 3"), functionValue("amount")),
    mlChangeResource("energy", activeTeamCharacter("support 1"), functionValue("amount")),
);

// ====================================================================================================
// S3 Light Compression
// ====================================================================================================

defineFunction("Skills: C1 S3", [],
    mlSkillTechnique("light-sword"),
    moveToSprite("FX Spark", "Player"),
    makeClone("FX Spark"),
);

// ====================================================================================================
// U1 Limitless Light Beam
// ====================================================================================================

defineFunction("Skills: C1 U1", [],
    callFunction("Skills: Enlighten Party"),
    callFunction("FX: From Cast", "FX Beam", "value1"),
    setSpriteVar("FX Beam", "Duration", mlSkillCast("duration")),
    setSpriteVar("FX Beam", "Interval", mlSkillCast("interval")),
    callFunction("Avery: Swing"),
    makeClone("FX Beam"),
);

whenClone("FX Beam",
    // The beam's center sits half its length (560) plus a little in front of Avery.
    setSpriteVar("self", "Impact", "FX Impact"),
    placeInFront("self", "Player", 568, 0),
    callFunction("FX: Show"),
    playFrames("self", "images/world/avery/fx/beam_long_{n}.png", 3, getVar("FX Beam FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Tick", getSpriteVar("self", "Interval")),
    repeatUntil(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")),
        placeInFront("self", "Player", 568, 0),
        ifBlock(not(lThan(getSpriteVar("self", "Tick"), getSpriteVar("self", "Interval"))),
            setSpriteVar("self", "Tick", 0),
            clearHits("self"),
            forEachHit("self", "enemies", true,
                callFunction("FX: Hit", hitTarget()),
                mlApplyEffect("blind", hitTarget(), 0, getSpriteVar("self", "Actor")),
            ),
        ),
        changeSpriteVarBy("self", "Tick", deltaTime()),
        changeSpriteVarBy("self", "Life", deltaTime()),
    ),
    deleteClone(),
);

// A small splash of light where the beam meets an enemy.
whenClone("FX Impact",
    moveBy("self", randomNum(-8, 8), randomNum(-4, 16)),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/impact_{n}.png", 4, getVar("FX Impact FPS"), "once and wait"),
    deleteClone(),
);

// ====================================================================================================
// U2 Mystical Legends, Unite!
// ====================================================================================================

defineFunction("Skills: C1 U2", [],
    callFunction("Skills: Enlighten Party"),
    callFunction("FX: From Cast", "FX Nova", "value1"),
    // U2 has no authored damage value yet: the nova deals 250% of attack. Change it here.
    setSpriteVar("FX Nova", "Percent", 250),
    setSpriteVar("FX Nova", "Stat", "attack"),
    callFunction("Avery: Swing"),
    makeClone("FX Nova"),
);

whenClone("FX Nova",
    callFunction("FX: Show"),
    playFrames("self", "images/world/avery/fx/nova_{n}.png", 6, getVar("FX Nova FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        moveToSprite("self", "Player"),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            mlApplyEffect("blind", hitTarget(), 0, getSpriteVar("self", "Actor")),
        ),
    ),
    deleteClone(),
);

// ====================================================================================================
// T1 Transformation
// ====================================================================================================

defineFunction("Skills: C1 T1", [],
    mlSkillTechnique("aqua"),
);

whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        callFunction("Avery: Aura"),
    ),
);

defineFunction("Avery: Aura", [],
    ifBlock(and(equal(getVar("Active Character"), "C1"), gThan(mlEffectStacks("aqua-form", "C1"), 0)),
        moveTo("Avery Aqua", spriteX("Player"), sub(spriteY("Player"), 22)),
        ifBlock(not(animationPlaying("Avery Aqua")),
            spriteShow("Avery Aqua"),
            playFrames("Avery Aqua", "images/world/avery/fx/aqua_{n}.png", 4, getVar("Avery Aqua FPS"), "loop"),
        ),
        "else",
        spriteHide("Avery Aqua"),
    ),
);

// ====================================================================================================
// T2 Enlightened Mode
// ====================================================================================================

defineFunction("Skills: C1 T2", [],
    mlApplyEffect("enlightened", mlSkillCast("actor"), 0, mlSkillCast("actor")),
    moveToSprite("FX Spark", "Player"),
    makeClone("FX Spark"),
);

// ====================================================================================================
// T3 Goddess' Spirit Release
// ====================================================================================================

defineFunction("Skills: C1 T3", [],
    mlChangeResource("health", mlSkillCast("actor"), mult(-1, mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100)))),
    callFunction("FX: From Cast", "Lynnhera", "value4"),
    setSpriteVar("Lynnhera", "Kind", "technical"),
    setSpriteVar("Lynnhera", "Heal", mlSkillCast("value2")),
    setSpriteVar("Lynnhera", "Duration", 20),
    deleteClonesOf("Lynnhera"),
    makeClone("Lynnhera"),
);

whenClone("Lynnhera",
    moveBy("self", -24, 24),
    phaseInSprite("self", 0.4),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/goddess_{n}.png", 4, getVar("Lynnhera FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Spear Ready", 0.6),
    setSpriteVar("self", "Heal Ready", 3),
    repeatUntil(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")),
        // Float behind Avery's shoulder.
        moveBy("self", mult(sub(sub(spriteX("Player"), 24), spriteX("self")), 0.08), mult(sub(add(spriteY("Player"), 24), spriteY("self")), 0.08)),
        changeSpriteVarBy("self", "Life", deltaTime()),
        changeSpriteVarBy("self", "Spear Ready", mult(-1, deltaTime())),
        changeSpriteVarBy("self", "Heal Ready", mult(-1, deltaTime())),
        // Throw a light spear at the nearest enemy within 180.
        ifBlock(lThan(getSpriteVar("self", "Spear Ready"), 0),
            setSpriteVar("self", "Aim", nearestTarget("enemies", "self", 180)),
            ifBlock(not(equal(getSpriteVar("self", "Aim"), "")),
                callFunction("FX: Copy", "self", "FX Spear"),
                setSpriteVar("FX Spear", "Aim", getSpriteVar("self", "Aim")),
                makeClone("FX Spear"),
                setSpriteVar("self", "Spear Ready", 1.2),
            ),
        ),
        ifBlock(lThan(getSpriteVar("self", "Heal Ready"), 0),
            callFunction("Avery: Heal Party", getSpriteVar("self", "Actor"), getSpriteVar("self", "Heal"), 0),
            setSpriteVar("self", "Heal Ready", 3),
        ),
    ),
    phaseOutSprite("self", 0.4),
    wait(0.4),
    deleteClone(),
);

whenClone("FX Spear",
    pointTowards("self", getSpriteVar("self", "Aim")),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/spear_{n}.png", 3, getVar("FX Spear FPS"), "once"),
    setSpriteVar("self", "Travel", 0),
    repeatUntil(gThan(getSpriteVar("self", "Travel"), 220),
        moveSteps("self", mult(deltaTime(), 320)),
        changeSpriteVarBy("self", "Travel", mult(deltaTime(), 320)),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            setSpriteVar("self", "Travel", 999),
        ),
    ),
    deleteClone(),
);
