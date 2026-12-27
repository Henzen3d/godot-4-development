# Godot 4.x — Headless Testing, Smoke Checks & CI

## Critical Rule: Godot Exit Codes Lie by Default

In `godot --headless`, **`SCRIPT ERROR`, `push_error()`, and failed `assert()` calls still exit with code `0`** unless your test runner explicitly counts failures and calls `quit(1)`. Even worse, a bare `assert(false)` inside a debug build halts `_initialize()` **before** `quit()`, causing CI to hang until timeout.

Follow these rules whenever automating Godot 4.x verification:

1. **Always import fresh checkouts first:**
   ```bash
   godot --headless --path . --import
   ```
   `.godot/` is gitignored, so without `--import`, `class_name` globals fail to resolve (`Identifier "X" not declared in the current scope`) and imported resources cannot load.
2. **Never fail tests with bare `assert()`.** Use an explicit failure counter and exit with `quit(1 if _failed > 0 else 0)`.
3. **Prove your runner can fail:** break one assertion intentionally and confirm exit code `1` before trusting a green CI run.
4. **Understand headless limits:** `--headless` validates parsing, types, pure logic, physics, and scene trees — **not** rendering, shaders, UI visual overlap, or audible SFX. Pair headless checks with runtime/MCP screenshots or manual review.

---

## 1. Zero-Dependency `SceneTree` Test Runner

Save as `res://tests/test_runner.gd` and execute with:

```bash
godot --headless --path . --script res://tests/test_runner.gd
```

```gdscript
extends SceneTree

var _passed: int = 0
var _failed: int = 0


func _initialize() -> void:
	# Watchdog that FAILS on stalled async tests (unlike --quit-after, which exits 0!).
	create_timer(60.0, true, false, true).timeout.connect(func() -> void:
		printerr("FAIL: watchdog timeout")
		quit(1)
	)
	_run_test("math_sanity", _test_math_sanity)
	# Add pure RefCounted logic tests (grid, chess perft, save migration, etc.) here.
	print("SUMMARY: passed=%d failed=%d" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)


func _run_test(name: String, fn: Callable) -> void:
	var before: int = _failed
	# Every test MUST return true as its last line; a runtime SCRIPT ERROR aborts
	# the function before returning, so completed != true catches silent failures.
	var completed: Variant = fn.call()
	if completed != true:
		_failed += 1
		printerr("FAIL (aborted): %s" % name)
	elif _failed == before:
		_passed += 1
		print("PASS: %s" % name)


func _expect_eq(actual: Variant, expected: Variant, label: String) -> void:
	if actual != expected:
		_failed += 1
		printerr("FAIL [%s]: expected=%s actual=%s" % [label, str(expected), str(actual)])


func _expect_true(cond: bool, label: String) -> void:
	if not cond:
		_failed += 1
		printerr("FAIL [%s]: condition was false" % label)


func _test_math_sanity() -> bool:
	_expect_eq(posmod(-1, 16), 15, "posmod negative wrap")
	_expect_true(floori(-0.1) == -1, "floori negative coord")
	return true
```

- **Important:** Do **not** rely on `--quit-after` alone as a hang guard — `--quit-after` exits with code **`0`**, turning a stalled `await` into a green CI run. Always use the failing watchdog timer above (and/or OS `timeout 120`), **and** scan the log for `SCRIPT ERROR|PARSE ERROR` because the return-`true` sentinel does not catch errors inside helper functions invoked by a test.

---

## 2. Quick Headless Smoke Test (No Test File Needed)

Boot the main scene for a fixed frame count, capture stdout+stderr, and fail if Godot emits any error lines:

```bash
godot --headless --path . --quit-after 300 -- --autostart --seed=42 --no-save > smoke.log 2>&1
if grep -nE "SCRIPT ERROR|PARSE ERROR|^ERROR:" smoke.log; then
  echo "Smoke test failed — errors detected."
  exit 1
fi
```

- On Windows PowerShell:
  ```powershell
  & $godot --headless --path . --quit-after 300 -- --autostart --seed=42 --no-save 2>&1 | Tee-Object -FilePath smoke.log
  if (Select-String -Path smoke.log -Pattern "SCRIPT ERROR|PARSE ERROR|^ERROR:") { exit 1 }
  ```
- Combine with `project_run` (`headless: true`, `userArgs: ["--autostart", "--seed=42", "--no-save"]`) + `game_get_logs` when using the bundled `godot-mcp/` runtime bridge (v2.5+ captures `push_error`, `push_warning`, and script errors via `OS.add_logger()`).

---

## 3. Soak & Restart Hygiene Check

To catch leaked nodes, mutated shared `.tres` Resources, and stuck pause/`time_scale` flags:

1. Record `var base_nodes: int = get_tree().get_node_count()` and `Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)` after entering `PLAYING`.
2. Trigger **3–5 consecutive restarts** via the real Retry flow.
3. Verify:
   - `get_tree().paused == false` and `is_equal_approx(Engine.time_scale, 1.0)`;
   - Initial score/HP/seed state matches run 1 identically;
   - `OBJECT_ORPHAN_NODE_COUNT == 0` and `node_count` does not climb monotonically.

---

## 4. Test Frameworks (GUT & gdUnit4)

For larger projects, prefer an established GDScript test framework (see `references/ecosystem-addons.md`):

- **GUT (Godot Unit Test):**
  ```bash
  godot --headless --path . -s addons/gut/gut_cmdln.gd -gexit
  ```
- **gdUnit4:**
  ```bash
  godot --headless --path . -s addons/gdUnit4/bin/GdUnitCmdTool.gd -a res://tests --ignoreHeadlessMode
  ```
- Both are also runnable via MCP (`project_run_tests` on bundled `godot-mcp/` or `run_project_tests` on `tugcantopaloglu/godot-mcp`).

---

## 5. Minimal GitHub Actions CI for a Godot 4.8 Project

```yaml
name: Godot CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - name: Install Godot 4.8 (standard headless)
        run: |
          curl -sSL https://github.com/godotengine/godot/releases/download/4.8-stable/Godot_v4.8-stable_linux.x86_64.zip -o godot.zip
          unzip -q godot.zip && chmod +x Godot_v4.8-stable_linux.x86_64
          sudo mv Godot_v4.8-stable_linux.x86_64 /usr/local/bin/godot
      - name: Import project resources
        run: godot --headless --path . --import
      - name: Run GDScript unit tests
        run: |
          timeout 120 godot --headless --path . --script res://tests/test_runner.gd > test.log 2>&1 || { cat test.log; exit 1; }
          if grep -nE "SCRIPT ERROR|PARSE ERROR" test.log; then cat test.log; exit 1; fi
      - name: Headless smoke boot
        run: |
          godot --headless --path . --quit-after 180 -- --autostart --seed=42 --no-save > smoke.log 2>&1
          ! grep -nE "SCRIPT ERROR|PARSE ERROR|^ERROR:" smoke.log
```

> **Note for `.NET` builds (Godot 4.8):** standard GDScript jobs do not need `.NET`; if using the `.mono.` binary, install **.NET 10 SDK** and run `dotnet build` before launching Godot tests.
