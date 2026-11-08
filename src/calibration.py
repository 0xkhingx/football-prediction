"""Temperature-scaling calibrator, shaped to fit inference.apply_calibrators.

Temperature scaling p_k -> p_k**(1/T) / sum_j p_j**(1/T) is exactly a
per-outcome transform followed by renormalisation, so one shared object per
outcome slots into the existing {0: c, 1: c, 2: c} calibrator interface with
no serving-code changes. T > 1 softens over-confident probabilities.

Chosen over per-outcome isotonic (overfit: test LL 1.21) after a 6/6-fold
walk-forward SHIP in experiments/results_elo.json (blend+temp vs xgb-only).
"""
from __future__ import annotations

import numpy as np
from scipy.optimize import minimize_scalar

from .metrics import log_loss

T_BOUNDS = (0.5, 2.0)


class TemperatureCalibrator:
    def __init__(self, T: float):
        self.T = float(T)

    def transform(self, x):
        return np.power(np.clip(np.asarray(x, dtype=float), 1e-15, 1.0), 1.0 / self.T)

    def __repr__(self) -> str:
        return f"TemperatureCalibrator(T={self.T:.4f})"


def apply_temperature(probs, T: float) -> np.ndarray:
    p = np.power(np.clip(np.asarray(probs, dtype=float), 1e-15, 1.0), 1.0 / T)
    return p / p.sum(axis=-1, keepdims=True)


def fit_temperature(probs, y) -> float:
    res = minimize_scalar(lambda T: log_loss(y, apply_temperature(probs, T)),
                          bounds=T_BOUNDS, method="bounded")
    return float(res.x)


def temperature_calibrators(T: float) -> dict:
    c = TemperatureCalibrator(T)
    return {0: c, 1: c, 2: c}
