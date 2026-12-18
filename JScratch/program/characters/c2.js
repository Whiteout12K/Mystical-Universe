// Kaden (C2). Setup, skill scripts, then the effect scripts they use.
// Starter kit: B1 Ice Manipulation, S1 Ice Pillars, S2 Arsenal of Ice, T1 Ice Travel, U1 Limitless Ice Beam,
// plus the alternates S3 Cubic Trinity and U2 Absolute Zero. Damage uses each skill's value at its saved level.

// @column Kaden

// ================================================================================================
// 1. Setup
// ================================================================================================

defineFunction("Kaden: Setup", [],
    setVar("Kaden: Spike FPS", 16),
    setVar("Kaden: Ring FPS", 14),
    setVar("Kaden: Pillar FPS", 14),
    setVar("Kaden: Dagger FPS", 10),
    setVar("Kaden: Cube FPS", 10),
    setVar("Kaden: Burst FPS", 18),
    setVar("Kaden: Beam FPS", 14),
    setVar("Kaden: Storm FPS", 10),
    callFunction("Kaden: Skills"),
);

// ================================================================================================
// 2. Skill scripts
// ================================================================================================

defineFunction("Kaden: Skills", [],
    // B1 Ice Manipulation: spikes erupt in front (stage 2 freezes); stage 3 is a ring of spikes all around him.
    mlDefineSkillScript("C2", "B1", {
        stages: [
            {pattern:"sweep", art:"images/world/kaden/fx/ice_spike_{n}.png", frames:4, fps:"Kaden: Spike FPS", size:0.6, value:"value1", offset:34, layer:45, upright:true, impact:"Kaden: Ice Burst"},
            {pattern:"sweep", art:"images/world/kaden/fx/ice_spike_{n}.png", frames:4, fps:"Kaden: Spike FPS", size:0.6, value:"value2", offset:34, layer:45, upright:true, impact:"Kaden: Ice Burst", effect:"freeze"},
            {pattern:"area", art:"images/world/kaden/fx/ice_ring_{n}.png", frames:4, fps:"Kaden: Ring FPS", size:1.2, value:"value3", offset:-30, layer:45, impact:"Kaden: Ice Burst"},
        ],
    }),

    // S1 Ice Pillars: pillars burst from the ground evenly around Kaden, then hurt enemies touching them every second.
    mlDefineSkillScript("C2", "S1", {
        steps: [
            {fx:"Kaden: Ice Pillar", value:"value1", repeat:mlSkillCast("hits"), gap:0.06,
                variant:add(45, mult(mlSkillCast("step"), div(360, mlSkillCast("hits")))),
                vars:{Impact:"Kaden: Ice Burst", "Linger Percent":mlSkillCast("value2"), "Linger Stat":mlSkillCast("stat.value2"), Duration:mlSkillCast("duration")}},
        ],
    }),

    // S2 Arsenal of Ice: an ice dagger the way Kaden aims every interval. Only the first one gives energy.
    mlDefineSkillScript("C2", "S2", {
        steps: [
            {pattern:"projectile", art:"images/world/kaden/fx/ice_dagger_{n}.png", frames:2, fps:"Kaden: Dagger FPS", size:0.3, value:"value1",
                offset:18, angle:randomNum(-4, 4), speed:420, range:220, impact:"Kaden: Ice Burst",
                energy:mult(mlSkillCast("hitEnergy"), equal(mlSkillCast("step"), 0)),
                repeat:div(mlSkillCast("duration"), mlSkillCast("interval")), gap:mlSkillCast("interval")},
        ],
    }),

    // S3 Cubic Trinity (alternate): three ice cubes circle Kaden and implode on the first enemy they touch.
    mlDefineSkillScript("C2", "S3", {
        steps: [
            {fx:"Kaden: Ice Cube", value:"value1", repeat:3, variant:add(90, mult(120, mlSkillCast("step"))),
                vars:{Empowered:true, Duration:mlSkillCast("duration")}},
        ],
    }),

    // T1 Ice Travel: places an ice portal (twice for a pair); dash on one portal to come out of the other.
    mlDefineSkillScript("C2", "T1", {
        steps: [{technique:"portal"}, {run:"FX: Visual", with:["Kaden: Ice Burst", "Player"]}],
    }),

    // U1 Limitless Ice Beam: two beams, forward (1) and back (-1); frozen enemies take double damage.
    mlDefineSkillScript("C2", "U1", {
        steps: [{run:"Kaden: Launch Beam", with:[1]}, {run:"Kaden: Launch Beam", with:[-1]}],
    }),

    // U2 Absolute Zero (alternate): a frost storm closes in around Kaden, freezing everything inside.
    mlDefineSkillScript("C2", "U2", {
        steps: [
            {apply:"absolute-zero", to:"all party members", seconds:mlSkillCast("duration")},
            {fx:"Kaden: Frost Storm", value:"value1", vars:{Impact:"Kaden: Ice Burst", Duration:mlSkillCast("duration")}},
        ],
    }),
);

// ================================================================================================
// 3. Effect scripts and helpers
// ================================================================================================

// A small shatter of ice where a hit lands (used as the "Impact" of Kaden's effects).
defineFunction("Kaden: Ice Burst", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_burst_1.png", 0.4, 55, false),
    moveBy("self", randomNum(-6, 6), randomNum(0, 14)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden: Burst FPS"), "once and wait"),
);

defineFunction("Kaden: Ice Pillar", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_pillar_1.png", 0.25, 45, false),
    // On an oval around Kaden's feet (wider than tall, like the ground seen from above).
    moveBy("self", mult(cos(getSpriteVar("self", "Variant")), 62), sub(mult(-1, mult(sin(getSpriteVar("self", "Variant")), 40)), 20)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_pillar_{n}.png", 3, getVar("Kaden: Pillar FPS"), "once and wait"),
    callFunction("FX: Hit Enemies", "", 0),
    spriteCostume("self", "images/world/kaden/fx/ice_pillar_4.png", 0.25),
    // Lingering hits use the second value and give no extra energy.
    setSpriteVar("self", "Percent", getSpriteVar("self", "Linger Percent")),
    setSpriteVar("self", "Stat", getSpriteVar("self", "Linger Stat")),
    setSpriteVar("self", "Energy", 0),
    repeat(getSpriteVar("self", "Duration"),
        wait(1),
        clearHits("self"),
        callFunction("FX: Hit Enemies", "", 0),
    ),
    spriteSetSize("self", 0.4),
    playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden: Burst FPS"), "once and wait"),
);

defineFunction("Kaden: Ice Cube", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_cube_1.png", 0.15, 50, false),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_cube_{n}.png", 4, getVar("Kaden: Cube FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Angle", getSpriteVar("self", "Variant")),
    setSpriteVar("self", "Orbit X", spriteX("self")),
    setSpriteVar("self", "Orbit Y", spriteY("self")),
    repeatUntil(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")),
        // Orbit at 180° per second, 44 units out.
        changeSpriteVarBy("self", "Angle", mult(deltaTime(), 180)),
        changeSpriteVarBy("self", "Life", deltaTime()),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")),
            setSpriteVar("self", "Orbit X", spriteX("Player")),
            setSpriteVar("self", "Orbit Y", spriteY("Player")),
        ),
        moveTo("self", add(getSpriteVar("self", "Orbit X"), mult(cos(getSpriteVar("self", "Angle")), 44)),
            add(sub(getSpriteVar("self", "Orbit Y"), 10), mult(sin(getSpriteVar("self", "Angle")), 30))),
        ifBlock(gThan(targetsInRange("enemies", "self", 26), 0), setSpriteVar("self", "Life", 999)),
    ),
    // Implode: a small area burst that hits every enemy it touches once.
    ifBlock(gThan(getSpriteVar("self", "Life"), 500),
        spriteSetSize("self", 0.6),
        playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden: Burst FPS"), "once"),
        repeatUntil(not(animationPlaying("self")),
            forEachHit("self", "enemies", true,
                callFunction("FX: Hit", hitTarget()),
                mlApplyEffect("ice-prince", getSpriteVar("self", "Actor"), 0, getSpriteVar("self", "Actor")),
            ),
        ),
    ),
);

defineFunction("Kaden: Launch Beam", ["side"],
    callFunction("FX: Cast", "Kaden: Ice Beam", "value1", functionValue("side"), {
        Impact:"Kaden: Ice Burst", "Base Percent":mlSkillCast("value1"),
        Duration:mlSkillCast("duration"), Interval:mlSkillCast("interval"),
    }),
);

defineFunction("Kaden: Ice Beam", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_beam_1.png", 7, 50, false),
    callFunction("FX: Start Forward", mult(568, getSpriteVar("self", "Variant"))),
    ifBlock(lThan(getSpriteVar("self", "Variant"), 0), turn("self", 180)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_beam_{n}.png", 3, getVar("Kaden: Beam FPS"), "loop"),
    callFunction("FX: Timed Hits", "Kaden: Aim Beam", "Kaden: Ice Beam Tick"),
);

defineFunction("Kaden: Ice Beam Tick", [],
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
);

// Side 1 points the way Kaden aims, side -1 straight behind him.
defineFunction("Kaden: Aim Beam", [],
    placeInFront("self", "Player", mult(568, getSpriteVar("self", "Variant")), 0),
    ifBlock(lThan(getSpriteVar("self", "Variant"), 0), turn("self", 180)),
);

defineFunction("Kaden: Frost Storm", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/frost_storm_1.png", 1.6, 45, false),
    moveBy("self", 0, -20),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/frost_storm_{n}.png", 6, getVar("Kaden: Storm FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            mlApplyEffect("freeze", hitTarget(), 0, getSpriteVar("self", "Actor")),
            mlApplyEffect("absolute-zero-field", hitTarget(), getSpriteVar("self", "Duration"), getSpriteVar("self", "Actor")),
        ),
    ),
);

