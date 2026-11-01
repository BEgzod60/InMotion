"""Which in-exam tools a module allows.

Decided here, on the server, and delivered inside the module payload — the
client only renders what it is told. The rule mirrors the real SAT: the
Math section allows a graphing calculator, Reading & Writing allows none.
Add a per-module override here (not in the frontend) when an admin needs one.
"""

from app.models.test import Module

CALCULATOR_NONE = "none"
CALCULATOR_GRAPHING = "graphing"


def calculator_mode(module: Module) -> str:
    return CALCULATOR_GRAPHING if module.section == "math" else CALCULATOR_NONE
