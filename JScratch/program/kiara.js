// Kiara (C10): lightning and claw skills as visible blocks (see fx.js for how effects deal damage).
// Starter kit: B1 Feline Fury, S1 Lightning God Mode, S2 Lynx Prowl, T1 Lightning Discharge, U1 Electrostasis Pulse.
// Damage uses each skill's value at its saved level.

// ====================================================================================================
// Setup: animation speeds and effect templates
// ====================================================================================================

whenBroadcast(
    "World",
    callFunction("Kiara: Animation Speeds"),
    callFunction("Kiara: Create Effects"),
);

defineFunction(
    "Kiara: Animation Speeds",
    [],
    setVar("Kiara Claw FPS", 22),
    setVar("Kiara Shock FPS", 16),
    setVar("Kiara Aura FPS", 10),
    setVar("Kiara Pulse FPS", 12),
);

// Art is 2 game units per pixel (scale = pixel width / 80).
defineFunction(
    "Kiara: Create Effects",
    [],
    callFunction("FX: Template", "FX Claw", "images/world/kiara/fx/claw_1.png", 0.45, 50),
    callFunction("FX: Template", "FX Shock Ring", "images/world/kiara/fx/shock_ring_1.png", 0.8, 50),
    callFunction("FX: Template", "FX Volt Pulse", "images/world/kiara/fx/volt_pulse_1.png", 1.6, 50),
    callFunction("FX: Template", "Kiara Volt Aura", "images/world/kiara/fx/volt_aura_1.png", 0.55, 20),
);

// ====================================================================================================
// B1 Feline Fury: quick claw swipes close in front (stage 3 is wider). With the power meter (S1) running,
// some swipes also release a lightning shockwave around her.
// ====================================================================================================

defineFunction("Skills: C10 B1", [],
    // Golden Flash (S2) lets her step forward with each swipe.
    mlSkillTechnique("flash-step"),
    callFunction("FX: From Cast", "FX Claw", join("value", mlSkillCast("stage"))),
    ifBlock(equal(mlSkillCast("stage"), 3), spriteSetSize("FX Claw", 0.6), "else", spriteSetSize("FX Claw", 0.45)),
    makeClone("FX Claw"),
    // Each swipe uses up power; crossing a 15-point step releases a shockwave.
    mlSkillTechnique("drain-power"),
    ifBlock(equal(mlSkillCast("shockwave"), true),
        callFunction("FX: From Cast", "FX Shock Ring", join("value", mlSkillCast("stage"))),
        setSpriteVar("FX Shock Ring", "Percent", mult(mlSkillCast(join("value", mlSkillCast("stage"))), div(mlSkillCast("powerShockwave"), 100))),
        setSpriteVar("FX Shock Ring", "Element", "wind"),
        setSpriteVar("FX Shock Ring", "Kind", "indirect"),
        setSpriteVar("FX Shock Ring", "Energy", 0),
        makeClone("FX Shock Ring"),
    ),
);

whenClone("FX Claw",
    placeInFront("self", "Player", 22, 0),
    // Stage 2 swipes back the other way.
    ifBlock(equal(getSpriteVar("self", "Stage"), 2), facing("self", "down")),
    spriteShow("self"),
    playFrames("self", "images/world/kiara/fx/claw_{n}.png", 4, getVar("Kiara Claw FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        placeInFront("self", "Player", 22, 0),
        forEachHit("self", "enemies", true, callFunction("FX: Hit", hitTarget())),
    ),
    deleteClone(),
);

// A ring of lightning around Kiara. Rings with a damage % hit; every ring electrocutes what it touches.
whenClone("FX Shock Ring",
    spriteShow("self"),
    playFrames("self", "images/world/kiara/fx/shock_ring_{n}.png", 4, getVar("Kiara Shock FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        moveToSprite("self", "Player"),
        forEachHit("self", "enemies", true,
            ifBlock(gThan(getSpriteVar("self", "Percent"), 0), callFunction("FX: Hit", hitTarget())),
            mlApplyEffect("electrocute", hitTarget(), 0, getSpriteVar("self", "Actor")),
        ),
    ),
    deleteClone(),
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
    callFunction("FX: From Cast", "FX Shock Ring", "value1"),
    setSpriteVar("FX Shock Ring", "Percent", 0),
    makeClone("FX Shock Ring"),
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
    repeatUntil(not(gThan(functionValue("left"), 0)),
        setFunctionValue("step", mult(deltaTime(), 420)),
        ifBlock(gThan(functionValue("step"), functionValue("left")), setFunctionValue("step", functionValue("left"))),
        mlMove(mlSkillCast("actor"), "Player", mult(cos(facingAngle("Player")), functionValue("step")), mult(-1, mult(sin(facingAngle("Player")), functionValue("step")))),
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
    callFunction("FX: From Cast", "FX Volt Pulse", "value1"),
    makeClone("FX Volt Pulse"),
    // With power left, it drains the meter and refunds 30 energy.
    ifBlock(gThan(mlSkillCast("power"), 0),
        mlSkillTechnique("drain-power"),
        mlChangeResource("energy", mlSkillCast("actor"), 30),
    ),
);

whenClone("FX Volt Pulse",
    spriteShow("self"),
    playFrames("self", "images/world/kiara/fx/volt_pulse_{n}.png", 6, getVar("Kiara Pulse FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        moveToSprite("self", "Player"),
        forEachHit("self", "enemies", true,
            callFunction("FX: Hit", hitTarget()),
            mlApplyEffect("electrocute", hitTarget(), 0, getSpriteVar("self", "Actor")),
        ),
    ),
    deleteClone(),
);
