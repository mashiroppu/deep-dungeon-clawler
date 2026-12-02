# Development Roadmap

This file collects planned features and improvements. Remove or mark items
as "Done" once implemented.

> 日本語版: [ROADMAP.ja.md](ROADMAP.ja.md)

## v1.21 Major Update

A large update covering screen-width tuning, a level-up system redesign,
content volume (abilities / affixes / enemies), and two new classes.
Because the new elements would otherwise lower the relative difficulty,
enemy strengthening is scheduled last to rebalance.

---

### 1. Narrower game screen

**Goal**: Reduce the overall width of the game screen by about 4rem to
increase display density.

**Spec**

- Reduce the overall width of the game screen by about 4rem

**Implementation notes**

- Main targets are the layout containers in `assets/css/style.css` and the
  structure in `index.html`. Verify fit on the combat screen, inventory
  modal, and dungeon screen
- Check wrapping/overflow on mobile and small screens

---

### 2. Specialized training (特化型育成)

**Goal**: Redesign level-up growth so chosen stats grow a lot while
everything else grows a little — strengthening build identity.

**Spec**

- Level-up choices become fixed at 3, and only the 3 stat affixes chosen
  beforehand rise significantly
- When applied, all other stats also grow slightly on level-up
  - However DEF only grows 1.6% and HP 2% (one-fifth values), so don't
    expect much
- In return, chosen stats rise dramatically, and stats like ATK.SPD, N.ATK,
  THORN, and VAMP can exceed their normal caps

**Implementation notes**

- Current state: `lvlupPopup()` / `generateLvlStats()` in `player.js` offer
  3 random candidates and add `percentages` into `player.bonusStats`.
  THORN caps at 10 and N.ATK at 200
- Store the 3 pre-picked stats on the player (e.g. `player.specStats`).
  Selection UI goes in character creation or a menu setting
- On level-up, offer exactly those 3 stats (decide what happens to reroll —
  unnecessary with a fixed set, or give it a different meaning)
- The "everything else grows a little" part needs a separate auto-add into
  `bonusStats` outside the 3 choices
- Cap-breaking applies only to chosen stats: lift or greatly raise existing
  caps (THORN/N.ATK etc.)

**Open questions**

- Can the 3 stats be re-picked mid-run (like the supporter)?
- Keep the gold-sink reroll (`lvlRerollCost`) or drop it?

---

### 3. New class abilities

**Goal**: Add 6 abilities per class to widen loadout options.

**Spec**

- Add 6 new abilities to each class (5 classes → 30 total)

**Implementation notes**

- `ABILITIES` in `classes.js` is already data-driven (`fx` entry lists +
  `mech` + `descT`/`vals`), so additions are mostly data entries
- With `MAX_ABILITY_SLOTS = 3` unchanged, the choice of which 3 to slot
  deepens. Expanding to 6 slots is a separate roadmap item
- Each ability needs an icon (`assets/icon/abilities/`) and optional
  `ABILITY_SFX`/`ABILITY_FX` entries
- The old roadmap's "ability type tags / overlap rules" design is still
  valid — worth tagging new abilities when adding them

---

### 4. Ability super-upgrade

**Goal**: Let players spend crystals to push a single ability even further,
adding another progression goal.

**Spec**

- Allow a single ability to be upgraded from a 70% max to 100% using
  1000 crystals

**Implementation notes**

- Current state: `ABILITY_NERF = 0.35`, max rank 5 (`ABILITY_MAX_RANK`), so
  `abilityPower` caps at 0.70 (= 70% of original). Ranks are managed per
  class via an AP pool of 10 (`player.abilityRanks`)
- The 100% upgrade is naturally a separate "crystal upgrade" track from AP.
  Extend `abilityPower`'s ceiling via a separate parameter
- Add a crystal purchase button to the upgrade UI (`renderUpgrades` in
  `showLoadoutModal`)
- Reconcile with respec (`abilityDowngrade`/`abilityResetAll`): decide the
  refund rule for crystal-upgraded power

**Open questions**

- Does "1000 crystals" mean per ability or the total to reach 100%?
  (spec confirmation needed)
- Is it extra ranks bought with crystals beyond AP rank 5, or a separate
  gauge?

---

### 5. New class

**Goal**: Add a sixth class beyond the existing five, widening character
creation.

**Spec**

- Add one new class

**Implementation notes**

- Define `mult`/`add` in `CLASSES` (classes.js) with a role that doesn't
  overlap the existing five
- Dedicated abilities (6+, including the new class alongside item 3), icon,
  sprite, and i18n support
- Verify compatibility with character creation, class descriptions, and save
  data (`player.cls`)

---

### 6. Supporter class

**Goal**: Introduce a companion class that assists the protagonist,
deepening party builds and tactics. The largest work item in this update.

**Spec**

- A class with 3 fixed abilities that assists the player
- Level syncs with the protagonist; no level-up choices, but stats grow
  according to its traits
- The supporter has its own HP pool
- Alongside the supporter, normal classes gain new mechanics such as
  revive-type abilities and threat/hatred values
- The supporter is chosen beforehand on the start screen (stats/passive
  selection)
- The supporter can be changed mid-run

**Implementation notes**

- Manage the supporter as a separate entity (`player.supporter` etc.) with
  its own HP, abilities, and stats
- Add supporter actions to the combat loop (`combat.js`). Ability trigger
  timing needs design (auto-cast on cooldown vs. player-directed)
- "Threat/hatred" is a new element affecting enemy target selection — the
  enemy AI (`enemy.js`) needs support too
- "Revive-type abilities" are new abilities on normal classes (triggered on
  supporter death or when the protagonist is near death)
- Selection UI goes into the character creation flow; mid-run changes via
  menu or events
- Add supporter data to saves (watch old-save compatibility)

**Open questions**

- Are supporter abilities fully automatic or player-controlled?
- What happens when the supporter dies (stops acting until revive? gone?)
- Threat spec details (who tanks enemy attacks, can the supporter tank?)

---

### 7. Mass special-affix additions

**Goal**: Widen equipment build diversity by adding about 11 special
affixes.

**Spec**

- Add about 11 new special affixes

**Implementation notes**

- Add entries to `AFFIXES` in `equipment.js` and register them in
  `SPECIAL_AFFIX_KEYS` (special slot = mutually exclusive across gear)
- Implement effects following the existing pattern: aggregate into
  `equippedStats` via `applyEquipmentStats`, then consume in
  `classes.js`/`combat.js` damage and damage-taken paths
- Conditional/proc-style affixes like the recently added VENGEANCE
  (missing-HP scaling) and BLEEDER (HP-cost attacks) are good candidates
- Each needs a display label (`STAT_LINE_LABEL`), i18n entries, roll-value
  range, and weight

---

### 8. New monster sprites

**Goal**: Break enemy visual monotony — add 17 new sprites.

**Spec**

- Add 17 new monster sprites (12 normal enemies, 5 bosses/Monarchs)
- Stats differ per enemy

**Implementation notes**

- Add PNGs under `assets/sprites/` (orig/processed) and map names to files
  in the `setEnemyImg()` switch in `enemy.js`
- Per-enemy stats and roles (trash/boss/Monarch) are defined on the enemy
  side
- Monarch variants may fit the existing `generateRandomEnemy("sboss")`
  framework — verify
- Design spawn floor ranges and drop tendencies alongside stats

---

### 9. Set-bonus buff

**Goal**: Buff the currently underwhelming set bonuses to give set builds
a reason to exist.

**Spec**

- Set bonuses are underwhelming — buff them

**Implementation notes**

- Adjust `req2`/`req4` conditions and `bonus2`/`bonus4` values in `SETS`
  (equipment.js — warlord/bastion/aegis etc., 11 sets)
- Activation uses `countEquipped`/`setReqMet`. Options: raise bonus values,
  relax requirements, or add new 4-set bonuses
- With stat inflation from item 2 (specialized training), item 4 (ability
  super-upgrade), and item 7 (affixes), re-evaluate set bonuses' relative
  value before picking numbers

---

### 10. Enemy strengthening

**Goal**: Strengthen enemies to offset the relative difficulty drop caused
by all the new v1.21 elements.

**Spec**

- Strengthen enemies as part of this update — many new elements would
  otherwise make the game too easy

**Implementation notes**

- Targets: enemy base stats and floor scaling (`enemy.js`), warhorn
  modifiers, difficulty-tier curves (`DIFFICULTY_TIERS`)
- Safest to measure the power inflation from item 2 (specialized training),
  item 4 (ability super-upgrade), and item 6 (supporter) before final tuning
- The 17 new enemies (item 8) should follow the same strengthening policy

---

## Suggested order of work

Recommended order based on dependencies and effort:

1. **Item 1 (screen width)** — independent and small; finish first
2. **Items 3, 4, 7 (abilities / affixes)** — content additions riding the
   existing data-driven structures
3. **Item 2 (specialized training)** — core growth-system change with wide
   balance impact; decide direction early
4. **Items 5, 6 (new class / supporter)** — largest effort; the supporter
   includes new combat AI, threat, and revive mechanics
5. **Item 8 (enemy sprites)** — asset-heavy but largely independent
6. **Items 9, 10 (set bonuses / enemy buff)** — tune last once overall
   inflation is known
