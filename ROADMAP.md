# Development Roadmap

This file collects planned features and improvements. Remove or mark items
as "Done" once implemented.

> 日本語版: [ROADMAP.ja.md](ROADMAP.ja.md)

## v1.21 Major Update

v1.21 is a major update that fundamentally raises the game's experience:
screen readability, depth of character growth, class variety,
collection elements, and a full combat-balance review.

---

### 1. Narrower game screen

The overall width of the game screen is reduced by about 4rem.
Trimming the empty margins lets the dungeon background and combat
screens display wider and more immersively.

---

### 2. Specialized training system (特化型育成)

Introduces the concept of "specialization" into level-up stat growth.

- At character creation (or when configuring growth), the player
  **pre-selects 3 stat affixes** they want to grow
- Level-up choices are fixed to those 3, and **the chosen stats
  rise significantly**
- Stats not in the selection still grow slightly each level-up, but at
  **one-fifth** the normal rate
  - e.g. DEF grows ~1.6%, HP ~2%
- Furthermore, some chosen stats — **ATK.SPD, N.ATK, THORN, VAMP** and
  others that normally have caps — can **exceed their caps** under
  specialized training

This shifts growth from "a little of everything" to
"perfecting your own build".

---

### 3. New class abilities

**6 new abilities are added to each class.**
Designed with role coverage in mind (damage, defense, support,
status effects), expanding the options for situation-based play.

---

### 4. Ability super-upgrade

Raises the ability-enhancement ceiling.

- Current: each ability can be enhanced up to **70%** (1000 crystals)
- After: the same 1000 crystals allow enhancing up to **100%**

The choice to "max out just this one skill" finally pays off.

---

### 5. New class

One new class is added, with stat tendencies and playstyle distinct
from existing classes, widening build diversity.

---

### 6. Supporter class

A new **supporter class** that assists the protagonist from the
shadows.

- **12 supporter characters** are added, each with different fixed
  abilities, traits, and stat growth
- Comes with **3 fixed abilities** that always help the player
- **Level syncs with the protagonist.** No level-up choices, but stats
  grow according to the supporter's traits
- The supporter has its **own HP pool**
- Alongside the supporter, normal classes gain new mechanics such as
  **revive-type abilities** and **threat values** (controls which enemy
  attacks whom) that did not exist before
- The supporter is **chosen beforehand** on the start screen, together
  with stats and passives
- The supporter **can be changed mid-run**

This is a major step from "a game about solo grinding" to
"a game about coordinating with an ally".

---

### 7. Mass special-affix additions

**About 11 new special affixes** are added.
Alongside the existing ones, this widens build variety and adds
"weird but strong" combinations, making equipment hunting even more
fun.

---

### 8. New monster sprites

New monster sprites are added.

- Boss / Monarch-type: **12**
- Normal enemies: **29**

Each enemy has **unique stats**, greatly increasing the variety of
encounters — not just visually, but mechanically.

---

### 9. Set bonuses removed

Along with the new equipment-slot system, the conventional
**set-bonus system is removed**, replaced by per-slot equipment
choices and class-appropriate weapons.

---

### 10. Enemy strengthening (balance adjustment)

This update adds many player-side power spikes: growth, abilities,
supporters, and the equipment-slot system.
Difficulty would likely become too easy, so **enemy stats and
mechanics are strengthened in tandem**.

The cycle of "get stronger, then face something even stronger" is
preserved.

---

### 11. Multi-encounter (multiple simultaneous enemies)

Battles will feature **multiple enemies at once**.

- Up to **3 enemies** simultaneously
- **Multiple enemies are the more likely outcome**, making group
  fights the standard combat experience

---

### 12. Enemy abilities

Enemies will also **use abilities**, mirroring the player ability
system — each enemy gains attack, disruption, or buff tools that fit
its traits.

---

### 13. Attack target selection

In multi-enemy battles the player **chooses which enemy to attack**.
Normal attacks and abilities can be directed at a selected target,
adding the tactical decision of "which enemy to take down first".

---

### 14. Boss / Monarch part-destruction system

Bosses and Monarchs gain a **part (weak-point) system**.

- Bosses and Monarchs have multiple destructible **parts**
- Destroying parts grants benefits such as **stronger rewards** or
  **combat advantages**
- Parts are also selectable **attack targets**, making the order of
  destruction a tactical choice
- Effects vary per enemy — bonus damage to the main body, status
  effects, increased rewards, and more

---

### 15. Equipment slot system

Equipment gains a **slot-based system**, replacing set bonuses as
the core of gear meaning.

- **One weapon** can be equipped. Each class has **proficient
  weapons** — proper weapons grant bonuses, improper ones are weaker
- Armor is one piece per slot: **helmet, chest, legs, hands,
  accessory, shield**
- The off-hand slot can also hold a **magic stone** (shares the slot
  with the shield — equip one or the other)
- Multiple pieces of the same slot cannot be equipped

---

### 16. Enemy action prediction & telegraphs

Enemies will **preview their next action** in advance.

- Upcoming attacks and abilities are shown via icons or text
- Lets the player decide when to dodge, defend, or switch targets,
  creating a mind-game in multi-enemy fights
- Telegraphs are probabilistic rather than guaranteed, preserving
  tension around attacks that "might" come

---

### 17. HP display follows target switching

HP displays will **follow the current attack target** when
selection changes.

- When the player switches attack targets, the enemy HP bar switches
  to the selected enemy
- After the Supporter class is introduced, when enemies switch
  targets between the hero and the Supporter, the targeted unit's
  HP remains visible
- Works together with multi-encounter and part destruction as a
  UI aid for tracking the battle state

---

### 18. Healing number display

The floating combat text — which previously showed **damage
numbers only** — will also display **healing amounts**.

- Healing effects (abilities, passives, Supporter heals, etc.)
  show a green `+N` popup
- Damage (red), healing (green), and other effects are color-coded
  to increase information density in combat
- Display rules for zero healing and overheal (above max HP)
  will also be defined

---

### 19. Evasion & accuracy stats

Add **evasion** and **accuracy** stats.

- Evasion: chance to fully avoid enemy attacks (formalizes and
  expands the existing `dodge` stat)
- Accuracy: a new stat that negates or reduces the target's
  evasion, creating "high accuracy pierces evasion" dynamics
- Whether the player also gains an accuracy stat — letting player
  attacks bypass enemy evasion — will be decided based on balance
- Stat list, affixes, and item descriptions will be updated
  accordingly
