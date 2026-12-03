#!/usr/bin/env python3
"""Claude Code status line — zero dependencies."""
import json, sys, os, time

data = json.load(sys.stdin)

# --- Parse ---
model = data.get("model", {}).get("display_name", "?")
cwd = data.get("workspace", {}).get("current_dir") or data.get("cwd", "?")
pct = data.get("context_window", {}).get("used_percentage")
limits = data.get("rate_limits") or {}

# --- Colors ---
R = "\033[0m"
BOLD = "\033[1m"
DIM = "\033[2m"
C_MODEL = "\033[38;5;75m"
C_GREEN = "\033[38;5;71m"
C_ORANGE = "\033[38;5;214m"
C_RED = "\033[38;5;196m"
C_EMPTY = "\033[38;5;238m"
C_LBL = "\033[38;5;180m"
C_BRANCH = "\033[38;5;183m"
C_CWD = "\033[38;5;251m"
C_SEP = "\033[38;5;240m"
SEP = f"{C_SEP} | {R}"

def color(p):
    return C_RED if p >= 90 else C_ORANGE if p >= 70 else C_GREEN

def quota(label, key):
    w = limits.get(key) or {}
    p = w.get("used_percentage")
    if p is None:
        return None
    out = f"{C_LBL}{label}{R} {color(p)}{p:.0f}%{R}"
    reset = w.get("resets_at")
    if reset and key == "five_hour":
        out += f" {DIM}{time.strftime('%H:%M', time.localtime(reset))}{R}"
    elif reset and key == "seven_day":
        week = 7 * 86400
        elapsed = min(max((time.time() - (reset - week)) / week * 100, 0), 100)
        out += f"{DIM}/{elapsed:.0f}%{R}"
    return out

# --- Model ---
parts = [f"{C_MODEL}{BOLD}{model}{R}"]

# --- Context bar ---
if pct is not None:
    W = 20
    filled = int(pct * W / 100)
    empty = W - filled
    c = color(pct)
    bar = f"{c}[{'█' * filled}{C_EMPTY}{'░' * empty}{c}]{R} {c}{pct:.0f}%{R}"
    parts.append(bar)

# --- Quotas (5h / weekly) ---
for q in (quota("5h", "five_hour"), quota("7d", "seven_day")):
    if q:
        parts.append(q)

# --- Git branch ---
try:
    import subprocess
    branch = subprocess.run(
        ["git", "-C", cwd, "symbolic-ref", "--short", "HEAD"],
        capture_output=True, text=True, timeout=2,
        env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"}
    )
    b = branch.stdout.strip()
    if not b:
        branch = subprocess.run(
            ["git", "-C", cwd, "rev-parse", "--short", "HEAD"],
            capture_output=True, text=True, timeout=2,
            env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"}
        )
        b = branch.stdout.strip()
    if b:
        parts.append(f"{C_BRANCH} {b}{R}")
except Exception:
    pass

# --- CWD ---
home = os.path.expanduser("~")
display = cwd.replace(home, "~", 1) if cwd.startswith(home) else cwd
parts.append(f"{C_CWD}{display}{R}")

print(SEP.join(parts))
