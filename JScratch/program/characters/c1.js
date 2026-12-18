// Avery (C1). Everything about Avery lives in this file:
//   1. Setup: animation speeds (frames per second) and his auras.
//   2. Skill scripts: one "define ML skill script" per skill. "Skills: Cast" (program/skills.js) plays them.
//   3. Effect scripts: the custom blocks a Skill Effect clone runs ("fx" steps), and other helpers.
// A step is a custom block name, a hit pattern {pattern, art, frames, fps, size, value, ...},
// an effect {fx, value, variant, vars}, {run, with}, {apply, to, seconds}, {technique} or {wait}.
// Add repeat and gap to any step to run it several times. See "define ML skill script" in the editor help.

// @column Avery

// ================================================================================================
// 1. Setup
// ================================================================================================

defineFunction("Avery: Setup", [],
    // Animation speeds in frames per second. Running animations pick up a new speed right away.
    // 2 fps is the original GIF timing of Avery's front idle (500 ms per frame).
    setVar("Avery: Idle FPS", 2),
    setVar("Avery: Swing FPS", 16),
    setVar("Avery: Slash FPS", 20),
    setVar("Avery: Bolt FPS", 16),
    setVar("Avery: Burst FPS", 20),
    setVar("Avery: Orb FPS", 10),
    setVar("Avery: Field FPS", 6),
    setVar("Avery: Beam FPS", 14),
    setVar("Avery: Impact FPS", 18),
    setVar("Avery: Nova FPS", 12),
    setVar("Avery: Spear FPS", 12),
    setVar("Avery: Aqua FPS", 8),
    setVar("Avery: Lynnhera FPS", 6),
    callFunction("FX: Template Aura", "Avery Aqua", "images/world/avery/fx/aqua_1.png", 0.425, -0.3),
    callFunction("Avery: Skills"),
);

// ================================================================================================
// 2. Skill scripts
// ================================================================================================

defineFunction("Avery: Skills", [],
    // B1 Light Sword: stage 1 slashes one way, stage 2 back the other way and knocks back,
    // stage 3 is a wider, longer finishing slash. Light Compression (S3) lengthens every stage.
    mlDefineSkillScript("C1", "B1", {
        start: "Avery: Swing",
        stages: [
            {pattern:"sweep", art:"images/world/avery/fx/slash_{n}.png", frames:4, fps:"Avery: Slash FPS", size:0.5, value:"value1", offset:26, follow:true, waterTint:true},
            {pattern:"sweep", art:"images/world/avery/fx/slash_{n}.png", frames:4, fps:"Avery: Slash FPS", size:0.5, value:"value2", offset:26, follow:true, waterTint:true, flip:true, effect:"knockback"},
            {pattern:"sweep", art:"images/world/avery/fx/slash_{n}.png", frames:4, fps:"Avery: Slash FPS", size:0.65, value:"value3", offset:34, follow:true, waterTint:true},
        ],
        boost: {effect:"compressed-light-sword", size:0.15, offset:8},
    }),

    // B2 Light Discharge: stages 1 and 2 fire one bolt (stage 1 blinds); stage 3 fires a fan of three that burn.
    mlDefineSkillScript("C1", "B2", {
        start: "Avery: Swing",
        stages: [
            {fx:"Avery: Light Bolt", value:"value1"},
            {fx:"Avery: Light Bolt", value:"value2"},
            [
                {fx:"Avery: Light Bolt", value:"value3", variant:-14},
                {fx:"Avery: Light Bolt", value:"value3", variant:14},
                {fx:"Avery: Light Bolt", value:"value3", variant:0},
            ],
        ],
    }),

    // S1 Light Searching Spheres: one homing orb per hit, spread in a fan.
    mlDefineSkillScript("C1", "S1", {
        start: "Avery: Cast Glow",
        steps: [
            {fx:"Avery: Searching Sphere", value:"value1", variant:randomNum(-70, 70), repeat:mlSkillCast("hits"), gap:0.08},
        ],
    }),

    // S2 Mythical Healing: shields the party, then a flower field heals allies and hurts enemies every second.
    mlDefineSkillScript("C1", "S2", {
        steps: [
            {apply:"shield", to:"all party members", seconds:mlSkillCast("duration"), details:{stat:"health", percent:mlSkillCast("value2"), basis:"source"}},
            "Avery: Cast Glow",
            {fx:"Avery: Healing Field", value:"value4", vars:{
                Duration:mlSkillCast("duration"), Heal:mlSkillCast("value1"),
                "Self Shield":mlSkillCast("value3"), "Field Energy":mlSkillCast("value5"),
            }},
        ],
    }),

    // S3 Light Compression: toggles the longer light sword (see B1's boost).
    mlDefineSkillScript("C1", "S3", {
        steps: [{technique:"light-sword"}, "Avery: Cast Glow"],
    }),

    // T1 Transformation: toggles Aqua Form.
    mlDefineSkillScript("C1", "T1", {
        steps: ["Avery: Aqua Form"],
    }),

    // T2 Enlightened Mode.
    mlDefineSkillScript("C1", "T2", {
        steps: [{apply:"enlightened"}, "Avery: Cast Glow"],
    }),

    // T3 Goddess' Spirit Release: costs health and summons Lynnhera.
    mlDefineSkillScript("C1", "T3", {
        steps: ["Avery: Spirit Release"],
    }),

    // U1 Limitless Light Beam.
    mlDefineSkillScript("C1", "U1", {
        steps: [
            {apply:"enlightened", to:"all party members"},
            "Avery: Swing",
            {fx:"Avery: Light Beam", value:"value1", vars:{
                Duration:mlSkillCast("duration"), Interval:mlSkillCast("interval"), Impact:"Avery: Beam Impact",
            }},
        ],
    }),

    // U2 Mystical Legends, Unite! It has no authored damage value yet: edit the nova's percent here.
    mlDefineSkillScript("C1", "U2", {
        steps: [
            {apply:"enlightened", to:"all party members"},
            "Avery: Swing",
            {pattern:"area", art:"images/world/avery/fx/nova_{n}.png", frames:6, fps:"Avery: Nova FPS", size:1.6, value:"value1",
                follow:true, waterTint:true, effect:"blind", percent:250, stat:"attack"},
        ],
    }),
);

// ================================================================================================
// 3. Effect scripts and helpers
// ================================================================================================

// Avery's front idle plays at "Avery: Idle FPS". Frames restart only
// when another costume replaced them, for example after a party swap.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        ifBlock(
            and(equal(getVar("Active Character"), "C1"), not(equal(getSpriteVar("Player", "Anim"), "idle"))),
            setSpriteVar("Player", "Anim", "idle"),
            playFrames("Player", "images/world/avery/idle_down_{n}.png", 6, getVar("Avery: Idle FPS"), "loop"),
        ),
    ),
);

// The light sword swing is a skill effect: it sweeps across the way Avery faces and follows him.
// Avery himself keeps his front idle animation.
defineFunction("Avery: Swing", [],
    callFunction("FX: Cast", "Avery: Sword Animation", "", 0, {}),
);

defineFunction("Avery: Sword Animation", [],
    callFunction("FX: Appearance", "images/world/avery/fx/swing_1.png", 0.5, 55, true),
    ifBlock(and(equal(getSpriteVar("self", "Kind"), "basic"), equal(getSpriteVar("self", "Stage"), 3)), spriteSetSize("self", 0.62)),
    callFunction("FX: Start Forward", 30),
    // The middle stage sweeps back the other way.
    ifBlock(equal(getSpriteVar("self", "Stage"), 2), facing("self", "down")),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/swing_{n}.png", 4, getVar("Avery: Swing FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")), placeInFront("self", "Player", 30, 0)),
    ),
);

// A burst of light at Avery's hand for spell-like casts.
defineFunction("Avery: Cast Glow", [],
    callFunction("FX: Visual", "FX: Spark", "Player"),
);

defineFunction("Avery: Light Bolt", [],
    callFunction("FX: Appearance", "images/world/avery/fx/bolt_1.png", 0.275, 50, true),
    // Flies the way Avery aims (mouse or stick). For auto-aim, add: pointTowards("self", nearestTarget("enemies", "Player", 170)).
    callFunction("FX: Start Forward", 16),
    turn("self", getSpriteVar("self", "Variant")),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/bolt_{n}.png", 3, getVar("Avery: Bolt FPS"), "loop"),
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
    playFrames("self", "images/world/avery/fx/burst_{n}.png", 4, getVar("Avery: Burst FPS"), "once and wait"),
);

defineFunction("Avery: Searching Sphere", [],
    callFunction("FX: Appearance", "images/world/avery/fx/orb_1.png", 0.175, 50, true),
    callFunction("FX: Start Forward", 12),
    turn("self", getSpriteVar("self", "Variant")),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/orb_{n}.png", 4, getVar("Avery: Orb FPS"), "loop"),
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
    playFrames("self", "images/world/avery/fx/burst_{n}.png", 4, getVar("Avery: Burst FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(gThan(getSpriteVar("self", "Life"), 50),
            callFunction("FX: Hit Enemies", "blind", 0),
        ),
    ),
);

defineFunction("Avery: Healing Field", [],
    callFunction("FX: Appearance", "images/world/avery/fx/field_bloom_1.png", 1.4, -10, true),
    // Centered on Avery's feet (his sprite is 96 units tall).
    moveBy("self", 0, -40),
    phaseInSprite("self", 0.5),
    spriteShow("self"),
    // Buds open, then the flowers sway while motes of light drift up.
    playFrames("self", "images/world/avery/fx/field_bloom_{n}.png", 3, getVar("Avery: Field FPS"), "once and wait"),
    playFrames("self", "images/world/avery/fx/field_sway_{n}.png", 6, getVar("Avery: Field FPS"), "loop"),
    repeat(getSpriteVar("self", "Duration"),
        clearHits("self"),
        setSpriteVar("self", "Hit Any", false),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            mlApplyEffect("mythical-healing-field", hitTarget(), 1.2, getSpriteVar("self", "Actor")),
            setSpriteVar("self", "Hit Any", true),
        ),
        ifBlock(equal(getSpriteVar("self", "Hit Any"), true),
            mlChangeResource("energy", "all party members", getSpriteVar("self", "Field Energy")),
        ),
        callFunction("Avery: Heal Party", getSpriteVar("self", "Actor"), getSpriteVar("self", "Heal"), getSpriteVar("self", "Self Shield")),
        wait(1),
    ),
    // The flowers fade away gently.
    phaseOutSprite("self", 0.8),
    wait(0.8),
);

defineFunction("Avery: Heal Party", ["healer", "heal percent", "shield percent"],
    mlChangeResource("health", "all party members", mult(teamStats("health", functionValue("healer")), div(functionValue("heal percent"), 100))),
    mlApplyEffect("shield", functionValue("healer"), 1, functionValue("healer"), {stat:"health", percent:functionValue("shield percent")}),
);

defineFunction("Avery: Light Beam", [],
    callFunction("FX: Appearance", "images/world/avery/fx/beam_long_1.png", 7, 50, true),
    // The beam's center sits half its length (560) plus a little in front of Avery.
    callFunction("FX: Start Forward", 568),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/beam_long_{n}.png", 3, getVar("Avery: Beam FPS"), "loop"),
    callFunction("FX: Timed Hits", "Avery: Aim Beam", "Avery: Beam Tick"),
);

defineFunction("Avery: Aim Beam", [],
    placeInFront("self", "Player", 568, 0),
);

defineFunction("Avery: Beam Tick", [],
    callFunction("FX: Hit Enemies", "blind", 0),
);

// A small splash of light where the beam meets an enemy.
defineFunction("Avery: Beam Impact", [],
    callFunction("FX: Appearance", "images/world/avery/fx/impact_1.png", 0.3, 60, false),
    moveBy("self", randomNum(-8, 8), randomNum(-4, 16)),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/impact_{n}.png", 4, getVar("Avery: Impact FPS"), "once and wait"),
);

// Aqua Form on and off. Its shield upkeep runs in "Avery: Aura" below.
defineFunction("Avery: Aqua Form", [],
    ifBlock(gThan(mlEffectStacks("aqua-form", "C1"), 0),
        mlRemoveEffect("aqua-form", "C1"),
        callFunction("Avery: Aqua Guard Party", false),
        "else",
        mlApplyEffect("aqua-form", "C1", "i", "C1"),
        setVar("Avery: Aqua Next Shield", add(timer(), 1)),
    ),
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
    // Shield upkeep continues while Avery is off-field.
    ifBlock(
        and(gThan(mlEffectStacks("aqua-form", "C1"), 0), not(lThan(timer(), getVar("Avery: Aqua Next Shield")))),
        setVar("Avery: Aqua Next Shield", add(timer(), 1)),
        mlSpendShield("shield", "C1", mult(teamStats("health", "C1"), 0.01)),
        callFunction("Avery: Aqua Guard Party", gThan(mlShieldCapacity("shield", "C1"), 0)),
    ),
    ifBlock(and(equal(getVar("Active Character"), "C1"), gThan(mlEffectStacks("aqua-form", "C1"), 0)),
        moveTo("Avery Aqua", spriteX("Player"), sub(spriteY("Player"), 22)),
        ifBlock(not(animationPlaying("Avery Aqua")),
            spriteShow("Avery Aqua"),
            playFrames("Avery Aqua", "images/world/avery/fx/aqua_{n}.png", 4, getVar("Avery: Aqua FPS"), "loop"),
        ),
        "else",
        spriteHide("Avery Aqua"),
    ),
);

defineFunction("Avery: Aqua Guard Party", ["protected"],
    ifBlock(equal(functionValue("protected"), true),
        mlApplyEffect("aqua-guard", "all party members", 1.1, "C1"),
        "else",
        mlRemoveEffect("aqua-guard", "all party members"),
    ),
);

// Spends health, then Lynnhera floats behind Avery: she throws light spears and heals the party.
defineFunction("Avery: Spirit Release", [],
    mlChangeResource("health", mlSkillCast("actor"), mult(-1, mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100)))),
    changeVarBy("Avery: Lynnhera Cast", 1),
    callFunction("FX: Cast", "Avery: Lynnhera", "value4", getVar("Avery: Lynnhera Cast"), {
        Kind:"technical", Heal:mlSkillCast("value2"), Duration:20,
    }),
);

defineFunction("Avery: Lynnhera", [],
    callFunction("FX: Appearance", "images/world/avery/fx/goddess_1.png", 0.275, 40, false),
    moveBy("self", -24, 24),
    phaseInSprite("self", 0.4),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/goddess_{n}.png", 4, getVar("Avery: Lynnhera FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Spear Ready", 0.6),
    setSpriteVar("self", "Heal Ready", 3),
    repeatUntil(or(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")), not(equal(getSpriteVar("self", "Variant"), getVar("Avery: Lynnhera Cast")))),
        // Float behind Avery's shoulder while on-field. Her summon keeps casting after a swap.
        ifBlock(equal(getVar("Active Character"), getSpriteVar("self", "Actor")),
            moveBy("self", mult(sub(sub(spriteX("Player"), 24), spriteX("self")), 0.08), mult(sub(add(spriteY("Player"), 24), spriteY("self")), 0.08)),
        ),
        changeSpriteVarBy("self", "Life", deltaTime()),
        changeSpriteVarBy("self", "Spear Ready", mult(-1, deltaTime())),
        changeSpriteVarBy("self", "Heal Ready", mult(-1, deltaTime())),
        // Throw a light spear at the nearest enemy within 180.
        ifBlock(lThan(getSpriteVar("self", "Spear Ready"), 0),
            setSpriteVar("self", "Aim", nearestTarget("enemies", "self", 180)),
            ifBlock(not(equal(getSpriteVar("self", "Aim"), "")),
                callFunction("Avery: Throw Spear"),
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
);

defineFunction("Avery: Throw Spear", [],
    makeCloneWith("Skill Effect", spriteX("self"), spriteY("self"), {
        Script:"Avery: Light Spear", Aim:getSpriteVar("self", "Aim"), Actor:getSpriteVar("self", "Actor"),
        Percent:getSpriteVar("self", "Percent"), Stat:getSpriteVar("self", "Stat"),
        Element:getSpriteVar("self", "Element"), Secondary:getSpriteVar("self", "Secondary"),
        "Base Element":getSpriteVar("self", "Base Element"), Level:getSpriteVar("self", "Level"), Kind:"technical",
    }),
);

defineFunction("Avery: Light Spear", [],
    callFunction("FX: Appearance", "images/world/avery/fx/spear_1.png", 0.575, 50, false),
    pointTowards("self", getSpriteVar("self", "Aim")),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/spear_{n}.png", 3, getVar("Avery: Spear FPS"), "once"),
    setSpriteVar("self", "Travel", 0),
    repeatUntil(gThan(getSpriteVar("self", "Travel"), 220),
        moveSteps("self", mult(deltaTime(), 320)),
        changeSpriteVarBy("self", "Travel", mult(deltaTime(), 320)),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            setSpriteVar("self", "Travel", 999),
        ),
    ),
);
