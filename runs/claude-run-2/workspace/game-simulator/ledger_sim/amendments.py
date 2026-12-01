"""Canon amendments and rejected alternatives, applied IN MEMORY ONLY for balance experiments.

The simulator never writes story-engine/data. Each patch mutates a freshly loaded Canon object.

History: the first balance pass found that, under the original Unrung Hour rule (any Gold Seam on the
Broken Warden counts), a brute that never opens Hairline Sight cleared the Hour ~100% of the time.
Amendment A ("the restorer's eye") was adopted into canon; B (a shorter Hour) was tested and rejected.
"""
from __future__ import annotations


def _restorers_eye(canon):
    canon.warden_timed_phase()["seal_requires"] = "hairline_sight"


def _pre_amendment(canon):
    canon.warden_timed_phase().pop("seal_requires", None)


def _short_hour_instead(canon):
    _pre_amendment(canon)
    canon.warden_timed_phase()["timer_seconds"] = 20


AMENDMENTS = {
    "restorers_eye": {
        "label": "A · The restorer's eye — a seal counts only if it follows the crack (Hairline Sight open as the seam lands)",
        "short": "A · restorer's eye",
        "json": '"seal_requires": "hairline_sight"  (world.json → cracked_warden → phases[p3])',
        "patch": _restorers_eye,
    },
    "pre_amendment": {
        "label": "Original rule (before A) — any Gold Seam on the Broken Warden counts",
        "short": "original rule",
        "json": "no seal_requires",
        "patch": _pre_amendment,
    },
    "short_hour_instead": {
        "label": "B · rejected — keep the original seal rule, shorten the Hour 30 s → 20 s",
        "short": "B · 20 s Hour, original rule",
        "json": '"timer_seconds": 20, no seal_requires',
        "patch": _short_hour_instead,
    },
}
