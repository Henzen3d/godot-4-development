---
pattern: game-loop-workflow
engine_min: "4.0"
tested_with: "4.8"
---

# Game Loop Workflow (Open-Ended & Original Game Ideas)

Use this pattern when the user gives an **open-ended, vague, or original game prompt** (e.g., *"make me a fishing game where rare fish only bite at dusk"*, *"surprise me with a game"*) that does not map directly to a single blueprint in `references/blueprints/INDEX.md`.

## 1. One-Round Clarification (Skip If Clear)

- If the prompt is already concrete, **start immediately** — do not stall with bureaucracy.
- If a high-leverage choice is genuinely open, ask **at most one short round (3–5 choices)**, each with a smart default so *"you pick"* works immediately:
  1. **Core loop / feel** (2D vs 3D, pacing)
  2. **Perspective & visual mood** (original palette/style — never copy an existing IP)
  3. **Session length & challenge** (short arcade loop vs. milestone vertical slice)
  4. **Target input** (keyboard + gamepad default; mouse/touch if suited)
- If the idea is ultra-vague (*"make a racing game"*), propose 2–3 punchy one-line pitches first and let the user pick.

## 2. One-Page `design/game-brief.md`

Before writing scenes, lock a concise (<40 lines) brief capturing:
- **Player's exact prompt / intent** (preserved verbatim so later edits stay faithful)
- **The moment worth playing twice** (what changes between run 1 and run 2? what skill or risk-reward decision makes retrying fun?)
- **First 60 seconds** (title → immediate action → feedback → win/fail → instant retry)
- **Explicit Scope & Non-Goals** (what ships now vs. deliberately deferred)
- **Selected patterns** (`references/patterns/game-shell.md` + 1–2 relevant patterns/blueprints)

## 3. Iterative Build → Play → Tune Passes

Match improvement depth to the user's requested effort:

| Effort | Pass Budget | Goal |
|---|---|---|
| **Quick Play** | 2–3 passes | Playable core loop, zero errors, smooth retry |
| **Arcade** *(default)* | 5–8 passes | Tuned feel/difficulty, cohesive visuals & SFX, verified edge cases |
| **Deep** | 12+ passes | Late-game progression, stress/soak verification, polish & accessibility |

Each pass follows **one clear hypothesis**: edit → verify statically → play/simulate → inspect evidence → keep or revert. Stop early once a fresh review finds nothing meaningful left to improve.

## 4. Play Like a Newcomer & Try to Break It

After the first playable build, test **at least 2–3 distinct play strategies** (via MCP `project_run` + `game_inject_input` + `game_screenshot` + `game_get_logs`, or headless scenarios):
- **Happy path:** play normally — is the first hesitation obvious? Is the core control responsive?
- **Cheese / exploit path:** try hugging a wall, spamming one button, or ignoring the risk-reward mechanic — if the boring tactic beats the fun tactic, tune the numbers!
- **Failure & restart path:** die/lose intentionally, pause/resume, resize window, and trigger **3 consecutive restarts** (`references/patterns/game-shell.md`).

## 5. Honest Handover Card

Never claim *"everything works great"* without evidence. End every playable delivery with a compact handover block:

```text
## Handover Summary
- Controls: <exact keys + gamepad bindings>
- Verified (with evidence): <import, unit tests, runtime playtest scenarios, logs = 0 errors, screenshots checked>
- Known Issues / Limits: <any remaining bugs, rough edges, or unimplemented stretch goals>
- Not Assessed: <e.g., audio playback or visual feel if only headless checks ran>
- Status: Not yet played by a human.
```
