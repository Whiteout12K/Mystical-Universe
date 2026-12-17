// Shared skill effects for every character (Avery, Kaden, Kiara…).
//
// How a skill effect works:
//   1. A character's "Skills: C# …" block copies the cast onto a hidden effect sprite with "FX: From Cast".
//   2. "create clone of" spawns it. The clone's "when I start as a clone" script places it, plays its frames and uses
//      "for each hit by self on enemies" so damage only lands when the effect really touches someone.
//   3. "FX: Hit" deals the damage, gives the first landed hit's energy, and plays the effect's impact sprite.
// Change a range by changing a distance, size or travel length; change who gets hit with the "on" field.

// ====================================================================================================
// Shared templates
// ====================================================================================================

whenBroadcast(
    "World",
    callFunction("FX: Template", "FX Spark", "images/world/avery/fx/spark_1.png", 0.225, 60),
);

defineFunction(
    "FX: Template",
    ["name", "costume", "size", "layer"],
    createSprite(functionValue("name")),
    spriteCostume(functionValue("name"), functionValue("costume"), functionValue("size")),
    spriteLayer(functionValue("name"), functionValue("layer")),
    spriteHide(functionValue("name")),
);

// Copies the current cast onto an effect so its clones can deal the right damage later.
// "value" picks the authored damage value: value1, value2… ("stat.value1" is read automatically).
defineFunction(
    "FX: From Cast",
    ["effect", "value"],
    setSpriteVar(functionValue("effect"), "Actor", mlSkillCast("actor")),
    setSpriteVar(functionValue("effect"), "Percent", mlSkillCast(functionValue("value"))),
    setSpriteVar(functionValue("effect"), "Stat", mlSkillCast(join("stat.", functionValue("value")))),
    setSpriteVar(functionValue("effect"), "Element", mlSkillCast("element")),
    setSpriteVar(functionValue("effect"), "Secondary", mlSkillCast("secondary")),
    setSpriteVar(functionValue("effect"), "Base Element", mlSkillCast("baseElement")),
    setSpriteVar(functionValue("effect"), "Level", mlSkillCast("level")),
    setSpriteVar(functionValue("effect"), "Kind", mlSkillCast("specialType")),
    setSpriteVar(functionValue("effect"), "Stage", mlSkillCast("stage")),
    setSpriteVar(functionValue("effect"), "Energy", mlSkillCast("hitEnergy")),
    moveToSprite(functionValue("effect"), "Player"),
);

// Copies hit details from one effect to another (Lynnhera passes hers to her spears).
defineFunction(
    "FX: Copy",
    ["from", "to"],
    setSpriteVar(functionValue("to"), "Actor", getSpriteVar(functionValue("from"), "Actor")),
    setSpriteVar(functionValue("to"), "Percent", getSpriteVar(functionValue("from"), "Percent")),
    setSpriteVar(functionValue("to"), "Stat", getSpriteVar(functionValue("from"), "Stat")),
    setSpriteVar(functionValue("to"), "Element", getSpriteVar(functionValue("from"), "Element")),
    setSpriteVar(functionValue("to"), "Secondary", getSpriteVar(functionValue("from"), "Secondary")),
    setSpriteVar(functionValue("to"), "Base Element", getSpriteVar(functionValue("from"), "Base Element")),
    setSpriteVar(functionValue("to"), "Level", getSpriteVar(functionValue("from"), "Level")),
    setSpriteVar(functionValue("to"), "Kind", getSpriteVar(functionValue("from"), "Kind")),
    setSpriteVar(functionValue("to"), "Energy", 0),
    moveToSprite(functionValue("to"), functionValue("from")),
);

// Run inside an effect clone: shows it.
defineFunction(
    "FX: Show",
    [],
    // Light-colored art (Avery's) turns blue while its element is water.
    ifBlock(and(equal(getSpriteVar("self", "Element"), "water"), equal(getSpriteVar("self", "Light Art"), true)), spriteEffect("self", "color", 42)),
    spriteShow("self"),
);

// Run inside an effect clone for each target it touches: damage, energy for the first landed hit, and a spark.
defineFunction(
    "FX: Hit",
    ["target"],
    mlDealScaledDamage(functionValue("target"), getSpriteVar("self", "Actor"), getSpriteVar("self", "Percent"), getSpriteVar("self", "Stat"), getSpriteVar("self", "Element"), getSpriteVar("self", "Kind"), {
        secondaryElements: getSpriteVar("self", "Secondary"), baseElement: getSpriteVar("self", "Base Element"), skillLevel: getSpriteVar("self", "Level"),
        empowered: equal(getSpriteVar("self", "Empowered"), true),
    }),
    ifBlock(gThan(getSpriteVar("self", "Energy"), 0),
        mlChangeResource("energy", getSpriteVar("self", "Actor"), getSpriteVar("self", "Energy")),
        setSpriteVar("self", "Energy", 0),
    ),
    // Each effect names its impact sprite ("Impact"); FX Spark unless a skill picks another.
    ifBlock(equal(getSpriteVar("self", "Impact"), ""), setSpriteVar("self", "Impact", "FX Spark")),
    moveToSprite(getSpriteVar("self", "Impact"), functionValue("target")),
    makeClone(getSpriteVar("self", "Impact")),
);

whenClone("FX Spark",
    moveBy("self", randomNum(-6, 6), randomNum(0, 14)),
    spriteShow("self"),
    playFrames("self", "images/world/avery/fx/spark_{n}.png", 4, getVar("FX Spark FPS"), "once and wait"),
    deleteClone(),
);
