# Two test decks

There are exactly two built-in templates. Each contains 39 selected cards including one Leader, plus one District. The Leader and District begin in play; the draw pile starts with 38 cards before the opening draw. Each other included card has two copies. New saved decks must choose one of these templates and remain editable afterward. Existing personal decks are preserved.

| Template | Leader / District | Characters including Leader | Locations | Skills | Equipment |
| --- | --- | ---: | ---: | ---: | ---: |
| Radiant Vanguard | Avery / Regnum Academy | 11 | 8 | 10 | 10 |
| Tempest Constructs | Kaden / Tempest Aquia Bastion | 11 | 8 | 10 | 10 |

The District is the remaining card in each 40-card deck.

Radiant Vanguard uses Light, Water and Fire. Avery rests to generate Light and heal himself and an ally. Each allied attack while he rests spends one Light to draw; this is not limited to once per turn. Lux makes fragile 1-ATK allies that support this draw engine. Pyrus, skills and weapons provide the later damage. Equipment and location tutors improve consistency without summoning expensive characters for free.

Tempest Constructs uses Water, Wind and Shadow. Kaden, Ceresara and equipment turn deck cards into defensive bodies with zero ATK. Kiara and Tempest Cascade spread damage and Charged stacks; Water attacks consume five stacks for five bonus damage. Lucy finds skills, while Charlotte and Shadow cards sustain the hand. Construct creation consumes actual deck cards and costs mana, so blockers compete with offensive effects.

Most characters are single-element. Avery is Light/Water, Kaden is Water/Wind and Kiara is Water/Wind/Shadow. The mixed Tempest Cascade skill can attach only where both Water and Wind are in the host's cost. Ability costs may require other available mana without changing a character's identity.

## Pacing and costs

- A player may play one Location from hand per turn. Effects that put cards directly into play are separate.
- Districts each produce four mana: two Colorless and two thematic colored mana. Both have 24 HP and 1 DEF.
- Included Locations normally cost three mana, produce one colored mana and provide two DP. Ember Foundry costs four, produces two Fire and has only five HP. This allows Pyrus to be played without requiring both Foundry copies first.
- Basic attack-skill bonuses are one or two instead of three or four. Equipment generally adds one stat. Strong multi-target attacks and reactions carry costs or require resting.
- Radiant's low-defense offensive bodies can exploit openings; Tempest's constructs absorb ordinary attacks but take full effect damage.

## Validation baseline

Run `node scripts/tcg/simulate-test-decks.mjs 24` from the repository root. The checked-in baseline uses 24 shuffle seeds with both starting players, the same local planner on both sides, lookahead disabled, a 20-candidate evaluation cap and a 50-turn horizon. See `scripts/tcg/balance-baseline.json` for every seed and outcome.

Before removing Avery’s once-per-turn attack-draw limit, the 48-game result was 24 Radiant wins, 23 Tempest wins and one game reaching the turn horizon, averaging 19.3 turns. This is a reproducible smoke test, not a claim of perfect balance or human win rates. Further testing should track whether the healing/construct loops stall games, whether Charged reactions become too reliable, and how often either deck misses its early elemental sources.

New cards 072–075 are Dawnfire Oath, Dawn Lens, Tempest Cascade and Storm Rod. They use the existing native type icon artwork rather than additional generated images.
