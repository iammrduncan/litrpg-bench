"""Decision policies for Tsugu. Allies are simple agents inside the engine.

A policy returns ``(want_hairline_open, action)`` each tick; ``action`` is one of
``"tap" | "seam" | "bind" | "yobi" | "wait"``. The engine enforces legality
(cooldowns, gilt, Broken requirement, Copper unlock, Yobitsugi condition) and
falls back to a Tap Test when a proposed skill is not legal.

* ``tactical``     — reads the Hairline in measured bursts, budgets gilt for the
                     Unrung Hour, seals the most dangerous limb, binds big swings,
                     saves Yobitsugi for the bell's last hour.
* ``brute``        — "stat stacking": never opens the Hairline, mashes Tap Test,
                     seams every Break it can afford, fires Yobitsugi the moment it
                     unlocks, spams Urushi Bind off cooldown.
* ``miser``        — tactical eyes and hands, but refuses to spend a grain before
                     the Unrung Hour (no seams on mob floors either).
* ``reckless``     — the opposite of brute: Hairline always open, every skill the
                     instant it is legal. Shows what Strain and Tremor cost.
* ``canon_script`` — tactical play constrained to the exact Book 1 beat sheet
                     derived from timeline.json (1 seam in p1, 2 in p2, Cassian's
                     purse at p3, Yobitsugi, three seals).
"""
from __future__ import annotations


class Policy:
    name = "base"
    description = ""
    seal_order = ("tongue_sweep", "howl", "dissonant_toll")

    def choose_focus(self, b, alive):
        """Whole party focus-fires one target; default: the weakest."""
        return min(alive, key=lambda x: x.hp)

    def seal_choice(self, b, e):
        live = [p.id for p in e.patterns]
        for pid in self.seal_order:
            if pid in live and pid not in b.unsealable:
                return pid
        for pid in live:
            if pid not in b.unsealable:
                return pid
        return None

    def decide(self, b, T, e):  # pragma: no cover - interface
        raise NotImplementedError


class Tactical(Policy):
    name = "tactical"
    description = "Hairline in measured bursts; gilt budgeted for the Unrung Hour; Yobitsugi saved for the bell"
    pre_p3_spend = True
    # Seal the tongue (it hunts Tsugu) and a hound's howl (it shatters seamed Hearthward); never the
    # Dissonant Toll: what it breaks becomes the five vessels Yobitsugi needs.
    seal_order = ("tongue_sweep", "howl")
    let_it_ring = True
    # Absolute strain thresholds for the Hairline in phases 1-2 and on mob floors: open the eye only on
    # fresh hands, close it while a Gold Seam (+20) and an Urushi Bind (+25) still fit under a 100 cap.
    eye_open_below = 25.0
    eye_close_above = 55.0

    def choose_focus(self, b, alive):
        # While Hearthward is seamed (fragile), the howler dies first: one howl shatters the sword.
        if b.item_state("hearthward") == "seamed":
            howlers = [e for e in alive if b.hearthward_at_risk(e)]
            if howlers:
                return min(howlers, key=lambda x: x.hp)
        return min(alive, key=lambda x: x.hp)

    def eye(self, T):
        if T.hairline:
            return T.strain < self.eye_close_above
        return T.strain < self.eye_open_below

    def seal_choice(self, b, e):
        live = [p.id for p in e.patterns]
        for pid in self.seal_order:
            if pid in live and pid not in b.unsealable:
                return pid
        return None

    def decide(self, b, T, e):
        if e.is_boss:
            if b.p3_t is not None:
                return self.unrung_hour(b, T, e)
            return self.boss(b, T, e)
        return self.mob(b, T, e)

    # ------------------------------------------------------------ boss p1/p2
    def reserve(self, b, T):
        """Grains the Unrung Hour will need: the join plus three seals."""
        return (b.yobi_cost if b.yobi_enabled else 0) + b.p3_seals * T.seam_cost

    def wants_pre_p3_seam(self, b, T, e):
        return (self.pre_p3_spend and T.gilt - T.seam_cost >= self.reserve(b, T)
                and self.seal_choice(b, e) is not None)

    def boss(self, b, T, e):
        if e.broken_t > 0:
            if b.can_seam(e) and self.wants_pre_p3_seam(b, T, e) and T.strain + b.seam_strain <= 0.75 * T.cap:
                return T.hairline, "seam"
            return self.eye(T), "tap"
        near_p3 = e.hp / e.max_hp <= b.p3_threshold + 0.05
        if (e.tele is not None and e.tele.damage >= 15 and b.can_bind(e)
                and T.strain + b.bind_strain <= (0.35 if near_p3 else 0.55) * T.cap):
            return T.hairline, "bind"
        want = self.eye(T)
        if near_p3 and T.strain > 0.2 * T.cap:
            want = False  # bank the hands for the Unrung Hour
        if (self.let_it_ring and e.phase_id != e.phases[0]["id"] and b.yobi_enabled and not T.yobi_used
                and b.vessels() < b.yobi_needs):
            want = False  # let it ring: what the Dissonant Toll breaks becomes the five vessels
        return want, "tap"

    # ------------------------------------------------------------ boss p3
    def yobi_now(self, b, T, need):
        return b.can_yobi() and T.gilt >= b.yobi_cost + need * T.seam_cost

    def unrung_hour(self, b, T, e):
        need = b.seals_required - b.seals
        if self.yobi_now(b, T, need):
            # Don't trigger the join straight into a Tremor: let the strain bleed first if it must.
            budget = T.cap - b.yobi_strain - max(0, need - 1) * b.seam_strain - 12
            if T.strain <= budget or b.p3_t < 12:
                return False, "yobi"
            return False, "tap"
        if e.broken_t > 0:
            eye_ready = (not b.seal_requires_hairline) or T.hairline or T.hl_cd <= 1e-9
            if b.can_seam(e) and eye_ready and (T.strain + b.seam_strain < T.cap or need == 1):
                return b.seal_requires_hairline, "seam"
            if b.seal_requires_hairline and T.cd_seam <= 1.2 and need > 0:
                return True, "tap"  # reopen the eye a beat before the next seam can land
            return False, "tap"  # eye closed in the window: no fracture lands while Broken, strain bleeds
        reserve = max(0, need - 1) * b.seam_strain  # the last seam may overflow; a Tremor after silence is free
        want = T.strain + reserve + 10 < T.cap
        if (e.tele is not None and e.tele.damage >= 20 and b.can_bind(e) and T.hp < 0.55 * T.max_hp
                and T.strain + b.bind_strain + reserve + 20 < T.cap):
            return want, "bind"
        return want, "tap"

    # ------------------------------------------------------------ mob floors
    def mob(self, b, T, e):
        alive = b.enemies_alive()
        if e.broken_t > 0 and b.can_seam(e):
            protect = b.hearthward_at_risk(e)
            crowd = alive >= 2 or T.hp < 0.5 * T.max_hp
            if ((protect or crowd) and T.gilt_spent + T.seam_cost <= b.mob_budget
                    and T.strain + b.seam_strain <= 0.8 * T.cap):
                return T.hairline, "seam"
        if (e.tele is not None and e.tele.damage > 0 and alive >= 2 and b.can_bind(e)
                and T.strain + b.bind_strain <= 0.6 * T.cap):
            return T.hairline, "bind"
        return self.eye(T), "tap"


class Brute(Policy):
    name = "brute"
    description = "No Hairline; mash Tap Test; seam every affordable Break; Yobitsugi on unlock; Bind off cooldown"

    def decide(self, b, T, e):
        if e.broken_t > 0 and b.can_seam(e):
            return False, "seam"
        if b.can_yobi():
            return False, "yobi"
        if b.can_bind(e):
            return False, "bind"
        return False, "tap"


class Reckless(Policy):
    name = "reckless"
    description = "Hairline always open; seam every Break; Bind and Yobitsugi the moment they are legal"
    seal_order = ("tongue_sweep", "howl", "dissonant_toll")

    def decide(self, b, T, e):
        if e.broken_t > 0 and b.can_seam(e):
            return True, "seam"
        if b.can_yobi():
            return True, "yobi"
        if b.can_bind(e):
            return True, "bind"
        return True, "tap"


class Miser(Tactical):
    name = "miser"
    description = "Tactical eyes and hands, but no gilt spent before the Unrung Hour (no seams on mob floors)"
    pre_p3_spend = False

    def mob(self, b, T, e):
        want, act = super().mob(b, T, e)
        return want, ("tap" if act == "seam" else act)


class CanonScript(Tactical):
    name = "canon_script"
    description = "Tactical play held to the Book 1 beat sheet from timeline.json"

    def __init__(self, script):
        self.script = script
        self.phase_order = ["p1", "p2", "p3"]
        # Each pre-Hour seam waits for the item states its timeline event records (E32: the pack frame has
        # shattered; E33: the lantern and Assay are broken) — the beat sheet, not just the seam count.
        self.pre_hour_seams = [d for d in script["deltas"]
                               if d["type"] == "combat" and d["phase"] != script["gift"]["phase"]]

    def beat_ready(self, b, done):
        if done >= len(self.pre_hour_seams):
            return False
        need = self.pre_hour_seams[done]["items"]
        return all(b.item_state(iid) == st for iid, st in need.items())

    def boss(self, b, T, e):
        quota = self.script["seams_by_phase"]
        ph = e.phase_id
        idx = self.phase_order.index(ph)
        # seams the script allows up to and including this phase (a missed p1 seam carries into p2)
        allowed = sum(quota.get(p, 0) for p in self.phase_order[: idx + 1])
        done = sum(b.seams_by_phase.get(p, 0) for p in self.phase_order[: idx + 1])
        if e.broken_t > 0:
            pre_done = sum(b.seams_by_phase.get(p, 0) for p in self.phase_order[:-1])
            if (b.can_seam(e) and done < allowed and done < self.script["pre_p3_seams"]
                    and self.beat_ready(b, pre_done) and T.strain + b.seam_strain <= 0.8 * T.cap):
                return T.hairline, "seam"
            return self.eye(T), "tap"
        return super().boss(b, T, e)

    def yobi_now(self, b, T, need):
        # The canon plan joins the vessels as soon as it can afford the join itself.
        return b.can_yobi()


POLICIES = {"tactical": Tactical, "brute": Brute, "miser": Miser, "reckless": Reckless,
            "canon_script": CanonScript}


def make_policy(name, canon):
    if name == "canon_script":
        return CanonScript(canon.belfry_script())
    return POLICIES[name]()
