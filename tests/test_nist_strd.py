"""NIST StRD accuracy: every dataset must reach the LRE threshold for its difficulty level."""

from __future__ import annotations

import pytest

from tests import nist_strd_runner as nist


@pytest.mark.parametrize("name", nist.UNIVARIATE)
def test_univariate(name: str) -> None:
    r = nist.run_univariate(name)
    assert r.passed, f"{name}: min LRE {r.min_lre:.1f} < {r.threshold} {r.values} {r.error or ''}"


@pytest.mark.parametrize("name", nist.ANOVA)
def test_one_way_anova(name: str) -> None:
    r = nist.run_anova(name)
    assert r.passed, f"{name}: min LRE {r.min_lre:.1f} < {r.threshold} {r.values} {r.error or ''}"


@pytest.mark.parametrize("name", list(nist.LINEAR))
def test_linear_regression(name: str) -> None:
    r = nist.run_linear(name)
    assert r.passed, f"{name}: min LRE {r.min_lre:.1f} < {r.threshold} {r.values} {r.error or ''}"
