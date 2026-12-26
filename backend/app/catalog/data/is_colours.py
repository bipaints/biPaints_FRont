"""
APPROXIMATE screen colours for the IS (Indian Standard) shades in the stock
sheet, plus one code that is not a RAL colour (6126 "Nickel Gray").

⚠ These were chosen BY EYE from the shade names (e.g. "Post Office Red"),
because no shade card was available yet (agreed with the owner on 26 Dec 2026).
They are NOT measured values. Replace them with the BI Paints shade card.

Like RAL_HEX, they only fill a shade's hex when it is EMPTY, so a value
entered later in the admin always wins.
"""

APPROX_HEX = {
    # code: (hex, name it was matched to)
    "0101": ("#8FB8DE", "Sky Blue"),
    "0104": ("#3F6E9E", "Azure Blue"),
    "0105": ("#22304A", "Oxford Blue"),
    "0176": ("#2C8C99", "Phirozi Blue"),
    "0177": ("#4F79A6", "Satin Blue"),
    "0217": ("#4E8C6E", "Sea Green"),
    "0221": ("#2E8B3E", "Brilliant Green"),
    "0281": ("#7FB04F", "Apple Green"),
    "0299": ("#2C5F3B", "Bus Green"),
    "0309": ("#F4D23B", "Canary Yellow"),
    "0356": ("#E3A51A", "Golden Yellow"),
    "0359": ("#D2B48A", "Middle Buff"),
    "0365": ("#E8C547", "Zinc Chromate Yellow"),
    "0414": ("#8B5A2B", "Golden Brown"),
    "0439": ("#B5541E", "Orange Brown"),
    "0473": ("#8E2A2A", "Gulf Red"),
    "0536": ("#C1272D", "Fire Red"),
    "0537": ("#B3202A", "Signal Red"),
    "0538": ("#C0282D", "Post Office Red"),
    "0632": ("#4F5A5E", "Dark Admiralty Grey"),
    "0692": ("#8C8F87", "Smoke Grey"),
    "0693": ("#A8ABA6", "Aircraft Grey"),
    "6126": ("#8F9493", "Nickel Gray"),
}
