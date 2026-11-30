"""Multivariate QC (Hotelling T^2), 2x2 Crossover Equivalence, Factor/Discriminant/CA/VarCluster."""

from stat_engine.multivariate_qc.modules import (
    correspondence_analysis,
    discriminant_analysis,
    equivalence_tost_2x2_crossover,
    factor_analysis,
    hotelling_t2_chart,
    variable_clustering,
)

__all__ = [
    "hotelling_t2_chart",
    "equivalence_tost_2x2_crossover",
    "factor_analysis",
    "discriminant_analysis",
    "correspondence_analysis",
    "variable_clustering",
]
