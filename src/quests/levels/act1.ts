/**
 * ACT 1 — Init Village (blueprint §7).
 * P0 scope: levels 1.1 "The Empty Plot" and 1.2 "The Staging Satchel".
 * Pure data — the QuestEngine evaluates the checks against repo state.
 */
import { LevelDef } from '../types';

export const LEVEL_1_1: LevelDef = {
  id: '1.1',
  title: 'Level 1.1 — The Empty Plot',
  intro: [
    { speaker: 'Narrator', text: 'The Kingdom of Reposia lies in ruins. The Force Push of the Ancients shattered the Chronicle — the magical ledger that records every change to reality.' },
    { speaker: 'Narrator', text: 'You are a novice Keeper, arriving at Init Village with nothing but a floating lantern named HEAD and a plot of grey, unrecorded land.' },
    { speaker: 'HEAD', text: 'Psst — down here! I\'m HEAD, your lantern. I always hover over *where you are in history*. Right now… there is no history. Creepy, right? Let\'s find Guildmaster Octavia — she\'s the purple one by the plot. Walk with WASD / arrows, press E to talk.' },
  ],
  steps: [
    {
      id: 'meet-octavia',
      objective: 'Find Guildmaster Octavia and talk to her (E)',
      hint: 'Walk up to the purple octopus-cat near the plot and press E.',
      check: { type: 'flag', flag: 'met-octavia' },
    },
    {
      id: 'git-init',
      objective: 'Found your Chronicle: run `git init` in the terminal (~)',
      hint: 'Press ~ (or the Terminal button) to open the terminal, then type: git init',
      check: { type: 'repoInitialized' },
      intro: [
        { speaker: 'Octavia', text: 'A new Keeper! Splendid. This plot is yours — but look at it: grey, lifeless, *unrecorded*. Nothing that happens here is remembered.' },
        { speaker: 'Octavia', text: 'Every Keeper\'s first art is founding a Chronicle. Open your terminal — the ~ key — and speak the words: git init' },
      ],
      outro: [
        { speaker: 'Octavia', text: 'Feel that? The land woke up. A Chronicle Map has sprouted below — empty for now, but it will grow with every change you crystallize.' },
        { speaker: 'HEAD', text: 'That `.git` shimmer you felt is the Chronicle itself — a hidden ledger inside your plot. The plot is your *working directory*: the one real place where you actually change things.' },
      ],
      buttons: [{ label: '⚑ Found the Chronicle', command: 'git init' }],
    },
    {
      id: 'place-deed',
      objective: 'Open the supply crate by the sign (E) to place your land deed',
      hint: 'Stand next to the wooden crate and press E — it holds your plot deed.',
      check: { type: 'fileUntracked', path: 'plot-deed.txt' },
      outro: [
        { speaker: 'HEAD', text: 'See how the deed glows ghostly? It exists in your working directory, but the Chronicle has NO idea it\'s there. We call that *untracked*.' },
      ],
    },
    {
      id: 'run-status',
      objective: 'Ask the Chronicle what it sees: run `git status`',
      hint: 'In the terminal: git status — this is the command you will run more than any other.',
      check: { type: 'commandRun', command: 'git status' },
      outro: [
        { speaker: 'HEAD', text: '"Untracked files: plot-deed.txt" — exactly what we saw in the world! `git status` never lies. When in doubt, always ask it first.' },
      ],
      buttons: [{ label: '👁 Ask the Chronicle', command: 'git status' }],
    },
    {
      id: 'q-dotgit',
      objective: 'Answer Octavia\'s question about the .git ledger',
      hint: 'Think about what `git init` actually created.',
      check: { type: 'flag', flag: 'q-dotgit-correct' },
      quiz: {
        question: 'Octavia tests you: "When you spoke `git init`, what exactly appeared on this land?"',
        choices: [
          { text: 'A hidden .git folder — the Chronicle database that will store all history', correct: true, response: 'Precisely. One hidden ledger, and this ordinary folder became a repository. Delete .git and the history is gone — the plot itself would remain.' },
          { text: 'A copy of my files was uploaded to the Guild in Remotia', correct: false, response: 'No, young Keeper — nothing left this plot. A Chronicle is entirely local. The Guild (a *remote*) comes much later in your training.' },
          { text: 'All my files were saved into permanent history', correct: false, response: 'Not yet! Founding a Chronicle records nothing by itself. Saving comes with the Save Crystal — the *commit*. That is your next lesson.' },
        ],
      },
    },
  ],
  outro: [
    { speaker: 'Octavia', text: 'Lesson one complete: a *repository* is a working directory plus its Chronicle. Now — that well has been broken since the disaster, and the village is thirsty. Time to learn the Keeper\'s true craft.' },
  ],
};

export const LEVEL_1_2: LevelDef = {
  id: '1.2',
  title: 'Level 1.2 — The Staging Satchel',
  intro: [
    { speaker: 'Octavia', text: 'Saving work is a two-step ritual, and the difference matters. First you gather changes into your *Staging Satchel* — `git add`. Then you crystallize the satchel\'s contents forever — `git commit`.' },
    { speaker: 'Octavia', text: 'Start with that deed of yours. Stage it, then commit it with an inscription — a message. And Keeper… the Chronicle judges inscriptions. "stuff" will haunt you for eternity.' },
  ],
  steps: [
    {
      id: 'commit-deed',
      objective: 'Stage the deed (`git add plot-deed.txt`) and commit it with a message',
      hint: 'git add plot-deed.txt — then — git commit -m "Claim the plot with a land deed"',
      check: { type: 'commitTouching', paths: ['plot-deed.txt'], minMessageScore: 25 },
      outro: [
        { speaker: 'HEAD', text: 'Your first crystal! Look at the Chronicle Map — a node! That commit is a permanent snapshot of everything staged. And see — I\'m attached to it now. I always point at the commit you\'re standing on.' },
      ],
      buttons: [
        { label: '👜 Stage the deed', command: 'git add plot-deed.txt' },
        { label: '💎 Crystallize (commit)', command: 'git commit -m "Claim the plot with a land deed"' },
      ],
    },
    {
      id: 'repair-roof',
      objective: 'Repair the well\'s roof (walk to the well, press E on the roof)',
      hint: 'The three broken well parts stand at the plot\'s center. Repair the ROOF first.',
      check: { type: 'flag', flag: 'roof-repaired' },
      intro: [
        { speaker: 'Octavia', text: 'The well needs three repairs: roof, bucket, stones. A sloppy Keeper would fix all three and smash them into ONE crystal. We do not do that here.' },
        { speaker: 'Octavia', text: 'One repair, one commit, one clear inscription. *Atomic* commits — so any single repair can later be found, understood, or undone on its own.' },
      ],
    },
    {
      id: 'commit-roof',
      objective: 'Commit the roof repair ALONE, with a descriptive message',
      hint: 'git add well/roof.txt — then commit. Careful: `git add .` would drag other changes in too!',
      check: { type: 'commitTouching', paths: ['well/roof.txt'], only: true, minMessageScore: 40 },
      outro: [
        { speaker: 'Octavia', text: 'One repair, one crystal. THAT is craftsmanship. Two parts remain — same ritual: repair, stage, commit.' },
      ],
      buttons: [
        { label: '👜 Stage the roof', command: 'git add well/roof.txt' },
        { label: '💎 Commit the roof', command: 'git commit -m "Repair the well roof with cedar shingles"' },
      ],
    },
    {
      id: 'commit-bucket',
      objective: 'Repair the bucket (E), then commit it in its own commit',
      hint: 'Repair at the well, then: git add well/bucket.txt && git commit -m "..."',
      check: { type: 'commitTouching', paths: ['well/bucket.txt'], only: true, minMessageScore: 40 },
      buttons: [
        { label: '👜 Stage the bucket', command: 'git add well/bucket.txt' },
        { label: '💎 Commit the bucket', command: 'git commit -m "Hang a new oak bucket on the well rope"' },
      ],
    },
    {
      id: 'commit-stones',
      objective: 'Repair the stonework (E), then commit it in its own commit',
      hint: 'Last one: git add well/stones.txt && git commit -m "..."',
      check: { type: 'commitTouching', paths: ['well/stones.txt'], only: true, minMessageScore: 40 },
      buttons: [
        { label: '👜 Stage the stones', command: 'git add well/stones.txt' },
        { label: '💎 Commit the stones', command: 'git commit -m "Rebuild the cracked well stonework"' },
      ],
    },
    {
      id: 'review-log',
      objective: 'Read your Chronicle: run `git log`',
      hint: 'git log shows history newest-first. Try `git log --oneline` too.',
      check: { type: 'commandRun', command: 'git log' },
      buttons: [{ label: '📜 Read the Chronicle', command: 'git log' }],
    },
  ],
  outro: [
    { speaker: 'Octavia', text: 'Look at that history: every repair its own crystal, every inscription telling the story. A Chronicle a Keeper could be proud of.' },
    { speaker: 'HEAD', text: 'And that\'s the P0 slice of Commit Quest! The village is now your *sandbox* — branches, merges, even time-walking already work. Try `git switch -c feature/idea`, change something, commit, switch back, merge… or `git checkout` an old commit and watch what happens to me. 👀' },
  ],
};

export const ACT1_LEVELS: LevelDef[] = [LEVEL_1_1, LEVEL_1_2];
