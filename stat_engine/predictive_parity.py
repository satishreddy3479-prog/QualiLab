"""Phase 5 Deterministic Predictive Analytics Module (CART, Random Forests, Gradient Boosting, AutoML)."""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np
from sklearn.ensemble import (
    GradientBoostingClassifier,
    GradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from stat_engine.core.validation import ValidationError


def _prepare_supervised(
    y_vals: Sequence[Any],
    xs: Sequence[dict[str, Any]],
    task: str,
) -> tuple[np.ndarray, np.ndarray, list[str]]:
    if not xs:
        raise ValidationError("Select at least 1 numeric predictor column.")
    x_names = [str(x.get("name") or f"X{i + 1}") for i, x in enumerate(xs)]
    n_rows = min(len(y_vals), *(len(x.get("values") or []) for x in xs))
    clean_x: list[list[float]] = []
    clean_y: list[Any] = []
    for r in range(n_rows):
        sy = "" if y_vals[r] is None else str(y_vals[r]).strip()
        if not sy or sy in ("*", "NA", "N/A"):
            continue
        row_x: list[float] = []
        ok = True
        for x in xs:
            sx = "" if (x.get("values") or [])[r] is None else str((x.get("values") or [])[r]).strip()
            if not sx or sx in ("*", "NA", "N/A"):
                ok = False
                break
            xv = float(sx)
            if not math.isfinite(xv):
                ok = False
                break
            row_x.append(xv)
        if ok:
            if task == "regression":
                yv = float(sy)
                if math.isfinite(yv):
                    clean_x.append(row_x)
                    clean_y.append(yv)
            else:
                clean_x.append(row_x)
                clean_y.append(sy)
    if len(clean_y) < 10:
        raise ValidationError(f"Predictive models require at least 10 complete rows (got {len(clean_y)}).")
    X = np.asarray(clean_x, dtype=np.float64)
    Y = np.asarray(clean_y)
    if task == "classification" and len(np.unique(Y)) < 2:
        raise ValidationError("Classification requires at least 2 distinct target classes.")
    return X, Y, x_names


def _cv_eval(estimator: Any, X: np.ndarray, Y: np.ndarray, task: str, seed: int) -> dict[str, Any]:
    n_splits = min(5, len(Y))
    if task == "classification":
        min_cls = int(np.min(np.unique(Y, return_counts=True)[1]))
        folds = max(2, min(n_splits, min_cls))
        cv = StratifiedKFold(n_splits=folds, shuffle=True, random_state=seed)
        scores = cross_val_score(estimator, X, Y, cv=cv, scoring="accuracy")
        return {"metric_name": "CV Accuracy", "cv_score": round(float(np.mean(scores)), 4), "cv_folds": folds}
    folds = max(2, n_splits)
    cv = KFold(n_splits=folds, shuffle=True, random_state=seed)
    neg_mse = cross_val_score(estimator, X, Y, cv=cv, scoring="neg_mean_squared_error")
    rmse = float(np.sqrt(max(0.0, -float(np.mean(neg_mse)))))
    r2_scores = cross_val_score(estimator, X, Y, cv=cv, scoring="r2")
    return {"metric_name": "CV RMSE", "cv_score": round(rmse, 5), "cv_r2": round(float(np.mean(r2_scores)), 4), "cv_folds": folds}


def run_predictive_model(
    model_kind: str,
    y_vals: Sequence[Any],
    xs: Sequence[dict[str, Any]],
    task: str = "regression",
    seed: int = 42,
    n_estimators: int = 100,
    max_depth: int = 4,
    criterion: str | None = None,
) -> dict[str, Any]:
    X, Y, x_names = _prepare_supervised(y_vals, xs, task)
    mk = model_kind.lower().strip()

    if mk == "cart":
        if task == "classification":
            crit = criterion if criterion in {"gini", "entropy", "log_loss"} else "gini"
            est = DecisionTreeClassifier(criterion=crit, max_depth=max_depth, random_state=seed)
        else:
            crit = criterion if criterion in {"squared_error", "friedman_mse", "absolute_error", "poisson"} else "squared_error"
            est = DecisionTreeRegressor(criterion=crit, max_depth=max_depth, random_state=seed)
    elif mk == "random_forest":
        est = RandomForestClassifier(n_estimators=n_estimators, oob_score=True, random_state=seed) if task == "classification" else RandomForestRegressor(n_estimators=n_estimators, oob_score=True, random_state=seed)
    elif mk == "gradient_boosting":
        est = GradientBoostingClassifier(n_estimators=n_estimators, random_state=seed) if task == "classification" else GradientBoostingRegressor(n_estimators=n_estimators, random_state=seed)
    elif mk == "automl":
        candidates = (
            [("Logistic Regression", LogisticRegression(max_iter=500)), ("CART", DecisionTreeClassifier(max_depth=4, random_state=seed)), ("Random Forest", RandomForestClassifier(n_estimators=80, random_state=seed)), ("Gradient Boosting", GradientBoostingClassifier(n_estimators=80, random_state=seed))]
            if task == "classification"
            else [("Linear OLS", LinearRegression()), ("CART", DecisionTreeRegressor(max_depth=4, random_state=seed)), ("Random Forest", RandomForestRegressor(n_estimators=80, random_state=seed)), ("Gradient Boosting", GradientBoostingRegressor(n_estimators=80, random_state=seed))]
        )
        leaderboard = []
        for label, cand in candidates:
            ev = _cv_eval(cand, X, Y, task, seed)
            leaderboard.append({"model": label, **ev})
        leaderboard.sort(key=lambda r: -r["cv_score"] if task == "classification" else r["cv_score"])
        return {"model_kind": "AutoML CV Tournament", "task": task, "n": int(len(Y)), "seed": seed, "leaderboard": leaderboard, "best_model": leaderboard[0]["model"]}
    else:
        raise ValidationError(f"Unsupported predictive model kind '{model_kind}'.")

    cv_res = _cv_eval(est, X, Y, task, seed)
    est.fit(X, Y)
    importances = getattr(est, "feature_importances_", None)
    imp_list = (
        [{"predictor": x_names[i], "importance_pct": round(float(importances[i]) * 100.0, 2)} for i in range(len(x_names))]
        if importances is not None
        else []
    )
    imp_list.sort(key=lambda d: -d["importance_pct"])
    oob = getattr(est, "oob_score_", None)
    return {
        "model_kind": mk.upper(),
        "task": task,
        "n": int(len(Y)),
        "seed": seed,
        **cv_res,
        **({"oob_score": round(float(oob), 4)} if oob is not None else {}),
        "feature_importance": imp_list,
    }
