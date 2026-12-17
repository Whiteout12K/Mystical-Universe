// Enemies: the training dummies, their respawn, the slam attack that hits "Player Hitbox", and depth sorting.

// ====================================================================================================
// Training dummies
// ====================================================================================================

// Training dummies around the arena. Each one comes back 3 seconds after it is defeated.
whenBroadcast(
    "World",
    makeList("Active Enemies"),
    mlLoadEnemyData(),
    // above: on head
    // boss: bossbar
    setVar("Dummy Bar Style", "boss"),
    callFunction("Game: Spawn Dummy", "Training Dummy", 0, 90, getVar("Dummy Bar Style")),
    callFunction("Game: Spawn Dummy", "Training Dummy 2", -170, 30, "above"),
    callFunction("Game: Spawn Dummy", "Training Dummy 3", 170, -60, "above"),
    wait(2),
    mlApplyEffect("shield", "Training Dummy", "i", "", {percent: 30 }),
    mlApplyEffect("burn", "Training Dummy", "i", "", {percent: 0.5}),
    mlApplyEffect("embrace-goddess", "Training Dummy", "i", "", {percent: 30}),
);

defineFunction(
    "Game: Spawn Dummy",
    ["name", "x", "y", "bar"],
    createSprite(functionValue("name")),
    spriteCostume(functionValue("name"), mlEnemyData("training-dummy", "costume"), mlEnemyData("training-dummy", "scale")),
    moveTo(functionValue("name"), functionValue("x"), functionValue("y")),
    mlRegisterEnemy(functionValue("name"), "training-dummy"),
    mlEnemyHealthBar(functionValue("name"), functionValue("bar")),
    // Remembered so a defeated dummy can respawn in the same place.
    setVar(join(functionValue("name"), " Bar"), functionValue("bar")),
    setVar(join(functionValue("name"), " X"), functionValue("x")),
    setVar(join(functionValue("name"), " Y"), functionValue("y")),
);

// Tapping a dummy swings a basic attack. It still has to reach: walk up to the dummy first.
whenClicked("Training Dummy", callFunction("Game: Basic Attack"));

whenClicked("Training Dummy 2", callFunction("Game: Basic Attack"));

whenClicked("Training Dummy 3", callFunction("Game: Basic Attack"));

whenMLEnemyDefeated(
    ifBlock(
        equal(getVar("Scene"), "World"),
        // Add defeat animations, sounds, or drops here before removing the sprite.
        callFunction("Game: Respawn Dummy", mlDefeatedEnemy()),
    ),
);

defineFunction(
    "Game: Respawn Dummy",
    ["dummy"],
    phaseOutSprite(functionValue("dummy"), 0.3),
    wait(0.3),
    deleteSprite(functionValue("dummy")),
    wait(3),
    ifBlock(equal(getVar("Scene"), "World"),
        callFunction("Game: Spawn Dummy", functionValue("dummy"), getVar(join(functionValue("dummy"), " X")), getVar(join(functionValue("dummy"), " Y")), getVar(join(functionValue("dummy"), " Bar"))),
    ),
);

// ====================================================================================================
// Enemy attacks
// ====================================================================================================

// Enemies attack the player through "Player Hitbox" (player.js). Demo: Training Dummy 3 slams the ground when you
// come within 140 units (660% of its attack, 11× the original 60%): a red ring warns for a moment, then everyone on the player team inside it is hit.
// Set "Dummies Fight Back" to false to turn it off.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    setVar("Dummies Fight Back", true),
    createSprite("FX Enemy Ring"),
    spriteCostume("FX Enemy Ring", "images/world/common/enemy_warn_1.png", 0.8),
    spriteLayer("FX Enemy Ring", -5),
    spriteHide("FX Enemy Ring"),
    // First slam no sooner than 3 seconds in, then at most one every 3.5 seconds.
    setVar("Next Dummy Slam", add(timer(), 3)),
    whileBlock(
        equal(getVar("Scene"), "World"),
        ifBlock(
            and(equal(getVar("Dummies Fight Back"), true), and(gThan(timer(), getVar("Next Dummy Slam")), gThan(targetsInRange("players", "Training Dummy 3", 140), 0))),
            callFunction("Enemy: Slam", "Training Dummy 3", 660),
            setVar("Next Dummy Slam", add(timer(), 3.5)),
        ),
    ),
);

// Any enemy can use this: the ring appears at its feet and deals "damage %" of its attack.
defineFunction(
    "Enemy: Slam",
    ["enemy", "damage %"],
    setSpriteVar("FX Enemy Ring", "Source", functionValue("enemy")),
    setSpriteVar("FX Enemy Ring", "Percent", functionValue("damage %")),
    moveToSprite("FX Enemy Ring", functionValue("enemy")),
    makeClone("FX Enemy Ring"),
);

whenClone("FX Enemy Ring",
    moveBy("self", 0, -34),
    spriteShow("self"),
    playFrames("self", "images/world/common/enemy_warn_{n}.png", 3, 4, "once and wait"),
    playFrames("self", "images/world/common/enemy_strike_{n}.png", 3, 12, "once"),
    // The hitbox carries the character to damage in its "Actor" variable.
    forEachHit("self", "players", true,
        mlDealScaledDamage(getSpriteVar(hitTarget(), "Actor"), getSpriteVar("self", "Source"), getSpriteVar("self", "Percent"), "attack", "physical", "basic"),
    ),
    waitUntil(not(animationPlaying("self"))),
    deleteClone(),
);

// ====================================================================================================
// Depth sorting
// ====================================================================================================

// Lower feet are closer to the camera. Update the draw order as actors move.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        mlSortActorLayers("Player", 0),
    ),
);
