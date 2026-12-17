// Character skill blocks. Each character has a column in the Blocks editor.
// Each Skills: C# block handles a cast. Use mlCastPattern for common hitboxes or FX: Cast for
// your own animation and hitbox script. Shared casting and effects are in the final column.

// Avery (C1): his front idle animation, a light-sword swing and every skill as visible blocks .

// ====================================================================================================
// Setup: animation speeds and effect templates
// ====================================================================================================

// @column Avery
defineFunction("Avery: Setup", [],
    callFunction("Avery: Animation Speeds"),
    callFunction("FX: Template Aura", "Avery Aqua", "images/world/avery/fx/aqua_1.png", 0.425, -0.3),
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
    setVar("Avery Aqua FPS", 8),
    setVar("Lynnhera FPS", 6),
);

// ====================================================================================================
// Shared moves: idle, sword swing and cast glow
// ====================================================================================================

// Avery's front idle plays at "Avery Idle FPS". Frames restart only
// when another costume replaced them, for example after a party swap.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        ifBlock(
            and(equal(getVar("Active Character"), "C1"), not(equal(getSpriteVar("Player", "Anim"), "idle"))),
            setSpriteVar("Player", "Anim", "idle"),
            playFrames("Player", "images/world/avery/idle_down_{n}.png", 6, getVar("Avery Idle FPS"), "loop"),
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
    playFrames("self", "images/world/avery/fx/swing_{n}.png", 4, getVar("FX Swing FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")), placeInFront("self", "Player", 30, 0)),
    ),
);

// A burst of light at Avery's hand for spell-like casts.
defineFunction("Avery: Cast Glow", [],
    callFunction("FX: Visual", "FX: Spark", "Player"),
);

// ====================================================================================================
// B1 Light Sword
// ====================================================================================================

// Stage 1 slashes one way, stage 2 the other way and knocks back, stage 3 is a wider, longer finishing slash.
// Light Compression (S3) lengthens every stage.
defineFunction("Skills: C1 B1", [],
    setFunctionValue("bonus", 0),
    ifBlock(equal(mlSkillCast("stage"), 3), setFunctionValue("bonus", add(functionValue("bonus"), 1))),
    ifBlock(gThan(mlEffectStacks("compressed-light-sword", mlSkillCast("actor")), 0), setFunctionValue("bonus", add(functionValue("bonus"), 1))),
    callFunction("Avery: Swing"),
    setFunctionValue("effect", ""),
    ifBlock(equal(mlSkillCast("stage"), 2), setFunctionValue("effect", "knockback")),
    mlCastPattern("sweep", "images/world/avery/fx/slash_{n}.png", 4, "FX Slash FPS",
        add(0.5, mult(0.15, functionValue("bonus"))), join("value", mlSkillCast("stage")), {
            offset:add(26, mult(8, functionValue("bonus"))), follow:true, waterTint:true,
            flip:equal(mlSkillCast("stage"), 2), effect:functionValue("effect"),
        }),
);

// ====================================================================================================
// B2 Light Discharge
// ====================================================================================================

// Stages 1 and 2 fire one bolt (stage 1 blinds); stage 3 fires a fan of three that burn.
defineFunction("Skills: C1 B2", [],
    callFunction("Avery: Swing"),
    ifBlock(equal(mlSkillCast("stage"), 3),
        callFunction("FX: Cast", "Avery: Light Bolt", "value3", -14, {}),
        callFunction("FX: Cast", "Avery: Light Bolt", "value3", 14, {}),
    ),
    callFunction("FX: Cast", "Avery: Light Bolt", join("value", mlSkillCast("stage")), 0, {}),
);

defineFunction("Avery: Light Bolt", [],
    callFunction("FX: Appearance", "images/world/avery/fx/bolt_1.png", 0.275, 50, true),
    // Flies the way Avery aims (mouse or stick). For auto-aim, add: pointTowards("self", nearestTarget("enemies", "Player", 170)).
    callFunction("FX: Start Forward", 16),
    turn("self", getSpriteVar("self", "Variant")),
    spriteShow("self"),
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
);

// ====================================================================================================
// S1 Light Searching Spheres
// ====================================================================================================

defineFunction("Skills: C1 S1", [],
    callFunction("Avery: Cast Glow"),
    repeat(mlSkillCast("hits"),
        callFunction("FX: Cast", "Avery: Searching Sphere", "value1", randomNum(-70, 70), {}),
        wait(0.08),
    ),
);

defineFunction("Avery: Searching Sphere", [],
    callFunction("FX: Appearance", "images/world/avery/fx/orb_1.png", 0.175, 50, true),
    callFunction("FX: Start Forward", 12),
    turn("self", getSpriteVar("self", "Variant")),
    spriteShow("self"),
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
            callFunction("FX: Hit Enemies", "blind", 0),
        ),
    ),
);

// ====================================================================================================
// S2 Mythical Healing
// ====================================================================================================

// Allies are healed every second; enemies standing in the field take light damage and feed the party energy.
defineFunction("Skills: C1 S2", [],
    mlApplyEffect("shield", "all party members", mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    callFunction("Avery: Cast Glow"),
    callFunction("FX: Cast", "Avery: Healing Field", "value4", 0, {
        Duration:mlSkillCast("duration"), Heal:mlSkillCast("value1"),
        "Self Shield":mlSkillCast("value3"), "Field Energy":mlSkillCast("value5"),
    }),
);

defineFunction("Avery: Healing Field", [],
    callFunction("FX: Appearance", "images/world/avery/fx/field_bloom_1.png", 1.4, -10, true),
    // Centered on Avery's feet (his sprite is 96 units tall).
    moveBy("self", 0, -40),
    phaseInSprite("self", 0.5),
    spriteShow("self"),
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

// ====================================================================================================
// S3 Light Compression
// ====================================================================================================

defineFunction("Skills: C1 S3", [],
    mlSkillTechnique("light-sword"),
    callFunction("Avery: Cast Glow"),
);

// ====================================================================================================
// U1 Limitless Light Beam
// ====================================================================================================

defineFunction("Skills: C1 U1", [],
    mlApplyEffect("enlightened", "all party members", 0, mlSkillCast("actor")),
    callFunction("Avery: Swing"),
    callFunction("FX: Cast", "Avery: Light Beam", "value1", 0, {
        Duration:mlSkillCast("duration"), Interval:mlSkillCast("interval"), Impact:"Avery: Beam Impact",
    }),
);

defineFunction("Avery: Light Beam", [],
    callFunction("FX: Appearance", "images/world/avery/fx/beam_long_1.png", 7, 50, true),
    // The beam's center sits half its length (560) plus a little in front of Avery.
    callFunction("FX: Start Forward", 568),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/beam_long_{n}.png", 3, getVar("FX Beam FPS"), "loop"),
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
    playFrames("self", "images/world/avery/fx/impact_{n}.png", 4, getVar("FX Impact FPS"), "once and wait"),
);

// ====================================================================================================
// U2 Mystical Legends, Unite!
// ====================================================================================================

defineFunction("Skills: C1 U2", [],
    mlApplyEffect("enlightened", "all party members", 0, mlSkillCast("actor")),
    callFunction("Avery: Swing"),
    // U2 has no authored damage value yet. Edit the nova's percentage here.
    mlCastPattern("area", "images/world/avery/fx/nova_{n}.png", 6, "FX Nova FPS", 1.6, "value1",
        {follow:true, waterTint:true, effect:"blind", percent:250, stat:"attack"}),
);

// ====================================================================================================
// T1 Transformation
// ====================================================================================================

defineFunction("Skills: C1 T1", [],
    ifBlock(gThan(mlEffectStacks("aqua-form", "C1"), 0),
        mlRemoveEffect("aqua-form", "C1"),
        callFunction("Avery: Aqua Guard Party", false),
        "else",
        mlApplyEffect("aqua-form", "C1", "i", "C1"),
        setVar("Aqua Next Shield Tick", add(timer(), 1)),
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
        and(gThan(mlEffectStacks("aqua-form", "C1"), 0), not(lThan(timer(), getVar("Aqua Next Shield Tick")))),
        setVar("Aqua Next Shield Tick", add(timer(), 1)),
        mlSpendShield("shield", "C1", mult(teamStats("health", "C1"), 0.01)),
        callFunction("Avery: Aqua Guard Party", gThan(mlShieldCapacity("shield", "C1"), 0)),
    ),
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

defineFunction("Avery: Aqua Guard Party", ["protected"],
    ifBlock(equal(functionValue("protected"), true),
        mlApplyEffect("aqua-guard", "all party members", 1.1, "C1"),
        "else",
        mlRemoveEffect("aqua-guard", "all party members"),
    ),
);

// ====================================================================================================
// T2 Enlightened Mode
// ====================================================================================================

defineFunction("Skills: C1 T2", [],
    mlApplyEffect("enlightened", mlSkillCast("actor"), 0, mlSkillCast("actor")),
    callFunction("Avery: Cast Glow"),
);

// ====================================================================================================
// T3 Goddess' Spirit Release
// ====================================================================================================

defineFunction("Skills: C1 T3", [],
    mlChangeResource("health", mlSkillCast("actor"), mult(-1, mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100)))),
    changeVarBy("Lynnhera Cast", 1),
    callFunction("FX: Cast", "Avery: Lynnhera", "value4", getVar("Lynnhera Cast"), {
        Kind:"technical", Heal:mlSkillCast("value2"), Duration:20,
    }),
);

defineFunction("Avery: Lynnhera", [],
    callFunction("FX: Appearance", "images/world/avery/fx/goddess_1.png", 0.275, 40, false),
    moveBy("self", -24, 24),
    phaseInSprite("self", 0.4),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/goddess_{n}.png", 4, getVar("Lynnhera FPS"), "loop"),
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Spear Ready", 0.6),
    setSpriteVar("self", "Heal Ready", 3),
    repeatUntil(or(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")), not(equal(getSpriteVar("self", "Variant"), getVar("Lynnhera Cast")))),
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
);

// Kaden (C2): ice skills as visible blocks (see the shared effects column).
// Starter kit: B1 Ice Manipulation, S1 Ice Pillars, S2 Arsenal of Ice, T1 Ice Travel, U1 Limitless Ice Beam,
// plus the alternates S3 Cubic Trinity and U2 Absolute Zero. Damage uses each skill's value at its saved level.

// ====================================================================================================
// Setup: animation speeds and effect templates
// ====================================================================================================

// @column Kaden
defineFunction("Kaden: Setup", [],
    callFunction("Kaden: Animation Speeds"),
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

// A small shatter of ice where a hit lands (used as the "Impact" of Kaden's effects).
defineFunction("Kaden: Ice Burst", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_burst_1.png", 0.4, 55, false),
    moveBy("self", randomNum(-6, 6), randomNum(0, 14)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden Burst FPS"), "once and wait"),
);

// ====================================================================================================
// B1 Ice Manipulation: spikes erupt in front (stage 2 freezes); stage 3 is a ring of spikes all around Kaden
// ====================================================================================================

defineFunction("Skills: C2 B1", [],
    ifBlock(equal(mlSkillCast("stage"), 3),
        mlCastPattern("area", "images/world/kaden/fx/ice_ring_{n}.png", 4, "Kaden Ring FPS", 1.2, "value3",
            {offset:-30, layer:45, impact:"Kaden: Ice Burst"}),
        "else",
        setFunctionValue("effect", ""),
        ifBlock(equal(mlSkillCast("stage"), 2), setFunctionValue("effect", "freeze")),
        mlCastPattern("sweep", "images/world/kaden/fx/ice_spike_{n}.png", 4, "Kaden Spike FPS", 0.6,
            join("value", mlSkillCast("stage")), {offset:34, layer:45, upright:true, effect:functionValue("effect"), impact:"Kaden: Ice Burst"}),
    ),
);

// ====================================================================================================
// S1 Ice Pillars: four pillars burst from the ground around Kaden, then hurt enemies touching them every second
// ====================================================================================================

defineFunction("Skills: C2 S1", [],
    setFunctionValue("angle", 45),
    repeat(mlSkillCast("hits"),
        callFunction("FX: Cast", "Kaden: Ice Pillar", "value1", functionValue("angle"), {
            Impact:"Kaden: Ice Burst", "Linger Percent":mlSkillCast("value2"),
            "Linger Stat":mlSkillCast("stat.value2"), Duration:mlSkillCast("duration"),
        }),
        setFunctionValue("angle", add(functionValue("angle"), div(360, mlSkillCast("hits")))),
        wait(0.06),
    ),
);

defineFunction("Kaden: Ice Pillar", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_pillar_1.png", 0.25, 45, false),
    // On an oval around Kaden's feet (wider than tall, like the ground seen from above).
    moveBy("self", mult(cos(getSpriteVar("self", "Variant")), 62), sub(mult(-1, mult(sin(getSpriteVar("self", "Variant")), 40)), 20)),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_pillar_{n}.png", 3, getVar("Kaden Pillar FPS"), "once and wait"),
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
    playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden Burst FPS"), "once and wait"),
);

// ====================================================================================================
// S2 Arsenal of Ice: throws an ice dagger the way Kaden aims every interval for the skill's duration
// ====================================================================================================

defineFunction("Skills: C2 S2", [],
    setFunctionValue("energy", mlSkillCast("hitEnergy")),
    repeat(div(mlSkillCast("duration"), mlSkillCast("interval")),
        mlCastPattern("projectile", "images/world/kaden/fx/ice_dagger_{n}.png", 2, "Kaden Dagger FPS", 0.3, "value1",
            {offset:18, angle:randomNum(-4, 4), speed:420, range:220, impact:"Kaden: Ice Burst", energy:functionValue("energy")}),
        setFunctionValue("energy", 0),
        wait(mlSkillCast("interval")),
    ),
);

// ====================================================================================================
// S3 Cubic Trinity (alternate): three ice cubes circle Kaden and implode on the first enemy they touch
// ====================================================================================================

defineFunction("Skills: C2 S3", [],
    setFunctionValue("angle", 90),
    repeat(3,
        callFunction("FX: Cast", "Kaden: Ice Cube", "value1", functionValue("angle"), {Empowered:true, Duration:mlSkillCast("duration")}),
        setFunctionValue("angle", add(functionValue("angle"), 120)),
    ),
);

defineFunction("Kaden: Ice Cube", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/ice_cube_1.png", 0.15, 50, false),
    spriteShow("self"),
    playFrames("self", "images/world/kaden/fx/ice_cube_{n}.png", 4, getVar("Kaden Cube FPS"), "loop"),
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
        playFrames("self", "images/world/kaden/fx/ice_burst_{n}.png", 4, getVar("Kaden Burst FPS"), "once"),
        repeatUntil(not(animationPlaying("self")),
            forEachHit("self", "enemies", true,
                callFunction("FX: Hit", hitTarget()),
                mlApplyEffect("ice-prince", getSpriteVar("self", "Actor"), 0, getSpriteVar("self", "Actor")),
            ),
        ),
    ),
);

// ====================================================================================================
// T1 Ice Travel: places an ice portal (twice for a pair); dash on one portal to come out of the other
// ====================================================================================================

defineFunction("Skills: C2 T1", [],
    mlSkillTechnique("portal"),
    callFunction("FX: Visual", "Kaden: Ice Burst", "Player"),
);

// ====================================================================================================
// U1 Limitless Ice Beam: two beams, forward and back; frozen enemies take double damage
// ====================================================================================================

defineFunction("Skills: C2 U1", [],
    callFunction("Kaden: Launch Beam", 1),
    callFunction("Kaden: Launch Beam", -1),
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
    playFrames("self", "images/world/kaden/fx/ice_beam_{n}.png", 3, getVar("Kaden Beam FPS"), "loop"),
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

// ====================================================================================================
// U2 Absolute Zero (alternate): a frost storm closes in around Kaden, freezing everything inside
// ====================================================================================================

defineFunction("Skills: C2 U2", [],
    mlApplyEffect("absolute-zero", "all party members", mlSkillCast("duration"), mlSkillCast("actor")),
    callFunction("FX: Cast", "Kaden: Frost Storm", "value1", 0, {Impact:"Kaden: Ice Burst", Duration:mlSkillCast("duration")}),
);

defineFunction("Kaden: Frost Storm", [],
    callFunction("FX: Appearance", "images/world/kaden/fx/frost_storm_1.png", 1.6, 45, false),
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
);

// Kiara (C10): lightning and claw skills as visible blocks (see the shared effects column).
// Starter kit: B1 Feline Fury, S1 Lightning God Mode, S2 Lynx Prowl, T1 Lightning Discharge, U1 Electrostasis Pulse.
// Damage uses each skill's value at its saved level.

// ====================================================================================================
// Setup: animation speeds and effect templates
// ====================================================================================================

// @column Kiara
defineFunction("Kiara: Setup", [],
    callFunction("Kiara: Animation Speeds"),
    callFunction("FX: Template Aura", "Kiara Volt Aura", "images/world/kiara/fx/volt_aura_1.png", 0.55, 0.3),
);

defineFunction(
    "Kiara: Animation Speeds",
    [],
    setVar("Kiara Claw FPS", 22),
    setVar("Kiara Shock FPS", 16),
    setVar("Kiara Aura FPS", 10),
    setVar("Kiara Pulse FPS", 12),
);

// ====================================================================================================
// B1 Feline Fury: quick claw swipes close in front (stage 3 is wider). With the power meter (S1) running,
// some swipes also release a lightning shockwave around her.
// ====================================================================================================

defineFunction("Skills: C10 B1", [],
    // Golden Flash (S2) lets her step forward with each swipe.
    ifBlock(and(equal(mlSkillCast("actor"), getVar("Active Character")), gThan(mlEffectStacks("golden-flash", mlSkillCast("actor")), 0)),
        callFunction("Player: Move Step", mlSkillCast("actor"), mult(cos(facingAngle("Player")), 12), mult(-12, sin(facingAngle("Player")))),
    ),
    mlCastPattern("sweep", "images/world/kiara/fx/claw_{n}.png", 4, "Kiara Claw FPS",
        add(0.45, mult(0.15, equal(mlSkillCast("stage"), 3))), join("value", mlSkillCast("stage")),
        {offset:22, follow:true, flip:equal(mlSkillCast("stage"), 2)}),
    // Each swipe uses up power; crossing a 15-point step releases a shockwave.
    mlSkillTechnique("drain-power"),
    ifBlock(equal(mlSkillCast("shockwave"), true),
        callFunction("FX: Cast", "Kiara: Shock Ring", join("value", mlSkillCast("stage")), 0, {
            Percent:mult(mlSkillCast(join("value", mlSkillCast("stage"))), div(mlSkillCast("powerShockwave"), 100)),
            Element:"wind", Kind:"indirect", Energy:0,
        }),
    ),
);

// A ring of lightning around Kiara. Rings with a damage % hit; every ring electrocutes what it touches.
defineFunction("Kiara: Shock Ring", [],
    callFunction("FX: Appearance", "images/world/kiara/fx/shock_ring_1.png", 0.8, 50, false),
    spriteShow("self"),
    playFrames("self", "images/world/kiara/fx/shock_ring_{n}.png", 4, getVar("Kiara Shock FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")), moveToSprite("self", "Player")),
        forEachHit("self", "enemies", true,
            ifBlock(gThan(getSpriteVar("self", "Percent"), 0), callFunction("FX: Hit", hitTarget())),
            mlApplyEffect("electrocute", hitTarget(), 0, getSpriteVar("self", "Actor")),
        ),
    ),
);

// ====================================================================================================
// S1 Lightning God Mode: a 100-point power meter powers up her swipes; a lightning burst stuns enemies close by
// ====================================================================================================

defineFunction("Skills: C10 S1", [],
    mlSkillTechnique("power"),
    mlApplyEffect("lightning-god-mode", mlSkillCast("actor"), "i", mlSkillCast("actor"), {bonus:mlSkillCast("value1")}),
    callFunction("Kiara: Lightning Burst"),
);

defineFunction("Kiara: Lightning Burst", [],
    callFunction("FX: Cast", "Kiara: Shock Ring", "value1", 0, {Percent:0}),
);

// While the power meter lasts, lightning crackles around her.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        callFunction("Kiara: Aura"),
    ),
);

defineFunction("Kiara: Aura", [],
    ifBlock(and(equal(getVar("Active Character"), "C10"), gThan(mlEffectStacks("lightning-god-mode", "C10"), 0)),
        moveTo("Kiara Volt Aura", spriteX("Player"), sub(spriteY("Player"), 10)),
        ifBlock(not(animationPlaying("Kiara Volt Aura")),
            spriteShow("Kiara Volt Aura"),
            playFrames("Kiara Volt Aura", "images/world/kiara/fx/volt_aura_{n}.png", 4, getVar("Kiara Aura FPS"), "loop"),
        ),
        "else",
        spriteHide("Kiara Volt Aura"),
    ),
);

// ====================================================================================================
// S2 Lynx Prowl: costs 8% health for Golden Flash (faster, stronger) and a quick pounce the way she aims
// ====================================================================================================

defineFunction("Skills: C10 S2", [],
    mlChangeResource("health", mlSkillCast("actor"), mult(-0.08, teamStats("health", mlSkillCast("actor")))),
    mlApplyEffect("golden-flash", mlSkillCast("actor"), mlSkillCast("duration"), mlSkillCast("actor"), {bonus:mlSkillCast("value1")}),
    // Pounce: 70 units over a few frames, leaving afterimages (the same ones as a dash).
    setFunctionValue("left", 70),
    setFunctionValue("angle", facingAngle("Player")),
    repeatUntil(or(not(gThan(functionValue("left"), 0)),
        or(not(equal(mlSkillCast("actor"), getVar("Active Character"))), not(gThan(activeTeamStats("health", mlSkillCast("actor")), 0))),
    ),
        setFunctionValue("step", mult(deltaTime(), 420)),
        ifBlock(gThan(functionValue("step"), functionValue("left")), setFunctionValue("step", functionValue("left"))),
        callFunction("Player: Move Step", mlSkillCast("actor"), mult(cos(functionValue("angle")), functionValue("step")), mult(-1, mult(sin(functionValue("angle")), functionValue("step")))),
        setFunctionValue("left", sub(functionValue("left"), functionValue("step"))),
        makeClone("Player"),
    ),
);

// ====================================================================================================
// T1 Lightning Discharge: toggles lightning conversion for wind attacks
// ====================================================================================================

defineFunction("Skills: C10 T1", [],
    mlSkillTechnique("lightning"),
    callFunction("Kiara: Lightning Burst"),
);

// ====================================================================================================
// U1 Electrostasis Pulse: lightning gathers in her palm, then implodes the space around her
// ====================================================================================================

defineFunction("Skills: C10 U1", [],
    mlCastPattern("area", "images/world/kiara/fx/volt_pulse_{n}.png", 6, "Kiara Pulse FPS", 1.6, "value1",
        {follow:true, effect:"electrocute"}),
    // With power left, it drains the meter and refunds 30 energy.
    ifBlock(gThan(mlSkillCast("power"), 0),
        mlSkillTechnique("drain-power"),
        mlChangeResource("energy", mlSkillCast("actor"), 30),
    ),
);

// @column Shared casting and effects
// Casting: every skill button and key goes through "Skills: Cast", which checks costs and runs the character's
// "Skills: C# <skill id>" block in the character’s column.

// ====================================================================================================
// Casting
// ====================================================================================================

// Each cast retains its caster, selected skill level, stage and target across swaps.
// Basic skills use the stage counted in world.js ("Basic Stage"); other slots let the engine decide.
// Stamina cost (optional): a skill whose JSON combat record has "stamina": 30 needs and spends 30 stamina,
// or set "Stamina Cost <slot>" (for example "Stamina Cost special1") to add a cost without editing JSON.
defineFunction("Skills: Cast", ["character", "slot"],
    ifBlock(not(equal(getVar("Scene"), "World")), returnFunction("")),
    setFunctionValue("stamina", add(mlSkillData(functionValue("character"), functionValue("slot"), "stamina"), getVar(join("Stamina Cost ", functionValue("slot"))))),
    ifBlock(lThan(activeTeamStats("stamina", functionValue("character")), functionValue("stamina")), returnFunction("")),
    mlUseSkill(functionValue("character"), functionValue("slot"), mult(equal(functionValue("slot"), "basic"), getVar("Basic Stage"))),
    ifBlock(equal(mlSkillCast("actor"), ""), returnFunction("")),
    ifBlock(gThan(functionValue("stamina"), 0),
        mlChangeResource("stamina", functionValue("character"), mult(-1, functionValue("stamina")), "cost"),
        setVar("Last Stamina Use", timer()),
    ),
    ifBlock(equal(mlSkillCast("scripted"), true),
        callFunction(join(join("Skills: ", mlSkillCast("actor")), join(" ", mlSkillCast("id")))),
        returnFunction(""),
    ),
    // An equipped skill with a damage entry can use the standard short-range swing.
    ifBlock(gThan(mlSkillCast("damageValue"), 0),
        mlCastPattern("sweep", "images/world/avery/fx/swing_{n}.png", 4, 18, 0.55, "value1"),
    ),
);

// One hidden sprite supplies temporary skill effects. Each clone has its own costume, hit list,
// caster, and variables. The Script field selects another custom block in this file.
// To add a move, call FX: Cast, then define its Script block. Put animation settings in FX: Appearance
// and run FX: Hit only from a for-each-hit block inside the move's collision window.

defineFunction("FX: Setup", [],
    createSprite("Skill Effect"),
    spriteHide("Skill Effect"),
    setVar("FX Spark FPS", 20),
);

whenClone("Skill Effect",
    callFunction(getSpriteVar("self", "Script")),
    deleteClone(),
);

// Persistent auras are attached to the player's depth, just above or below their body.
defineFunction("FX: Template Aura", ["name", "costume", "size", "depth"],
    createSprite(functionValue("name")),
    spriteCostume(functionValue("name"), functionValue("costume"), functionValue("size")),
    setSpriteVar(functionValue("name"), "Depth Owner", "Player"),
    setSpriteVar(functionValue("name"), "Depth Offset", functionValue("depth")),
    spriteHide(functionValue("name")),
);

// The current position and aim are used while the caster is on-field. A delayed spawn from a
// swapped-out character uses where that cast began. "variant" is a number the effect may use
// for an angle, beam side or stage size. "overrides" can set extra sprite variables.
defineFunction("FX: Cast", ["script", "damage value", "variant", "overrides"],
    setFunctionValue("x", mlSkillCast("originX")),
    setFunctionValue("y", mlSkillCast("originY")),
    setFunctionValue("aim", mlSkillCast("originFacing")),
    ifBlock(equal(mlSkillCast("actor"), getVar("Active Character")),
        setFunctionValue("x", spriteX("Player")),
        setFunctionValue("y", spriteY("Player")),
        setFunctionValue("aim", facingAngle("Player")),
    ),
    makeCloneWith("Skill Effect", functionValue("x"), functionValue("y"), {
        Script:functionValue("script"), Variant:functionValue("variant"), Facing:functionValue("aim"),
        Actor:mlSkillCast("actor"), Percent:mlSkillCast(functionValue("damage value")),
        Stat:mlSkillCast(join("stat.", functionValue("damage value"))), Element:mlSkillCast("element"),
        Secondary:mlSkillCast("secondary"), "Base Element":mlSkillCast("baseElement"), Level:mlSkillCast("level"),
        Kind:mlSkillCast("specialType"), Stage:mlSkillCast("stage"), Energy:mlSkillCast("hitEnergy"),
    }, functionValue("overrides")),
);

// The first frame sets the scale and silhouette before the animation begins.
defineFunction("FX: Appearance", ["costume", "size", "layer", "water tint"],
    spriteCostume("self", functionValue("costume"), functionValue("size")),
    spriteLayer("self", functionValue("layer")),
    ifBlock(and(functionValue("water tint"), equal(getSpriteVar("self", "Element"), "water")), spriteEffect("self", "color", 42)),
);

// Offsets a brand-new clone from its captured origin and points it along the cast's aim.
defineFunction("FX: Start Forward", ["distance"],
    placeInFront("self", "self", functionValue("distance"), 0),
);

// Play a visual-only effect at a sprite, such as a cast glow or an impact.
defineFunction("FX: Visual", ["script", "at"],
    makeCloneWith("Skill Effect", spriteX(functionValue("at")), spriteY(functionValue("at")), {Script:functionValue("script")}),
);

// Damage and energy still go through the shared ML combat blocks.
defineFunction("FX: Hit", ["target"],
    mlDealScaledDamage(functionValue("target"), getSpriteVar("self", "Actor"), getSpriteVar("self", "Percent"), getSpriteVar("self", "Stat"), getSpriteVar("self", "Element"), getSpriteVar("self", "Kind"), {
        secondaryElements:getSpriteVar("self", "Secondary"), baseElement:getSpriteVar("self", "Base Element"),
        skillLevel:getSpriteVar("self", "Level"), empowered:equal(getSpriteVar("self", "Empowered"), true),
    }),
    ifBlock(and(mlHitLanded(), gThan(getSpriteVar("self", "Energy"), 0)),
        mlChangeResource("energy", getSpriteVar("self", "Actor"), getSpriteVar("self", "Energy")),
        setSpriteVar("self", "Energy", 0),
    ),
    ifBlock(equal(getSpriteVar("self", "Impact"), ""),
        callFunction("FX: Visual", "FX: Spark", functionValue("target")),
        "else",
        callFunction("FX: Visual", getSpriteVar("self", "Impact"), functionValue("target")),
    ),
);

// Common hitbox pass. Leave effect empty for damage alone. The clone retains its hit list.
defineFunction("FX: Hit Enemies", ["effect", "seconds"],
    forEachHit("self", "enemies", true,
        callFunction("FX: Hit With Effect", hitTarget(), functionValue("effect"), functionValue("seconds")),
    ),
);

defineFunction("FX: Hit With Effect", ["target", "effect", "seconds"],
    callFunction("FX: Hit", functionValue("target")),
    ifBlock(not(equal(functionValue("effect"), "")),
        mlApplyEffect(functionValue("effect"), functionValue("target"), functionValue("seconds"), getSpriteVar("self", "Actor")),
    ),
);

// mlCastPattern uses the same clone as custom moves. All placement, timing and
// collision rules are visible below. Effects such as homing still use their own clone scripts.
defineFunction("FX: Run Pattern", [],
    callFunction("FX: Appearance", getSpriteVar("self", "Costume"), getSpriteVar("self", "Size"), getSpriteVar("self", "Layer"), getSpriteVar("self", "Water Tint")),
    callFunction("FX: Place Pattern", "self"),
    ifBlock(equal(getSpriteVar("self", "Flip"), true), facing("self", "down")),
    spriteShow("self"),
    ifBlock(equal(getSpriteVar("self", "Pattern"), "projectile"),
        callFunction("FX: Pattern Projectile"),
        "else",
        ifBlock(equal(getSpriteVar("self", "Pattern"), "field"),
            callFunction("FX: Play Pattern", "loop"),
            callFunction("FX: Timed Hits", "FX: Track Pattern", "FX: Pattern Hit Enemies"),
            "else",
            callFunction("FX: Pattern Strike"),
        ),
    ),
);

defineFunction("FX: Place Pattern", ["origin"],
    ifBlock(or(equal(getSpriteVar("self", "Pattern"), "area"), equal(getSpriteVar("self", "Pattern"), "field")),
        moveTo("self", spriteX(functionValue("origin")), add(spriteY(functionValue("origin")), getSpriteVar("self", "Offset"))),
        "else",
        placeInFront("self", functionValue("origin"), getSpriteVar("self", "Offset"), 0),
        ifBlock(equal(getSpriteVar("self", "Upright"), true), direction("self", 0)),
        turn("self", getSpriteVar("self", "Angle")),
    ),
);

defineFunction("FX: Play Pattern", ["mode"],
    playFrames("self", getSpriteVar("self", "Animation"), getSpriteVar("self", "Frames"),
        add(getSpriteVar("self", "FPS"), getVar(getSpriteVar("self", "FPS Variable"))), functionValue("mode")),
);

defineFunction("FX: Pattern Strike", [],
    callFunction("FX: Play Pattern", "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")), callFunction("FX: Track Pattern")),
        callFunction("FX: Pattern Hit Enemies"),
    ),
);

defineFunction("FX: Track Pattern", [],
    ifBlock(equal(getSpriteVar("self", "Follow"), true), callFunction("FX: Place Pattern", "Player")),
);

defineFunction("FX: Pattern Hit Enemies", [],
    callFunction("FX: Hit Enemies", getSpriteVar("self", "On Hit"), getSpriteVar("self", "Effect Seconds")),
);

// Repeated fields and beams hit immediately, then tick at their own interval.
// Only the original caster can reposition the effect after it starts.
defineFunction("FX: Timed Hits", ["track", "hit"],
    setSpriteVar("self", "Life", 0),
    setSpriteVar("self", "Tick", getSpriteVar("self", "Interval")),
    repeatUntil(gThan(getSpriteVar("self", "Life"), getSpriteVar("self", "Duration")),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")), callFunction(functionValue("track"))),
        ifBlock(gEqThan(getSpriteVar("self", "Tick"), getSpriteVar("self", "Interval")),
            setSpriteVar("self", "Tick", 0),
            clearHits("self"),
            callFunction(functionValue("hit")),
        ),
        changeSpriteVarBy("self", "Tick", deltaTime()),
        changeSpriteVarBy("self", "Life", deltaTime()),
    ),
);

defineFunction("FX: Pattern Projectile", [],
    callFunction("FX: Play Pattern", "loop"),
    setSpriteVar("self", "Travel", 0),
    setSpriteVar("self", "Connected", false),
    repeatUntil(or(getSpriteVar("self", "Connected"), gEqThan(getSpriteVar("self", "Travel"), getSpriteVar("self", "Range"))),
        setFunctionValue("remaining", sub(getSpriteVar("self", "Range"), getSpriteVar("self", "Travel"))),
        setFunctionValue("step", mult(deltaTime(), getSpriteVar("self", "Speed"))),
        ifBlock(gThan(functionValue("step"), functionValue("remaining")), setFunctionValue("step", functionValue("remaining"))),
        moveSteps("self", functionValue("step")),
        changeSpriteVarBy("self", "Travel", functionValue("step")),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit With Effect", hitTarget(), getSpriteVar("self", "On Hit"), getSpriteVar("self", "Effect Seconds")),
            setSpriteVar("self", "Connected", true),
        ),
    ),
);

defineFunction("FX: Spark", [],
    callFunction("FX: Appearance", "images/world/avery/fx/spark_1.png", 0.225, 60, false),
    moveBy("self", randomNum(-6, 6), randomNum(0, 14)),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/spark_{n}.png", 4, getVar("FX Spark FPS"), "once and wait"),
);
