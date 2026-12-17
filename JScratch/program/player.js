// Player: settings, the body under the animation (shadow and hitbox), dash and sprint with stamina, and the
// basic attack rhythm. Every number here is a variable you can change.

defineFunction(
    "Player: Settings",
    [],
    // Movement. 100% walking speed in units per second; sprinting (after a dash, while moving) adds the bonus.
    setVar("Walk Speed", 128),
    setVar("Sprint Bonus", 25),
    // Smoothing: how quickly the player reaches full speed and how quickly they stop (per second; higher = snappier).
    setVar("Move Acceleration", 14),
    setVar("Move Braking", 20),
    // Sprinting survives quick direction changes: it only ends after this long with no movement input.
    setVar("Sprint Grace", 0.15),
    // Dash: how far it glides, how long it takes, its stamina cost, and how close the afterimages are.
    setVar("Dash Distance", 110),
    setVar("Dash Time", 0.2),
    setVar("Dash Cost", 20),
    setVar("Afterimage Gap", 0.035),
    // Stamina: spent per second while sprinting; it refills by each character's stamina regen stat after a pause.
    setVar("Sprint Stamina Per Second", 15),
    setVar("Stamina Regen Delay", 1),
    setVar("Last Stamina Use", -10),
    // Basic attack: seconds between swings at 100% attack speed. Effects that raise attack speed shorten it;
    // landing hits never does. A pause longer than "Combo Reset" starts the combo again at stage 1.
    setVar("Basic Base Interval", 0.4),
    setVar("Combo Reset", 1),
    setVar("Basic Stage", 1),
    setVar("Last Basic", -10),
    setVar("Basic Queued", false),
    // Show the red player hitbox while testing.
    setVar("Show Hitboxes", false),
);

// ---------- Body: a shadow on the ground and a fixed hitbox ----------
// Enemy attacks hit "Player Hitbox" (Team "player"), never the animated costume, so a hit lands the same on
// every frame. Its "Actor" variable names the character to damage: mlDealScaledDamage(getSpriteVar(hitTarget(), "Actor"), …).
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    createSprite("Player Shadow"),
    spriteCostume("Player Shadow", "images/world/common/shadow.png", 0.275),
    spriteLayer("Player Shadow", -2),
    createSprite("Player Hitbox"),
    spriteCostume("Player Hitbox", "images/world/common/hitbox.png", 0.175),
    spriteLayer("Player Hitbox", 9000),
    setSpriteVar("Player Hitbox", "Team", "player"),
    // The animated body is not a target itself.
    setSpriteVar("Player", "Team", "body"),
    whileBlock(
        equal(getVar("Scene"), "World"),
        callFunction("Player: Follow Body"),
    ),
);

defineFunction(
    "Player: Follow Body",
    [],
    // The shadow sits at the feet (the sprite is 96 units tall); the hitbox covers the torso and legs.
    moveTo("Player Shadow", spriteX("Player"), sub(spriteY("Player"), 46)),
    moveTo("Player Hitbox", spriteX("Player"), sub(spriteY("Player"), 6)),
    setSpriteVar("Player Hitbox", "Actor", getVar("Active Character")),
    setSpriteVar("Player Hitbox", "HP", activeTeamStats("health", "active")),
    ifBlock(
        equal(getVar("Active Character"), ""),
        spriteHide("Player Shadow"),
        spriteHide("Player Hitbox"),
        "else",
        spriteShow("Player Shadow"),
        spriteShow("Player Hitbox"),
        // Invisible but still hittable (ghost does not change collisions).
        ifBlock(equal(getVar("Show Hitboxes"), true), spriteEffect("Player Hitbox", "ghost", 30), "else", spriteEffect("Player Hitbox", "ghost", 100)),
    ),
);

// ---------- Smooth movement ----------
// The world loop sets "Input X/Y" (-1…1, already scaled by movement effects) and "Move Speed" (units per second).
// Velocity eases toward that target, so starting, turning and stopping glide instead of snapping.
defineFunction(
    "Player: Smooth Move",
    [],
    setFunctionValue("target x", mult(getSpriteVar("Player", "Input X"), getSpriteVar("Player", "Move Speed"))),
    setFunctionValue("target y", mult(getSpriteVar("Player", "Input Y"), getSpriteVar("Player", "Move Speed"))),
    ifBlock(
        equal(getSpriteVar("Player", "Moving"), true),
        setFunctionValue("ease", mult(deltaTime(), getVar("Move Acceleration"))),
        "else",
        setFunctionValue("ease", mult(deltaTime(), getVar("Move Braking"))),
    ),
    ifBlock(gThan(functionValue("ease"), 1), setFunctionValue("ease", 1)),
    changeSpriteVarBy("Player", "Vel X", mult(sub(functionValue("target x"), getSpriteVar("Player", "Vel X")), functionValue("ease"))),
    changeSpriteVarBy("Player", "Vel Y", mult(sub(functionValue("target y"), getSpriteVar("Player", "Vel Y")), functionValue("ease"))),
    // Settle fully once nearly stopped.
    ifBlock(
        and(not(equal(getSpriteVar("Player", "Moving"), true)), lThan(add(abs(getSpriteVar("Player", "Vel X")), abs(getSpriteVar("Player", "Vel Y"))), 2)),
        setSpriteVar("Player", "Vel X", 0),
        setSpriteVar("Player", "Vel Y", 0),
    ),
    ifBlock(
        not(equal(getSpriteVar("Player", "Dashing"), true)),
        mlMove(getVar("Active Character"), "Player", mult(getSpriteVar("Player", "Vel X"), deltaTime()), mult(getSpriteVar("Player", "Vel Y"), deltaTime())),
    ),
);

// ---------- Dash: a smooth glide with afterimages ----------
// It goes the way you move (or aim when standing still), eases out, and costs "Dash Cost" stamina.
defineFunction(
    "Player: Dash",
    [],
    ifBlock(
        and(equal(getVar("Scene"), "World"), not(equal(getSpriteVar("Player", "Dashing"), true))),
        // Portals, stamina and dash effects; distance 0 because the glide below moves the player.
        mlWorldDash(getVar("Active Character"), 0, getVar("Dash Cost")),
        ifBlock(
            equal(mlDashResult(), "dash"),
            ifBlock(
                or(not(equal(getSpriteVar("Player", "Input X"), 0)), not(equal(getSpriteVar("Player", "Input Y"), 0))),
                setSpriteVar("Player", "Dash Angle", angleToPoint("Player", add(spriteX("Player"), getSpriteVar("Player", "Input X")), add(spriteY("Player"), getSpriteVar("Player", "Input Y")))),
                "else",
                setSpriteVar("Player", "Dash Angle", facingAngle("Player")),
            ),
            setSpriteVar("Player", "Dashing", true),
            setVar("Last Stamina Use", timer()),
            setSpriteVar("Player", "Dash Left", getVar("Dash Distance")),
            setSpriteVar("Player", "Afterimage", 0),
            spriteEffect("Player", "ghost", 35),
            repeatUntil(
                not(gThan(getSpriteVar("Player", "Dash Left"), 0)),
                // Fast at the start (1.5×), slowing to 0.5× at the end: about "Dash Time" in total.
                setFunctionValue("step", mult(deltaTime(), mult(div(getVar("Dash Distance"), getVar("Dash Time")), add(0.5, div(getSpriteVar("Player", "Dash Left"), getVar("Dash Distance")))))),
                ifBlock(gThan(functionValue("step"), getSpriteVar("Player", "Dash Left")), setFunctionValue("step", getSpriteVar("Player", "Dash Left"))),
                mlMove(getVar("Active Character"), "Player", mult(cos(getSpriteVar("Player", "Dash Angle")), functionValue("step")), mult(-1, mult(sin(getSpriteVar("Player", "Dash Angle")), functionValue("step")))),
                changeSpriteVarBy("Player", "Dash Left", mult(-1, functionValue("step"))),
                changeSpriteVarBy("Player", "Afterimage", deltaTime()),
                ifBlock(
                    gThan(getSpriteVar("Player", "Afterimage"), getVar("Afterimage Gap")),
                    setSpriteVar("Player", "Afterimage", 0),
                    makeClone("Player"),
                ),
            ),
            spriteEffect("Player", "ghost", 0),
            setSpriteVar("Player", "Dashing", false),
            // Come out of the dash already running, then sprint while you keep moving ("Player: Sprint and Stamina").
            setSpriteVar("Player", "Vel X", mult(cos(getSpriteVar("Player", "Dash Angle")), mult(getVar("Walk Speed"), add(1, div(getVar("Sprint Bonus"), 100))))),
            setSpriteVar("Player", "Vel Y", mult(-1, mult(sin(getSpriteVar("Player", "Dash Angle")), mult(getVar("Walk Speed"), add(1, div(getVar("Sprint Bonus"), 100)))))),
            setSpriteVar("Player", "Sprinting", true),
            setSpriteVar("Player", "Still Time", 0),
        ),
    ),
);

// Afterimages: a fading copy left behind during a dash.
whenClone("Player",
    spriteLayer("self", -1),
    spriteEffect("self", "brightness", 40),
    spriteEffect("self", "ghost", 50),
    repeat(8,
        spriteChangeEffect("self", "ghost", 6),
        wait(0.03),
    ),
    deleteClone(),
);

// ---------- Sprint and stamina ----------
// Dash (button, Shift) starts a sprint at +"Sprint Bonus"; see "Player: Sprint and Stamina".
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        callFunction("Player: Sprint and Stamina"),
    ),
);

defineFunction(
    "Player: Sprint and Stamina",
    [],
    // After a dash the player sprints in any direction, through turns, until there is no movement input for
    // "Sprint Grace" seconds or stamina runs out.
    ifBlock(
        equal(getSpriteVar("Player", "Sprinting"), true),
        ifBlock(
            equal(getSpriteVar("Player", "Moving"), true),
            setSpriteVar("Player", "Still Time", 0),
            mlChangeResource("stamina", getVar("Active Character"), mult(-1, mult(getVar("Sprint Stamina Per Second"), deltaTime())), "cost"),
            setVar("Last Stamina Use", timer()),
            "else",
            changeSpriteVarBy("Player", "Still Time", deltaTime()),
            ifBlock(gThan(getSpriteVar("Player", "Still Time"), getVar("Sprint Grace")), setSpriteVar("Player", "Sprinting", false)),
        ),
        ifBlock(not(gThan(activeTeamStats("stamina", "active"), 0)), setSpriteVar("Player", "Sprinting", false)),
    ),
    ifBlock(
        equal(getSpriteVar("Player", "Sprinting"), true),
        setSpriteVar("Player", "Speed Boost", add(1, div(getVar("Sprint Bonus"), 100))),
        "else",
        setSpriteVar("Player", "Speed Boost", 1),
    ),
    // After a short pause, every main member refills stamina by their own stamina regen stat (per second).
    ifBlock(
        and(not(equal(getSpriteVar("Player", "Dashing"), true)), and(not(equal(getSpriteVar("Player", "Sprinting"), true)), gThan(sub(timer(), getVar("Last Stamina Use")), getVar("Stamina Regen Delay")))),
        callFunction("Player: Restore Stamina", activeTeamCharacter("main 1")),
        callFunction("Player: Restore Stamina", activeTeamCharacter("main 2")),
        callFunction("Player: Restore Stamina", activeTeamCharacter("main 3")),
    ),
);

defineFunction(
    "Player: Restore Stamina",
    ["character"],
    ifBlock(
        and(not(equal(functionValue("character"), "")), lThan(activeTeamStats("stamina", functionValue("character")), activeTeamStats("max_stamina", functionValue("character")))),
        mlChangeResource("stamina", functionValue("character"), mult(activeTeamStats("stamina_regen", functionValue("character")), deltaTime())),
    ),
);

// ---------- Basic attack rhythm ----------
// Attack speed is 100% plus the character's "attack_speed" from effects. The time between swings is
// "Basic Base Interval" ÷ (attack speed / 100), so it stays constant while you attack.
defineFunction(
    "Player: Basic Timing",
    [],
    setVar("Attack Speed", add(100, mlEffectiveStat("attack_speed", getVar("Active Character")))),
    ifBlock(lThan(getVar("Attack Speed"), 10), setVar("Attack Speed", 10)),
    setVar("Basic Interval", div(getVar("Basic Base Interval"), div(getVar("Attack Speed"), 100))),
);

// Stages run 1, 2, 3 in order at that steady rhythm. A press too soon is remembered and swung on time.
defineFunction(
    "Game: Basic Attack",
    [],
    callFunction("Player: Basic Timing"),
    ifBlock(
        lThan(sub(timer(), getVar("Last Basic")), getVar("Basic Interval")),
        setVar("Basic Queued", true),
        "else",
        setVar("Basic Queued", false),
        setFunctionValue("stages", mlSkillData(getVar("Active Character"), "basic", "combo")),
        ifBlock(not(gThan(functionValue("stages"), 0)), setFunctionValue("stages", 1)),
        ifBlock(
            gThan(sub(timer(), getVar("Last Basic")), getVar("Combo Reset")),
            setVar("Basic Stage", 1),
            "else",
            setVar("Basic Stage", add(mod(getVar("Basic Stage"), functionValue("stages")), 1)),
        ),
        setVar("Last Basic", timer()),
        callFunction("Game: Use Skill", "basic"),
    ),
);

// Swings a queued basic attack, and keeps swinging while the basic button or Space is held.
whenBroadcast(
    "World",
    waitUntil(equal(getVar("Scene"), "World")),
    whileBlock(
        equal(getVar("Scene"), "World"),
        callFunction("Player: Basic Timing"),
        ifBlock(
            and(
                not(lThan(sub(timer(), getVar("Last Basic")), getVar("Basic Interval"))),
                or(equal(getVar("Basic Queued"), true), or(spritePressed("ui-skill-basic"), keyPressed("space"))),
            ),
            callFunction("Game: Basic Attack"),
        ),
    ),
);
