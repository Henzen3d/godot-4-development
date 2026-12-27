---
blueprint: chess
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md]
---

# Chess (Pure Rules Engine + Optional AI)

Chess is easy to *draw* and hard to implement *correctly*. This blueprint separates a **pure, headless-tested rules engine** from the Godot UI and gates completion on canonical **perft** vectors covering castling, en passant, pins, and underpromotion.

*(Does not use `grid-logic.md`: fixed-step ticks, turn queues, wrap, and downward-Y `Vector2i` cells conflict with rank-0-bottom integer move generation.)*

## 0. Scope Contract, Non-Goals & Definition of Done

- **M1 (Core — Required):** Full legal chess rules (castling both sides, en passant, promotion picker, check, checkmate, stalemate, threefold repetition, fifty-move rule, insufficient material), 2-player local click-to-move hotseat, move history + undo, captured pieces, last-move & check highlights, flip-board toggle, save/load, clean restart. *(Gamepad exception: optional for mouse-driven board play — explicitly allowed per `game-shell.md`.)*
- **M2 (Polish — After M1 Perft Passes):** Time-boxed alpha-beta AI (`Easy`/`Medium`/`Hard`), drag-and-drop, SFX, optional 3D piece upgrade.
- **Non-goals:** Online matchmaking, Stockfish binaries, variants (960/bughouse), giant opening books.
- **Definition of Done (non-negotiable):**
  1. Pure `ChessBoard` passes **all mandatory perft vectors** (including Pos 3–5) and targeted edge-case FENs in headless Godot (`references/testing-and-ci.md` sentinel runner).
  2. Automatic draws follow exact precedence and use `state = GAME_OVER` with explicit `result` code.
  3. Any background AI `Thread` deep-copies board state, polls abort, joins cleanly in `_exit_tree()`, and degrades safely when `not OS.has_feature("threads")`.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                         # Game state, mode (PvP / PvAI), turn loop, result, save/load
├── BoardController (Node2D)        # Bridges ChessBoard ↔ click/drag input, tweens, promo txn
│   ├── BoardView (Node2D)          # Procedural 8×8 board, coordinates (a-h, 1-8), highlights
│   └── PiecesLayer (Node2D)        # Procedural Polygon2D/_draw() silhouettes (never Unicode glyphs!)
├── ChessAI (RefCounted)            # Depth-limited alpha-beta negamax (M2)
├── AudioController (Node)          # Move, capture, check, castle, game-end SFX (null-safe)
└── UI (CanvasLayer)                # Turn badge, Check indicator, Captured, Move list, Undo/Flip/Reset
    └── PromotionModal (Control)    # Under CanvasLayer (not Node2D!): choose Q / R / B / N
```

- **Pure core (zero `Node` references):** `res://src/chess/chess_board.gd` (`class_name ChessBoard extends RefCounted`), `res://src/chess/chess_ai.gd`, `res://src/chess/perft_test.gd`.

## 2. Core Loop, Rules & Data Contracts

### Board Representation & Repetition Key

- `squares: PackedInt32Array` (size 64; index `rank * 8 + file`, rank `0` = rank 1, file `0` = a-file). Signed piece codes: `0` empty, `+1..+6` White (`P, N, B, R, Q, K`), `-1..-6` Black.
- State: `side_to_move` (`1`/`-1`), `castling_rights` (4-bit mask: `WK=1, WQ=2, BK=4, BQ=8`), `en_passant_sq` (`-1` if none), `halfmove_clock`, `fullmove_number`.
- **Repetition key:** `placement + side_to_move + castling_rights + en_passant_sq` **ONLY if a legal en passant capture exists** (never include `halfmove_clock` or `fullmove_number`!). Push the initial position; pop on undo.
- Encode moves as compact `int` (or small ints in `PackedInt32Array`) with `from`, `to`, `promo`, and flags (`CAPTURE`, `EP`, `CASTLE_K`, `CASTLE_Q`, `DOUBLE_PUSH`). Avoid allocating `Vector2i`/`Dictionary` per move in hot loops.
- `from_fen(fen: String)` **must clear** `position_history` and the undo stack before pushing the new starting key. Provide `to_fen() -> String`.

### Mandatory Perft Vectors (Headless Verification)

| Position | FEN | Mandatory Depths |
|---|---|---|
| Starting | `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1` | `D1=20`, `D2=400`, `D3=8902`, `D4=197281` |
| Kiwipete | `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1` | `D1=48`, `D2=2039`, `D3=97862` |
| Pos 3 *(EP horizontal pin)* | `8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1` | `D4=43238` |
| Pos 4 *(underpromotion)* | `r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1` | `D3=9467` |
| Pos 5 *(promotions & pins)* | `rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8` | `D3=62379` |

*(D4 of Starting position runs ~1.5 s in GDScript with `PackedInt32Array` move lists; object-per-move implementations are noticeably slower.)*

### Special Rules & Result Precedence

- **Castling:** King/rook rights bit intact, intervening squares empty, king not in check, king does not **pass through** or **land on** an attacked square (rook may pass through check). **Capturing a rook on its home corner clears that side's castling right.**
- **En passant:** Valid only immediately after a double pawn push; remove **both** pawns before calling `is_in_check()` (catches horizontal discovered check).
- **Promotion transaction:** While `PromotionModal` is open, block board input, undo, and AI; `Esc` cancels and restores the piece; show **one** legal-move dot per target square (not four stacked dots); the AI **never** opens the modal.
- **Result codes (all use `state = GAME_OVER`):** `""`, `"white_win"`, `"black_win"`, `"draw_stalemate"`, `"draw_repetition"`, `"draw_fifty"`, `"draw_material"`.
- **Automatic evaluation order after every move:** `checkmate > stalemate > insufficient_material > threefold_repetition > fifty_move (halfmove_clock >= 100)`. *(Mate on the 100th half-move is a win, not a draw!)*
- **Insufficient material:** `K vs K`, `K+N vs K`, or `K + any number of bishops vs K + any number of bishops` where **all** bishops occupy the same square color. `K+N+N vs K` is **not** an automatic draw.

### Optional AI Contract (M2)

- Iterative deepening negamax alpha-beta (`100, 320, 330, 500, 900` + piece-square tables + MVV-LVA move ordering), max depth **Easy 1 / Medium 2 / Hard 3**, hard time cap **800 ms**; keep last completed depth.
- **`clone()` MUST `.duplicate()`** `squares`, `position_history`, and undo stack (`var b := a` on `PackedInt32Array` **shares** backing storage!).
- Each search carries a `generation: int`; undo/restart increments `generation` and sets `_abort = true`. Discard stale results; poll `_abort` every `1024` nodes; call `wait_to_finish()` on **every** started thread (including in `_exit_tree()`).
- **Web / single-thread fallback:** if `not OS.has_feature("threads")`, search synchronously at depth `<= 2` after rendering the thinking indicator.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Threefold repetition never triggers | Storing full `to_fen()` (move counters always change) | Hash/store only placement + side + castling + legal-EP square |
| AI corrupts live board / exit warning | Shallow-copying `PackedInt32Array` or skipping `wait_to_finish()` | `.duplicate()` all arrays in `clone()`; join every started `Thread` in `_exit_tree()` |
| Missing piece symbols (tofu boxes) on Web | Relying on Unicode U+2654..U+265F (absent in built-in font) | Draw pieces with procedural `Polygon2D`/`_draw()` silhouettes |
| Board upside-down or half-flipped | Screen Y goes down; forgetting file mirror | Standard: `sy = (7 - rank) * tile`; flipped: mirror **both** file and rank (`(7 - file, rank)`) |
| Undo breaks castling / EP / repetition | Only restoring moved piece | Restore full snapshot (`castling`, `ep_sq`, `halfmove`, `captured`, pop repetition key) |
| Castling still allowed after rook captured | Only clearing rights when rook moves | Also clear corner castling bit when a rook is **captured** on `a1/h1/a8/h8` |

## 4. Game Feel / Juice / Camera

- Smooth `0.15 s` piece slide tween; highlights for selected square, legal dots (1 per target square), capture rings, last move, and pulsing king in check.
- Differentiated click SFX (move, capture, castle, check, end game) + readable `a–h`/`1–8` coordinates on both light and dark squares.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- **Save format (preserves repetition history!):** store `start_fen` + UCI move list (`["e2e4", "e7e5", ...]`) plus preferences (`mode`, `ai_level`, `flipped`) in `user://chess_save.json` (`version: 1`) and **replay moves on load** (never save only current FEN).
- `get_debug_state()` returns: `state`, `fen`, `side_to_move`, `in_check`, `legal_moves_count`, `result`, `move_count`, `paused`, `time_scale`.
- Test hooks (guarded by `OS.is_debug_build()`): `debug_play(uci: String) -> bool` (routes through exact same UI move path) and `square_to_screen(sq: String) -> Vector2`.

## 6. Tuning, Difficulty & Performance Budget

- AI presets: **Easy** depth 1 (+ small eval noise), **Medium** depth 2, **Hard** depth 3 — all sharing the **800 ms** cap with iterative deepening.
- Keep hot-loop move generation allocation-free using `PackedInt32Array`.

## 7. Asset Upgrade Path

- Swap procedural `Polygon2D`/`_draw()` silhouettes inside `PiecesLayer` for SVG/PNG piece sets keyed by integer piece code, or mount 3D `MeshInstance3D` pieces without modifying `ChessBoard` or `ChessAI`.

## 8. Acceptance Scenarios & Validation

1. **Headless conformance tests (mandatory, sentinel runner in `references/testing-and-ci.md`):**
   - Perft: Start D1–D4, Kiwipete D1–D3, Pos 3 D4 (`43238`), Pos 4 D3 (`9467`), Pos 5 D3 (`62379`).
   - Rook capture clears castling: `4k3/8/8/8/8/8/6b1/4K2R b K - 0 1`, play `g2h1` → White `O-O` right removed.
   - Mate beats 50-move rule: `7k/6pp/8/8/8/8/8/R5K1 w - - 99 80`, play `a1a8` → `result == "white_win"`.
   - Stalemate: `7k/5Q2/6K1/8/8/8/8/8 b - - 0 1` → `result == "draw_stalemate"`.
   - Threefold repetition draw, EN passant horizontal discovered check, and underpromotion (`N/B/R/Q`).
   - Save/load round-trip replays UCI moves and preserves repetition count.
2. **Runtime / MCP playtest:**
   - Start PvP with `--autostart`. Call `debug_play("f2f3")`, `debug_play("e7e5")`, `debug_play("g2g4")`, `debug_play("d8h4")` (or click via `square_to_screen`) → verify `state == "GAME_OVER"`, `result == "black_win"`.
   - Restart 3× → verify starting FEN, `move_count == 0`, empty history, zero errors in `game_get_logs`.
   - Capture screenshots of opening position, legal highlights, check indicator, and `PromotionModal`.
