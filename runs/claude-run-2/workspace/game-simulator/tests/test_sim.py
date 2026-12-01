"""Unit tests for the Kintsugi Ledger simulator.

Run from the workspace root:  python3 -m unittest discover -s game-simulator/tests
"""
from __future__ import annotations

import hashlib
import random
import sys
import unittest
from pathlib import Path

SIM_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SIM_DIR))

import sim  # noqa: E402
from ledger_sim.canon import BELFRY, DATA_DIR, Canon  # noqa: E402
from ledger_sim.engine import Battle  # noqa: E402
from ledger_sim.montecarlo import aggregate, run_scenarios  # noqa: E402
from ledger_sim.policies import make_policy  # noqa: E402
from ledger_sim.progression import verify_ledger  # noqa: E402

CANON = Canon()


def battle(location=BELFRY, policy="tactical", seed=0, canon=CANON, **kw):
    return Battle(canon, location, make_policy(policy, canon), random.Random(seed), **kw)


class CanonLoading(unittest.TestCase):
    def test_effect_strings_parse(self):
        self.assertTrue(0 < CANON.sealed_damage_mult < 1)
        self.assertTrue(0 < CANON.rampart_reduction < 1)
        self.assertGreater(CANON.rampart_seconds, 0)
        self.assertGreater(CANON.lantern_warning, 0)
        self.assertGreaterEqual(CANON.shards_per_break, 1)

    def test_encounter_context_comes_from_timeline(self):
        ctx = CANON.encounter_context(BELFRY)
        rows, _, _ = CANON.walk_ledger(stop_before=ctx["events"][0]["id"])
        self.assertEqual(ctx["gilt"], rows[-1].gilt)
        self.assertEqual(ctx["items"]["hearthward"], "shattered")  # E28 happened before the Belfry
        self.assertIn("cassian", ctx["late"])


class Ledger(unittest.TestCase):
    def test_ledger_reaches_canon_final(self):
        rows, state, problems = verify_ledger(CANON)
        self.assertEqual(problems, [])
        final = CANON.canon_final["tsugu"]
        self.assertEqual((state["gilt"], state["value"], state["tier"]), (final["gilt"], final["value"], final["tier"]))
        self.assertTrue(all(r.gilt >= 0 for r in rows))

    def test_belfry_script_is_consistent_arithmetic(self):
        sc = CANON.belfry_script()
        seam = CANON.skills["gold_seam"]["gilt"]
        yobi = CANON.skills["yobitsugi"]["gilt"]
        spent = sum(sc["seams_by_phase"].values()) * seam + yobi
        self.assertEqual(sc["expected_trace"][0] + sc["gift"]["amount"] - spent, sc["expected_trace"][-1])


class Rules(unittest.TestCase):
    def test_rules_selftest(self):
        ok, rows = sim.rules_selftest(CANON)
        self.assertTrue(ok, rows)

    def test_boon_applies_on_top_of_tier_base(self):
        copper = CANON.tier("copper")
        for bid, boon in CANON.boons.items():
            b = battle(build=bid)
            eff = boon["effect"]
            self.assertEqual(b.T.cap, copper["strain_cap"] + eff.get("strain_cap", 0), bid)
            self.assertEqual(b.T.power, copper["power"] + eff.get("power", 0), bid)
            self.assertEqual(b.T.seam_cost, CANON.skills["gold_seam"]["gilt"] + eff.get("gold_seam_cost", 0), bid)

    def test_unrated_floor_has_no_boon(self):
        b = battle("f1_shard_market")
        self.assertIsNone(b.build)
        self.assertEqual(b.T.cap, CANON.tier("unrated")["strain_cap"])
        self.assertFalse(b.bind_unlocked)  # Urushi Bind unlocks at Copper

    def test_tremor_at_cap(self):
        b = battle()
        b._add_strain(b.T.cap)
        self.assertGreater(b.T.tremor_t, 0)
        self.assertFalse(b.T.hairline)
        self.assertEqual(b.T.tremors, 1)

    def test_fracture_cap_grows_after_break(self):
        b = battle()
        w = b.enemies[0]
        cap0 = w.fcap
        w.fracture = cap0
        b._break(w)
        while w.broken_t > 0:
            b._enemy_tick(w)
        self.assertEqual(w.fcap, cap0 + CANON.fracture_cap_growth)
        self.assertEqual(w.fracture, 0.0)

    def test_seam_requires_broken_target(self):
        b = battle()
        w = b.enemies[0]
        self.assertFalse(b.can_seam(w))
        w.fracture = w.fcap
        b._break(w)
        self.assertTrue(b.can_seam(w))


class CanonAllyStrikes(unittest.TestCase):
    def test_strikes_read_from_skills(self):
        b = battle()
        odran, cassian = b.by_id["odran"], b.by_id["cassian"]
        self.assertEqual(odran.frac, CANON.skills["odran_strike"]["fracture"])
        self.assertFalse(odran.sees_hairline)
        self.assertEqual(cassian.frac, CANON.skills["cassian_thrust"]["fracture"])
        self.assertTrue(cassian.sees_hairline)  # Appraiser's Eye: every thrust lands on a Hairline

    def test_cassian_thrust_fracture_and_broken_tip(self):
        b = battle()
        w, cas = b.enemies[0], b.by_id["cassian"]
        f0 = w.fracture
        b._hit(w, b._ally_power(cas), cas.strike_mult, cas.sees_hairline, cas.frac)
        self.assertEqual(w.fracture - f0, CANON.skills["cassian_thrust"]["fracture"] * CANON.hairline_fracture_mult)
        full = b._ally_power(cas)
        b._equip_hit("assay_rapier", 999, "test")
        self.assertAlmostEqual(b._ally_power(cas), full * CANON.ally_strike("cassian_thrust")["broken_power_mult"])

    def test_strain_rule_is_canon(self):
        b = battle()
        self.assertEqual(b.decay_always, CANON.strain_decay_while_open)
        b.T.hairline, b.T.strain = True, 50.0
        b.focus = None
        b._tsugu_tick()
        if not CANON.strain_decay_while_open:
            self.assertGreater(b.T.strain, 50.0)  # holding the eye open never lets the hands rest


class ItemsAndVessels(unittest.TestCase):
    def test_seamed_item_shatters_on_any_equipment_fracture(self):
        b = battle("f4_scaffold")
        self.assertEqual(b.item_state("hearthward"), "seamed")
        b._equip_hit("hearthward", 1, "test")
        self.assertEqual(b.item_state("hearthward"), "shattered")
        # Rampart Oath is bonded to Hearthward: a shattered blade can no longer raise it
        b.rampart_cd = 0.0
        b._begin_telegraph(b.enemies[0], b.enemies[0].patterns[0])
        self.assertEqual(b.oaths, 0)
        # canon odran_strike: the pry-bar hits as hard as the sword did (damage = max(1, 14 - armor))
        self.assertEqual(b._ally_power(b.by_id["odran"]), b.by_id["odran"].power)

    def test_yobitsugi_needs_five_vessels(self):
        b = battle()
        self.assertEqual(b.vessels(), 2)  # the bowl shard and shattered Hearthward
        self.assertFalse(b.can_yobi())
        for iid in ("pack_frame", "counting_lantern", "assay_rapier"):
            b._equip_hit(iid, 999, "test")
        self.assertEqual(b.vessels(), 5)
        self.assertTrue(b.can_yobi())
        b._do_yobi(b.enemies[0])
        self.assertEqual(b.vessels(), 0)
        self.assertEqual(b.item_state("yobitsugi_blade"), "intact")


class UnrungHour(unittest.TestCase):
    def _to_hour(self, b):
        w = b.enemies[0]
        for a in b.allies:
            a.arrived = True
        b._damage(w, w.hp - w.max_hp * 0.2)
        return w

    def test_hour_is_deathless_and_timed(self):
        b = battle()
        w = self._to_hour(b)
        hour = CANON.warden_timed_phase()
        self.assertTrue(w.immune)
        self.assertEqual(b.p3_t, hour["timer_seconds"])
        b._damage(w, 10_000)
        self.assertGreaterEqual(w.hp, 1.0)
        self.assertTrue(b.purse_received)  # Cassian's purse arrives with the Hour

    def test_three_seals_silence(self):
        b = battle()
        w = self._to_hour(b)
        b.T.gilt = 100
        for _ in range(CANON.warden_timed_phase()["requires_seals"]):
            w.fracture = w.fcap
            if w.broken_t <= 0:
                b._break(w)
            b.T.cd_seam = 0
            b.T.hairline = True  # canon seal_requires: the seam must follow the crack
            b._do_seam(w)
        self.assertEqual(b.result, (True, "silenced"))

    def test_restorers_eye_amendment_rejects_blind_seals(self):
        amended = Canon(amendment="restorers_eye")
        b = battle(canon=amended)
        w = self._to_hour(b)
        b.T.gilt = 100
        w.fracture = w.fcap
        b._break(w)
        b.T.hairline = False
        b._do_seam(w)
        self.assertEqual(b.seals, 0)
        self.assertEqual(b.missed_seals, 1)
        b.T.cd_seam = 0
        b.T.hairline = True
        b._do_seam(w)
        self.assertEqual(b.seals, 1)

    def test_amendments_never_touch_canon_files(self):
        before = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in DATA_DIR.glob("*.json")}
        Canon(amendment="short_hour_instead")
        Canon(amendment="pre_amendment")
        battle(canon=Canon(amendment="restorers_eye")).run()
        after = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in DATA_DIR.glob("*.json")}
        self.assertEqual(before, after)


class MonteCarlo(unittest.TestCase):
    def test_runs_are_deterministic(self):
        scn = {"key": "t", "location": BELFRY, "policy": "tactical", "build": CANON.canon_boon}
        r1 = run_scenarios([scn], 20, 11, jobs=1)["t"]
        r2 = run_scenarios([scn], 20, 11, jobs=1)["t"]
        self.assertEqual([x["time"] for x in r1], [x["time"] for x in r2])
        self.assertEqual([x["gilt_trace"] for x in r1], [x["gilt_trace"] for x in r2])

    def test_canonical_replay_matches_timeline(self):
        stats, replay = sim.canonical_replay(7, 40)
        self.assertIsNotNone(replay)
        self.assertEqual(replay["gilt_trace"], stats["expected_trace"])
        self.assertEqual(stats["trace_mismatches"], 0)

    def test_design_claim_under_restorers_eye(self):
        cb = CANON.canon_boon
        scns = [{"key": p, "location": BELFRY, "policy": p, "build": cb, "amendment": "restorers_eye"}
                for p in ("tactical", "brute")]
        res = run_scenarios(scns, 60, 3, jobs=1)
        self.assertGreaterEqual(aggregate(res["tactical"])["win_rate"], 0.9)
        self.assertLessEqual(aggregate(res["brute"])["win_rate"], 0.05)

    def test_floors_are_won_by_tactical_play(self):
        for loc in sim.FLOORS:
            res = run_scenarios([{"key": loc, "location": loc, "policy": "tactical", "build": CANON.canon_boon}],
                                30, 5, jobs=1)[loc]
            self.assertGreaterEqual(aggregate(res)["win_rate"], 0.95, loc)


if __name__ == "__main__":
    unittest.main()
