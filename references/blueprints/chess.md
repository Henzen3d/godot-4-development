---
blueprint: chess
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md, references/patterns/grid-logic.md]
---

# Chess (Pure Rules Engine + Optional AI)

Chess is deceptively easy to *draw* and hard to implement *correctly*. This blueprint enforces a strict separation between a **pure, headless-tested rules engine** and the Godot board UI, validated with canonical **perft** move-generation vectors.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** Full legal chess rules (castling both sides, en passant, pawn promotion picker, check, checkmate, stalemate, threefold repetition, fifty-move rule, insufficient material), 2-player local hotseat **plus** optional single-player AI (depth-limited alpha-beta with time budget), move history + undo, captured pieces, last-move & check highlights, flip-board toggle, keyboard/mouse (+ optional cursor gamepad) control, clean restart.
- **Non-goals:** Online matchmaking, cloud Stockfish binary, chess variants (960, bughouse), opening-book megabytes.
- **Definition of Done (non-negotiable):**
  1. Pure rules engine (`ChessBoard`) passes **all perft test vectors** below in headless Godot before shipping UI polish.
  2. Castling through check, pinned pieces, en passant discovered-check edge case, and all promotion choices work correctly.
  3. AI runs cleanly without freezing the UI (time-boxed depth or worker `Thread`).

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                         # Game state, mode (PvP / PvAI), turn loop, undo stack
├── BoardController (Node2D)        # Bridges ChessBoard ↔ input/selection/animations
│   ├── BoardView (Node2D)          # Procedural 8×8 board, coordinates (a-h, 1-8), highlights
│   ├── PiecesLayer (Node2D)        # Piece glyphs/SVGs/sprites animated via Tween
│   └── PromotionModal (Control)    # Choose Q / R / B / N before committing promotion
├── ChessAI (RefCounted / Node)     # Alpha-beta + quiescence/material+PST, time-limited
├── AudioController (Node)          # Move, capture, check, castle, game-end chimes
└── UI (CanvasLayer)                # Turn badge, Check indicator, Captured pieces, Move list, Undo/Flip/Reset
```

- **Pure core (zero `Node` references):**
  - `res://src/chess/chess_board.gd` (`class_name ChessBoard extends RefCounted`)
  - `res://src/chess/chess_ai.gd` (`class_name ChessAI extends RefCounted`)
  - `res://src/chess/perft_test.gd` (headless `SceneTree` runner)

## 2. Core Loop, Rules & Data Contracts

### Board Representation

- `squares: PackedInt32Array` (size 64; index `rank * 8 + file`, rank `0` = rank 1, file `0` = a-file).
- Signed piece encoding: `0` = empty, `+1..+6` = White (`P, N, B, R, Q, K`), `-1..-6` = Black.
- Additional state: `side_to_move: int` (`1` / `-1`), `castling_rights: int` (4-bit mask: `WK=1, WQ=2, BK=4, BQ=8`), `en_passant_sq: int` (`-1` if none), `halfmove_clock: int`, `fullmove_number: int`, `position_history: Array[String]` (for threefold repetition; Zobrist hash optional for speed).
- Encode moves as compact `int` or typed `RefCounted` (`from`, `to`, `promo`, `flags`: `CAPTURE`, `EP`, `CASTLE_K`, `CASTLE_Q`, `DOUBLE_PUSH`).
- Include `from_fen(fen: String)` and `to_fen() -> String` — indispensable for debugging and unit testing!

### Legality Guarantee

Generate pseudo-legal moves, then filter by **make → `is_in_check(moving_side)` → unmake** (always restore exact castling rights, en passant square, halfmove clock, captured piece). Store undo snapshot struct per move so `undo_move()` is exact and fast.

### Mandatory Perft Vectors (Headless Verification)

| Position | FEN | Depth 1 | Depth 2 | Depth 3 | Depth 4 |
|---|---|---|---|---|---|
| Starting | `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1` | `20` | `400` | `8902` | `197281` |
| Kiwipete | `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1` | `48` | `2039` | `97862` | *(optional)* |

> **Perft tip:** Running depth 1–3 on both positions catches ~99% of castling, pin, and en passant bugs within seconds in GDScript headless mode!

### Special Rules Checklist

- **Castling:** King and rook never moved (bitmask intact), squares between empty, king not currently in check, king does not **pass through** or **land on** an attacked square. (Note: rook *may* pass through an attacked square!)
- **En passant:** Only valid immediately after an opponent double pawn push; **must** check discovered horizontal check along the 5th/4th rank after removing *both* pawns!
- **Promotion:** Show `PromotionModal` on UI move (do not auto-promote to Queen without choice); support `Q, R, B, N` in rules & AI.
- **Draws:** Stalemate (no legal moves + not in check), threefold repetition, fifty-move rule (`halfmove_clock >= 100`), insufficient material (`K vs K`, `K+N vs K`, `K+B vs K`, `K+B vs K+B` same square color).

### Optional AI Contract

- Alpha-beta negamax with piece values (`100, 320, 330, 500, 900`) + piece-square tables + move ordering (captures/promotions first, MVV-LVA).
- Hard **node/time budget** (e.g., depth 2–3 or `<= 800 ms` per move) with selectable difficulty (`Easy`, `Medium`, `Hard`).
- Never block `_process` waiting indefinitely; dispatch search on a background `Thread` (passing a **deep copy** of `ChessBoard`!) or yield cleanly with a brief thinking indicator. Join thread cleanly in `_exit_tree()`.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| King can castle out of or through check | Only checking destination square | Test `is_square_attacked()` on start, transit, AND destination squares |
| En passant leaves king in horizontal check | Only testing moving pawn removal | Remove captured pawn *before* calling `is_in_check()` |
| White/black board rank upside down | Screen Y goes down, chess rank 1 is bottom | `screen_y = (7 - rank) * tile_size` (invert when flipped!) |
| Undo breaks castling / en passant forever | Only restoring moved piece | Push full state snapshot (`castling_rights`, `ep_sq`, `halfmove`, `captured`, `hash`) |
| AI mutates live UI board or freezes app | Running search on live board or main thread | Search on `board.clone()` inside time-boxed `Thread` |
| Checkmate mislabeled as stalemate | Checking `legal_moves.is_empty()` without `is_in_check()` | Branch cleanly: in check = Checkmate, not in check = Stalemate |

## 4. Game Feel / Juice / Camera

- Smooth `0.15 s` piece slide tween (slightly lifted shadow during move); subtle highlight squares for selected piece, legal move dots, capture rings, last move, and red pulsing king when in check.
- Crisp tactile wooden/synth click SFX differentiated for quiet move, capture, castle, check, and end game.
- Coordinate labels (`a–h`, `1–8`) readable on both light and dark squares.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Expose `get_debug_state()` returning `state`, `fen`, `side_to_move`, `in_check`, `legal_moves_count`, `result`, `move_count`.
- Support click-to-move **and** drag-and-drop (gracefully cancel invalid drags back to origin).
- Save preferences (`mode`, `ai_level`, `flipped`) and optional last game FEN in `user://chess_save.json` (`version: 1`).
- Render crisp Unicode chess glyphs or procedural SVG/Polygon2D silhouettes as zero-asset fallback (verify font glyph support on target OS — procedural vector/SVG silhouettes are 100% font-independent!).

## 6. Tuning, Difficulty & Performance Budget

- Pure `ChessBoard` perft depth 3 starting position should finish comfortably in headless GDScript; optimize inner loops with flat `PackedInt32Array` and integer indices (avoid creating `Vector2i` or `Dictionary` objects inside move-gen hot loops).
- AI depth presets: Easy = depth 1 + slight noise, Medium = depth 2, Hard = depth 3 (alpha-beta + move ordering, time cap 1.5 s).

## 7. Asset Upgrade Path

- Mount PNG/SVG piece sets inside `PiecesLayer` keyed by piece int code, or upgrade `BoardView` + `PiecesLayer` to 3D `MeshInstance3D` pieces + camera orbit without touching `ChessBoard` or `ChessAI`.

## 8. Acceptance Scenarios & Validation

1. **Headless conformance tests (mandatory):**
   - Starting position perft: `D1=20`, `D2=400`, `D3=8902` (and `D4=197281` if fast enough).
   - Kiwipete perft: `D1=48`, `D2=2039`.
   - Targeted FEN tests: castling blocked through check, en passant discovered horizontal check, promotion to N/B/R/Q, Fool's Mate (checkmate), classic stalemate position, threefold repetition draw.
2. **Runtime / MCP playtest:**
   - Start PvP via `--autostart`. Play Fool's Mate (`f2f3`, `e7e5`, `g2g4`, `d8h4`) via injected clicks → verify `result == "black_win"` (`checkmate`), restart cleanly, verify starting FEN restored.
   - Capture screenshots of opening position, mid-selection legal highlights, check warning, and promotion modal.
