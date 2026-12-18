// Kiara (C10). Setup, skill scripts, then the effect scripts they use.
// Starter kit: B1 Feline Fury, S1 Lightning God Mode, S2 Lynx Prowl, T1 Lightning Discharge, U1 Electrostasis Pulse.
// Damage uses each skill's value at its saved level.

// @column Kiara

// ================================================================================================
// 1. Setup
// ================================================================================================

defineFunction("Kiara: Setup", [],
    setVar("Kiara: Claw FPS", 22),
    setVar("Kiara: Shock FPS", 16),
    setVar("Kiara: Aura FPS", 10),
    setVar("Kiara: Pulse FPS", 12),
    callFunction("FX: Template Aura", "Kiara Volt Aura", "images/world/kiara/fx/volt_aura_1.png", 0.55, 0.3),
    callFunction("Kiara: Skills"),
);

// ================================================================================================
// 2. Skill scripts
// ================================================================================================

defineFunction("Kiara: Skills", [],
    // B1 Feline Fury: quick claw swipes close in front (stage 3 is wider). With Golden Flash (S2) she steps
    // forward with each swipe; with the power meter (S1) running, swipes can release a lightning shockwave.
    mlDefineSkillScript("C10", "B1", {
        start: "Kiara: Swipe Step",
        stages: [
            {pattern:"sweep", art:"images/world/kiara/fx/claw_{n}.png", frames:4, fps:"Kiara: Claw FPS", size:0.45, value:"value1", offset:22, follow:true},
            {pattern:"sweep", art:"images/world/kiara/fx/claw_{n}.png", frames:4, fps:"Kiara: Claw FPS", size:0.45, value:"value2", offset:22, follow:true, flip:true},
            {pattern:"sweep", art:"images/world/kiara/fx/claw_{n}.png", frames:4, fps:"Kiara: Claw FPS", size:0.6, value:"value3", offset:22, follow:true},
        ],
        steps: ["Kiara: Power Shockwave"],
    }),

    // S1 Lightning God Mode: a 100-point power meter powers up her swipes; a lightning burst stuns enemies close by.
    mlDefineSkillScript("C10", "S1", {
        steps: [
            {technique:"power"},
            {apply:"lightning-god-mode", seconds:"i", details:{bonus:mlSkillCast("value1")}},
            "Kiara: Lightning Burst",
        ],
    }),

    // S2 Lynx Prowl: costs 8% health for Golden Flash (faster, stronger) and a quick pounce the way she aims.
    mlDefineSkillScript("C10", "S2", {
        steps: ["Kiara: Lynx Prowl"],
    }),

    // T1 Lightning Discharge: toggles lightning conversion for wind attacks.
    mlDefineSkillScript("C10", "T1", {
        steps: [{technique:"lightning"}, "Kiara: Lightning Burst"],
    }),

    // U1 Electrostasis Pulse: lightning gathers in her palm, then implodes the space around her.
    mlDefineSkillScript("C10", "U1", {
        steps: [
            {pattern:"area", art:"images/world/kiara/fx/volt_pulse_{n}.png", frames:6, fps:"Kiara: Pulse FPS", size:1.6, value:"value1", follow:true, effect:"electrocute"},
            "Kiara: Pulse Refund",
        ],
    }),
);

// ================================================================================================
// 3. Effect scripts and helpers
// ================================================================================================

// Golden Flash (S2): a short step forward with each swipe.
defineFunction("Kiara: Swipe Step", [],
    ifBlock(and(equal(mlSkillCast("actor"), getVar("Active Character")), gThan(mlEffectStacks("golden-flash", mlSkillCast("actor")), 0)),
        callFunction("Player: Move Step", mlSkillCast("actor"), mult(cos(facingAngle("Player")), 12), mult(-12, sin(facingAngle("Player")))),
    ),
);

// Each swipe uses up power; crossing a 15-point step releases a shockwave.
defineFunction("Kiara: Power Shockwave", [],
    mlSkillTechnique("drain-power"),
    ifBlock(equal(mlSkillCast("shockwave"), true),
        callFunction("FX: Cast", "Kiara: Shock Ring", join("value", mlSkillCast("stage")), 0, {
            Percent:mult(mlSkillCast(join("value", mlSkillCast("stage"))), div(mlSkillCast("powerShockwave"), 100)),
            Element:"wind", Kind:"indirect", Energy:0,
        }),
    ),
);

// With power left, Electrostasis Pulse drains the meter and refunds 30 energy.
defineFunction("Kiara: Pulse Refund", [],
    ifBlock(gThan(mlSkillCast("power"), 0),
        mlSkillTechnique("drain-power"),
        mlChangeResource("energy", mlSkillCast("actor"), 30),
    ),
);

// A ring of lightning around Kiara. Rings with a damage % hit; every ring electrocutes what it touches.
defineFunction("Kiara: Shock Ring", [],
    callFunction("FX: Appearance", "images/world/kiara/fx/shock_ring_1.png", 0.8, 50, false),
    spriteShow("self"),
    playFrames("self", "images/world/kiara/fx/shock_ring_{n}.png", 4, getVar("Kiara: Shock FPS"), "once"),
    repeatUntil(not(animationPlaying("self")),
        ifBlock(equal(getSpriteVar("self", "Actor"), getVar("Active Character")), moveToSprite("self", "Player")),
        forEachHit("self", "enemies", true,
            ifBlock(gThan(getSpriteVar("self", "Percent"), 0), callFunction("FX: Hit", hitTarget())),
            mlApplyEffect("electrocute", hitTarget(), 0, getSpriteVar("self", "Actor")),
        ),
    ),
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
            playFrames("Kiara Volt Aura", "images/world/kiara/fx/volt_aura_{n}.png", 4, getVar("Kiara: Aura FPS"), "loop"),
        ),
        "else",
        spriteHide("Kiara Volt Aura"),
    ),
);

// Lynx Prowl: pays health, gains Golden Flash, then pounces 70 units over a few frames with afterimages.
defineFunction("Kiara: Lynx Prowl", [],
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
