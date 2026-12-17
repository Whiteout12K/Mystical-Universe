// Kaden (C2): ice skills as visible blocks (see fx.js for how effects deal damage).
// Starter kit: B1 Ice Manipulation, S1 Ice Pillars, S2 Arsenal of Ice, T1 Ice Travel, U1 Limitless Ice Beam,
// plus the alternates S3 Cubic Trinity and U2 Absolute Zero. Damage uses each skill's value at its saved level.

// ====================================================================================================
// Setup: animation speeds and effect templates
// ====================================================================================================

whenBroadcast(
    "World",
    callFunction("Kaden: Animation Speeds"),
    callFunction("Kaden: Create Effects"),
);

defineFunction(
    "Kaden: Animation Speeds",
    [],
    setVar("Kaden Spike FPS", 16),
    setVar("Kaden Ring FPS", 14),
    setVar("Kaden Pillar FPS", 14),
    setVar("Kaden Dagger FPS", 10),
    setVar("Kaden Cube FPS", 10),
    setVar("Kaden Burst FPS", 18),
    setVar("Kaden Beam FPS", 14),
    setVar("Kaden Storm FPS", 10),
);

// Art is 2 game units per pixel (scale = pixel width / 80).
defineFunction(
    "Kaden: Create Effects",
    [],
    callFunction("FX: Template", "FX Ice Spike", "images/world/kaden/fx/ice_spike_1.png", 0.6, 45),
    callFunction("FX: Template", "FX Ice Ring", "images/world/kaden/fx/ice_ring_1.png", 1.2, 45),
    callFunction("FX: Template", "FX Ice Pillar", "images/world/kaden/fx/ice_pillar_1.png", 0.25, 45),
    callFunction("FX: Template", "FX Ice Dagger", "images/world/kaden/fx/ice_dagger_1.png", 0.3, 50),
    callFunction("FX: Template", "FX Ice Cube", "images/world/kaden/fx/ice_cube_1.png", 0.15, 50),
    callFunction("FX: Template", "FX Ice Burst", "images/world/kaden/fx/ice_burst_1.png", 0.4, 55),
    // 560 px beam = 1120 game units: it runs past the edge of any screen.
    callFunction("FX: Template", "FX Ice Beam", "images/world/kaden/fx/ice_beam_1.png", 7, 50),
    callFunction("FX: Template", "FX Frost Storm", "images/world/kaden/fx/frost_storm_1.png", 1.6, 45),
);

// A small shatter of ice where a hit lands (used as the "Impact" of Kaden's effects).
whenClone("FX Ice Burst",
    moveBy("self", randomNum(-6, 6), randomNum(0, 14)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden Burst FPS"), "once and wait"),
    deleteClone(),
);

// ====================================================================================================
// B1 Ice Manipulation: spikes erupt in front (stage 2 freezes); stage 3 is a ring of spikes all around Kaden
// ====================================================================================================

defineFunction("Skills: C2 B1", [],
    ifBlock(equal(mlSkillCast("stage"), 3),
        callFunction("FX: From Cast", "FX Ice Ring", "value3"),
        setSpriteVar("FX Ice Ring", "Impact", "FX Ice Burst"),
        makeClone("FX Ice Ring"),
        "else",
        callFunction("FX: From Cast", "FX Ice Spike", join("value", mlSkillCast("stage"))),
        setSpriteVar("FX Ice Spike", "Impact", "FX Ice Burst"),
        makeClone("FX Ice Spike"),
    ),
);

whenClone("FX Ice Spike",
    placeInFront("self", "Player", 34, 0),
    // Crystals always stand upright.
    direction("self", 0),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_spike_{n}.png", 4, getVar("Kaden Spike FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            ifBlock(equal(getSpriteVar("self", "Stage"), 2), mlApplyEffect("freeze", hitTarget(), 0, getSpriteVar("self", "Actor"))),
        ),
    ),
    deleteClone(),
);

whenClone("FX Ice Ring",
    // Around Kaden's feet.
    moveBy("self", 0, -30),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_ring_{n}.png", 4, getVar("Kaden Ring FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        forEachHit("self", "enemies", true, callFunction("FX: Hit", hitTarget())),
    ),
    deleteClone(),
);

// ====================================================================================================
// S1 Ice Pillars: four pillars burst from the ground around Kaden, then hurt enemies touching them every second
// ====================================================================================================

defineFunction("Skills: C2 S1", [],
    callFunction("FX: From Cast", "FX Ice Pillar", "value1"),
    setSpriteVar("FX Ice Pillar", "Impact", "FX Ice Burst"),
    setSpriteVar("FX Ice Pillar", "Linger Percent", mlSkillCast("value2")),
    setSpriteVar("FX Ice Pillar", "Linger Stat", mlSkillCast("stat.value2")),
    setSpriteVar("FX Ice Pillar", "Duration", mlSkillCast("duration")),
    setFunctionValue("angle", 45),
    repeat(mlSkillCast("hits"),
        setSpriteVar("FX Ice Pillar", "Angle", functionValue("angle")),
        makeClone("FX Ice Pillar"),
        setFunctionValue("angle", add(functionValue("angle"), div(360, mlSkillCast("hits")))),
        wait(0.06),
    ),
);

whenClone("FX Ice Pillar",
    // On an oval around Kaden's feet (wider than tall, like the ground seen from above).
    moveBy("self", mult(cos(getSpriteVar("self", "Angle")), 62), sub(mult(-1, mult(sin(getSpriteVar("self", "Angle")), 40)), 20)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_pillar_{n}.png", 3, getVar("Kaden Pillar FPS"), "once and wait"),
    forEachHit("self", "enemies", true, callFunction("FX: Hit", hitTarget())),
    spriteCostume("self", "images/world/kaden/fx/ice_pillar_4.png", 0.25),
    // Lingering hits use the second value and give no extra energy.
    setSpriteVar("self", "Percent", getSpriteVar("self", "Linger Percent")),
    setSpriteVar("self", "Stat", getSpriteVar("self", "Linger Stat")),
    setSpriteVar("self", "Energy", 0),
    repeat(getSpriteVar("self", "Duration"),
        wait(1),
        clearHits("self"),
        forEachHit("self", "enemies", true, callFunction("FX: Hit", hitTarget())),
    ),
    spriteSetSize("self", 0.4),
    playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden Burst FPS"), "once and wait"),
    deleteClone(),
);

// ====================================================================================================
// S2 Arsenal of Ice: throws an ice dagger the way Kaden aims every interval for the skill's duration
// ====================================================================================================

defineFunction("Skills: C2 S2", [],
    callFunction("FX: From Cast", "FX Ice Dagger", "value1"),
    setSpriteVar("FX Ice Dagger", "Impact", "FX Ice Burst"),
    repeat(div(mlSkillCast("duration"), mlSkillCast("interval")),
        makeClone("FX Ice Dagger"),
        // Only the first dagger to land gives energy.
        setSpriteVar("FX Ice Dagger", "Energy", 0),
        wait(mlSkillCast("interval")),
    ),
);

whenClone("FX Ice Dagger",
    placeInFront("self", "Player", 18, 0),
    turn("self", randomNum(-4, 4)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_dagger_{n}.png", 2, getVar("Kaden Dagger FPS"), "loop"),
    setSpriteVar("self", "Travel", 0),
    repeatUntil(gThan(getSpriteVar("self", "Travel"), 220),
        moveSteps("self", mult(deltaTime(), 420)),
        changeSpriteVarBy("self", "Travel", mult(deltaTime(), 420)),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            setSpriteVar("self", "Travel", 999),
        ),
    ),
    deleteClone(),
);

// ====================================================================================================
// S3 Cubic Trinity (alternate): three ice cubes circle Kaden and implode on the first enemy they touch
// ====================================================================================================

defineFunction("Skills: C2 S3", [],
    callFunction("FX: From Cast", "FX Ice Cube", "value1"),
    setSpriteVar("FX Ice Cube", "Empowered", true),
    setSpriteVar("FX Ice Cube", "Duration", mlSkillCast("duration")),
    setSpriteVar("FX Ice Cube", "Angle", 90),
    makeClone("FX Ice Cube"),
    setSpriteVar("FX Ice Cube", "Angle", 210),
    makeClone("FX Ice Cube"),
    setSpriteVar("FX Ice Cube", "Angle", 330),
    makeClone("FX Ice Cube"),
);

whenClone("FX Ice Cube",
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_cube_{n}.png", 4, getVar("Kaden Cube FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    repeatUntil(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")),
        // Orbit at 180° per second, 44 units out.
        changeSpriteVarBy("self", "Angle", mult(deltaTime(), 180)),
        changeSpriteVarBy("self", "Life", deltaTime()),
        moveTo("self", add(spriteX("Player"), mult(cos(getSpriteVar("self", "Angle")), 44)), add(sub(spriteY("Player"), 10), mult(sin(getSpriteVar("self", "Angle")), 30))),
        ifBlock(gThan(targetsInRange("enemies", "self", 26), 0), setSpriteVar("self", "Life", 999)),
    ),
    // Implode: a small area burst that hits every enemy it touches once.
    ifBlock(gThan(getSpriteVar("self", "Life"), 500),
        spriteSetSize("self", 0.6),
        playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden Burst FPS"), "once"),
        repeatUntil(not(animationPlaying("self")),
            forEachHit("self", "enemies", true,
                callFunction("FX: Hit", hitTarget()),
                mlApplyEffect("ice-prince", getSpriteVar("self", "Actor"), 0, getSpriteVar("self", "Actor")),
            ),
        ),
    ),
    deleteClone(),
);

// ====================================================================================================
// T1 Ice Travel: places an ice portal (twice for a pair); dash on one portal to come out of the other
// ====================================================================================================

defineFunction("Skills: C2 T1", [],
    mlSkillTechnique("portal"),
    moveToSprite("FX Ice Burst", "Player"),
    makeClone("FX Ice Burst"),
);

// ====================================================================================================
// U1 Limitless Ice Beam: two beams, forward and back; frozen enemies take double damage
// ====================================================================================================

defineFunction("Skills: C2 U1", [],
    callFunction("FX: From Cast", "FX Ice Beam", "value1"),
    setSpriteVar("FX Ice Beam", "Impact", "FX Ice Burst"),
    setSpriteVar("FX Ice Beam", "Base Percent", mlSkillCast("value1")),
    setSpriteVar("FX Ice Beam", "Duration", mlSkillCast("duration")),
    setSpriteVar("FX Ice Beam", "Interval", mlSkillCast("interval")),
    setSpriteVar("FX Ice Beam", "Side", 1),
    makeClone("FX Ice Beam"),
    setSpriteVar("FX Ice Beam", "Side", -1),
    makeClone("FX Ice Beam"),
);

whenClone("FX Ice Beam",
    callFunction("Kaden: Aim Beam"),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_beam_{n}.png", 3, getVar("Kaden Beam FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Tick", getSpriteVar("self", "Interval")),
    repeatUntil(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")),
        callFunction("Kaden: Aim Beam"),
        ifBlock(not(lThan(getSpriteVar("self", "Tick"), getSpriteVar("self", "Interval"))),
            setSpriteVar("self", "Tick", 0),
            clearHits("self"),
            forEachHit("self", "enemies", true,
                ifBlock(gThan(mlEffectStacks("freeze", hitTarget()), 0),
                    setSpriteVar("self", "Percent", mult(getSpriteVar("self", "Base Percent"), 2)),
                    "else",
                    setSpriteVar("self", "Percent", getSpriteVar("self", "Base Percent")),
                ),
                callFunction("FX: Hit", hitTarget()),
                mlApplyEffect("freeze", hitTarget(), add(getSpriteVar("self", "Interval"), 0.15), getSpriteVar("self", "Actor")),
                mlApplyEffect("ice-beam-exposure", hitTarget(), 1, getSpriteVar("self", "Actor")),
            ),
        ),
        changeSpriteVarBy("self", "Tick", deltaTime()),
        changeSpriteVarBy("self", "Life", deltaTime()),
    ),
    deleteClone(),
);

// Side 1 points the way Kaden aims, side -1 straight behind him.
defineFunction("Kaden: Aim Beam", [],
    placeInFront("self", "Player", mult(568, getSpriteVar("self", "Side")), 0),
    ifBlock(lThan(getSpriteVar("self", "Side"), 0), turn("self", 180)),
);

// ====================================================================================================
// U2 Absolute Zero (alternate): a frost storm closes in around Kaden, freezing everything inside
// ====================================================================================================

defineFunction("Skills: C2 U2", [],
    callFunction("FX: From Cast", "FX Frost Storm", "value1"),
    setSpriteVar("FX Frost Storm", "Impact", "FX Ice Burst"),
    setSpriteVar("FX Frost Storm", "Duration", mlSkillCast("duration")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("main 1"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("main 2"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("main 3"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("support 1"), mlSkillCast("duration"), mlSkillCast("actor")),
    makeClone("FX Frost Storm"),
);

whenClone("FX Frost Storm",
    moveBy("self", 0, -20),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/frost_storm_{n}.png", 6, getVar("Kaden Storm FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            mlApplyEffect("freeze", hitTarget(), 0, getSpriteVar("self", "Actor")),
            mlApplyEffect("absolute-zero-field", hitTarget(), getSpriteVar("self", "Duration"), getSpriteVar("self", "Actor")),
        ),
    ),
    deleteClone(),
);
