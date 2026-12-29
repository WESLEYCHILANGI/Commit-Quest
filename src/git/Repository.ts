/**
 * ts-git-sim — a purpose-built, in-memory model of Git:
 * {blobs, trees, commits, refs, index, HEAD, reflog, merge state}.
 *
 * Design contract (blueprint §10): API-compatible with real Git *semantics*.
 * Every mutation emits semantic events on the bus so the world, the
 * Chronicle Map and the quest engine stay in perfect sync — one source
 * of truth, the UI never lies about repo state.
 */
import { EventBus } from '../core/EventBus';
import { hashString, shortHash } from './hash';

export type Tree = Map<string, string>; // path -> content (resolved)

export interface Commit {
  hash: string;
  /** path -> blob hash */
  tree: Map<string, string>;
  parents: string[];
  message: string;
  author: string;
  /** deterministic in-game logical clock ("Chronicle tick") */
  tick: number;
}

export type HeadState =
  | { type: 'branch'; name: string }
  | { type: 'detached'; hash: string };

export interface ReflogEntry {
  hash: string;
  action: string;
}

export interface MergeState {
  theirsHash: string;
  theirsName: string;
  /** paths still containing unresolved conflicts */
  conflicts: Set<string>;
  message: string;
  /** snapshot for `git merge --abort` */
  savedWorkdir: Map<string, string>;
  savedIndex: Map<string, string>;
}

export type FileStatusKind = 'new file' | 'modified' | 'deleted';

export interface StatusReport {
  initialized: boolean;
  branch: string | null; // null when detached
  detachedAt: string | null;
  noCommitsYet: boolean;
  staged: { path: string; kind: FileStatusKind }[];
  unstaged: { path: string; kind: FileStatusKind }[];
  untracked: string[];
  unmerged: string[];
  merging: boolean;
}

export class GitError extends Error {
  hint?: string;
  constructor(message: string, hint?: string) {
    super(message);
    this.hint = hint;
  }
}

const CONFLICT_START = '<<<<<<<';

export class Repository {
  readonly bus: EventBus;

  initialized = false;
  /** the Workbench — path -> content */
  workdir = new Map<string, string>();
  /** the Staging Satchel — path -> content */
  index = new Map<string, string>();
  /** blob store: hash -> content */
  private blobs = new Map<string, string>();
  commits = new Map<string, Commit>();
  /** branch name -> commit hash */
  refs = new Map<string, string>();
  head: HeadState = { type: 'branch', name: 'main' };
  reflog: ReflogEntry[] = [];
  mergeState: MergeState | null = null;
  /** previous location, for `git switch -` */
  private lastLocation: string | null = null;

  config = new Map<string, string>([['user.name', 'Keeper']]);

  private tick = 0;

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  // ---------------------------------------------------------------- world I/O

  /** The game world writes files through here (placing/repairing objects). */
  writeFile(path: string, content: string): void {
    this.workdir.set(path, content);
    this.bus.emit('repo:changed');
  }

  deleteFile(path: string): void {
    this.workdir.delete(path);
    this.bus.emit('repo:changed');
  }

  readFile(path: string): string | undefined {
    return this.workdir.get(path);
  }

  listFiles(): string[] {
    return [...this.workdir.keys()].sort();
  }

  // ---------------------------------------------------------------- helpers

  private requireRepo(): void {
    if (!this.initialized) {
      throw new GitError(
        'fatal: not a git repository (or any of the parent directories): .git',
        'This land has no Chronicle yet. Found one with `git init` first!'
      );
    }
  }

  private nextTick(): number {
    return ++this.tick;
  }

  currentBranch(): string | null {
    return this.head.type === 'branch' ? this.head.name : null;
  }

  isDetached(): boolean {
    return this.head.type === 'detached';
  }

  headCommitHash(): string | null {
    if (this.head.type === 'detached') return this.head.hash;
    return this.refs.get(this.head.name) ?? null;
  }

  headCommit(): Commit | null {
    const h = this.headCommitHash();
    return h ? this.commits.get(h) ?? null : null;
  }

  /** Resolved tree (path -> content) of a commit; empty tree for null. */
  treeOf(commitHash: string | null): Tree {
    const out = new Map<string, string>();
    if (!commitHash) return out;
    const commit = this.commits.get(commitHash);
    if (!commit) return out;
    for (const [path, blobHash] of commit.tree) {
      out.set(path, this.blobs.get(blobHash) ?? '');
    }
    return out;
  }

  headTree(): Tree {
    return this.treeOf(this.headCommitHash());
  }

  allCommits(): Commit[] {
    return [...this.commits.values()].sort((a, b) => a.tick - b.tick);
  }

  /**
   * Resolve a commit-ish: branch name, HEAD, HEAD~n, full or ≥4-char
   * abbreviated hash. Returns the commit hash.
   */
  resolveCommitish(ref: string): string {
    const fail = () =>
      new GitError(
        `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.`,
        `I can't find "${ref}" anywhere in the Chronicle. Try a branch name or a commit id from \`git log\`.`
      );

    let base = ref;
    let back = 0;
    const tilde = ref.match(/^(.*?)(~(\d*))$/);
    if (tilde) {
      base = tilde[1];
      back = tilde[3] === '' ? 1 : parseInt(tilde[3], 10);
    }

    let hash: string | null = null;
    if (base === 'HEAD' || base === '@') hash = this.headCommitHash();
    else if (this.refs.has(base)) hash = this.refs.get(base)!;
    else if (this.commits.has(base)) hash = base;
    else if (/^[0-9a-f]{4,40}$/.test(base)) {
      const matches = [...this.commits.keys()].filter((h) => h.startsWith(base));
      if (matches.length === 1) hash = matches[0];
      else if (matches.length > 1) throw new GitError(`error: short object ID ${base} is ambiguous`);
    }
    if (!hash) throw fail();

    for (let i = 0; i < back; i++) {
      const c = this.commits.get(hash!);
      if (!c || c.parents.length === 0) throw fail();
      hash = c.parents[0];
    }
    return hash!;
  }

  private ancestorsOf(hash: string): Set<string> {
    const seen = new Set<string>();
    const stack = [hash];
    while (stack.length) {
      const h = stack.pop()!;
      if (seen.has(h)) continue;
      seen.add(h);
      const c = this.commits.get(h);
      if (c) stack.push(...c.parents);
    }
    return seen;
  }

  /** Best common ancestor (highest tick among shared ancestors). */
  mergeBase(a: string, b: string): string | null {
    const aAnc = this.ancestorsOf(a);
    const bAnc = this.ancestorsOf(b);
    let best: Commit | null = null;
    for (const h of aAnc) {
      if (!bAnc.has(h)) continue;
      const c = this.commits.get(h)!;
      if (!best || c.tick > best.tick) best = c;
    }
    return best?.hash ?? null;
  }

  isAncestor(maybeAncestor: string, of: string): boolean {
    return this.ancestorsOf(of).has(maybeAncestor);
  }

  /** History reachable from HEAD, newest first — what `git log` shows. */
  logCommits(): Commit[] {
    const head = this.headCommitHash();
    if (!head) return [];
    return [...this.ancestorsOf(head)]
      .map((h) => this.commits.get(h)!)
      .sort((a, b) => b.tick - a.tick);
  }

  /** Paths changed by a commit vs its first parent. */
  changedPaths(commit: Commit): { path: string; kind: FileStatusKind }[] {
    const parentTree = this.treeOf(commit.parents[0] ?? null);
    const thisTree = this.treeOf(commit.hash);
    const out: { path: string; kind: FileStatusKind }[] = [];
    const paths = new Set([...parentTree.keys(), ...thisTree.keys()]);
    for (const path of [...paths].sort()) {
      const before = parentTree.get(path);
      const after = thisTree.get(path);
      if (before === after) continue;
      out.push({
        path,
        kind: before === undefined ? 'new file' : after === undefined ? 'deleted' : 'modified',
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- init

  init(): string[] {
    if (this.initialized) {
      return ['Reinitialized existing Git repository in ~/village/.git/'];
    }
    this.initialized = true;
    this.bus.emit('repo:initialized');
    this.bus.emit('repo:changed');
    return ['Initialized empty Git repository in ~/village/.git/'];
  }

  // ---------------------------------------------------------------- status

  status(): StatusReport {
    this.requireRepo();
    const headTree = this.headTree();

    const staged: StatusReport['staged'] = [];
    const stagedPaths = new Set([...this.index.keys(), ...headTree.keys()]);
    for (const path of [...stagedPaths].sort()) {
      const inIndex = this.index.get(path);
      const inHead = headTree.get(path);
      if (inIndex === inHead) continue;
      staged.push({
        path,
        kind: inHead === undefined ? 'new file' : inIndex === undefined ? 'deleted' : 'modified',
      });
    }

    const unstaged: StatusReport['unstaged'] = [];
    for (const path of [...this.index.keys()].sort()) {
      const inWork = this.workdir.get(path);
      const inIndex = this.index.get(path)!;
      if (inWork === inIndex) continue;
      unstaged.push({ path, kind: inWork === undefined ? 'deleted' : 'modified' });
    }

    const untracked: string[] = [];
    for (const path of this.listFiles()) {
      if (!this.index.has(path) && !headTree.has(path)) untracked.push(path);
    }

    const unmerged = this.mergeState ? [...this.mergeState.conflicts].sort() : [];

    return {
      initialized: true,
      branch: this.currentBranch(),
      detachedAt: this.head.type === 'detached' ? this.head.hash : null,
      noCommitsYet: this.headCommitHash() === null && this.head.type === 'branch',
      staged: staged.filter((s) => !unmerged.includes(s.path)),
      unstaged: unstaged.filter((s) => !unmerged.includes(s.path)),
      untracked,
      unmerged,
      merging: this.mergeState !== null,
    };
  }

  /** True when working dir + index exactly match HEAD (a "clean tree"). */
  isClean(): boolean {
    if (!this.initialized) return true;
    const s = this.status();
    return s.staged.length === 0 && s.unstaged.length === 0 && s.unmerged.length === 0;
  }

  // ---------------------------------------------------------------- add

  add(pathspecs: string[]): string[] {
    this.requireRepo();
    if (pathspecs.length === 0) {
      throw new GitError(
        'Nothing specified, nothing added.',
        'Tell git *what* to put in the satchel: `git add <file>` or `git add .` for everything.'
      );
    }
    const headTree = this.headTree();
    const toStage = new Set<string>();

    for (const spec of pathspecs) {
      if (spec === '.' || spec === '-A' || spec === '--all' || spec === '*') {
        for (const path of this.workdir.keys()) toStage.add(path);
        // stage deletions too
        for (const path of this.index.keys()) {
          if (!this.workdir.has(path)) toStage.add(path);
        }
      } else {
        const matched = [...this.workdir.keys(), ...this.index.keys()].filter(
          (p) => p === spec || p.startsWith(spec.replace(/\/$/, '') + '/')
        );
        if (matched.length === 0 && !headTree.has(spec)) {
          throw new GitError(
            `fatal: pathspec '${spec}' did not match any files`,
            `There's nothing called "${spec}" here. \`git status\` will list what can be staged.`
          );
        }
        matched.forEach((p) => toStage.add(p));
        if (matched.length === 0) toStage.add(spec); // deleted tracked file
      }
    }

    for (const path of toStage) {
      if (this.workdir.has(path)) this.index.set(path, this.workdir.get(path)!);
      else this.index.delete(path); // stage a deletion
      if (this.mergeState?.conflicts.has(path)) {
        const content = this.workdir.get(path) ?? '';
        if (!content.includes(CONFLICT_START)) this.mergeState.conflicts.delete(path);
      }
      this.bus.emit('file:staged', { path });
    }
    this.bus.emit('repo:changed');
    return [];
  }

  // ---------------------------------------------------------------- commit

  private storeBlob(content: string): string {
    const h = hashString('blob\0' + content);
    this.blobs.set(h, content);
    return h;
  }

  private buildTreeFromIndex(): Map<string, string> {
    const tree = new Map<string, string>();
    for (const [path, content] of [...this.index.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      tree.set(path, this.storeBlob(content));
    }
    return tree;
  }

  commit(message: string, opts: { amend?: boolean } = {}): { commit: Commit; summary: string[] } {
    this.requireRepo();
    if (!message || message.trim() === '') {
      throw new GitError(
        'Aborting commit due to empty commit message.',
        'A crystal needs an inscription! Use `git commit -m "describe what you did"`.'
      );
    }
    if (this.mergeState && this.mergeState.conflicts.size > 0) {
      throw new GitError(
        'error: Committing is not possible because you have unmerged files.\n' +
          'hint: Fix them up in the work tree, and then use \'git add <file>\'\n' +
          'hint: as appropriate to mark resolution and make a commit.',
        'Reality is still cracked! Resolve the conflicted files, `git add` them, then commit.'
      );
    }

    const headHash = this.headCommitHash();
    const tree = this.buildTreeFromIndex();

    let parents: string[];
    if (this.mergeState) {
      parents = [headHash!, this.mergeState.theirsHash];
    } else if (opts.amend) {
      const head = this.headCommit();
      if (!head) throw new GitError('fatal: You have nothing to amend.');
      parents = head.parents;
    } else {
      parents = headHash ? [headHash] : [];
    }

    // "nothing to commit" check (skip for merges/amends, which may be tree-identical)
    if (!this.mergeState && !opts.amend) {
      const headTree = this.headTree();
      const same =
        tree.size === headTree.size &&
        [...tree.entries()].every(([p, blob]) => this.blobs.get(blob) === headTree.get(p));
      if (same) {
        const s = this.status();
        if (s.untracked.length > 0 || s.unstaged.length > 0) {
          throw new GitError(
            'no changes added to commit (use "git add" and/or "git commit -a")',
            'Your satchel is empty — stage changes with `git add` before committing.'
          );
        }
        throw new GitError(
          'nothing to commit, working tree clean',
          'Nothing has changed since your last crystal. Go change the world first!'
        );
      }
    }

    const tick = this.nextTick();
    const author = this.config.get('user.name') ?? 'Keeper';
    const hash = hashString(
      'commit\0' +
        [...tree.entries()].map(([p, b]) => `${p}:${b}`).join('|') +
        '\0' + parents.join(',') + '\0' + message + '\0' + author + '\0' + tick
    );
    const commit: Commit = { hash, tree, parents, message, author, tick };
    this.commits.set(hash, commit);

    if (this.head.type === 'branch') this.refs.set(this.head.name, hash);
    else this.head = { type: 'detached', hash };

    const isMerge = this.mergeState !== null;
    this.reflog.unshift({
      hash,
      action: isMerge
        ? `commit (merge): ${message}`
        : opts.amend
          ? `commit (amend): ${message}`
          : `commit${parents.length === 0 ? ' (initial)' : ''}: ${message}`,
    });
    this.mergeState = null;

    const changed = this.changedPaths(commit);
    const label = this.head.type === 'branch' ? this.head.name : `detached HEAD`;
    const rootNote = parents.length === 0 ? ' (root-commit)' : '';
    const summary = [
      `[${label}${rootNote} ${shortHash(hash)}] ${message.split('\n')[0]}`,
      ` ${changed.length} file${changed.length === 1 ? '' : 's'} changed`,
    ];

    this.bus.emit('commit:created', { commit, amend: !!opts.amend, merge: isMerge });
    if (isMerge) this.bus.emit('merge:completed', { commit });
    this.bus.emit('repo:changed');
    return { commit, summary };
  }

  // ---------------------------------------------------------------- branch

  branchList(): { name: string; current: boolean }[] {
    this.requireRepo();
    const current = this.currentBranch();
    const names = new Set(this.refs.keys());
    if (current) names.add(current); // include the unborn current branch
    return [...names].sort().map((name) => ({ name, current: name === current }));
  }

  createBranch(name: string): void {
    this.requireRepo();
    if (this.refs.has(name)) {
      throw new GitError(`fatal: a branch named '${name}' already exists`);
    }
    if (!/^[\w][\w\-./]*$/.test(name)) {
      throw new GitError(`fatal: '${name}' is not a valid branch name`);
    }
    const head = this.headCommitHash();
    if (!head) {
      throw new GitError(
        `fatal: not a valid object name: '${this.currentBranch() ?? 'HEAD'}'`,
        'A rift needs an anchor — make at least one commit before opening a new dimension.'
      );
    }
    this.refs.set(name, head);
    this.bus.emit('branch:created', { name });
    this.bus.emit('repo:changed');
  }

  deleteBranch(name: string, force = false): string[] {
    this.requireRepo();
    if (name === this.currentBranch()) {
      throw new GitError(
        `error: cannot delete branch '${name}' used by worktree at '~/village'`,
        "You're standing inside that dimension! Switch elsewhere before collapsing it."
      );
    }
    const hash = this.refs.get(name);
    if (!hash) throw new GitError(`error: branch '${name}' not found.`);
    const headHash = this.headCommitHash();
    if (!force && (!headHash || !this.isAncestor(hash, headHash))) {
      throw new GitError(
        `error: the branch '${name}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${name}'`,
        'That dimension holds changes not yet fused into this one — deleting it would lose them.'
      );
    }
    this.refs.delete(name);
    this.bus.emit('branch:deleted', { name });
    this.bus.emit('repo:changed');
    return [`Deleted branch ${name} (was ${shortHash(hash)}).`];
  }

  // ---------------------------------------------------------------- checkout / switch

  /**
   * Move HEAD to a branch or commit, carrying local changes when safe
   * (approximating real git's behavior). Throws if changes would be
   * overwritten.
   */
  private moveHead(target: HeadState, targetHash: string | null, action: string): void {
    const headTree = this.headTree();
    const targetTree = this.treeOf(targetHash);

    // paths with local edits (workdir or index differs from HEAD)
    const localPaths = new Set<string>();
    for (const path of new Set([...this.workdir.keys(), ...this.index.keys(), ...headTree.keys()])) {
      const w = this.workdir.get(path);
      const i = this.index.get(path);
      const h = headTree.get(path);
      if (w !== h || i !== h) localPaths.add(path);
    }

    const blocked: string[] = [];
    for (const path of localPaths) {
      const h = headTree.get(path);
      const t = targetTree.get(path);
      if (h !== t && t !== undefined) blocked.push(path);
      if (h !== undefined && t === undefined && h !== this.workdir.get(path)) blocked.push(path);
    }
    if (blocked.length > 0) {
      throw new GitError(
        `error: Your local changes to the following files would be overwritten by checkout:\n` +
          blocked.sort().map((p) => `\t${p}`).join('\n') +
          `\nPlease commit your changes or stash them before you switch branches.\nAborting`,
        'Un-crystallized work would be destroyed by travelling there. Commit it first to keep it safe.'
      );
    }

    // rebuild workdir/index from target tree, re-applying carried local changes
    const newWorkdir = new Map(targetTree);
    const newIndex = new Map(targetTree);
    for (const path of localPaths) {
      if (this.workdir.has(path)) newWorkdir.set(path, this.workdir.get(path)!);
      else newWorkdir.delete(path);
      if (this.index.has(path)) newIndex.set(path, this.index.get(path)!);
      else newIndex.delete(path);
    }

    this.lastLocation =
      this.head.type === 'branch' ? this.head.name : this.head.hash;

    const wasDetached = this.isDetached();
    this.workdir = newWorkdir;
    this.index = newIndex;
    this.head = target;
    if (targetHash) this.reflog.unshift({ hash: targetHash, action });

    if (target.type === 'detached') {
      this.bus.emit('head:detached', { hash: target.hash });
    } else if (wasDetached) {
      this.bus.emit('head:reattached', { branch: target.name });
    }
    this.bus.emit('head:moved');
    this.bus.emit('repo:changed');
  }

  switchBranch(name: string): string[] {
    this.requireRepo();
    if (name === '-') {
      if (!this.lastLocation) throw new GitError('error: "git switch -" needs a previous location');
      name = this.lastLocation;
    }
    if (name === this.currentBranch()) return [`Already on '${name}'`];
    if (!this.refs.has(name)) {
      if (this.commits.has(name) || /^[0-9a-f]{4,40}$/.test(name)) {
        throw new GitError(
          `fatal: a branch is expected, got commit '${name}'`,
          'To visit a commit directly, use `git checkout <id>` — but beware, HEAD will detach!'
        );
      }
      throw new GitError(
        `fatal: invalid reference: ${name}`,
        `No dimension named "${name}" exists. \`git branch\` lists the ones that do.`
      );
    }
    const hash = this.refs.get(name)!;
    this.moveHead({ type: 'branch', name }, hash, `checkout: moving to ${name}`);
    return [`Switched to branch '${name}'`];
  }

  switchCreate(name: string): string[] {
    this.createBranch(name);
    this.switchBranch(name);
    return [`Switched to a new branch '${name}'`];
  }

  checkout(target: string): string[] {
    this.requireRepo();
    if (target === '-' || this.refs.has(target)) return this.switchBranch(target);
    const hash = this.resolveCommitish(target);
    if (hash === this.headCommitHash() && this.isDetached()) {
      return [`HEAD is now at ${shortHash(hash)}`];
    }
    this.moveHead({ type: 'detached', hash }, hash, `checkout: moving to ${shortHash(hash)}`);
    const c = this.commits.get(hash)!;
    return [
      `Note: switching to '${target}'.`,
      '',
      "You are in 'detached HEAD' state. You can look around, make experimental",
      'changes and commit them, and you can discard any commits you make in this',
      'state without impacting any branches by switching back to a branch.',
      '',
      `HEAD is now at ${shortHash(hash)} ${c.message.split('\n')[0]}`,
    ];
  }

  // ---------------------------------------------------------------- restore

  restore(paths: string[], staged: boolean): void {
    this.requireRepo();
    if (paths.length === 0) throw new GitError('fatal: you must specify path(s) to restore');
    const headTree = this.headTree();
    for (const path of paths) {
      if (staged) {
        if (!this.index.has(path) && !headTree.has(path)) {
          throw new GitError(`error: pathspec '${path}' did not match any file(s) known to git`);
        }
        if (headTree.has(path)) this.index.set(path, headTree.get(path)!);
        else this.index.delete(path);
      } else {
        if (!this.index.has(path)) {
          throw new GitError(
            `error: pathspec '${path}' did not match any file(s) known to git`,
            'restore pulls a file back from the satchel (or last crystal) — it must be tracked first.'
          );
        }
        this.workdir.set(path, this.index.get(path)!);
      }
    }
    this.bus.emit('repo:changed');
  }

  // ---------------------------------------------------------------- merge

  merge(branchName: string, opts: { noFF?: boolean } = {}): string[] {
    this.requireRepo();
    if (this.mergeState) {
      throw new GitError(
        'error: Merging is not possible because you have unmerged files.',
        'Finish (or `git merge --abort`) the current fusion before starting another.'
      );
    }
    if (branchName === this.currentBranch()) {
      throw new GitError(
        `Already up to date.`,
        "You're trying to merge a dimension you're currently standing in!"
      );
    }
    if (!this.isClean()) {
      throw new GitError(
        'error: Your local changes would be overwritten by merge.\nhint: Commit your changes before you merge.',
        'The altar requires steady ground — commit your work before fusing dimensions.'
      );
    }
    const theirsHash = this.refs.get(branchName) ?? null;
    if (!theirsHash) {
      throw new GitError(
        `merge: ${branchName} - not something we can merge`,
        `No dimension named "${branchName}" exists to fuse with.`
      );
    }
    const oursHash = this.headCommitHash();
    if (!oursHash) {
      throw new GitError('fatal: non-fast-forward merge into an empty head is not supported here');
    }
    if (this.head.type !== 'branch') {
      throw new GitError('fatal: cannot merge while in detached HEAD state (in Commit Quest)');
    }

    const base = this.mergeBase(oursHash, theirsHash);

    // already contains theirs
    if (base === theirsHash || oursHash === theirsHash) {
      return ['Already up to date.'];
    }

    // fast-forward
    if (base === oursHash && !opts.noFF) {
      const targetTree = this.treeOf(theirsHash);
      this.workdir = new Map(targetTree);
      this.index = new Map(targetTree);
      this.refs.set(this.head.name, theirsHash);
      this.reflog.unshift({ hash: theirsHash, action: `merge ${branchName}: Fast-forward` });
      this.bus.emit('merge:fastForward', { branch: branchName });
      this.bus.emit('repo:changed');
      return [
        `Updating ${shortHash(oursHash)}..${shortHash(theirsHash)}`,
        'Fast-forward',
        ...this.treeDiffSummary(oursHash, theirsHash),
      ];
    }

    // three-way merge
    const baseTree = this.treeOf(base);
    const oursTree = this.treeOf(oursHash);
    const theirsTree = this.treeOf(theirsHash);
    const paths = new Set([...baseTree.keys(), ...oursTree.keys(), ...theirsTree.keys()]);

    const merged = new Map<string, string>();
    const conflicts: string[] = [];
    for (const path of [...paths].sort()) {
      const b = baseTree.get(path);
      const o = oursTree.get(path);
      const t = theirsTree.get(path);
      if (o === t) {
        if (o !== undefined) merged.set(path, o);
      } else if (t === b) {
        if (o !== undefined) merged.set(path, o);
      } else if (o === b) {
        if (t !== undefined) merged.set(path, t);
      } else {
        conflicts.push(path);
        const conflictText =
          `${CONFLICT_START} HEAD\n${o ?? ''}\n=======\n${t ?? ''}\n>>>>>>> ${branchName}`;
        merged.set(path, conflictText);
      }
    }

    if (conflicts.length === 0) {
      this.workdir = merged;
      this.index = new Map(merged);
      this.mergeState = {
        theirsHash,
        theirsName: branchName,
        conflicts: new Set(),
        message: `Merge branch '${branchName}'`,
        savedWorkdir: new Map(),
        savedIndex: new Map(),
      };
      const { summary } = this.commit(`Merge branch '${branchName}'`);
      return [`Merge made by the 'ort' strategy.`, ...summary.slice(1)];
    }

    // conflicts: enter merging state
    this.mergeState = {
      theirsHash,
      theirsName: branchName,
      conflicts: new Set(conflicts),
      message: `Merge branch '${branchName}'`,
      savedWorkdir: new Map(this.workdir),
      savedIndex: new Map(this.index),
    };
    for (const [path, content] of merged) {
      if (conflicts.includes(path)) this.workdir.set(path, content);
      else {
        this.workdir.set(path, content);
        this.index.set(path, content);
      }
    }
    this.bus.emit('merge:conflict', { files: conflicts, branch: branchName });
    this.bus.emit('repo:changed');
    return [
      ...conflicts.map((p) => `Auto-merging ${p}\nCONFLICT (content): Merge conflict in ${p}`),
      'Automatic merge failed; fix conflicts and then commit the result.',
    ];
  }

  mergeAbort(): string[] {
    this.requireRepo();
    if (!this.mergeState) {
      throw new GitError('fatal: There is no merge to abort (MERGE_HEAD missing).');
    }
    this.workdir = new Map(this.mergeState.savedWorkdir);
    this.index = new Map(this.mergeState.savedIndex);
    this.mergeState = null;
    this.bus.emit('merge:aborted');
    this.bus.emit('repo:changed');
    return [];
  }

  private treeDiffSummary(fromHash: string, toHash: string): string[] {
    const from = this.treeOf(fromHash);
    const to = this.treeOf(toHash);
    const out: string[] = [];
    let files = 0;
    for (const path of new Set([...from.keys(), ...to.keys()])) {
      if (from.get(path) !== to.get(path)) {
        files++;
        out.push(` ${path} | changed`);
      }
    }
    out.push(` ${files} file${files === 1 ? '' : 's'} changed`);
    return out;
  }
}
