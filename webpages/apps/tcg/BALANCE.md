# Starter deck balance and card expansion

`tcg-cards.json` is the source for card rules, displayed effect text, and both
40-card templates. The district is included in 40; each preset's `deck` has 39
cards, including its leader. Maximum two copies of a card. Synergy does not restrict deck eligibility. Keep Avery's character
card unchanged during this refinement; his deck may change.

## Deck intent

- **Radiant Vanguard:** Light / Water / Fire, with a small Wind package for
  Ceresara. Healing, equipment search, ally attacks and optional paid draws.
  Fewer weapons keep healing and tutoring from also dominating damage growth.
- **Tempest Constructs:** Water / Wind / Shadow. Three-construct limit, Charged
  setups, INT-based area damage, repeat actions through paid discard, and
  equipment recovery. Wind and Shadow locations cost 1 matching mana + 1
  Colorless; Mirror Foundry costs Water + Shadow. These restrictive colored costs
  trade flexibility for enough tempo to develop a board alongside paid effects.

Kaden's channel restores 2 HP to himself. His district can grant a 3-point shield
for 1 Water, once per turn. Charlotte trades one discarded card and mana for two
draws. Construct generators cap their own player's facedown constructs at three;
Lux's attacking minions are a different card identity and are not counted.

## New cards

| Number | Card | Purpose |
| --- | --- | --- |
| 080 | Ceresara | Cleanse and heal self plus one ally; first healing trigger generates Light |
| 081 | Purifying Gale | Light/Wind skill; cleanse wearer and leader, heal wearer after attacking |
| 082 | Storm Conductor | Charged setup; paid damage and shield when targeting a Charged enemy |
| 083 | Undertow Relay | After using an action, pay mana and discard to ready and draw, once per turn |
| 084 | Echo Capacitor | Optional paid draw, Water generation and leader healing when a construct falls |
| 085 | Reclamation Dock | Discard equipment and pay mana to draw two and build a construct |
| 086 | Purification Grove | Wind production with optional paid leader healing |

Ceresara uses C20's alter-form marker; preserve Lux's base form. Card IDs remain
stable for imports, saves and online rooms. All effects use existing shared
engine primitives and generated text bindings; no card-specific UI logic.

## Pressure and survival

Weapons gain up to **2 permanent ATK after an attack**, once per attached source
per turn, capped at **12 current ATK**. Selected attacking skills gain **1**,
capped at **10 current ATK**. Formula-based clamping prevents overshooting a cap;
existing higher ATK is not reduced. Skills and weapons can each trigger on the
same attack. This growth happens after damage, preparing later attacks.

Mana Conduit and Storm Rod provide 2 INT. Shadow Severance has +2 damage and
ignores 2 DEF. Kiara's pulse deals floor(INT / 2 - 1), clamped 1–3, to enemy
characters; Tempest Cascade deals floor(INT / 4), clamped 1–2. Districts and
locations are excluded from `all-enemies`.

Aegis adds 2 DEF, heals 2 and shields 2 on equip. Seal Ring adds 1 DEF / 1 INT,
heals 1 and shields 1. Memory and Echo Capacitor add 1 DEF / 1 INT and heal 1.
Tide Ward and Root Guard add 2 DEF and heal 2. Costs account for these stronger
bonuses; mandatory colored mana still cannot be substituted.

## Verification

Run from the repository root:

```sh
node --test tests/test-tcg-ceresara.mjs tests/test-tcg-future-effects.mjs tests/test-tcg-mana-payment.mjs tests/test-tcg-polish.mjs
node scripts/tcg-balance-audit.mjs /tmp/tcg-balance.json
```

The audit uses twelve fixed shuffle seeds and both starting seats (24 games),
standard AI, a 36-turn limit and a 600-action safety limit. It refreshes optional
paid reactions before each decision, matching play. The earlier refinement sample
finished **12–12**, all games completed, average **14 turns**, no rejected actions.
This is regression evidence, not proof of equal human-play win rates. Keep human
results in the in-game balance notebook and review damage, costs and starting-seat
advantage together. Do not adjust cards merely to preserve a particular seed score.


## Element-role expansion

See `ELEMENTS.md` for the sixteen revised characters and new skills 087–088.
Radiant Vanguard trades one Wellspring and Root Guard for two Dawn Accords.
Tempest Constructs adds Alteria in place of Carla, and trades Mana Shear and one
Memory Crystal for two Riptide Sigils. Both remain legal 40-card decks with at
most two copies; synergy is advice, not an eligibility condition. The new fixed
24-game sample finished 11–13, no unfinished games or rejected actions, average
14.875 turns. Preserve the separate older sample as history, not a current claim.


## Codex, Mage and Sage expansion

See `CODEX.md`. Cards 089–105 add one-shot Mage spells, shared Sages, stat-based
and escalating attacks, random area damage and whole-field attacks. Dawn Accord
is now Mage; Riptide Sigil is Sage. Both presets showcase the new modes and remain
legal at forty cards with at most two copies. Sages sit to the right of DP and do
not attack, block or receive damage. They can be dispelled. Fixed-seed AI samples
remain smoke evidence rather than proof of equal human-play win rates.

## Recent area skill refinement

World Ripple costs 2 colorless + 2 Water and deals half the user's INT (minimum 2, maximum 4), ignoring DEF, to both fields. It remains a deliberate friendly-fire risk rather than an inconsequential fixed 1-damage sweep. Chaos Bloom retains its 2 colorless + 1 Wind cost and two random distinct enemy targets, but now deals half INT (2–4), ignoring DEF, so armor does not routinely erase the whole attack. Both use shared formulas and generated rules text.

Verification: all 24 fixed-seed standard-AI games completed (Radiant Vanguard 15, Tempest Constructs 9; mean 14.1 turns). This small regression sample shows a Vanguard lean; it is not evidence of equal human win rates. No preset composition was changed in this refinement.

## Tempest support refinement — December 9

No new paragraphs or ability entries. Kaden, Kiara, their awakening cards, and both deck lists are unchanged.

| Card | Existing value adjusted |
| --- | --- |
| Lucy | HP 8 → 10 |
| Atlas | Colorless cast cost 4 → 3; Aquia Barrier shield 4 → 5 |
| Charlotte | Forbidden Memory draw 2 → 3, retaining its mana/discard costs and turn limit |
| Alteria | HP 10 → 12; Tidal Recall Water cost 3 → 2, retaining rest and target restrictions |
| Storm Conductor | Grounded Arc damage 3 → 4, still requiring Charged |
| Echo Capacitor | Existing construct-defeat leader heal 1 → 2, retaining payment and turn limit |

The local 24-match audit finished 14–10 before and 12–12 after, with no unfinished games or rejected actions; mean turns changed from 14.25 to 13.5. Treat this as a limited regression sample, not proof of human balance. Generated rules remain bound to their mechanic values; Alteria’s authored sentence also reflects its lower cost.

## Named constructs and starter variety

Both templates retain 40 cards including one leader and one district, with no more than two copies. Radiant Vanguard exchanges a second Marin for Josh and a second Fire location for Radiant Strike: 12 characters, 12 attack Skills, 3 Mage cards, 7 locations, 5 equipment, 1 district. Tempest exchanges a second Mana Conduit for Carla, a second Riptide Sigil for Shadow Severance, and a second Mirror Refuge for Gale Lance: 11 characters, 12 attack Skills, 3 Mage/Sage cards, 7 locations, 6 equipment, 1 district. The extra attack choices support early action without making every Skill a spell or requiring a weapon first.

Named bodies remain facedown: Ice Echo, Light Avatar, Gale Sprite, Mirror Guard, Salvage Guard. Mirror Guard gains 1 Shield after blocking, once per turn; Salvage Guard has 4 HP and returns 1 Water on defeat. These are normal data-defined construct abilities, not special engine cases. Kaden and Kiara’s character stats/costs are unchanged. The 24-match local sample completed 12–12, mean 13.625 turns, no rejected actions. Human results remain the stronger guide to balance.

## Card-fit and starter rebalance — December 9 (later)

Rules text on every card now stays in the lower half of the card (see “Compact printed reminders” in ABILITIES.md). To fit, Tempest Cascade (074) and Storm Conductor (082) no longer carry the `combat-mastery` after-attack ATK growth; their other abilities are unchanged.

Before this pass, the standard-AI audit (32 seeds, 64 games) favoured Radiant Vanguard 40–23 (one unfinished game). Vanguard mostly won by defeating Tempest’s district. Changes:

| Deck / card | Change |
| --- | --- |
| Radiant Vanguard | −1 Pyrus, +1 Josh (now 2); −1 Dawnfire Oath, +1 Ember Mark |
| Tempest Constructs | −2 Echo Capacitor, +1 Mana Conduit (now 2), +1 Ward Breaker; −1 Deflecting Edge, +1 Black Ice Seal; −1 Undertow Relay, +1 Shadow Severance (now 2) |
| Tempest Aquia Bastion (district) | DEF 1 → 2 |
| Kiara | Ability renamed “Electrostasis Pulse” (was mislabelled “Charged”); rules unchanged |

Both lists remain 39 cards plus the district, with at most two copies. The same 64-game sample (`node scripts/tcg-balance-audit.mjs out.json standard 32`) now finishes 29–35 (Vanguard–Tempest), mean 14.9 turns, with no unfinished games or rejected actions; each deck wins from both seats. As before, this is AI regression evidence, not a human win-rate claim.

## Starter mana and early defense

- **Radiant Vanguard** adds two Cinder Forges, a second Aquia Harbor and Purifying Charm. It trades Scholar’s Horizon and one copy each of Lux, River and Ceresara for those slots. It now has 10 locations, including three Fire sources. Regnum Academy’s 2 Light bonus starts at 12 total allied INT. Its combat ranks grant +1 DEF at 5 INT, +1 ATK at 8 INT and another +1 DEF at 10 INT. Lux creates one 2 ATK Light Avatar per activation.
- **Tempest Constructs** swaps one Storm Conductor and Black Ice Seal for a second Mirrorwater Refuge and a second Gale Lance. Mirror Verdict replaces Shadow Miasma Lance, and a second Soul Sever replaces Complete Recall. IT Tower starts with 28 HP, 3 DEF and 1 additional Colorless mana per turn. Kaden can build an Ice Pillar for 2 Water and use Frigid Lock to freeze an enemy character for two turns.

Both presets have 40 cards including their district. Before redraws, Avery’s chance of opening with a Fire-producing location rises from 18% to 47%. His chance of opening with any location rises from 79% to 91%.

Across the same 32 seeds and both starting seats, the Standard AI sample moved from 55–9 to 35–28 (Vanguard–Tempest) at the 36-turn audit limit, with zero rejected actions. The remaining game ended in a Tempest win on turn 41 when replayed with a higher limit. An eight-game Tactician sample finished 6–2 for Vanguard.

### Academy Alumni and Construct Overclock

- At 30+ total allied INT, Regnum Academy now gives all allied characters permanent +2 ATK and +2 DEF at the start of each of its controller’s turns.
- At 20+ total allied INT, IT Tower can sacrifice one construct once per turn to give its remaining allied characters +4 ATK and make enemy characters take +2 Water attack damage for the rest of that turn.

The 64-game Standard AI audit finished 33–31 for Vanguard with no unfinished games or rejected actions. Tempest used Construct Overclock 183 times across the sample. The eight-game Tactician sample finished 4–4.

### Ramp, card access and midgame combat

- Radiant Vanguard adds Mana Conduit and a second Field Journal. Study Session rests an ally to draw and add permanent INT, Field Notes trades a card for two draws and permanent INT, and Dawn Tutor can search for a Skill by spending HP. Ember Foundry turns HP into permanent ATK.
- Tempest Constructs adds a second Charlotte, Echo Capacitor, Aquia Harbor and Reclamation Dock. IT Tower produces two Water. Charlotte draws without a mana payment, while Shadow Severance, Tempest Cascade and Storm Rod convert constructs into cards, mana or permanent stats. Kiara can charge the opposing field by resting, and Storm Conductor can hit a Charged target for one Shadow.

In 64 paired Standard AI games, Vanguard and Tempest finished 34–30 with no unfinished games or rejected actions. The previous lists finished 28–36 on the same seeds. Mean match length fell from 14.0 to 11.7 turns. Across turns 5–14, combat and damaging effects defeated 215 characters and constructs, up from 194. The defeat rate per played midgame turn increased on both sides.

### Regnum Legends and Districts' Rally

- **Regnum Legends** brings back Angel’s Benediction and names Avery’s heal after Light Healing. Seeking Light Sphere, the Rune of the Spellcaster, Regnum Infirmary, and Quad 44 Field Notes connect the deck to Avery’s academy years. [Volume 2](https://docs.google.com/document/d/1EcxLmkrS9PAL04ZozTc_x2rnrPfe9kvKuHoIWSBy_Pg), [Volume 3](https://docs.google.com/document/d/1UIgn4NfXDgxeCi0KFMl8shI976_C8MRCk4JtZmhxfdo)
- **Districts' Rally** trades one Atlas for Josh, bringing another IT Agency member alongside Kaden. Supreme Ice Pillar creates a construct whose Needle Style ignores 1 DEF. Kingdom’s Pillars and the I.T.E.R. Research Lab support the construct package through Kaden’s ice magic and IT’s research. [Mystical Legends Notes](https://docs.google.com/document/d/1kd2s1mQsFFxVz2_8pVetnZ5pEd4PcOuvZEDmiBbWUZc), [Volume 3](https://docs.google.com/document/d/1UIgn4NfXDgxeCi0KFMl8shI976_C8MRCk4JtZmhxfdo), [Volume 5](https://docs.google.com/document/d/1iIMOI6HupB1bRMESIIAJJ1qcEaPL9kATXVqatE9_a3c)
- **Location DP** ranges from 1 to 3. The IT Agency Intel Office and Lux Urbis Perimeter pay off early at 1 DP each. Kingdom’s Pillars gives 2 DP for two required elements. District 3 Foundry and the I.T.E.R. Research Lab each cost four mana and give 3 DP. Both starter decks retain ten locations and the race still ends at 12 DP.

The paired Standard AI sample finished 34–30 for Regnum Legends across 64 games, matching the prior lists on the same seeds. Mean match length was 11.4 turns and every duel finished without a rejected action.

### Starter tempo and counterplay

- Regnum Legends runs Fading Tide in place of World Ripple. It attaches for two mana, gives the deck another Water attack, and lets Avery bounce an opposing non-leader character without hitting his own field.
- Districts' Rally trades one Gale Lance and one Shadow Severance for Second Wind and Deflecting Edge. Second Wind readies another ally for one Wind. Deflecting Edge sacrifices a construct to ready and gain DEF, which also powers its DEF-based attack. Both decks retain ten locations.

Across 64 paired Standard AI matches, Regnum Legends won 34 and Districts' Rally won 30. Matches averaged 11.4 turns with no unfinished games or rejected actions.
