// Pure System rules for the Belfry demo. No three.js imports: this file is
// also imported by game/tests/check-static.mjs under plain Node to prove the
// game's math is the story engine's math.
import { CANON } from './canon.js';

const C = CANON.combat;

/** Canon hit formula: max(1, power*mult - armor) * hairline * broken. */
export function hitDamage({ power, mult = 1, armor = 0, hairline = false, broken = false }) {
  const base = Math.max(1, power * mult - armor);
  return base * (hairline ? C.hairline_damage_mult : 1) * (broken ? C.broken_damage_mult : 1);
}

/** Canon fracture formula: skill.fracture * (hairline ? 2 : 1), times Yobitsugi's multiplier. */
export function hitFracture({ fracture, hairline = false, fractureMult = 1 }) {
  return fracture * (hairline ? C.hairline_fracture_mult : 1) * fractureMult;
}

/** Gold Seam burst, from skills.json: burst_base + burst_power_mult × power.
 *  burst_ignores_armor (the seam is laid inside the break) and
 *  burst_broken_mult (1.0: the Broken bonus is not stacked) are read from canon,
 *  so at Copper the burst is a flat 40 + 2×9 = 58. */
export function seamBurst(power, armor = 0) {
  const s = CANON.skills.gold_seam;
  const raw = s.burst_base + s.burst_power_mult * power - (s.burst_ignores_armor === false ? armor : 0);
  return Math.max(1, raw) * (s.burst_broken_mult ?? 1);
}

/** Damage Tsugu takes after Guard; story mode is an accessibility option. */
export function damageTaken(raw, guard, storyMode = false) {
  return Math.max(1, raw - guard) * (storyMode ? 0.6 : 1);
}

/** Fracture cap after n Breaks (cap grows each Break; phase 3 pins it to base). */
export function fractureCapAfter(base, breaks, pinned = false) {
  return pinned ? base : base + C.fracture_cap_growth_per_break * breaks;
}

/** Warden phase for a given HP fraction, read straight from world.json. */
export function wardenPhaseFor(hpFrac) {
  const phases = CANON.enemies.cracked_warden.phases;
  for (const p of phases) if (hpFrac > p.hp_above) return p;
  return phases[phases.length - 1];
}

/**
 * Strain model, straight from system.json:
 *  - Hairline Sight adds strain_per_sec while open;
 *  - Strain bleeds off at strain_decay_per_sec only while the Sight is closed
 *    (unless combat.strain_decay_while_hairline_open says otherwise);
 *  - reaching the cap triggers Tremor for tremor_seconds (handled by the caller).
 */
export function stepStrain(state, dt) {
  const sight = CANON.skills.hairline_sight;
  let { strain, sightOpen } = state;
  if (sightOpen) strain += sight.strain_per_sec * dt;
  if (!sightOpen || C.strain_decay_while_hairline_open) strain -= C.strain_decay_per_sec * dt;
  return Math.max(0, strain);
}
