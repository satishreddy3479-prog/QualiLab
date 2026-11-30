"""Nonparametrics, Tables, and Equivalence Tests matching Minitab Stat submenus."""

from stat_engine.nonparametrics_equiv_tables.extra import (
    chi_square_gof,
    equivalence_tost_1sample,
    equivalence_tost_2sample,
    equivalence_tost_paired,
    friedman_test,
    moods_median_test,
    runs_test,
    sign_test_1sample,
    tally_variable,
)

__all__ = [
    "sign_test_1sample",
    "moods_median_test",
    "friedman_test",
    "runs_test",
    "tally_variable",
    "chi_square_gof",
    "equivalence_tost_1sample",
    "equivalence_tost_2sample",
    "equivalence_tost_paired",
]
