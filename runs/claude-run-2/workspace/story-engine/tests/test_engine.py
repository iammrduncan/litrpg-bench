"""Canon regression tests for the Kintsugi continuity engine.

Run:  python3 -m unittest discover -s story-engine/tests
Each mutation test corrupts a copy of the canon and asserts the validator notices.
"""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from kintsugi.canon import Canon  # noqa: E402
from kintsugi.prose import check_manuscript, extract_deltas, revision_metrics  # noqa: E402
from kintsugi.replay import replay  # noqa: E402


def failures(findings, check=None):
    return [f for f in findings if not f.ok and (check is None or f.check == check)]


class CanonIsClean(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.canon = Canon.load()
        cls.snaps, cls.findings = replay(cls.canon)

    def test_replay_has_no_failures(self):
        self.assertEqual(failures(self.findings), [])

    def test_final_state(self):
        last = self.snaps[-1]
        self.assertEqual((last["gilt"], last["value"], last["tier"]), (187, 550, "bronze"))
        self.assertEqual(last["debts"], {})

    def test_copper_reached_at_hearthward_mend(self):
        copper = next(s for s in self.snaps if s["tier"] == "copper")
        self.assertEqual(copper["event"], "E15")
        self.assertEqual(copper["strain_cap"], 120)  # base 100 + Steady Hands 20
        self.assertIn("urushi_bind", copper["skills"])

    def test_belfry_entry_gilt_is_30(self):
        before = [s for s in self.snaps if s["day"] < 15][-1]
        self.assertEqual(before["gilt"], 30)

    def test_hearthward_lifecycle(self):
        states = [s["items"]["hearthward"] for s in self.snaps]
        order = []
        for st in states:
            if not order or order[-1] != st:
                order.append(st)
        self.assertEqual(order, ["broken", "seamed", "shattered", "joined"])

    def test_both_manuscripts_reconcile(self):
        for kind in ("webnovel", "novel"):
            stats, f = check_manuscript(self.canon, kind)
            self.assertEqual(failures(f), [], kind)
            self.assertGreaterEqual(stats["chapters"], 10)

    def test_word_budgets(self):
        wn, _ = check_manuscript(self.canon, "webnovel")
        nv, _ = check_manuscript(self.canon, "novel")
        self.assertTrue(15000 <= wn["words"] <= 25000, wn["words"])
        self.assertTrue(15000 <= nv["words"] <= 30000, nv["words"])

    def test_revision_is_real(self):
        metrics, f = revision_metrics(self.canon)
        self.assertEqual(failures(f), [])
        self.assertLess(metrics["novel_verbatim_ratio"], 0.10)

    def test_delta_parser(self):
        self.assertEqual(extract_deltas("〔Gilt −4 → 17〕 and **Value +20 → 32 Marks**"),
                         [("gilt", -4, 17), ("value", 20, 32)])


class MutationsAreCaught(unittest.TestCase):
    def setUp(self):
        self.canon = Canon.load()
        self.canon.timeline = copy.deepcopy(self.canon.timeline)

    def ev(self, eid):
        return next(e for e in self.canon.timeline["events"] if e["id"] == eid)

    def test_overspending_goes_negative(self):
        self.ev("E14")["gilt"] = -45
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "gilt-non-negative"))

    def test_wrong_gold_seam_price(self):
        self.ev("E31")["gilt"] = -3
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "gold-seam-pricing"))

    def test_skill_used_before_unlock(self):
        self.ev("E08")["skill_uses"].append("urushi_bind")
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "skill-unlocked-before-use"))

    def test_rampart_after_shatter(self):
        self.ev("E31")["skill_uses"].append("rampart_oath")
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "bonded-skill-requires-arm"))

    def test_illegal_item_transition(self):
        self.ev("E28")["items"]["hearthward"] = "seamed"  # re-mending a seamed blade instead of shattering
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "item-transition-legal"))

    def test_timeline_causality(self):
        self.ev("E20")["day"] = 3
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "timeline-monotonic"))

    def test_floor_two_before_copper(self):
        self.ev("E15")["value"] = 10  # never reaches Copper → Floor 2 licence violated
        self.ev("E15").pop("tier_up")
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "floor-licence"))

    def test_value_without_deed(self):
        self.ev("E10").pop("deed")
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "value-from-appraised-deed"))

    def test_missing_rent(self):
        self.canon.timeline["events"] = [e for e in self.canon.timeline["events"] if e["id"] != "E20"]
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "rent-schedule"))

    def test_yobitsugi_needs_five(self):
        self.ev("E35")["consumes_vessels"] = self.ev("E35")["consumes_vessels"][:4]
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "yobitsugi-five-vessels"))

    def test_dead_character_on_stage(self):
        self.ev("E40")["present"].append("soken")
        _, f = replay(self.canon)
        self.assertTrue(failures(f, "no-dead-on-stage"))

    def test_prose_must_match_canon_sequence(self):
        self.ev("E19")["gilt"] = 41
        _, f = check_manuscript(self.canon, "novel")
        self.assertTrue(failures(f, "novel:delta-sequence-matches-canon"))


if __name__ == "__main__":
    unittest.main()
