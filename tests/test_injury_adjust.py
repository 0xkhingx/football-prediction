import numpy as np

from src.injury_adjust import shift


def test_equal_or_no_injuries_change_nothing():
    p = np.array([[0.5, 0.3, 0.2]])
    assert np.allclose(shift(p, np.array([[0.0, 0.0]]), 0.6), p)
    assert np.allclose(shift(p, np.array([[0.2, 0.2]]), 0.6), p)


def test_home_injuries_move_probability_to_the_away_side():
    p = np.array([[0.5, 0.3, 0.2]])
    out = shift(p, np.array([[0.3, 0.0]]), 0.6)
    assert np.isclose(out.sum(), 1.0)
    assert out[0, 0] < p[0, 0] and out[0, 2] > p[0, 2]
