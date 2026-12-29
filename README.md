# ⚑ Commit Quest — P0 Prototype

A 2D adventure game that teaches Git by making version control the core game mechanic.
This is the **P0 prototype** from the [blueprint](GAME_BLUEPRINT.md) roadmap (§11): the `ts-git-sim`
core, a real-syntax terminal, the live Chronicle Map, and a playable greybox slice of
**Act 1 — Init Village** (levels 1.1 *The Empty Plot* and 1.2 *The Staging Satchel*).

## Play it

```sh
npm install
npm run dev        # → http://localhost:5173
```

- **Move:** WASD / arrow keys · **Interact:** E · **Terminal:** `~` (or the Terminal button)
- The terminal accepts **real Git syntax** (`git init`, `git add`, `git commit -m "..."`, `git log --graph`, …). Type `help` for the full list.
- **Lanes** (top-right, switch anytime): *Story Mode* shows contextual buttons that visibly type commands for you; *Adventurer* is terminal-first with Tab-autocomplete; *Speedrun* disables autocomplete.
- After finishing the two levels the village becomes a **sandbox**: `git switch -c`, `merge` (with real conflict resolution), `checkout <sha>` (watch HEAD detach!), `restore`, `branch -d`, `diff`, `show` all work.
- **📖 Journal** collects every command you've used with your own examples — exportable as a real Markdown cheatsheet.

## Verify the build

```sh
npm test           # 34 tests: git-sim semantics vs. real Git behavior + quest engine playthroughs
npm run build      # typecheck + production bundle
```

## Architecture (blueprint §10)

```
Phaser world  ──┐
xterm terminal ─┼──►  EventBus  ◄──►  ts-git-sim (Repository: blobs·trees·commits·refs·index·merge state)
Chronicle Map ──┤                        ▲
HUD / quests ───┘                        │
                     QuestEngine — levels as data, goals = assertions on repo state
```

- **One source of truth:** every mutation in `src/git/Repository.ts` emits semantic events
  (`commit:created`, `head:detached`, `merge:conflict`, …). The world, the Chronicle Map,
  the HUD and the quest engine are all subscribers — the UI can never lie about repo state.
- **Levels as data:** `src/quests/levels/act1.ts` is declarative — objectives, hints, dialogue,
  story-mode buttons, and goal *assertions on repo state* (never on which buttons were pressed),
  so any valid Git solution passes.
- **Mechanics are the lesson:** objects you place/repair are files. Untracked/modified objects
  render ghostly, staged ones glow, committed ones turn solid. `git checkout <sha>` visibly
  detaches your HEAD lantern and veils the world into the read-only past.
- **Message quality is a scored skill:** `src/quests/messageQuality.ts` grades every commit
  message (length, imperative mood, specificity); Octavia comments on your average at level end.

## Layout

| Path | What |
|---|---|
| `src/git/` | `ts-git-sim` core (`Repository.ts`), CLI parser/formatter (`GitCLI.ts`), diff engine |
| `src/quests/` | Quest engine, assertions, message grading, Act 1 level data |
| `src/ui/` | Terminal (xterm.js), Chronicle Map (SVG DAG), HUD (dialogue/quiz/journal/buttons) |
| `src/game/` | Phaser Village scene (greybox art generated at runtime) |
| `src/core/` | EventBus |

## What's deliberately NOT here (P0)

Remotes/PRs (Act 3), rebase/reflog/reset (Act 4), Actions (Act 5), save system, art/audio
pass, and the real-GitHub epilogue — all later roadmap phases. Locked commands respond
in-game with a hint about which Act teaches them.
