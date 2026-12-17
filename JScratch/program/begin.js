// Startup, main menu and asset loading.
// @column Main menu
// These three listeners share a name and run concurrently.
whenBroadcast(
    "Main Menu",
    setVar("Menu Ready", false),
    canvasColor("hsl(0, 0%, 0%)"),
    canvasCostume("", 1),
    createSprite("BG"),
    spriteCostume("BG", "images/menu/BG1-1.svg", 4),
    createSprite("Heroes"),
    spriteCostume("Heroes", "images/menu/BG1-3.svg", 2.2),
    goFront("Heroes"),
    createSprite("Logo"),
    spriteCostume("Logo", "/images/mlg-assets/mlg-logo.png", 1),
    goFront("Logo"),
    createSprite("Overlay"),
    spriteCostume("Overlay", "images/menu/BG1-2.svg", 4),
    goFront("Overlay"),
    createSprite("Start Button"),
    spriteCostume("Start Button", "images/menu/BG1-5.png", 1),
    goFront("Start Button"),
    moveTo("Heroes", 75, 0),
    spriteCoordinateMode("Start Button", "screen"),
    coordinatePlane("Start Button", "left", "bottom"),
    moveTo("Start Button", 125, 60),
    spriteCoordinateMode("Logo", "screen"),
    coordinatePlane("Logo", "left", "top"),
    moveTo("Logo", 125, 75),
    ifBlock(
        isMobile(),
        spriteCoordinateMode("Logo", "world"),
        spriteCoordinateMode("Start Button", "world"),
        moveTo("Logo", 0, 80),
        moveTo("Start Button", 0, -110),
        moveTo("Heroes", 0, -15),
        spriteSetSize("Heroes", 0.9),
    ),
    phaseIn(0.3),
    setVar("Menu Ready", true),
    makeSound("mlt", "/images/mlg-assets/Music/ML-Theme.mp3"),
    setPitch("mlt", 5),
    playSound("mlt"),
    repeatUntil(
        not(equal(getVar("Scene"), "Main Menu")),
        ifBlock(
            isMobile(),
            glideTo("Heroes", 5, -20, 0.4),
            glideTo("Heroes", 0, -15, 0.4),
            "else",
            glideTo("Heroes", 80, 5, 0.4),
            glideTo("Heroes", 70, -5, 0.4),
        ),
    ),
);

whenBroadcast(
    "Main Menu",
    waitUntil(getVar("Menu Ready")),
    wait(0.7),
    repeatUntil(
        not(equal(getVar("Scene"), "Main Menu")),
        ifBlock(
            equal(touchingMouse("Start Button"), true),
            spriteEffect("Start Button", "brightness", 60),
            spriteSetSize("Start Button", 1.1),
            ifBlock(
                equal(keyPressed("leftclick"), true),
                setVar("Scene", "World"),
                broadcast("Leave Main Menu"),
            ),
            "else",
            spriteEffect("Start Button", "brightness", 0),
            spriteSetSize("Start Button", 1),
        ),
    ),
);

whenBroadcast(
    "Main Menu",
    createSprite("Line"),
    spriteCostume("Line", "images/menu/BG1-4.svg", 1),
    moveTo("Line", -400, -400),
    makeSpriteVar("Line", "Size"),
    setSpriteVar("Line", "Size", 0),
    waitUntil(getVar("Menu Ready")),
    repeatUntil(
        not(equal(getVar("Scene"), "Main Menu")),
        withoutScreenRefresh(
            repeat(
                25,
                changeSpriteVarBy("Line", "Size", 0.02),
                wait(0.08),
                makeClone("Line"),
            ),
        ),
        withoutScreenRefresh(
            repeat(
                25,
                changeSpriteVarBy("Line", "Size", -0.02),
                wait(0.08),
                makeClone("Line"),
            ),
        ),
    ),
);

// Transition from a separate listener so cancelling Main Menu does not cancel
// the fade and cleanup themselves. Stop particles before taking the fade snapshot.
whenBroadcast(
    "Leave Main Menu",
    stopScripts("Main Menu"),
    stopScripts("Line"),
    setVar("Menu Ready", false),
    phaseOut(0.3),
    stopSound("mlt"),
    deleteAllSprites(),
    broadcast("World"),
);

whenClone(
    "Line",
    moveTo("self", -300, mult(round(randomNum(-35, 3)), 10)),
    setSpriteVar("self", "Size", add(getSpriteVar("self", "Size"), randomNum(0, 0.2))),
    spriteSetSize("self", getSpriteVar("self", "Size")),
    ifBlock(
        gEqThan(spriteY("self"), -200),
        spriteEffect("self", "brightness", mult(div(abs(spriteY("self")), 100), 15)),
        "else",
        spriteEffect("self", "brightness", mult(div(abs(spriteY("self")), -100), 15)),
    ),
    direction("self", 335),
    repeatUntil(
        or(gThan(spriteX("self"), 280), not(equal(getVar("Scene"), "Main Menu"))),
        moveBy("self", mult(mult(div(17, 0.02), deltaTime()), cos(20)), mult(mult(div(17, 0.02), deltaTime()), sin(20))),
    ),
    deleteClone(),
);

whenStart(
    canvasSize(640, 360),
    loadPlayerData(),
    loadActiveTeamStats(),
    setVar("Team Stats Ready", true),
    makeVar("Menu Ready"),
    setVar("Menu Ready", false),
    makeVar("Scene"),
    setVar("Scene", "Main Menu"),
    createSprite("Torch"),
    spriteCostume("Torch", "images/menu/torch_full.png", 0.5),
    spriteEffect("Torch", "ghost", 100),
    phaseIn(0.3),
    wait(1),
    phaseOut(0.3),
    deleteSprite("Torch"),
    broadcast("Main Menu"),
);

// @column Assets and loading
// Loading: every image the arena uses is loaded and decoded before it is needed, so nothing pops in or stutters
// on first use (most noticeable on phones). Loading starts as soon as the game launches, while the menu is up;
// World shows a loading screen only if something is still on its way.

whenStart(
    setVar("Assets Ready", false),
    setVar("Assets Loading", false),
    // Phones with very dense screens: draw at most 2 pixels per device pixel. Pixel art stays sharp and each frame
    // costs far fewer pixels, which keeps the game smooth.
    ifBlock(isTouchScreen(), setMaxPixelRatio(2)),
    waitUntil(equal(getVar("Team Stats Ready"), true)),
    callFunction("Loading: Preload"),
);

// ====================================================================================================
// What to load. Add new art here (paths, or framePaths for numbered animation frames).
// ====================================================================================================

defineFunction(
    "Loading: Preload",
    [],
    ifBlock(
        not(equal(getVar("Assets Loading"), true)),
        setVar("Assets Loading", true),
        // Direct World starts must initialize the party before fetching its skills and artwork.
        ifBlock(not(equal(getVar("Team Stats Ready"), true)),
            loadActiveTeamStats(),
            setVar("Team Stats Ready", true),
        ),
        // Skill records give the button icons; the team's images are collected into the list "Preload Team".
        mlLoadSkills(),
        makeList("Preload Team"),
        callFunction("Loading: Team Images", activeTeamCharacter("main 1")),
        callFunction("Loading: Team Images", activeTeamCharacter("main 2")),
        callFunction("Loading: Team Images", activeTeamCharacter("main 3")),
        preloadImages([
            // Arena and shared sprites
            "images/world/arena-floor.png",
            "images/world/training-dummy.png",
            "images/world/common/shadow.png",
            "images/world/common/hitbox.png",
            framePaths("images/world/common/enemy_warn_{n}.png", 3),
            framePaths("images/world/common/enemy_strike_{n}.png", 3),
            // Avery
            framePaths("images/world/avery/idle_down_{n}.png", 6),
            framePaths("images/world/avery/fx/swing_{n}.png", 4),
            framePaths("images/world/avery/fx/slash_{n}.png", 4),
            framePaths("images/world/avery/fx/bolt_{n}.png", 3),
            framePaths("images/world/avery/fx/burst_{n}.png", 4),
            framePaths("images/world/avery/fx/orb_{n}.png", 4),
            framePaths("images/world/avery/fx/field_bloom_{n}.png", 3),
            framePaths("images/world/avery/fx/field_sway_{n}.png", 6),
            framePaths("images/world/avery/fx/beam_long_{n}.png", 3),
            framePaths("images/world/avery/fx/impact_{n}.png", 4),
            framePaths("images/world/avery/fx/nova_{n}.png", 6),
            framePaths("images/world/avery/fx/spear_{n}.png", 3),
            framePaths("images/world/avery/fx/spark_{n}.png", 4),
            framePaths("images/world/avery/fx/aqua_{n}.png", 4),
            framePaths("images/world/avery/fx/goddess_{n}.png", 4),
            // Kaden
            framePaths("images/world/kaden/fx/ice_spike_{n}.png", 4),
            framePaths("images/world/kaden/fx/ice_ring_{n}.png", 4),
            framePaths("images/world/kaden/fx/ice_pillar_{n}.png", 4),
            framePaths("images/world/kaden/fx/ice_dagger_{n}.png", 2),
            framePaths("images/world/kaden/fx/ice_cube_{n}.png", 4),
            framePaths("images/world/kaden/fx/ice_burst_{n}.png", 4),
            framePaths("images/world/kaden/fx/ice_beam_{n}.png", 3),
            framePaths("images/world/kaden/fx/frost_storm_{n}.png", 6),
            // Kiara
            framePaths("images/world/kiara/fx/claw_{n}.png", 4),
            framePaths("images/world/kiara/fx/shock_ring_{n}.png", 4),
            framePaths("images/world/kiara/fx/volt_pulse_{n}.png", 6),
            framePaths("images/world/kiara/fx/volt_aura_{n}.png", 4),
            // The active team: costumes, portraits and every equipped skill icon
            "Preload Team",
        ], "Loading Progress"),
        setVar("Assets Ready", true),
    ),
);

// Adds a character's costume, portrait and equipped skill icons to the list "Preload Team".
defineFunction(
    "Loading: Team Images",
    ["character"],
    ifBlock(
        not(equal(functionValue("character"), "")),
        addToList("Preload Team", characterInfo(functionValue("character"), "costume")),
        addToList("Preload Team", characterInfo(functionValue("character"), "profile_image")),
        addToList("Preload Team", mlSkillData(functionValue("character"), "basic", "icon")),
        addToList("Preload Team", mlSkillData(functionValue("character"), "special1", "icon")),
        addToList("Preload Team", mlSkillData(functionValue("character"), "special2", "icon")),
        addToList("Preload Team", mlSkillData(functionValue("character"), "technical", "icon")),
        addToList("Preload Team", mlSkillData(functionValue("character"), "ultimate", "icon")),
    ),
);

// ====================================================================================================
// Loading screen: shown by World until everything above is ready
// ====================================================================================================

defineFunction(
    "Loading: Wait For Assets",
    [],
    ifBlock(
        not(equal(getVar("Assets Ready"), true)),
        uiGlassPanel("ui-loading-panel", 0, 0, 4000, 4000, 0, { tint: "rgba(10,12,18,.97)", coordinateMode: "screen", layer: 20000 }),
        coordinatePlane("ui-loading-panel", "middle", "middle"),
        uiLabel("ui-loading-text", 0, 14, 200, "Loading…", 9, "center", "#ffffff", { coordinateMode: "screen", layer: 20001 }),
        coordinatePlane("ui-loading-text", "middle", "middle"),
        uiManaBar("ui-loading-bar", 0, 0, 160, 4, mult(getVar("Loading Progress"), 100), 100, "", "#ffd66b", "", { coordinateMode: "screen", layer: 20001 }),
        coordinatePlane("ui-loading-bar", "middle", "middle"),
        // Opening World directly (without the menu) starts the loading here.
        callFunction("Loading: Preload"),
        waitUntil(equal(getVar("Assets Ready"), true)),
        spriteHide("ui-loading-panel"),
        spriteHide("ui-loading-text"),
        spriteHide("ui-loading-bar"),
    ),
);
