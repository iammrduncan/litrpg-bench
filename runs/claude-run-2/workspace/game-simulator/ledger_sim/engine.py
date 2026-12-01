"""Tick-based battle engine implementing Book 1's System math.

Canon values are read from story-engine/data at runtime; numbers quoted below are today's canon, for the reader.

* Hit damage   = max(1, power * skill_mult - armor) * (Hairline ? 1.5 : 1) * (Broken ? 1.5 : 1)
* Hit fracture = skill_fracture * (Hairline ? 2 : 1) * (Yobitsugi ? 3 : 1); no fracture lands while Broken.
* Fracture >= cap -> Broken for 4 s: staggered (every clock frozen, a swing in flight lost — but a sound
  already travelling, i.e. a shockwave or howl, still arrives). On recovery the gauge empties and the cap
  grows by 40, cumulatively for the whole fight.
* Strain: Hairline Sight +6/s while open; bleeds off at 10/s (default reading: only while the Hairline is
  closed); Gold Seam +20, Urushi Bind +25, Yobitsugi +40. Reaching the cap -> Tremor: no skills for 3 s.
* Gold Seam (cost from canon, boon-adjusted; cd 3 s; target must be Broken): burst 40 + 2*power, flat
  (canon burst_broken_mult 1.0: prose prints 56/58) straight through the crack (armor bypassed); Sealed (-25% outgoing damage) and one sealable pattern removed.
* Urushi Bind (Copper+): roots 2.5 s. A rooted mob cannot reach anyone (clocks frozen, swing glued); the
  rooted Warden cannot swing its tongue (arc attacks), but still tolls.
* Yobitsugi (hidden; once per climb): needs five broken vessels (the party's broken gear + the bowl shard);
  12 s of power x3 and fracture x3.
* Each enemy pattern swings once per its interval (cadence restarts at telegraph start), one telegraph at a
  time; every targeted member spends a moment stepping out, and dodges by telegraph warning.
* Equipment fracture (Dissonant Toll, Toll Hound howl) cracks every target's gear whether or not the blow
  is dodged; a seamed item shatters on any of it.
* The Warden's phases come from world.json; its timed phase (the Unrung Hour) is deathless, starts a timer
  and is silenced only by the required number of Gold Seams on its Broken crack (optionally only with the
  Hairline open — canon key ``seal_requires: "hairline_sight"``).
* Allies strike with canon skills where canon prints them (Odran's Strike: no Hairlines; Cassian's
  Assayer's Thrust: always a Hairline hit via Appraiser's Eye, half power once its tip breaks); Iseul's
  swing is a staging assumption.
* Party: Odran's Rampart Oath (bonded to Hearthward: only while intact or seamed — taunt, allies take less,
  and his planted blade takes the line's equipment fracture), Iseul's Counting Lantern (extra warning on the
  next telegraph), Pell's Heavy Pack (salvage shards per Break), Cassian's late arrival and purse.
"""
from __future__ import annotations

from .canon import BELFRY, BONDED_STATES, VESSEL_STATES

EPS = 1e-9
#: attack shapes that are sound rather than swing: a stagger cannot recall a note already travelling
SOUND_SHAPES = ("shockwave", "howl")


class Pattern:
    __slots__ = ("id", "damage", "telegraph", "interval", "shape", "equip_fracture")

    def __init__(self, pid, damage, telegraph, interval, shape, equip_fracture=0.0):
        self.id = pid
        self.damage = float(damage)
        self.telegraph = float(telegraph)
        self.interval = float(interval)
        self.shape = shape
        self.equip_fracture = float(equip_fracture or 0.0)


class Enemy:
    __slots__ = ("kind", "name", "hp", "max_hp", "armor", "fcap", "fracture", "broken_t", "root_t",
                 "sealed", "sealed_ids", "is_boss", "phases", "phase_idx", "phase_id", "immune", "alive",
                 "breaks", "tele", "tele_t", "tele_warn", "patterns", "timers")


class Member:
    """Tsugu and her allies share the defensive interface; Tsugu also carries her resource state."""

    __slots__ = ("id", "name", "hp", "max_hp", "guard", "power", "alive", "melee", "combatant", "arrived",
                 "interval", "frac", "atk_t", "lock_t", "dmg_taken", "item", "power_mult_unbonded",
                 "strike_mult", "sees_hairline",
                 # Tsugu only
                 "cap", "strain", "gilt", "hairline", "hl_cd", "tremor_t", "cd_tap", "cd_seam", "cd_bind",
                 "yobi_t", "yobi_used", "seam_cost", "tremors", "seams", "binds", "gilt_spent", "hl_time")

    def __init__(self, mid, name, hp, guard, power, melee=True, combatant=True):
        self.id = mid
        self.name = name
        self.hp = self.max_hp = float(hp)
        self.guard = float(guard)
        self.power = float(power)
        self.alive = True
        self.melee = melee
        self.combatant = combatant
        self.arrived = True
        self.interval = 0.0
        self.frac = 0.0
        self.atk_t = 0.0
        self.lock_t = 0.0
        self.dmg_taken = 0.0
        self.item = None
        self.power_mult_unbonded = 1.0
        self.strike_mult = 1.0
        self.sees_hairline = False


class Battle:
    def __init__(self, canon, location, policy, rng, build=None, *, decay_mode=None, purse=True,
                 yobitsugi=True, oath="free", ally_fracture_scale=1.0, record=False):
        c = canon
        A = c.assume
        self.c = c
        self.A = A
        self.rng = rng
        self.policy = policy
        self.dt = float(A["dt"])
        self.t = 0.0
        self.location = location
        self.ctx = ctx = c.encounter_context(location)
        self.is_belfry = location == BELFRY
        # Canon: system.json combat.strain_decay_while_hairline_open; decay_mode overrides it for sensitivity runs.
        self.decay_always = c.strain_decay_while_open if decay_mode is None else decay_mode == "always"
        self.purse_enabled = purse
        self.yobi_enabled = bool(yobitsugi) and self.is_belfry
        self.oath_mode = oath
        self.record = record
        self.log: list[tuple[float, str]] = []
        self.unsealable = set(A["unsealable_patterns"]["ids"])

        S = c.skills
        self.sk_tap = S["tap_test"]
        self.sk_hl = S["hairline_sight"]
        self.sk_seam = S["gold_seam"]
        self.sk_bind = S["urushi_bind"]
        self.sk_yobi = S["yobitsugi"]
        self.sk_rampart = S["rampart_oath"]
        self.sk_lantern = S["counting_lantern"]
        self.hl_rate = float(self.sk_hl["strain_per_sec"])
        self.hl_toggle_cd = float(self.sk_hl["cooldown"])
        self.seam_strain = float(self.sk_seam["strain"])
        self.bind_strain = float(self.sk_bind["strain"])
        self.yobi_strain = float(self.sk_yobi["strain"])
        self.yobi_cost = int(self.sk_yobi["gilt"])
        self.yobi_needs = int(self.sk_yobi["unlock"]["requires_broken_vessels"])
        self.script = c.belfry_script() if self.is_belfry else None

        # ---------------------------------------------------------------- Tsugu
        tier = c.tier(ctx["tier"])
        self.tier_id = tier["id"]
        self.tier_rank = c.tier_rank[tier["id"]]
        cap = float(tier["strain_cap"])
        power = float(tier["power"])
        seam_cost = int(self.sk_seam["gilt"])
        self.build = None
        if self.tier_rank >= c.tier_rank["copper"]:  # the boon is chosen at Copper
            self.build = build or c.canon_boon
            eff = c.boons[self.build]["effect"]
            cap += eff.get("strain_cap", 0)
            power += eff.get("power", 0)
            seam_cost += eff.get("gold_seam_cost", 0)
        T = Member("tsugu", c.characters["tsugu"]["name"], tier["vigor"], tier["guard"], power)
        T.cap = cap
        T.strain = 0.0
        T.gilt = int(ctx["gilt"])
        T.hairline = False
        T.hl_cd = 0.0
        T.tremor_t = 0.0
        T.cd_tap = T.cd_seam = T.cd_bind = 0.0
        T.yobi_t = 0.0
        T.yobi_used = False
        T.seam_cost = seam_cost
        T.tremors = T.seams = T.binds = T.gilt_spent = 0
        T.hl_time = 0.0
        self.T = T
        unlock = self.sk_bind["unlock"]
        self.bind_unlocked = unlock["type"] != "tier" or self.tier_rank >= c.tier_rank[unlock["tier"]]

        # ---------------------------------------------------------------- allies
        self.allies: list[Member] = []
        self.by_id = {"tsugu": T}
        for cid in ctx["party"]:
            ch = c.characters[cid]
            a = A["allies"][cid]
            if cid in ctx["late"] and a.get("arrives_when_boss_hp_frac_below") is None:
                continue  # joins the scene after the fight (e.g. Iseul at the end of F1): not a combatant
            m = Member(cid, ch["name"], ch.get("vigor", a.get("vigor", 0)), ch.get("guard", a.get("guard", 0)),
                       ch.get("power", a.get("power", 0)), melee=a["melee"], combatant=a["combatant"])
            m.interval = float(a.get("attack_interval", 0) or 0)
            if a.get("strike_skill"):  # canon strike (skills.json): Odran's Strike, Cassian's Assayer's Thrust
                st = c.ally_strike(a["strike_skill"])
                m.frac = st["fracture"]
                m.strike_mult = st["power_mult"]
                m.sees_hairline = st["hairline"]
                m.power_mult_unbonded = st["broken_power_mult"]
            else:  # staging assumption (Iseul)
                m.frac = float(a.get("fracture_per_hit", 0) or 0)
            m.frac *= float(ally_fracture_scale)
            m.atk_t = m.interval * rng.uniform(0.3, 1.0) if m.interval else 0.0
            m.arrived = cid not in ctx["late"]
            m.item = c.item_of_owner.get(cid)
            self.allies.append(m)
            self.by_id[cid] = m
        self.members = [T] + self.allies

        # ---------------------------------------------------------------- items
        self.items: dict[str, dict] = {}
        party_ids = set(ctx["party"]) | {"tsugu"}
        for iid, st in ctx["items"].items():
            if st is None or c.items[iid].get("owner") not in party_ids:
                continue
            integ = A["equipment"].get(iid, {})
            self.items[iid] = {"state": st, "integrity": float(integ.get("integrity", 0)) if isinstance(integ, dict) else 0.0}
        self.items_start = {k: v["state"] for k, v in self.items.items()}
        self.item_events: list[tuple] = []

        # ---------------------------------------------------------------- bookkeeping
        self.lantern_cd = 0.0
        self.rampart_cd = 0.0
        self.rampart_t = 0.0
        self.fragments = 0
        self.seals = 0
        self.seals_required = 0
        self.p3_t = None
        self.p3_start = None
        self.p3_threshold = 0.0
        self.p3_seals = 0
        self.seal_requires_hairline = False
        self.missed_seals = 0
        self.result = None
        self.gilt_start = T.gilt
        self.gilt_trace = [T.gilt]
        self.seams_by_phase: dict[str, int] = {}
        self.yobi_phase = None
        self.breaks = 0
        self.kills = 0
        self.interrupts = 0
        self.oaths = 0
        self.lantern_marks = 0
        self.purse_received = False
        self.phase_times: dict[str, float] = {}
        self.damage_dealt = 0.0
        self.mob_budget = int(ctx["gilt"] * float(A["mob_policy"]["seam_budget_fraction_of_entry_purse"]))
        self.gift = self.script["gift"] if self.script else None
        self.gift_giver = None
        if self.gift:
            gift_ev = next(e for e in ctx["events"] if e["id"] == self.gift["event"])
            givers = [p for p in gift_ev["present"] if p in ctx["late"]]
            self.gift_giver = givers[0] if givers else None

        enc = A["encounters"][location]
        self.label = enc["label"]
        self.waves = [list(w) for w in enc["waves"]]
        self.wave_idx = -1
        self.enemies: list[Enemy] = []
        self.next_wave_t = 0.0
        self.focus = None
        self._spawn_next_wave()

    # ================================================================== helpers
    def note(self, text):
        if self.record:
            self.log.append((round(self.t, 1), text))

    def item_state(self, iid):
        st = self.items.get(iid)
        return st["state"] if st else None

    def enemies_alive(self):
        return sum(1 for e in self.enemies if e.alive)

    def vessels(self):
        """Broken vessels Tsugu can join: the party's broken/shattered things plus the carried bowl shard."""
        return sum(1 for st in self.items.values() if st["state"] in VESSEL_STATES)

    def hearthward_at_risk(self, e):
        return self.item_state("hearthward") == "seamed" and any(
            p.equip_fracture > 0 and p.id not in self.unsealable for p in e.patterns)

    def can_seam(self, e):
        T = self.T
        return (e is not None and e.alive and e.broken_t > 0 and T.cd_seam <= EPS and T.gilt >= T.seam_cost
                and T.tremor_t <= 0 and T.lock_t <= 0)

    def can_bind(self, e):
        T = self.T
        return (self.bind_unlocked and e is not None and e.alive and T.cd_bind <= EPS and e.broken_t <= 0
                and e.root_t <= 0 and T.tremor_t <= 0 and T.lock_t <= 0)

    def can_yobi(self):
        T = self.T
        return (self.yobi_enabled and not T.yobi_used and T.gilt >= self.yobi_cost
                and self.vessels() >= self.yobi_needs and T.tremor_t <= 0 and T.lock_t <= 0)

    # ================================================================== setup
    def _make_enemy(self, kind):
        c, A = self.c, self.A
        d = c.enemies[kind]
        e = Enemy()
        e.kind = kind
        e.name = d["name"]
        e.hp = e.max_hp = float(d["hp"])
        e.armor = float(d["armor"])
        e.fcap = float(d["fracture_cap"])
        e.fracture = 0.0
        e.broken_t = 0.0
        e.root_t = 0.0
        e.sealed = False
        e.sealed_ids = set()
        e.immune = False
        e.alive = True
        e.breaks = 0
        e.tele = None
        e.tele_t = 0.0
        e.tele_warn = 0.0
        e.phases = d.get("phases")
        e.is_boss = bool(e.phases)
        e.phase_idx = -1
        e.phase_id = None
        if e.is_boss:
            timed = [i for i, ph in enumerate(e.phases) if ph.get("timer_seconds")]
            if timed:
                self.p3_threshold = float(e.phases[timed[0] - 1]["hp_above"])
                self.p3_seals = int(e.phases[timed[0]]["requires_seals"])
                self.seal_requires_hairline = e.phases[timed[0]].get("seal_requires") == "hairline_sight"
            self._enter_phase(e, 0)
        else:
            pats = [Pattern("strike", d["attack"], A["mob_telegraph_seconds"], d["attack_interval"], "single")]
            for x in A["extra_patterns"].get(kind, []):
                pats.append(Pattern(x["id"], x["damage"], x["telegraph"], x["interval"], x["shape"],
                                    x.get("equipment_fracture", 0)))
            e.patterns = pats
            e.timers = {p.id: p.interval * self.rng.uniform(0.5, 1.0) for p in pats}
        return e

    def _spawn_next_wave(self):
        self.wave_idx += 1
        self.enemies = [self._make_enemy(k) for k in self.waves[self.wave_idx]]
        self.note(f"Wave {self.wave_idx + 1}: " + ", ".join(e.name for e in self.enemies))

    def _enter_phase(self, e, idx):
        ph = e.phases[idx]
        e.phase_idx = idx
        e.phase_id = ph["id"]
        e.patterns = [Pattern(a["id"], a["damage"], a["telegraph"], a["interval"], a["shape"],
                              a.get("equipment_fracture", 0))
                      for a in ph["attacks"] if a["id"] not in e.sealed_ids]
        e.timers = {p.id: p.interval * self.rng.uniform(0.5, 1.0) for p in e.patterns}
        signature = ph["name"].lower().replace(" ", "_")
        if idx > 0 and signature in e.timers and self.A.get("phase_opens_with_signature_attack", {}).get("enabled"):
            e.timers[signature] = 0.0  # a phase named for an attack opens with it ("Dissonant Toll")
        e.tele = None
        self.phase_times[ph["id"]] = round(self.t, 1)
        if idx > 0:
            self.note(f"{e.name} enters {ph['id']} — {ph['name']} (HP {e.hp:.0f}/{e.max_hp:.0f})")
        if ph.get("timer_seconds"):
            e.immune = True
            if e.hp < 1:
                e.hp = 1.0
            self.p3_t = float(ph["timer_seconds"])
            self.p3_start = self.t
            self.seals_required = int(ph["requires_seals"])
            self.note(f"THE UNRUNG HOUR — {self.p3_t:.0f}s to land {self.seals_required} seals on the crack")
        if self.gift and self.purse_enabled and ph["id"] == self.gift["phase"] and not self.purse_received:
            giver = self.by_id.get(self.gift_giver) if self.gift_giver else None
            if giver is None or (giver.alive and giver.arrived):
                self.T.gilt += self.gift["amount"]
                self.gilt_trace.append(self.T.gilt)
                self.purse_received = True
                who = giver.name if giver else "an ally"
                self.note(f"{who} throws his purse: Gilt +{self.gift['amount']} → {self.T.gilt}")

    def _check_phase(self, e):
        frac = e.hp / e.max_hp
        while e.phase_idx + 1 < len(e.phases) and frac <= e.phases[e.phase_idx]["hp_above"]:
            self._enter_phase(e, e.phase_idx + 1)
            if e.immune:
                break

    def _check_arrivals(self, e):
        frac = e.hp / e.max_hp
        for a in self.allies:
            if a.arrived or not a.alive:
                continue
            thr = self.A["allies"][a.id].get("arrives_when_boss_hp_frac_below")
            if thr is not None and frac < thr:
                a.arrived = True
                a.atk_t = a.interval
                self.note(f"{a.name} arrives on the Belfry stair")

    # ================================================================== main loop
    def run(self):
        while self.result is None:
            self.step()
        return self.summary()

    def step(self):
        dt = self.dt
        self.t += dt
        if self.lantern_cd > 0:
            self.lantern_cd -= dt
        if self.rampart_cd > 0:
            self.rampart_cd -= dt
        if self.rampart_t > 0:
            self.rampart_t -= dt
        if not any(e.alive for e in self.enemies) and self.t >= self.next_wave_t - EPS:
            self._spawn_next_wave()
        alive = [e for e in self.enemies if e.alive]
        self.focus = self.policy.choose_focus(self, alive) if alive else None
        self._tsugu_tick()
        if self.result is None:
            for a in self.allies:
                if a.alive and a.arrived and a.combatant:
                    self._ally_tick(a)
                    if self.result is not None:
                        break
        if self.result is None:
            for e in self.enemies:
                if e.alive:
                    self._enemy_tick(e)
        if self.result is not None:
            return
        if not self.T.alive:
            self._finish(False, "tsugu_down")
        elif self.p3_t is not None:
            self.p3_t -= dt
            if self.p3_t <= EPS:
                self.note("The Fifth Bell rings. The floor gives way.")
                self._finish(False, "unrung_hour")
        if self.result is None and self.t >= self.A["timeout_seconds"]:
            self._finish(False, "timeout")

    def _finish(self, won, reason):
        if self.result is None:
            self.result = (won, reason)
            self.note(("VICTORY" if won else "DEFEAT") + f" — {reason}")

    # ================================================================== Tsugu
    def _add_strain(self, amount):
        T = self.T
        T.strain += amount
        if T.strain >= T.cap and T.tremor_t <= 0:
            self._tremor()

    def _tremor(self):
        T = self.T
        T.tremor_t = self.c.tremor_seconds
        T.hairline = False
        T.tremors += 1
        self.note(f"TREMOR — Tsugu's hands lock at strain {T.strain:.0f}/{T.cap:.0f}")

    def _tsugu_tick(self):
        T = self.T
        dt = self.dt
        if T.hairline:
            T.strain += self.hl_rate * dt
            T.hl_time += dt
            if self.decay_always:
                T.strain -= self.c.strain_decay * dt
        else:
            T.strain -= self.c.strain_decay * dt
        if T.strain < 0:
            T.strain = 0.0
        if T.cd_tap > 0:
            T.cd_tap -= dt
        if T.cd_seam > 0:
            T.cd_seam -= dt
        if T.cd_bind > 0:
            T.cd_bind -= dt
        if T.hl_cd > 0:
            T.hl_cd -= dt
        if T.yobi_t > 0:
            T.yobi_t -= dt
        if T.lock_t > 0:
            T.lock_t -= dt
        if T.tremor_t > 0:
            T.tremor_t -= dt
            return
        if T.strain >= T.cap:
            self._tremor()
            return
        e = self.focus
        if e is None:
            if T.hairline and T.hl_cd <= EPS:
                T.hairline = False
                T.hl_cd = self.hl_toggle_cd
            return
        want_hl, action = self.policy.decide(self, T, e)
        if want_hl != T.hairline and T.hl_cd <= EPS:
            T.hairline = want_hl
            T.hl_cd = self.hl_toggle_cd
        if T.lock_t > 0 or action is None or action == "wait":
            return
        if action == "seam" and self.can_seam(e):
            self._do_seam(e)
        elif action == "bind" and self.can_bind(e):
            self._do_bind(e)
        elif action == "yobi" and self.can_yobi():
            self._do_yobi(e)
        elif T.cd_tap <= EPS:
            self._do_tap(e)

    def _tsugu_power(self):
        T = self.T
        return T.power * (float(self.sk_yobi["power_mult"]) if T.yobi_t > 0 else 1.0)

    def _do_tap(self, e):
        T = self.T
        T.cd_tap = float(self.sk_tap["cooldown"])
        frac = float(self.sk_tap["fracture"])
        if T.yobi_t > 0:
            frac *= float(self.sk_yobi["fracture_mult"])
        self._hit(e, self._tsugu_power(), float(self.sk_tap["power_mult"]), T.hairline, frac)

    def _do_seam(self, e):
        T = self.T
        in_p3 = self.p3_t is not None and e.is_boss
        cost = T.seam_cost
        T.gilt -= cost
        T.gilt_spent += cost
        self.gilt_trace.append(T.gilt)
        T.cd_seam = float(self.sk_seam["cooldown"])
        T.seams += 1
        ph = e.phase_id if e.is_boss else "mob"
        self.seams_by_phase[ph] = self.seams_by_phase.get(ph, 0) + 1
        silencing = (in_p3 and self.seals + 1 >= self.seals_required
                     and (T.hairline or not self.seal_requires_hairline))
        if silencing:
            T.strain += self.seam_strain  # her hands lock as the bell falls silent: no fight left to lose
        else:
            self._add_strain(self.seam_strain)
        burst = (float(self.sk_seam["burst_base"]) + float(self.sk_seam["burst_power_mult"]) * self._tsugu_power()) \
            * float(self.sk_seam.get("burst_broken_mult", 1.0))
        pid = self.policy.seal_choice(self, e)
        e.sealed = True
        if pid is not None:
            e.sealed_ids.add(pid)
            e.patterns = [p for p in e.patterns if p.id != pid]
            e.timers.pop(pid, None)
        sealed_txt = f", seals {pid}" if pid else ""
        self.note(f"Gold Seam on {e.name} (Gilt −{cost} → {T.gilt}; strain {T.strain:.0f}){sealed_txt}")
        self._damage(e, burst)
        if in_p3:
            if self.seal_requires_hairline and not T.hairline:
                self.missed_seals += 1
                self.note("…the gold runs beside the crack, not into it — without the Hairline she cannot follow the line")
                return
            self.seals += 1
            self.note(f"SEAL {self.seals}/{self.seals_required} on the bell-crack")
            if self.seals >= self.seals_required:
                self._finish(True, "silenced")

    def _do_bind(self, e):
        T = self.T
        T.cd_bind = float(self.sk_bind["cooldown"])
        T.binds += 1
        self._add_strain(self.bind_strain)
        e.root_t = float(self.sk_bind["root_seconds"])
        if e.tele is not None and (not e.is_boss or e.tele.shape == "arc"):  # lacquer glues the limb mid-swing
            p = e.tele
            e.tele = None
            self.interrupts += 1
            self.note(f"Urushi Bind glues {e.name}'s {p.id} mid-swing (strain {T.strain:.0f})")
        else:
            self.note(f"Urushi Bind plants {e.name} (strain {T.strain:.0f})")

    def _do_yobi(self, e):
        T = self.T
        T.gilt -= self.yobi_cost
        T.gilt_spent += self.yobi_cost
        self.gilt_trace.append(T.gilt)
        T.yobi_used = True
        T.yobi_t = float(self.sk_yobi["duration"])
        self.yobi_phase = e.phase_id if e.is_boss else "mob"
        need = self.yobi_needs
        joined = []
        for iid, st in self.items.items():
            if need and st["state"] in VESSEL_STATES:
                if not self.c._transition_ok(st["state"], "joined"):
                    raise RuntimeError(f"illegal join of {iid} from {st['state']}")
                self.item_events.append((round(self.t, 1), iid, st["state"], "joined", "yobitsugi"))
                st["state"] = "joined"
                joined.append(iid)
                need -= 1
        if need:
            raise RuntimeError("Yobitsugi fired without five vessels")
        self.items["yobitsugi_blade"] = {"state": "intact", "integrity": 0.0}
        self._add_strain(self.yobi_strain)
        self.note(f"YOBITSUGI — five vessels, one seam ({', '.join(joined)}); Gilt −{self.yobi_cost} → {T.gilt}")

    # ================================================================== allies
    def _ally_power(self, a):
        if a.item and self.item_state(a.item) not in BONDED_STATES:
            return a.power * a.power_mult_unbonded
        return a.power

    def _ally_tick(self, a):
        dt = self.dt
        if a.lock_t > 0:
            a.lock_t -= dt
            return
        a.atk_t -= dt
        if a.atk_t <= EPS:
            e = self.focus
            if e is None or not e.alive:
                a.atk_t = 0.0
                return
            a.atk_t += a.interval
            self._hit(e, self._ally_power(a), a.strike_mult, a.sees_hairline, a.frac)

    # ================================================================== damage & fracture
    def _hit(self, e, power, mult, hairline, frac):
        c = self.c
        broken = e.broken_t > 0
        dmg = power * mult - e.armor
        if dmg < 1.0:
            dmg = 1.0
        if hairline:
            dmg *= c.hairline_damage_mult
        if broken:
            dmg *= c.broken_damage_mult
        self._damage(e, dmg)
        if e.alive and not broken and self.result is None:
            if hairline:
                frac *= c.hairline_fracture_mult
            e.fracture += frac
            if e.fracture >= e.fcap:
                self._break(e)

    def _damage(self, e, dmg):
        e.hp -= dmg
        self.damage_dealt += dmg
        if e.is_boss:
            if e.immune:
                if e.hp < 1.0:
                    e.hp = 1.0
            else:
                self._check_phase(e)
                self._check_arrivals(e)
        elif e.hp <= 0:
            e.alive = False
            e.hp = 0.0
            self._on_kill(e)

    def _break(self, e):
        c = self.c
        e.broken_t = c.broken_seconds
        e.breaks += 1
        self.breaks += 1
        e.fracture = e.fcap
        if e.tele is not None and e.tele.shape not in SOUND_SHAPES:
            e.tele = None  # the swing in flight is lost (a sounding note is not)
        pell = self.by_id.get("pell")
        frag = ""
        if pell is not None and pell.alive and pell.arrived:  # Heavy Pack: salvage shards from every Break
            self.fragments += c.shards_per_break
            frag = f"; Pell bags a shard ({self.fragments})"
        self.note(f"BREAK #{e.breaks} — {e.name} staggers (cap was {e.fcap:.0f}){frag}")

    def _on_kill(self, e):
        self.kills += 1
        self.note(f"{e.name} falls")
        if not any(x.alive for x in self.enemies):
            if self.wave_idx + 1 < len(self.waves):
                self.next_wave_t = self.t + float(self.A["wave_breather_seconds"])
            else:
                self._finish(True, "cleared")

    # ================================================================== enemies
    def _enemy_tick(self, e):
        dt = self.dt
        if e.broken_t > 0:  # staggered: the whole body reels, every clock stops
            e.broken_t -= dt
            if e.broken_t <= EPS:
                e.broken_t = 0.0
                e.fracture = 0.0
                e.fcap += self.c.fracture_cap_growth
            if e.tele is not None:  # ...but a note already sounding still arrives
                e.tele_t -= dt
                if e.tele_t <= EPS:
                    p = e.tele
                    e.tele = None
                    self._resolve(e, p, e.tele_warn)
            return
        rooted = e.root_t > 0
        if rooted:
            e.root_t -= dt
            if not e.is_boss:  # a glued Sherd or hound cannot reach anyone: its clocks stop
                return
        timers = e.timers
        for p in e.patterns:
            timers[p.id] -= dt
        if e.tele is not None:
            e.tele_t -= dt
            if e.tele_t <= EPS:
                p = e.tele
                e.tele = None
                self._resolve(e, p, e.tele_warn)
            return
        ready = None
        best = 0.0
        for p in e.patterns:
            tm = timers[p.id]
            if tm <= EPS and (ready is None or tm < best):
                if rooted and p.shape == "arc":  # a planted bell cannot swing its tongue round to you
                    continue
                ready = p
                best = tm
        if ready is not None:
            self._begin_telegraph(e, ready)

    def _begin_telegraph(self, e, p):
        c = self.c
        e.tele = p
        e.tele_t = p.telegraph
        e.timers[p.id] = p.interval  # cadence: one swing of each pattern per interval
        warn = p.telegraph
        iseul = self.by_id.get("iseul")
        if (iseul is not None and iseul.alive and iseul.arrived and self.lantern_cd <= EPS
                and self.item_state("counting_lantern") in BONDED_STATES):
            warn += c.lantern_warning
            self.lantern_cd = float(self.sk_lantern["cooldown"])
            self.lantern_marks += 1
        e.tele_warn = warn
        odran = self.by_id.get("odran")
        if (self.oath_mode == "free" and odran is not None and odran.alive and odran.arrived
                and self.rampart_cd <= EPS and self.item_state("hearthward") in BONDED_STATES
                and (p.damage > 0 or p.equip_fracture > 0)):
            self.rampart_t = c.rampart_seconds
            self.rampart_cd = float(self.sk_rampart["cooldown"])
            self.oaths += 1

    def _resolve(self, e, p, warn):
        c, A, rng = self.c, self.A, self.rng
        shape = p.shape
        melee = [m for m in self.members if m.alive and m.arrived and m.melee]
        odran = self.by_id.get("odran")
        rampart = self.rampart_t > 0 and odran is not None and odran.alive
        if shape == "ring":
            targets = melee
        elif shape in ("shockwave", "howl"):
            targets = [m for m in self.members if m.alive and m.arrived]
        elif shape == "arc":
            targets = [m for m in melee if rng.random() < A["arc_hit_chance"]]
            if not targets and melee:
                targets = [rng.choice(melee)]
        else:  # single target; Rampart Oath taunts it onto Odran
            if rampart and odran.melee:
                targets = [odran]
            else:
                targets = [rng.choice(melee)] if melee else []
        if not targets:
            return
        dg = A["dodge"]
        pd = dg["base"] + dg["per_second_of_warning"] * warn
        if pd > dg["max"]:
            pd = dg["max"]
        pd *= dg["shape_mult"].get(shape, 1.0)
        rec = float(dg["recovery_seconds"])
        sealed_mult = c.sealed_damage_mult if e.sealed else 1.0
        if p.equip_fracture > 0:
            if rampart:
                # Odran plants the bonded blade for the whole line; Hearthward takes the dissonance for everyone.
                self._equip_hit("hearthward", p.equip_fracture, p.id)
            else:
                # Dissonance is sound: you can step out of the blow, not out of the note.
                for m in targets:
                    if m.item:
                        self._equip_hit(m.item, p.equip_fracture, p.id)
        for m in targets:
            braced = rampart and m is odran
            if m.lock_t < rec:
                m.lock_t = rec
            if not braced and rng.random() < pd:
                continue
            if p.damage > 0:
                dmg = p.damage * sealed_mult - m.guard
                if dmg < 1.0:
                    dmg = 1.0
                if rampart and m is not odran:
                    dmg *= 1.0 - c.rampart_reduction
                m.hp -= dmg
                m.dmg_taken += dmg
                if m.hp <= 0 and m.alive:
                    m.hp = 0.0
                    m.alive = False
                    self.note(f"{m.name} goes down ({p.id})")

    def _equip_hit(self, iid, amount, cause):
        st = self.items.get(iid)
        if st is None:
            return
        s = st["state"]
        if s not in ("intact", "seamed", "cracked"):
            return
        if s == "seamed":
            new = "shattered"  # canon: a seamed thing is fragile at the seam; a second break shatters it
        else:
            st["integrity"] -= amount
            if st["integrity"] > 0:
                return
            new = "broken"
        if not self.c._transition_ok(s, new):
            raise RuntimeError(f"illegal item transition {iid}: {s} -> {new}")
        st["state"] = new
        self.item_events.append((round(self.t, 1), iid, s, new, cause))
        self.note(f"{self.c.items[iid]['name']} — {s} → {new} ({cause})")

    # ================================================================== results
    def summary(self):
        T = self.T
        won, reason = self.result
        return {
            "won": won,
            "reason": reason,
            "time": round(self.t, 2),
            "p3_time": round(self.t - self.p3_start, 2) if self.p3_start is not None else None,
            "seals": self.seals,
            "missed_seals": self.missed_seals,
            "gilt_start": self.gilt_start,
            "gilt_end": T.gilt,
            "gilt_spent": T.gilt_spent,
            "gilt_trace": list(self.gilt_trace),
            "tremors": T.tremors,
            "tsugu_dmg": round(T.dmg_taken, 1),
            "tsugu_hp": round(max(T.hp, 0.0), 1),
            "tsugu_max_hp": T.max_hp,
            "party_dmg": round(sum(a.dmg_taken for a in self.allies), 1),
            "seams": T.seams,
            "seams_by_phase": dict(self.seams_by_phase),
            "binds": T.binds,
            "interrupts": self.interrupts,
            "yobi_phase": self.yobi_phase,
            "breaks": self.breaks,
            "fragments": self.fragments,
            "hairline_time": round(T.hl_time, 1),
            "items_start": dict(self.items_start),
            "items_end": {k: v["state"] for k, v in self.items.items()},
            "item_events": list(self.item_events),
            "allies_down": [a.id for a in self.allies if not a.alive],
            "purse": self.purse_received,
            "oaths": self.oaths,
            "lantern_marks": self.lantern_marks,
            "phase_times": dict(self.phase_times),
            "strain_cap": T.cap,
            "power": T.power,
            "seam_cost": T.seam_cost,
        }
