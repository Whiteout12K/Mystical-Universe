// Shared skill casting and effects. Character skills are in program/characters/ (c1.js, c2.js, c10.js).
// Every skill button and key goes through "Skills: Cast": it checks costs, prepares the cast, then plays the
// skill script the character file defined with "define ML skill script".

// @column Casting
// Each cast retains its caster, selected skill level, stage and target across swaps.
// Basic skills use the stage counted in world.js ("Basic: Stage"); other slots let the engine decide.
// Stamina cost (optional): a skill whose JSON combat record has "stamina": 30 needs and spends 30 stamina,
// or set "Stamina: Cost <slot>" (for example "Stamina: Cost special1") to add a cost without editing JSON.
defineFunction("Skills: Cast", ["character", "slot"],
    ifBlock(not(equal(getVar("Scene"), "World")), returnFunction("")),
    setFunctionValue("stamina", add(mlSkillData(functionValue("character"), functionValue("slot"), "stamina"), getVar(join("Stamina: Cost ", functionValue("slot"))))),
    ifBlock(lThan(activeTeamStats("stamina", functionValue("character")), functionValue("stamina")), returnFunction("")),
    mlUseSkill(functionValue("character"), functionValue("slot"), mult(equal(functionValue("slot"), "basic"), getVar("Basic: Stage"))),
    ifBlock(equal(mlSkillCast("actor"), ""), returnFunction("")),
    ifBlock(gThan(functionValue("stamina"), 0),
        mlChangeResource("stamina", functionValue("character"), mult(-1, functionValue("stamina")), "cost"),
        setVar("Stamina: Last Use", timer()),
    ),
    // The character file's skill script (program/characters/c#.js).
    ifBlock(equal(mlSkillCast("defined"), true),
        mlRunSkillScript(),
        returnFunction(""),
    ),
    // A custom block named "Skills: C# <skill id>" also works, for a skill written entirely as blocks.
    ifBlock(equal(mlSkillCast("scripted"), true),
        callFunction(join(join("Skills: ", mlSkillCast("actor")), join(" ", mlSkillCast("id")))),
        returnFunction(""),
    ),
    // An equipped skill with a damage entry can use the standard short-range swing.
    ifBlock(gThan(mlSkillCast("damageValue"), 0),
        mlCastPattern("sweep", "images/world/avery/fx/swing_{n}.png", 4, 18, 0.55, "value1"),
    ),
);

// @column Effects

// One hidden sprite supplies temporary skill effects. Each clone has its own costume, hit list,
// caster, and variables. The Script field selects another custom block in this file.
// To add a move, call FX: Cast, then define its Script block. Put animation settings in FX: Appearance
// and run FX: Hit only from a for-each-hit block inside the move's collision window.
defineFunction("FX: Setup", [],
    createSprite("Skill Effect"),
    spriteHide("Skill Effect"),
    setVar("FX: Spark FPS", 20),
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
    playFrames("self", "images/world/avery/fx/spark_{n}.png", 4, getVar("FX: Spark FPS"), "once and wait"),
);
