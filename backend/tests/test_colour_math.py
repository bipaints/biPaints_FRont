"""CIEDE2000 checked against published test pairs (Sharma, Wu & Dalal, 2005)."""

import pytest

from app.catalog.colour_math import ciede2000, delta_e, hex_to_lab, normalise_hex

# (Lab 1, Lab 2, expected Delta E 2000) — pairs from the paper's test table
SHARMA = [
    ((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485), 2.0425),
    ((50.0, 3.1571, -77.2803), (50.0, 0.0, -82.7485), 2.8615),
    ((50.0, 2.8361, -74.0200), (50.0, 0.0, -82.7485), 3.4412),
    ((50.0, -1.3802, -84.2814), (50.0, 0.0, -82.7485), 1.0000),
    ((50.0, 0.0, 0.0), (50.0, -1.0, 2.0), 2.3669),
    ((50.0, 2.49, -0.001), (50.0, -2.49, 0.0009), 7.1792),
    ((60.2574, -34.0099, 36.2677), (60.4626, -34.1751, 39.4387), 1.2644),
    ((63.0109, -31.0961, -5.8663), (62.8187, -29.7946, -4.0864), 1.2630),
    ((35.0831, -44.1164, 3.7933), (35.0232, -40.0716, 1.5901), 1.8645),
    ((22.7233, 20.0904, -46.6940), (23.0331, 14.9730, -42.5619), 2.0373),
]


@pytest.mark.parametrize("lab1,lab2,expected", SHARMA)
def test_ciede2000_matches_published_values(lab1, lab2, expected):
    assert ciede2000(lab1, lab2) == pytest.approx(expected, abs=1e-4)
    assert ciede2000(lab2, lab1) == pytest.approx(expected, abs=1e-4)  # symmetric


def test_identical_colours_are_zero():
    assert delta_e("#2874B2", "#2874b2") == pytest.approx(0, abs=1e-9)


def test_white_lab():
    l, a, b = hex_to_lab("#FFFFFF")
    assert l == pytest.approx(100, abs=0.01) and abs(a) < 0.01 and abs(b) < 0.01


def test_normalise_hex():
    assert normalise_hex("2874b2") == "#2874B2"
    assert normalise_hex(" #A02128 ") == "#A02128"
    assert normalise_hex("blue") is None and normalise_hex("#12345") is None
