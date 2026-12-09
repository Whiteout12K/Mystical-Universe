# Overcharge, Element Resonance and awakenings

These are turn-based adaptations of the ML Game, not copies of its real-time numbers. Lore references: `data/skill-catalog.json` (C1 Enlightened Mode and charged Light skills, C2 Ice Prince and Shadow Miasma, C10 Lightning God Mode and Lightning conversion), and `wiki/char/jane_tee.html` (Herbovir plant magic and Mistywood Armor).

## Rules

- **Overcharge:** an attack may offer an optional extra mana cost for a fixed damage bonus. Choose it in Attack Preview; the regular mana picker pays immediately before declaring the attack. Off is free. There is one optional payment, never repeated stacking. It does not grant another attack.
- **Element Resonance:** an attack can name a preceding element. If the player's immediately preceding attack this turn used that element, add the printed bonus. At most one resonance triggers per player turn. Other attacks update the sequence, including those without resonance. Abilities and mana production do not count as attacks. Only declaration order counts; an attack need not deal damage to prime the next one.
- **Sub-elements:** use their parent element's mana, attachment identity, resistance and damage bonuses. They do not add new mana pools. True Light belongs to Light and adds 1 damage against targets carrying Burn, Scorch, Charged, Electrocute, Frozen or Midnight Frost. Lightning belongs to Wind and applies 1 Charged after damage; Ice belongs to Water and applies Midnight Frost for 2 rounds after damage; Plant belongs to Earth and restores 1 HP to the attacker on declaration. Charged retains its existing 5-stack Water discharge rule.
- **Awakening:** a Skill that attaches only to its named character, even if another character shares its elements. It costs mana, supplies an attack and grants its printed ATK/DEF/INT bonuses while attached. Each character identity may awaken once per player per match. Removing or returning the attachment removes the bonuses but does not refund that use. Kiara can awaken as a regular field character; this does not make her the leader. Play awakenings directly from hand; free attachment effects cannot bypass their cost.

## Data and editor

`shared/advanced-elements.js` owns descriptions, sub-element definitions, validation and resonance eligibility. The engine resolves these rules; forecasts clone and call that same engine. AI evaluates charged and uncharged legal candidates. The online server accepts the choice and payment, never a client-supplied damage bonus.

Add these optional controls through **More Options** in card or printed attack settings:

```json
{
  "affinity": "water",
  "subElement": "ice",
  "overcharge": {"cost": {"water": 1, "colorless": 1}, "bonus": 2},
  "resonance": {"from": "shadow", "bonus": 1},
  "awakening": {
    "characterId": "kaden",
    "characterName": "Kaden Icelander",
    "stats": {"atk": 1, "def": 2, "int": 1}
  }
}
```

`awakening` belongs only on an attaching Skill. The other controls belong on attack Skills or a character's `attacks` entries. Changing an attack Skill to Mage/Sage removes attack-only controls. Generated Attack paragraphs include Overcharge, resonance and sub-element rules automatically; generated Awakening/Attach rows explain restrictions and bonuses. The master formatter colors bracketed sub-elements with their parent element on every card surface.

Initial cards: Enlightened Mode (Avery), Ice Prince (Kaden), Lightning God Mode (Kiara), Light Compression, Shadow Miasma Lance and Mistywood Vines. The two 40-card presets include their relevant awakenings; Mistywood Vines is available in the library for Earth decks. The two-copy deck limit is unchanged.

Verification: `node --test tests/test-tcg-advanced-elements.mjs`; the main TCG CI suite also covers this file. Test rejected payments and restrictions before state changes, preview/execution agreement, sequence expiry, attachments and authoritative online commands when extending this system.

Glass is a Water sub-element: actual hits apply Marked and grant 1 Shield to the attacker. Printed Wind-to-Water resonance emits a Glass reaction event. Lightning applies 2 Charged rather than 1 when its printed Water-to-Wind resonance fires. See [SYNERGIES.md](SYNERGIES.md) for generic reaction listeners.
