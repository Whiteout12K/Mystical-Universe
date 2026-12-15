// Each cast retains its caster, selected skill level, stage and target across swaps.
defineFunction("Skills: Cast", ["character", "slot"],
    ifBlock(equal(getVar("Scene"), "World"),
        mlUseSkill(functionValue("character"), functionValue("slot")),
        ifBlock(not(equal(mlSkillCast("actor"), "")),
            ifBlock(equal(mlSkillCast("scripted"), true),
                callFunction(join(join("Skills: ", mlSkillCast("actor")), join(" ", mlSkillCast("id")))),
                "else",
                callFunction("Skills: Equipped Alternate"),
            ),
        ),
    ),
);

defineFunction("Skills: Dash", ["character"],
    ifBlock(equal(getVar("Scene"), "World"), mlWorldDash(functionValue("character"))),
);

defineFunction("Skills: Equipped Alternate", [],
    ifBlock(gThan(mlSkillCast("damageValue"), 0),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("damageValue"), mlSkillCast("stat.value1"), mlSkillCast("element"), mlSkillCast("specialType"), {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"),
        }),
    ),
);

defineFunction("Skills: C1 B1", [],
    ifBlock(equal(mlSkillCast("stage"), 1),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
    ifBlock(equal(mlSkillCast("stage"), 2),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value2"), mlSkillCast("stat.value2"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        mlApplyEffect("knockback", mlSkillCast("target"), 0, mlSkillCast("actor")),
    ),
    ifBlock(equal(mlSkillCast("stage"), 3),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value3"), mlSkillCast("stat.value3"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
);

defineFunction("Skills: C1 B2", [],
    ifBlock(equal(mlSkillCast("stage"), 1),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        mlApplyEffect("blind", mlSkillCast("target"), 0, mlSkillCast("actor")),
    ),
    ifBlock(equal(mlSkillCast("stage"), 2),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value2"), mlSkillCast("stat.value2"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
    ifBlock(equal(mlSkillCast("stage"), 3),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value3"), mlSkillCast("stat.value3"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        mlApplyEffect("burn", mlSkillCast("target"), 0, mlSkillCast("actor")),
    ),
);

defineFunction("Skills: C2 B1", [],
    ifBlock(equal(mlSkillCast("stage"), 1),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
    ifBlock(equal(mlSkillCast("stage"), 2),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value2"), mlSkillCast("stat.value2"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        mlApplyEffect("freeze", mlSkillCast("target"), 0, mlSkillCast("actor")),
    ),
    ifBlock(equal(mlSkillCast("stage"), 3),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value3"), mlSkillCast("stat.value3"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"), empowered: true,
        }),
    ),
);

defineFunction("Skills: C10 B1", [],
    mlSkillTechnique("flash-step"),
    ifBlock(equal(mlSkillCast("stage"), 1),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
    ifBlock(equal(mlSkillCast("stage"), 2),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value2"), mlSkillCast("stat.value2"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
    ifBlock(equal(mlSkillCast("stage"), 3),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value3"), mlSkillCast("stat.value3"), mlSkillCast("element"), "basic", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
    ),
    mlSkillTechnique("drain-power"),
    ifBlock(equal(mlSkillCast("shockwave"), true),
        mlDealDamage(mult(mlSkillCast("lastDamage"), div(mlSkillCast("powerShockwave"), 100)), mlSkillCast("target"), mlSkillCast("actor"), {element:"wind", indirect:true}),
        mlApplyEffect("electrocute", mlSkillCast("target"), 0, mlSkillCast("actor")),
    ),
);

defineFunction("Skills: C1 S1", [],
    repeat(mlSkillCast("hits"),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "special", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        wait(0.08),
    ),
    mlApplyEffect("blind", mlSkillCast("target"), 0, mlSkillCast("actor")),
);

defineFunction("Skills: C1 S2", [],
    callFunction("Skills: Avery Shield Party"),
    repeat(mlSkillCast("duration"),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value4"), mlSkillCast("stat.value4"), mlSkillCast("element"), "special", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        ifBlock(gThan(mlSkillCast("lastDamage"), 0),
            mlApplyEffect("mythical-healing-field", mlSkillCast("target"), 1.2, mlSkillCast("actor")),
            callFunction("Skills: Avery Field Energy"),
        ),
        callFunction("Skills: Avery Heal Party"),
        wait(1),
    ),
);

defineFunction("Skills: C1 U1", [],
    callFunction("Skills: Enlighten Party"),
    repeat(div(mlSkillCast("duration"), mlSkillCast("interval")),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "ultimate", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        mlApplyEffect("blind", mlSkillCast("target"), 0, mlSkillCast("actor")),
        wait(mlSkillCast("interval")),
    ),
);

defineFunction("Skills: C1 T1", [],
    mlSkillTechnique("aqua"),
);

defineFunction("Skills: C2 S1", [],
    repeat(mlSkillCast("hits"),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "special", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        wait(0.12),
    ),
    repeat(mlSkillCast("duration"),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mult(mlSkillCast("value2"), mlSkillCast("hits")), mlSkillCast("stat.value2"), mlSkillCast("element"), "special", {
            secondaryElements: mlSkillCast("secondary"),
        }),
        wait(1),
    ),
);

defineFunction("Skills: C2 S2", [],
    repeat(div(mlSkillCast("duration"), mlSkillCast("interval")),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "special", {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
        }),
        wait(mlSkillCast("interval")),
    ),
);

defineFunction("Skills: C2 U1", [],
    mlApplyEffect("ice-beam-exposure", mlSkillCast("target"), mlSkillCast("duration"), mlSkillCast("actor")),
    repeat(div(mlSkillCast("duration"), mlSkillCast("interval")),
        ifBlock(gThan(mlEffectStacks("freeze", mlSkillCast("target")), 0),
            mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mult(mlSkillCast("value1"), 2), mlSkillCast("stat.value1"), mlSkillCast("element"), "ultimate"),
            "else",
            mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "ultimate", {
                secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
            }),
        ),
        mlApplyEffect("freeze", mlSkillCast("target"), add(mlSkillCast("interval"), 0.15), mlSkillCast("actor")),
        wait(mlSkillCast("interval")),
    ),
);

defineFunction("Skills: C2 T1", [],
    mlSkillTechnique("portal"),
);

defineFunction("Skills: C10 S1", [],
    mlSkillTechnique("power"),
    mlApplyEffect("lightning-god-mode", mlSkillCast("actor"), "i", mlSkillCast("actor"), {bonus:mlSkillCast("value1")}),
);

defineFunction("Skills: C10 S2", [],
    mlChangeResource("health", mlSkillCast("actor"), mult(-0.08, teamStats("health", mlSkillCast("actor")))),
    mlApplyEffect("golden-flash", mlSkillCast("actor"), mlSkillCast("duration"), mlSkillCast("actor"), {bonus:mlSkillCast("value1")}),
);

defineFunction("Skills: C10 U1", [],
    mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), mlSkillCast("stat.value1"), mlSkillCast("element"), "ultimate", {
        secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"), skillLevel: mlSkillCast("level"),
    }),
    ifBlock(gThan(mlSkillCast("power"), 0),
        mlSkillTechnique("drain-power"),
        mlChangeResource("energy", mlSkillCast("actor"), 30),
    ),
);

defineFunction("Skills: C10 T1", [],
    mlSkillTechnique("lightning"),
);

defineFunction("Skills: Avery Shield Party", [],
    mlApplyEffect("shield", activeTeamCharacter("main 1"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    mlApplyEffect("shield", activeTeamCharacter("main 2"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    mlApplyEffect("shield", activeTeamCharacter("main 3"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    mlApplyEffect("shield", activeTeamCharacter("support 1"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
);

defineFunction("Skills: Avery Heal Party", [],
    mlChangeResource("health", activeTeamCharacter("main 1"), mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100))),
    mlChangeResource("health", activeTeamCharacter("main 2"), mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100))),
    mlChangeResource("health", activeTeamCharacter("main 3"), mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100))),
    mlChangeResource("health", activeTeamCharacter("support 1"), mult(teamStats("health", mlSkillCast("actor")), div(mlSkillCast("value1"), 100))),
    mlApplyEffect("shield", mlSkillCast("actor"), 1, mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value3")}),
);

defineFunction("Skills: Avery Field Energy", [],
    mlChangeResource("energy", activeTeamCharacter("main 1"), mlSkillCast("value5")),
    mlChangeResource("energy", activeTeamCharacter("main 2"), mlSkillCast("value5")),
    mlChangeResource("energy", activeTeamCharacter("main 3"), mlSkillCast("value5")),
    mlChangeResource("energy", activeTeamCharacter("support 1"), mlSkillCast("value5")),
);

defineFunction("Skills: Enlighten Party", [],
    mlApplyEffect("enlightened", activeTeamCharacter("main 1"), 0, mlSkillCast("actor")),
    mlApplyEffect("enlightened", activeTeamCharacter("main 2"), 0, mlSkillCast("actor")),
    mlApplyEffect("enlightened", activeTeamCharacter("main 3"), 0, mlSkillCast("actor")),
    mlApplyEffect("enlightened", activeTeamCharacter("support 1"), 0, mlSkillCast("actor")),
);

// Equipped alternatives with their own damage paths.
defineFunction("Skills: C1 S3", [], mlSkillTechnique("light-sword"));

defineFunction("Skills: C2 S3", [],
    repeat(3,
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), "attack", "water", "special", {empowered:true}),
        mlApplyEffect("ice-prince", mlSkillCast("actor"), 0, mlSkillCast("actor")),
        wait(0.2),
    ),
    repeat(mlSkillCast("duration"),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mult(3, mlSkillCast("value2")), "attack", "water", "special"),
        wait(1),
    ),
);

defineFunction("Skills: C2 U2", [],
    mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("value1"), "attack", mlSkillCast("element"), "ultimate", {
        secondaryElements:mlSkillCast("secondary")
    }),
    mlApplyEffect("freeze", mlSkillCast("target"), 0, mlSkillCast("actor")),
    mlApplyEffect("absolute-zero-field", mlSkillCast("target"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("main 1"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("main 2"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("main 3"), mlSkillCast("duration"), mlSkillCast("actor")),
    mlApplyEffect("absolute-zero", activeTeamCharacter("support 1"), mlSkillCast("duration"), mlSkillCast("actor")),
);
