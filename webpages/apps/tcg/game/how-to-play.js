// How to Play: the single source for the in-game guide (Menu → How to Play) and for
// HOW-TO-PLAY.md (regenerate with: node scripts/tcg-how-to-play.mjs). Keep it current
// with the rules: it is also the reference for how the game works when planning changes.
// Text may use [Bracket] terms; the formatter colours them and links effect help.
export const howToPlay=[
 {title:'The goal',paragraphs:[
  'Mystical Legends is a two-player card battle. Each player has a leader character and a district already in play. You win the moment any one of these happens:',
  '• You defeat the opposing leader. • You destroy the opposing district. • You control 12 District Points (DP) or more.',
  'Each active location contributes its printed District Points. Locations give 1 to 3 DP, and some characters add DP while resting. A destroyed location stops contributing.'
 ]},
 {title:'Setting up',paragraphs:[
  'A deck is 40 cards: your district plus 39 cards that include your leader, with at most two copies of any card. Constructs are made by card effects and cannot be put in a deck.',
  'Your leader and district start in play. Shuffle the other 38 cards, draw seven, and the rest is your draw pile. If Opening Redraw is on, each player may send back any opening cards once and draw replacements.',
  'The starting player skips their first draw. After that, both players draw one card at the start of each turn. An empty deck just skips the draw.',
  'Two ready-made decks are listed under "Decks" below. Each has a leader, a district and a plan.'
 ]},
 {title:'Your turn',paragraphs:[
  '1. Turn start: last turn’s unspent mana is gone, then your district and every location you own (active or destroyed) produce their mana. Effects that tick at turn start (such as [Burn] and [Poison]) happen, then you draw.',
  '2. Main phase, in any order: play characters, attach skills, equip equipment from your armory, cast Mage and Sage spells, play one location from hand, use abilities and attack with each ready character once.',
  '3. End your turn with End Turn in Board State. It needs two taps: the first turns it amber, the second ends the turn. With keyboard shortcuts on, press E twice.',
  'Open Actions in Board State to see cards you can play, attacks you can start, and abilities you can use this turn. Choosing Actions again returns to the battlefield. An action that needs a target or another choice opens the matching card controls.',
  'Against the computer you can take back your own moves this turn with ↶ Undo in Board State (or Ctrl/Cmd+Z). Undo is cleared when the computer acts or when a move draws, shuffles or rolls dice.'
 ]},
 {title:'Mana and costs',paragraphs:[
  'Mana comes in seven colours: [Light], [Shadow], [Fire], [Water], [Wind], [Earth] and [Colorless]. Your district produces its printed mana each turn, and each location adds its own, even after the location is destroyed. New locations start producing next turn.',
  'Coloured costs need mana of that colour. [Colorless] costs can be paid with any colour. With Pay automatically enabled, press the action button to spend the suggested mana. Choose any required cards or sacrifices first. Turn Pay automatically off in Settings to pick the mana yourself. Unspent mana lasts until your next turn begins.',
  'Some characters make extra mana by resting, and some cards create mana when something happens.'
 ]},
 {title:'Card types',paragraphs:[
  'Characters fight, block and use abilities. Your leader is a character; if it is defeated you lose. A character attacks only with a printed attack, an attached attack skill, or an attack printed on its equipment. There is no default attack.',
  'Skills attach to one of your characters whose cost includes every coloured element of the skill (colorless gives no element). Attached skills add attacks and abilities. Mage skills are cast, resolve once and go to the discard. Sage skills stay in play between the fields, affect both sides and cannot attack, block or be hit. Awakening skills attach only to the named character, once per match.',
  'Equipment goes into your armory for free when played; you pay its printed cost when you equip it to a character. Each character can wear one weapon and one artifact. If the wearer is defeated or unequipped, the equipment returns to its owner’s armory and must be paid for again.',
  'Locations are played from hand, at most one per turn. While active they give DP and they always produce mana. Locations can block, can hold abilities and reactions, and some have attacks (locations never rest when they attack).',
  'Districts start in play and never move. Each produces mana every turn and has a governing effect (for example "your characters gain +1 DEF"). If your district is destroyed you lose.',
  'Constructs are facedown units made by effects, usually from the top cards of your deck. They block and sometimes attack. Many cards can sacrifice a construct as a cost.'
 ]},
 {title:'Attacking and blocking',paragraphs:[
  'Choose a ready character (or a location with an attack), choose one of its attacks, pay any attack cost, and declare it. Attacking rests a character until its owner’s next turn. Resting characters cannot block unless their card says so.',
  'Choose a ready card to block. Each card’s first block each opposing turn is free. That same card can block later attacks for 1 [Colorless], then 2, then 3, and so on. Another card starts at zero. A single attack still needs a different card for each hit.',
  'If nobody can block, the district takes the hit. A [Marked] card still takes its required hit if it cannot block. These forced hits do not spend mana or trigger blocking abilities.',
  'Paid actions show how much mana you would have left. The values follow your choices when you pick mana manually.',
  'Damage from an attack is its damage minus the recipient’s DEF (never below zero). Shield is used up before HP. Guard and similar effects reduce damage while defending. Effect damage (for example [Burn] ticks) ignores DEF.',
  'Targeted attacks hit one enemy character or location you choose. Select its card or press Hit on the target screen. The attack pays its cost and resolves immediately, including any [Crit] roll, without a blocker. If you choose mana manually, the hit lands when you confirm payment. Leaders and districts cannot be chosen.',
  '[Invisible]: opponents cannot choose the affected card for a targeted attack or ability. Neither player can return it to hand. Allies may still choose it for support, it can still block, and untargeted area or random effects still hit it. It lasts 2 turns unless the source says otherwise.',
  '[Marked]: while a character or location is [Marked], an incoming attack must hit it first, before any other card it could reach. It works as a taunt on your own card, or as a way to choose which enemy your next hit lands on. Targeted attacks must also pick a [Marked] card if there is one. Leaders and districts are never forced this way; only an [Unblockable] effect could send damage straight to them.',
  'Area attacks hit every marked recipient without blockers; random patterns choose their recipients when declared. [Crit] attacks roll a visible die and add the result. Overcharge pays extra mana for extra damage, and Resonance adds damage when you follow one element with another in the same turn.'
 ]},
 {title:'Abilities, reactions and resting',paragraphs:[
  'Activated abilities are used from the card’s menu. In the open card, each ability you can use sits in its own box with one line telling you what it costs, how often it works and whether it works while resting. If it asks you to choose something, the steps are numbered: pick the options (1), then press the ability’s button (2). Abilities that cannot be used right now show why. Most are once per turn. Some say "Rest self" as part of the cost; any other ability still works while its card rests unless the card says otherwise.',
  'Automatic abilities trigger by themselves: on summon, at turn start or end, on attack, after attacking, on block, when damaged or healed, when a card is defeated, when equipped, and more. "While this card is in play" abilities are always-on auras.',
  'Some automatic abilities are optional and cost mana, such as Avery’s "after an ally attacks, you may pay 1 [Light] to draw 1 card". When one can trigger, the panel says "Player 1 can take an action." with a button named for it (for example "Draw 1 card · 1 [Light]") and a Skip button.',
  'Resting: an ability can be set to work only while its card rests, or never while it rests. A rested character readies again at the start of its owner’s turn.'
 ]},
 {title:'Effects in [brackets]',paragraphs:[
  'Bracketed effects sit on cards as pills. They have stacks (strength) and a duration in turns, unless they are permanent. Tap an effect anywhere to read exactly what it does.',
  'Damage over time: [Burn] and [Scorch] tick at the start of the card’s turn; [Poison] loses HP every turn and never wears off by itself; [Bleed] makes every attack hit deal extra damage.',
  'Control: [Frozen] stops attacking and abilities; [Blind] stops attacking; [Ice] and [Midnight Frost] stop blocking; [Rooted] cannot rest, so it cannot attack or use abilities that rest it, but it can still block; [Silence] stops a card’s abilities from being used or triggering, including its auras.',
  'Weakening and marking: [Armor Break] removes 2 DEF per stack; [Marked] must be hit first by incoming attacks; [Charged] stacks to 5 and powers Water and Wind combos.',
  'Buffs include [Attack Up], [Defense Up], [HP Increase], [True Light], [Glass], [Enlightened] and Shield. Element auras such as [Water Aura] and [Earth Aura] set up reactions.',
  'In the expanded card view, every stat change also shows as a pill ("+2 ATK", "−1 INT", "+3 HP"). Tap it to see every source: printed value, effects, buffs, equipment, auras, locations and the district.'
 ]},
 {title:'Elements and reactions',paragraphs:[
  'Every card and attack has an element, shown on attacks as "Deal [Fire] ATK + 1". Some attacks use a sub-element such as [True Light], [Lightning], [Glass] or [Ice].',
  'Reactions are abilities that cards hold. They fire when an ally deals damage of one element to an enemy carrying a certain effect:',
  '[True Light]: [Light] damage on [Burn] or [Scorch]. [Lightning]: [Wind] damage on [Charged] spends a stack and strikes the target. [Glass]: [Wind] damage on [Water Aura] gives your attacker [Glass] armour. [Ice]: [Water] damage on [Charged] or [Electrocute]. [Wildfire]: [Wind] damage on a [Burn]ing enemy spreads [Burn] to every enemy character. [Mud]: [Water] damage on [Earth Aura] leaves the target [Rooted] for a turn.',
  'A reaction only works if one of your cards in play holds it (for example Canopy Lookout holds [Wildfire] and The Park holds [Mud]).'
 ]},
 {title:'Decks',paragraphs:[
  'Regnum Legends (Avery · Light / Water / Fire) builds early mana at the Bourn Factory or Atalanta Harbor. At 30 total allied INT, Regnum Academy permanently improves your characters’ ATK and DEF at the start of your turn.',
  "Districts' Rally (Kaden · Water / Wind / Shadow) uses Ice Pillars and Mirror Guards while you build toward 20 total allied INT. Then IT Tower can sacrifice a construct for a teamwide ATK boost and a [Water] weakness on enemy characters this turn.",
 ]},
 {title:'Reading the table',paragraphs:[
  'Your field is at the bottom and the opponent’s at the top. Each card shows HP, ATK, DEF and INT down its side; a small +N means a stat is changed. A red sword under the side stats means the card can still attack this turn.',
  'Tap a card to inspect it. In Card Actions below the stats, choose an action, pick any required cards, then confirm.',
  'Board State shows both fields, incoming attacks and End Turn. Open What to do for a guide to the current turn.',
  'The log records every move. Auto lets the computer choose your moves until you stop it. Settings include computer skill, keyboard shortcuts, block confirmations, move explanations from the computer, and autosave.'
 ]},
 {title:'Ways to play',paragraphs:[
  'VS AI: play the computer at Practice, Standard or Tactician skill. Shared screen: two players on one device, passing it at the covered hand-off screen. Online: create or join a room with a six-character code. Practice: ready-made scenarios that teach one situation at a time.',
  'Card makers can try changes with ▶ Quick Playtest in the card editor, which plays quick computer-vs-computer games with the current cards. Test <card> puts two copies of the card you are editing in both opening hands and decks, then reports how often it was played, attacked, used and triggered, and any effect that failed. New duels use the current website cards. An online room shares one card revision with both players for the full match, including after a reconnect.'
 ]}
];
