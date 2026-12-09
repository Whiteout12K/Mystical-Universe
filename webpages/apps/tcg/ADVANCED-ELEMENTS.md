# Overcharge, Element Resonance and awakenings

These are turn-based adaptations of the ML Game, not copies of its real-time numbers. Lore references: `data/skill-catalog.json` (C1 Enlightened Mode and charged Light skills, C2 Ice Prince and Shadow Miasma, C10 Lightning God Mode and Lightning conversion), and `wiki/char/jane_tee.html` (Herbovir plant magic and Mistywood Armor).

## Rules

- **Overcharge:** an attack may offer an optional extra mana cost for a fixed damage bonus. Choose it in Attack Preview; the regular mana picker pays immediately before declaring the attack. Off is free. There is one optional payment, never repeated stacking. It does not grant another attack.
- **Element Resonance:** an attack can name a preceding element. If the player's immediately preceding attack this turn used that element, add the printed bonus. At most one resonance triggers per player turn. Other attacks update the sequence, including those without resonance. Abilities and mana production do not count as attacks. Only declaration order counts; an attack need not deal damage to prime the next one.
- **Sub-elements:** True Light, Lightning, Glass and Ice are opt-in reactions defined on the inflictor's card or its attached cards. Each chooses an incoming opponent status list (any/all), dealt element and recipient. Statuses are captured before the hit; positive HP damage is required. Attack and elemental ability hits qualify. Reaction outcome damage does not recursively trigger another sub-element reaction. Plant retains its original declaration heal. No sub-element creates a new mana pool.
- **Awakening:** a Skill that attaches only to its named character, even if another character shares its elements. It costs mana, supplies an attack and grants its printed ATK/DEF/INT bonuses while attached. Each character identity may awaken once per player per match. Removing or returning the attachment removes the bonuses but does not refund that use. Kiara can awaken as a regular field character; this does not make her the leader. Play awakenings directly from hand; free attachment effects cannot bypass their cost.

## Data and editor

`shared/advanced-elements.js` owns descriptions, sub-element definitions, validation and resonance eligibility. The engine resolves these rules; forecasts clone and call that same engine. AI evaluates charged and uncharged legal candidates. The online server accepts the choice and payment, never a client-supplied damage bonus.

Add these optional controls through **More Options** in card or printed attack settings:

```json
{
  "affinity": "water",
  "overcharge": {"cost": {"water": 1, "colorless": 1}, "bonus": 2},
  "resonance": {"from": "shadow", "bonus": 1},
  "awakening": {
    "characterId": "kaden",
    "characterName": "Kaden Icelander",
    "stats": {"atk": 1, "def": 2, "int": 1}
  }
}
```

`awakening` belongs only on an attaching Skill. The other controls belong on attack Skills or a character's `attacks` entries. Changing an attack Skill to Mage/Sage removes attack-only controls. Generated Attack paragraphs include Overcharge and resonance; sub-element reactions have their own linked paragraphs. generated Awakening/Attach rows explain restrictions and bonuses. The master formatter colors bracketed sub-elements with their parent element on every card surface.

Initial cards: Enlightened Mode (Avery), Ice Prince (Kaden), Lightning God Mode (Kiara), Light Compression, Shadow Miasma Lance and Mistywood Vines. The two 40-card presets include their relevant awakenings; Mistywood Vines is available in the library for Earth decks. The two-copy deck limit is unchanged.

Verification: `node --test tests/test-tcg-advanced-elements.mjs`; the main TCG CI suite also covers this file. Test rejected payments and restrictions before state changes, preview/execution agreement, sequence expiry, attachments and authoritative online commands when extending this system.

## Configurable reactions

Use **Reactions** in the editor. Choose a custom name or a starting template. No paragraph link is required, and no reaction name or rules are automatically printed on the card or inserted into expanded view. Only explicitly configured reactions on the character or its attachments can trigger; matching elemental damage alone is insufficient.

1. **Trigger & Recipient:** name, dealt damage element, any/all opponent status list, recipient and use limit. Optional costs/extra conditions are in More Options.
2. **[Name] Effect:** explanatory description and ordered outcomes. Use + Add Effect for multiple buffs, debuffs, healing, shields, damage or other supported actions. The description does not execute as rules.

Write **[Name]** manually in a paragraph to create a clickable reference. Ordinary words such as lightning stay plain. The whole bracketed name is the link, excluding a preceding quantity. Its popup shows only section two's description and outcomes, not the trigger conditions or triggering element. Both sections remain editable in Reactions; normal Save Changes, Undo, import and draft recovery apply.

Default templates: True Light uses Burn/Scorch + Light to buff the inflictor; Lightning uses Frozen/Midnight Frost + Wind to debuff the opponent and add Charged; Glass uses Charged/Electrocute + Water to buff/shield the inflictor; Ice uses Charged/Electrocute + Water to debuff ATK and prevent blocking. Temporary defaults last two turns. All conditions, names and outcomes are customizable.

Statuses are checked before positive HP damage, including matching elemental ability hits. Reaction outcome damage cannot recursively trigger itself. A defeated recipient is never replaced by another card. Matching still sees statuses consumed by the hit. Existing reaction listeners receive the inflictor, with the victim UID recorded separately.

`shared/element-reactions.js` owns templates, matching, validation and exclusion of legacy auto-generated paragraphs. `editor/reaction-editor.js` owns the two-section UI. `shared/reaction-descriptions.js` builds outcome-only popups; `effect-glossary.js` binds explicit bracketed links. `scripts/migrate-tcg-reactions.mjs` converts legacy flags and removes automatic reaction paragraphs. Publish the site, catalog and room Worker together for mechanic changes.
