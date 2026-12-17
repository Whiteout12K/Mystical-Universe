// Casting: every skill button and key goes through "Skills: Cast", which checks costs and runs the character's
// "Skills: C# <skill id>" block (avery.js, kaden.js, kiara.js). Shared party helpers are at the bottom.

// ====================================================================================================
// Casting
// ====================================================================================================

// Each cast retains its caster, selected skill level, stage and target across swaps.
// Basic skills use the stage counted in player.js ("Basic Stage"); other slots let the engine decide.
// Stamina cost (optional): a skill whose JSON combat record has "stamina": 30 needs and spends 30 stamina,
// or set "Stamina Cost <slot>" (for example "Stamina Cost special1") to add a cost without editing JSON.
defineFunction("Skills: Cast", ["character", "slot"],
    ifBlock(equal(getVar("Scene"), "World"),
        setFunctionValue("stamina", add(mlSkillData(functionValue("character"), functionValue("slot"), "stamina"), getVar(join("Stamina Cost ", functionValue("slot"))))),
        ifBlock(not(lThan(activeTeamStats("stamina", functionValue("character")), functionValue("stamina"))),
            ifBlock(equal(functionValue("slot"), "basic"),
                mlUseSkill(functionValue("character"), functionValue("slot"), getVar("Basic Stage")),
                "else",
                mlUseSkill(functionValue("character"), functionValue("slot")),
            ),
            ifBlock(not(equal(mlSkillCast("actor"), "")),
                ifBlock(gThan(functionValue("stamina"), 0),
                    mlChangeResource("stamina", functionValue("character"), mult(-1, functionValue("stamina")), "cost"),
                    setVar("Last Stamina Use", timer()),
                ),
                ifBlock(equal(mlSkillCast("scripted"), true),
                    callFunction(join(join("Skills: ", mlSkillCast("actor")), join(" ", mlSkillCast("id")))),
                    "else",
                    callFunction("Skills: Equipped Alternate"),
                ),
            ),
        ),
    ),
);

// Older kits without hitboxes: grant a hit's energy when the cast found an enemy.
defineFunction("Skills: Gain Hit Energy", [],
    ifBlock(not(equal(mlSkillCast("target"), "")),
        mlChangeResource("energy", mlSkillCast("actor"), mlSkillCast("hitEnergy")),
    ),
);

// The dash itself (glide, afterimages, sprint) is "Player: Dash" in player.js.
defineFunction("Skills: Dash", ["character"],
    callFunction("Player: Dash"),
);

defineFunction("Skills: Equipped Alternate", [],
    ifBlock(gThan(mlSkillCast("damageValue"), 0),
        mlDealScaledDamage(mlSkillCast("target"), mlSkillCast("actor"), mlSkillCast("damageValue"), mlSkillCast("stat.value1"), mlSkillCast("element"), mlSkillCast("specialType"), {
            secondaryElements: mlSkillCast("secondary"), baseElement: mlSkillCast("baseElement"),
        }),
    ),
    callFunction("Skills: Gain Hit Energy"),
);

// ====================================================================================================
// Party helpers used by several skills
// ====================================================================================================

defineFunction("Skills: Avery Shield Party", [],
    mlApplyEffect("shield", activeTeamCharacter("main 1"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    mlApplyEffect("shield", activeTeamCharacter("main 2"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    mlApplyEffect("shield", activeTeamCharacter("main 3"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
    mlApplyEffect("shield", activeTeamCharacter("support 1"), mlSkillCast("duration"), mlSkillCast("actor"), {stat:"health", percent:mlSkillCast("value2"), basis:"source"}),
);

defineFunction("Skills: Enlighten Party", [],
    mlApplyEffect("enlightened", activeTeamCharacter("main 1"), 0, mlSkillCast("actor")),
    mlApplyEffect("enlightened", activeTeamCharacter("main 2"), 0, mlSkillCast("actor")),
    mlApplyEffect("enlightened", activeTeamCharacter("main 3"), 0, mlSkillCast("actor")),
    mlApplyEffect("enlightened", activeTeamCharacter("support 1"), 0, mlSkillCast("actor")),
);
