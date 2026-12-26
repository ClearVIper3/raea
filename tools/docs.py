#!/usr/bin/env python3
"""The documentation standard (docs/README.md) as a gate: python3 tools/docs.py [ROOT]

A document nobody can find, or one that restates another, is worse than none. So:
  - every Markdown page is linked from a README of its folder or one above it, except where another gate owns the folder
  - there is one AGENTS.md, at the root and at most AGENTS_LINES long, and one CLAUDE.md, which only points at it
  - an experiment's README says its question, what was found, its owner and the day it's decided by; no code outside
    experiments/ names a file in it. A day gone by is printed, and fails the nightly run (GITHUB_EVENT_NAME=schedule)
"""
import datetime, os, re, subprocess, sys

AGENTS_LINES = 60
# folders whose pages another gate or a generator holds, text that ships as content, and licences
ELSEWHERE = re.compile(r"^(skills|docs/manual|zoo/fns|zoo/prompts|LICENSES|vendor|\.github)/|/(vendor|public|library|samples|starter|node_modules)/"
                       r"|(^|/)(CREDITS|NOTICE|PROVENANCE|LICENSE[^/]*|SKILL|prompt)\.md$")
FIELDS = ["Question", "Found", "Owner", "Decide by"]
CODE = re.compile(r"\.(rs|ts|tsx|js|mjs|py|sh|toml|yml|json)$")
# what lists every project by its folder
LISTS = {"Cargo.toml", ".moon/workspace.yml", "tools/layers.sh", "tools/docs.py", "tools/test_docs.py"}


def check(root, today, nightly=False):
    """what breaks the standard, and what is only worth saying"""
    files = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], cwd=root, capture_output=True, text=True, check=True).stdout.split("\n")
    files = [f for f in files if f and os.path.isfile(os.path.join(root, f))]
    read = lambda f: open(os.path.join(root, f), encoding="utf-8", errors="replace").read()
    readmes = {os.path.dirname(f): read(f) for f in files if os.path.basename(f) == "README.md"}
    bad, said = [], []

    for f in files:
        name = os.path.basename(f)
        if name in ("AGENTS.md", "CLAUDE.md") and f == name:
            continue
        if name in ("AGENTS.md", "CLAUDE.md"):
            if not ELSEWHERE.search(f):
                bad.append(f"{f}: an agent's rules are in the root's AGENTS.md only; a folder's own facts go in its README")
        elif name.endswith(".md") and name != "README.md" and not ELSEWHERE.search(f):
            folder, up = os.path.dirname(f), []
            while True:
                up.append(folder)
                if not folder:
                    break
                folder = os.path.dirname(folder)
            if not any(re.search(r"(?<![\w-])" + re.escape(os.path.relpath(f, d or ".")), readmes.get(d, "")) for d in up):
                bad.append(f"{f}: no README of its folder or one above links it (docs/README.md): link it, or delete it")

    if "AGENTS.md" in files and (n := read("AGENTS.md").count("\n")) > AGENTS_LINES:
        bad.append(f"AGENTS.md: {n} lines, over {AGENTS_LINES}: every session reads all of it; move what one task needs to where that task looks")
    if "CLAUDE.md" in files and read("CLAUDE.md").strip() != "@AGENTS.md":
        bad.append("CLAUDE.md: it says only @AGENTS.md, so every agent reads the same rules")

    for x in sorted({f.split("/")[1] for f in files if f.startswith("experiments/") and f.count("/") > 1}):
        text = readmes.get(f"experiments/{x}", "")
        missing = [k for k in FIELDS if not re.search(rf"^- \*\*{k}:\*\* \S", text, re.M)]
        day = re.search(r"^- \*\*Decide by:\*\* (\d{4}-\d\d-\d\d)", text, re.M)
        if missing or not day:
            bad.append(f"experiments/{x}/README.md: say {', '.join(missing) or 'Decide by as YYYY-MM-DD'} (experiments/README.md)")
        elif day[1] < today:
            (bad if nightly else said).append(f"experiments/{x}: was to be decided by {day[1]}: move it to its owner, delete it, or say why it gets longer")
        named = [f for f in files if CODE.search(f) and not f.startswith("experiments/") and f not in LISTS and f"experiments/{x}/" in read(f)]
        bad += [f"{f}: names experiments/{x}, which nothing outside experiments/ may use" for f in named]
    return bad, said


if __name__ == "__main__":
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    bad, said = check(root, datetime.date.today().isoformat(), os.environ.get("GITHUB_EVENT_NAME") == "schedule")
    for line in said + bad:
        print("docs: " + line)
    print(f"docs: {len(bad)} to fix" if bad else "docs: ok")
    sys.exit(bool(bad))
