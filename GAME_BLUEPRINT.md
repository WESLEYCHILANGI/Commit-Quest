# COMMIT QUEST — Game Design Blueprint
### A 2D adventure game that teaches Git & GitHub by making version control the core game mechanic

| | |
|---|---|
| **Version** | 1.0 (Blueprint) |
| **Date** | July 8, 2026 |
| **Genre** | 2D top-down puzzle-adventure with narrative progression |
| **Platform** | Web (browser-first), desktop via Electron later |
| **Audience** | Mixed — complete beginners through junior developers (adaptive difficulty) |
| **Session length** | 10–20 min levels; full campaign ~8–12 hours |

---

## 1. Vision Statement

Most Git tutorials fail because learners memorize commands without building a mental model of what Git *is*. Commit Quest fixes this by making the mental model the game world itself: commits are save crystals, branches are parallel dimensions, merges are dimension-fusion puzzles, and pull requests are formal petitions to the Guild. The player doesn't learn *about* version control — they physically live inside it. Every mechanic is an isomorphism of a real Git concept, so intuition built in-game transfers directly to the terminal.

**Design pillars:**

1. **Mechanics ARE the lesson** — no concept is taught by text that could be taught by play.
2. **Real commands, real muscle memory** — an in-game terminal accepts genuine Git syntax; the game world visibly reacts to every command.
3. **Safe failure** — mistakes (detached HEAD, merge conflicts, force-push disasters) become puzzles, not punishments.
4. **Bridge to reality** — the endgame connects to the player's real GitHub account and their first real contribution.

---

## 2. Audience & Adaptive Design

The game serves a mixed audience via a three-lane difficulty system chosen at start (switchable anytime):

| Lane | For | What changes |
|---|---|---|
| **Story Mode** | Complete beginners, non-coders | GUI-style action buttons alongside terminal; extended NPC explanations; auto-hints after 60s |
| **Adventurer** | New developers | Terminal-first with autocomplete; hints on request; optional side-quests |
| **Speedrun** | Experienced devs refreshing skills | Terminal only, no autocomplete; timed challenges; "hardcore" puzzles (rebase, cherry-pick, reflog recovery) |

A silent skill assessment in the tutorial (three tasks of rising complexity) recommends a lane. Per-level, the game tracks command accuracy and hint usage to nudge lane suggestions.

---

## 3. Pedagogical Framework

- **Concrete → Visual → Symbolic:** every concept is first experienced physically (walk into a save crystal), then visualized (the world map grows a commit-graph node), then symbolized (the terminal command `git commit` does the same thing).
- **Immediate visual feedback:** the persistent **Chronicle Map** (bottom panel) is a live, beautiful commit DAG. Every command animates it. By endgame, players read real `git log --graph` output fluently because they've watched theirs grow for hours.
- **Spaced repetition:** earlier commands recur naturally — you can't merge (Act 2) without committing (Act 1); can't PR (Act 3) without branching (Act 2). Optional daily "Guild Contracts" replay old skills in new contexts.
- **Productive failure:** designed disasters (a conflict, a lost commit) appear *before* the tool that fixes them, so the fix feels like a rescue, not a rule.
- **Retrieval practice:** boss fights are closed-book — hints disabled, player must produce command sequences from memory.

---

## 4. Narrative & World

**Premise:** The Kingdom of Reposia runs on the Chronicle — a magical ledger that records every change to reality. A catastrophe (the "Force Push of the Ancients") has shattered the Chronicle into corrupted timelines. You are a novice **Keeper**, apprenticed to Guildmaster Octavia (an octopus-cat, homage to the Octocat), learning the Keeper arts to restore the realm.

**World structure:** 5 Acts = 5 regions of Reposia. Each region's geography embodies its concepts:

1. **Init Village** (working directory & commits) — a farming town rebuilding after the disaster
2. **The Branching Woods** (branches & merges) — a forest where paths literally split reality into parallel versions
3. **Guild City of Remotia** (remotes, GitHub, PRs, collaboration) — a bustling hub where Keepers coordinate
4. **The Conflict Marshes** (advanced merging, rebase, history surgery) — a swamp of tangled timelines
5. **The Automaton Foundry** (GitHub Actions, CI/CD, open source) — an ancient factory of helper robots

**Cast:**

- **Octavia** — mentor; explains concepts, never solves puzzles for you
- **Rune** — rival Keeper; commits directly to main, force-pushes, never writes messages. His disasters are your teachable moments
- **The Merge Oracle** — three-eyed sage of the Marshes (sees base, ours, theirs)
- **HEAD** — your floating lantern companion; always hovers over your current position in history. When you check out an old commit, HEAD visibly detaches and floats off — the game's most beloved teaching moment
- **The Bots** — Actions automatons you program in Act 5

---

## 5. Core Mechanics ↔ Git Concept Map

Every mechanic is a strict metaphor. This table is the design contract: if a mechanic breaks the metaphor, it gets cut.

| Game mechanic | Git/GitHub concept | Player experience |
|---|---|---|
| **Workbench** (your active room) | Working directory | Objects you place/modify exist only here until saved |
| **Staging Satchel** | Staging area / index | Drag changed objects into satchel = `git add`; satchel contents glow |
| **Save Crystal** | Commit | Activating crystallizes satchel contents into a permanent node; requires writing a message (scored for quality) |
| **Chronicle Map** | Commit DAG / `git log --graph` | Live-growing visual history; clickable to inspect any node |
| **HEAD lantern** | HEAD pointer | Follows you; detaches visibly on `checkout <sha>` |
| **Dimension Rifts** | Branches | `git branch` opens a shimmering parallel copy of the region; changes there don't affect main dimension |
| **Fusion Altars** | Merge | Combine two dimensions; identical changes fuse cleanly, contradictions trigger Conflict Puzzles |
| **Conflict Puzzles** | Merge conflicts | Side-by-side tile view (`<<<<<<<` visualized as cracked reality); player chooses ours/theirs/both/hand-edit |
| **Timeline Loom** | Rebase / interactive rebase | Physically re-thread commits onto a new base; squash by weaving nodes together |
| **The Guild Ledger** | Remote repository (origin) | A great public Chronicle in Remotia; `push` sends your crystals up, `pull` brings others' down |
| **Petition Scrolls** | Pull requests | Formal proposal to change the Guild Ledger; NPCs review, request changes, approve |
| **Review Chambers** | Code review | Read another Keeper's diff, leave comments, approve or request changes — as reviewer AND author |
| **Copy Charters** | Forks | Clone a guild's Chronicle you don't own; contribute back via petition |
| **Task Board** | Issues | Quest log IS an issues board; quests reference issue numbers; commits can close them (`fixes #12`) |
| **Automatons** | GitHub Actions / CI | Program bots with simple YAML-like cards: trigger (on push/PR) → jobs → steps |
| **The Reflog Abyss** | `git reflog` | A hidden layer beneath the world where "lost" commits still float, recoverable |
| **Rune's Force Gauntlet** | `push --force` | Story artifact that overwrites the Guild Ledger — shown destroying others' work; player learns `--force-with-lease` as the safe counterpart |
| **`.gitignore` Wards** | .gitignore | Ward stones that make clutter objects (logs, build debris) invisible to the satchel |
| **Stash Pocket** | `git stash` | Emergency dimensional pocket for half-finished work when you must switch tasks fast |
| **Blame Lens** | `git blame` / history inspection | Magnifying relic revealing who changed any tile and in which commit |
| **Tag Monuments** | Tags / releases | Permanent monuments marking milestone commits (v1.0 of the village) |

---

## 6. The In-Game Terminal (Primary Interface)

A slide-up terminal (hotkey: `~`) accepts **real Git syntax**. This is the game's soul.

- **Faithful parser:** implements a curated subset of Git (~45 commands/flags, full list in Appendix A). Output text mirrors real Git output, lightly themed.
- **Dual input:** Story Mode players get contextual action buttons ("Save to Crystal") that *type the command into the terminal for them*, visibly — so even button users constantly see real syntax. Buttons fade out as the player levels up.
- **World reactivity:** every valid command produces an immediate world animation (commit = crystal flash + Chronicle Map node; checkout = screen ripple into that world state).
- **Error empathy:** wrong commands return the real Git error *plus* a plain-language hint from HEAD ("You're trying to merge a dimension you're currently standing in!").
- **Command journal:** auto-generated personal cheatsheet of every command the player has used, with their own usage examples — exportable as a real Markdown file at any time.

---

## 7. Level-by-Level Curriculum

Each level lists: **Objective → Concepts → Commands introduced → Interactive beat → Exit test.**
Every level ends with a hands-on exit test (no hints) before unlocking the next.

### ACT 1 — Init Village *(Working directory, commits, history)*

**1.1 The Empty Plot**
- Objective: Claim a plot of land and found your Chronicle.
- Concepts: repository, working directory, untracked files.
- Commands: `git init`, `git status`.
- Beat: The plot is grey/lifeless until `init`; a Chronicle Map sprouts from the ground. Placing objects shows them as "untracked" (ghostly outline). `git status` makes HEAD narrate what it sees.
- Exit test: initialize a second plot and explain (multiple-choice) what `.git` is.

**1.2 The Staging Satchel**
- Objective: Rebuild the well — but save your progress in deliberate chunks.
- Concepts: staging vs. working directory, atomic commits, commit messages.
- Commands: `git add <file>`, `git add .`, `git commit -m`, `git log`.
- Beat: The well needs 3 repairs; committing all three as one blob earns a poor "message quality" score from Octavia; redoing as 3 atomic commits earns gold. Teaches *why* small commits matter, not just how.
- Exit test: produce 3 clean commits with descriptive messages; game grades message quality (imperative mood, specificity).

**1.3 The Diff Mirror**
- Objective: Find what changed in the vandalized orchard overnight.
- Concepts: diffs, comparing states.
- Commands: `git diff`, `git diff --staged`, `git log -p`, `git show`.
- Beat: A spot-the-difference puzzle where `git diff` literally highlights changed world tiles in red/green.
- Exit test: identify the exact commit that introduced a "bug" (a poisoned tree) using log + show.

**1.4 Time Walking**
- Objective: Recover the recipe the baker lost three days ago.
- Concepts: checkout, detached HEAD, restoring files, undoing.
- Commands: `git checkout <sha>`, `git switch -`, `git restore <file>`, `git commit --amend`.
- Beat: **The signature moment** — checking out an old commit makes HEAD visibly detach from you and the world desaturates into "read-only past." Players feel detached HEAD before they ever fear it.
- Exit test: recover a file from history without losing current work.

**1.5 BOSS — The Regression Wraith**
- A monster that reverts village buildings at random. Defeat it by using `git log`/`git diff` to identify its corrupting commits and `git revert` them under time pressure.
- New command: `git revert`. Reinforces: log, diff, show, commit.
- Also introduces `.gitignore` Wards mid-fight (the wraith spawns junk files that pollute `git status` — ward them off).

### ACT 2 — The Branching Woods *(Branches & merges)*

**2.1 The Forked Path**
- Concepts: branches as cheap pointers, why branch.
- Commands: `git branch`, `git switch -c`, `git branch -d`.
- Beat: A rift opens a parallel copy of the forest. Build a bridge in `feature/bridge` dimension; the main dimension visibly lacks it. Toggle between dimensions to cement the model.

**2.2 The Fusion Altar**
- Concepts: fast-forward vs. three-way merge, merge commits.
- Commands: `git merge`, `git merge --no-ff`.
- Beat: First merge is fast-forward (altar simply slides the pointer — animated). Second requires a true merge (two dimensions changed different areas) — the altar fuses them and the Chronicle Map draws its first diamond shape.

**2.3 The Contradiction**
- Concepts: merge conflicts, conflict markers, resolution.
- Commands: `git merge` (conflicting), `git merge --abort`, `git add` + `git commit` to conclude.
- Beat: Both dimensions rebuilt the same hut differently → reality cracks, showing both versions flickering with `<<<<<<< ours / >>>>>>> theirs` carved into the world. Player resolves via the Conflict Puzzle UI (choose ours/theirs/combine/hand-edit), then commits the resolution.
- Exit test: resolve a 3-file conflict where the correct answer requires combining both sides.

**2.4 The Stash Pocket & The Blame Lens**
- Concepts: stashing WIP, inspecting history authorship.
- Commands: `git stash`, `git stash pop`, `git blame`, `git tag`.
- Beat: Mid-build, an emergency quest interrupts — stash your half-built structure, handle it, pop it back. Then use the Blame Lens to discover Rune sabotaged a beam. Tag the finished area `v1.0`.

**2.5 BOSS — The Tangle**
- A living knot of 5 unmerged branches left by fleeing villagers. Merge them all into main in a sensible order, resolving 3 conflicts, deleting merged branches, and tagging the result. Closed-book.

### ACT 3 — Guild City of Remotia *(GitHub: remotes, PRs, collaboration)*

**3.1 The Guild Ledger**
- Concepts: remotes, clone, push, pull, origin, tracking branches.
- Commands: `git clone`, `git remote -v`, `git push -u origin`, `git pull`, `git fetch`.
- Beat: Your village Chronicle gets registered with the Guild. `push` animates crystals flying to the great Ledger tower; another Keeper's `push` arrives while you work → `pull` teaches the fetch+merge model (shown as two distinct animations).

**3.2 The First Petition (Pull Request)**
- Concepts: PR workflow — branch, push, open PR, review, merge; branch protection.
- Interface: an in-game **GitHub-style UI** (faithful recreation: PR tabs, diff view, conversation, checks).
- Beat: Main is protected (the Ledger physically rejects direct pushes — Rune tries and bounces off). Player branches, pushes, opens a Petition Scroll, receives a review comment from NPC "request changes", pushes a fix, gets approval, merges.
- Exit test: full PR cycle unaided.

**3.3 The Review Chamber**
- Concepts: giving code review; reading diffs critically.
- Beat: Roles reverse — the player reviews three NPC petitions: one good (approve), one with a subtle bug (find it via diff reading and comment on the exact line), one that breaks the Guild style guide (request changes with constructive wording — dialogue options grade tone).

**3.4 The Copy Charter (Forks) & The Task Board (Issues)**
- Concepts: fork vs. clone, upstream, issues, linking commits/PRs to issues, good issue hygiene.
- Commands: `git remote add upstream`, `git fetch upstream`, `git merge upstream/main`.
- Beat: Contribute to *another guild's* Chronicle: pick an issue from their Task Board, fork, fix, PR referencing `fixes #7`, watch the issue auto-close when merged. Also: write a good bug report (structured mini-form graded for reproduction steps).

**3.5 BOSS — The Great Collaboration**
- A timed event: you + 3 NPC Keepers rebuild the Guild Hall simultaneously on separate branches. Handle: an incoming conflicting pull, a review you must give, a review you must receive and address, and a final release tag. This is a live simulation of a real team sprint.

### ACT 4 — The Conflict Marshes *(History surgery & recovery)*

**4.1 The Timeline Loom (Rebase)**
- Concepts: rebase vs. merge, linear history, golden rule (never rebase shared history).
- Commands: `git rebase`, `git rebase --continue/--abort`.
- Beat: Physically re-thread your commits onto an updated main at the Loom. Then Rune rebases a *shared* branch → NPC Keepers' worlds visibly shatter → the lesson lands hard.

**4.2 The Weave (Interactive Rebase)**
- Concepts: squash, reword, reorder, drop.
- Commands: `git rebase -i`, `git cherry-pick`.
- Beat: Clean up a messy 8-commit branch into 3 well-messaged commits before petitioning. Cherry-pick one good commit out of Rune's disaster branch.

**4.3 The Reflog Abyss**
- Concepts: reflog, reset (soft/mixed/hard), nothing committed is ever truly lost.
- Commands: `git reflog`, `git reset --soft/--mixed/--hard`.
- Beat: A "catastrophic" `reset --hard` (scripted) deletes your day's work → descend into the Abyss where lost commits float as ghosts → `reflog` + `reset` rescues them. Converts Git's scariest moment into its most empowering.

**4.4 BOSS — The Chronofracture**
- The Act's disaster remade: a corrupted repo with tangled history, a bad commit buried 10 deep, a lost branch, and a needed hotfix. Requires: `bisect` (introduced here as a guided hunt minigame), revert, cherry-pick, reflog recovery, and a clean force-with-lease push. The hardest puzzle in the game.

### ACT 5 — The Automaton Foundry *(GitHub Actions, CI/CD, open source citizenship)*

**5.1 The First Automaton**
- Concepts: workflows, triggers, jobs, steps; CI as guardian.
- Interface: visual card-based YAML builder that renders real YAML side-by-side (same dual-input philosophy as the terminal).
- Beat: Build a bot that runs the village's tests on every push. Watch it catch Rune's broken commit at the gate — red X on the Chronicle Map.

**5.2 The Gauntlet (Status Checks & Protected Main)**
- Concepts: required status checks, PR checks, the full modern workflow.
- Beat: Combine everything: branch → commit → push → PR → CI runs → fails → fix → passes → review → merge. The complete loop, end to end, under light time pressure.

**5.3 The Release Automaton & The Open Gate**
- Concepts: releases, semantic versioning, README/LICENSE/CONTRIBUTING, open source etiquette.
- Beat: Automate a release on tag push. Then prepare your Chronicle for the public: write a README (template minigame), choose a license (guided quiz), add a CONTRIBUTING guide — and receive your first *incoming* PR from a stranger NPC. Review it kindly. Full circle.

**5.4 FINALE — The Restoration**
- All Keepers of Reposia (NPC ensemble) collaborate on one great repository to restore the Chronicle. The player performs a capstone: pick an issue, fork, branch, fix, rebase onto moving main, pass CI, survive review, merge, release. Credits roll over the player's own complete Chronicle Map — every commit they made all game.

**Epilogue — The Real World Bridge (optional, flagship feature)**
- Player connects their real GitHub account (OAuth). The game:
  1. Creates a real starter repository from a template.
  2. Guides them (checklist quests overlaying the real GitHub site) to make a real commit, branch, and PR to their own repo.
  3. Suggests curated `good-first-issue` repos matched to their interests.
- Their command journal exports as a real cheatsheet; a shareable "Keeper Certificate" gist marks completion.

---

## 8. Interactivity & Engagement Systems

- **XP & Mastery stars:** each command has a 3-star mastery meter (used correctly, used unaided, used in a boss). Profile shows a skill constellation shaped like a commit graph.
- **Message-quality grading:** a lightweight heuristic (length, imperative mood, specificity vs. "stuff"/"fix") scores every commit message; Octavia comments on trends. Writing good messages becomes a scored game skill.
- **Guild Contracts (dailies):** procedurally generated 3-minute drills ("resolve this conflict", "find the bad commit in 8 tries with bisect") for spaced repetition after campaign completion.
- **Sandbox Isle:** an unlocked free-play repo with an NPC team that responds to anything — players experiment safely with any learned command.
- **Rival system:** Rune's bad habits create ambient teaching (his history is a visible mess on the public Ledger; players can `blame`/`bisect` his repos in side quests).
- **Two-player co-op (post-MVP):** two real players share a remote; every collaboration lesson becomes literally real.

## 9. Accessibility & UX

- Full keyboard + mouse; remappable keys; terminal is screen-reader friendly (it's text).
- Colorblind-safe palette for diff red/green (also uses +/− icons and hatching).
- All timed challenges have an untimed toggle. Dyslexia-friendly font option.
- Localization-ready string tables; terminal commands remain English (matching real Git).
- No punishing fail states: every puzzle has `--abort` semantics, mirroring Git itself.

---

## 10. Technical Blueprint

**Recommended stack:**

| Layer | Choice | Rationale |
|---|---|---|
| Engine | **Phaser 3 + TypeScript** | Mature 2D web engine, huge ecosystem, runs anywhere a browser runs |
| Git engine | **Custom simulated Git core** (`ts-git-sim`) | A real Git (isomorphic-git) is overkill and fragile for gameplay; a purpose-built in-memory model of {blobs, trees, commits, refs, index, reflog} gives deterministic puzzles, perfect error injection, and easy save/load. Design it API-compatible with real Git semantics and validate against real Git in tests |
| Terminal | xterm.js + custom parser | Real terminal feel; parser maps to `ts-git-sim` |
| UI overlay | React (or Phaser DOM) for GitHub-style PR/issue screens | Faithful GitHub UI recreation is easier in DOM than canvas |
| State/saves | Local-first (IndexedDB) + optional cloud sync | Whole game state = serialized repos + player profile |
| Real-GitHub bridge | GitHub REST API + OAuth (epilogue only) | Scoped minimal permissions; template-repo creation |
| Backend (post-MVP) | Node + Postgres | Accounts, co-op sessions, telemetry |
| Art | 16-bit pixel art, Aseprite; Tiled for maps | Readable at small sizes, cheap to produce, fits theme |
| Audio | Adaptive chiptune-orchestral hybrid | Motif per Act; merge-success sting is the game's earworm |

**Core architecture:**

```
┌────────────────────────────────────────────────┐
│                  Game Client                   │
│  ┌───────────┐  ┌────────────┐  ┌───────────┐  │
│  │ Phaser    │  │ Terminal   │  │ GitHub-UI │  │
│  │ World     │◄─┤ (xterm.js) │  │ (React)   │  │
│  └─────▲─────┘  └─────▲──────┘  └─────▲─────┘  │
│        │              │               │        │
│        └───────┬──────┴───────┬───────┘        │
│                │  Event Bus   │                │
│        ┌───────▼──────────────▼───────┐        │
│        │      ts-git-sim (core)       │        │
│        │ repos · index · refs · reflog│        │
│        └───────┬──────────────────────┘        │
│        ┌───────▼──────────────────────┐        │
│        │ Level/Quest engine (JSON DSL)│        │
│        │ + Assessment & telemetry     │        │
│        └──────────────────────────────┘        │
└────────────────────────────────────────────────┘
```

- **Everything is event-driven:** `ts-git-sim` emits semantic events (`commit.created`, `head.detached`, `merge.conflict`) → the world, Chronicle Map, and quest engine all subscribe. One source of truth; UI never lies about repo state.
- **Levels as data:** each level is a JSON definition — initial repo state, goal repo state (assertions on refs/trees), allowed commands, hint scripts, NPC dialogue. Enables rapid content iteration and community-made levels later.
- **Assessment engine:** goal checking = assertions on repo state ("main contains commit touching file X", "history is linear", "tag v1.0 exists"), not on which buttons were pressed — so any valid Git solution passes, just like real life.

---

## 11. Development Roadmap

| Phase | Duration | Deliverable |
|---|---|---|
| **P0 — Prototype** | 6 weeks | `ts-git-sim` core (init/add/commit/log/diff/checkout/branch/merge), terminal, Chronicle Map, one greybox level (1.2). **Validate the fun:** does committing feel good? |
| **P1 — Vertical slice** | 8 weeks | Act 1 complete with art/audio, three difficulty lanes, message grading, save system. Playtest with 20 mixed-skill users; measure concept retention with pre/post quiz |
| **P2 — Core campaign** | 16 weeks | Acts 2–3 (through PRs — the heart of "GitHub" value), GitHub-style UI, Task Board, Guild Contracts |
| **P3 — Full campaign** | 12 weeks | Acts 4–5, bosses, Sandbox Isle, accessibility pass |
| **P4 — Bridge & launch** | 6 weeks | Real-GitHub epilogue, Keeper Certificate, telemetry dashboards, launch on web + itch.io |
| **Post-launch** | ongoing | Co-op mode, level editor + community levels, classroom mode (teacher dashboards) |

**MVP cut line:** Acts 1–3 constitute a shippable educational product (all fundamentals through PRs). Acts 4–5 are the excellence tier.

## 12. Success Metrics

- **Learning:** pre/post assessment delta (target: +60% on a 20-question Git/GitHub concept quiz); % of players completing the real-world epilogue PR (target: 30% of finishers).
- **Engagement:** Act 1 completion ≥ 70% of starters; median session ≥ 15 min; D7 retention ≥ 25%.
- **Quality of learning:** exit-test first-attempt pass rate 60–80% per level (below = teaching gap, above = too easy); hint usage declining across acts.
- **Transfer (the metric that matters):** opt-in follow-up — % of players with real GitHub activity 30 days post-completion.

## 13. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Metaphor drift confuses instead of clarifies | Design contract (§5 table); every mechanic reviewed by a Git expert; playtest question: "what does this do in real Git?" |
| Terminal intimidates beginners | Dual-input buttons that visibly type commands; Story Mode lane; HEAD's empathetic error translations |
| Simulated Git diverges from real Git | Differential test suite: replay every puzzle solution against real Git in CI and diff outcomes |
| Game is educational but not fun | P0 gate: prototype must be fun with zero narrative; bosses designed as games first |
| Scope creep (Git is bottomless) | Command whitelist frozen at ~45 (Appendix A); "submodules, worktrees, LFS" explicitly out of scope v1 |
| Real-GitHub OAuth security concerns | Epilogue only, minimal scopes, clear consent screens, template-repo sandbox only |

---

## Appendix A — Concept & Command Coverage Checklist

**Concepts (all taught interactively):** repository · working directory · staging area · commit · commit message quality · history/DAG · diff · HEAD & detached HEAD · branch · merge (ff & 3-way) · merge conflict · stash · tag · blame · ignore rules · remote · clone · push/pull/fetch · tracking branches · pull request · code review (giving & receiving) · branch protection · fork & upstream · issues & linking · rebase & golden rule · interactive rebase (squash/reword/reorder) · cherry-pick · reset (soft/mixed/hard) · reflog & recovery · bisect · revert · force-push dangers & `--force-with-lease` · CI/CD & GitHub Actions · status checks · releases & semver · README/LICENSE/CONTRIBUTING · open source etiquette.

**Command whitelist (45):** `init` `status` `add` `commit` (`-m`, `--amend`) `log` (`--graph`, `--oneline`, `-p`) `diff` (`--staged`) `show` `checkout` `switch` (`-c`, `-`) `restore` `branch` (`-d`) `merge` (`--no-ff`, `--abort`) `stash` (`pop`, `list`) `tag` `blame` `revert` `clone` `remote` (`-v`, `add`) `push` (`-u`, `--force-with-lease`) `pull` `fetch` `rebase` (`-i`, `--continue`, `--abort`) `cherry-pick` `reset` (`--soft`, `--mixed`, `--hard`) `reflog` `bisect` (`start`, `good`, `bad`, `reset`) `rm` `mv` `config` (name/email in 1.1).

**Explicitly out of scope (v1):** submodules, worktrees, LFS, GPG signing, hooks (beyond Actions), `filter-branch`/`filter-repo`, patches/email workflow.

---

*End of blueprint — Commit Quest v1.0. Next step: greenlight P0 and build the `ts-git-sim` prototype.*
