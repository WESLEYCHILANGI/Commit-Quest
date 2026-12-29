/**
 * ts-git-sim behavior suite. Each case mirrors what REAL git does in the
 * same situation (blueprint §13: "simulated Git diverges from real Git" →
 * differential-style assertions on semantics).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/EventBus';
import { Repository } from '../Repository';
import { GitCLI } from '../GitCLI';

let bus: EventBus;
let repo: Repository;
let cli: GitCLI;

beforeEach(() => {
  bus = new EventBus();
  repo = new Repository(bus);
  cli = new GitCLI(repo, bus);
});

const commitFile = (path: string, content: string, msg: string) => {
  repo.writeFile(path, content);
  repo.add([path]);
  return repo.commit(msg).commit;
};

describe('init & status', () => {
  it('errors like real git before init', () => {
    expect(() => repo.status()).toThrow(/not a git repository/);
  });

  it('init is idempotent-ish (reinitialized message)', () => {
    expect(repo.init()[0]).toMatch(/Initialized empty/);
    expect(repo.init()[0]).toMatch(/Reinitialized/);
  });

  it('reports untracked, staged, modified correctly', () => {
    repo.init();
    repo.writeFile('a.txt', 'one');
    let s = repo.status();
    expect(s.untracked).toEqual(['a.txt']);
    expect(s.noCommitsYet).toBe(true);

    repo.add(['a.txt']);
    s = repo.status();
    expect(s.staged).toEqual([{ path: 'a.txt', kind: 'new file' }]);
    expect(s.untracked).toEqual([]);

    repo.commit('Add a');
    repo.writeFile('a.txt', 'two');
    s = repo.status();
    expect(s.unstaged).toEqual([{ path: 'a.txt', kind: 'modified' }]);
    expect(s.staged).toEqual([]);
  });

  it('add with bad pathspec fails like git', () => {
    repo.init();
    expect(() => repo.add(['nope.txt'])).toThrow(/did not match any files/);
  });
});

describe('commit', () => {
  beforeEach(() => repo.init());

  it('empty message aborts', () => {
    repo.writeFile('a.txt', 'x');
    repo.add(['a.txt']);
    expect(() => repo.commit('')).toThrow(/empty commit message/);
  });

  it('nothing to commit when clean', () => {
    commitFile('a.txt', 'x', 'Add a');
    expect(() => repo.commit('again')).toThrow(/nothing to commit/);
  });

  it('unstaged changes give "no changes added" like git', () => {
    commitFile('a.txt', 'x', 'Add a');
    repo.writeFile('a.txt', 'y');
    expect(() => repo.commit('again')).toThrow(/no changes added to commit/);
  });

  it('root commit has no parents; second has one', () => {
    const c1 = commitFile('a.txt', 'x', 'Add a');
    const c2 = commitFile('b.txt', 'y', 'Add b');
    expect(c1.parents).toEqual([]);
    expect(c2.parents).toEqual([c1.hash]);
    expect(repo.headCommitHash()).toBe(c2.hash);
  });

  it('amend replaces the tip, preserving parents', () => {
    const c1 = commitFile('a.txt', 'x', 'Add a');
    commitFile('b.txt', 'y', 'Add b');
    repo.writeFile('b.txt', 'y2');
    repo.add(['b.txt']);
    const amended = repo.commit('Add b properly', { amend: true }).commit;
    expect(amended.parents).toEqual([c1.hash]);
    expect(repo.headCommitHash()).toBe(amended.hash);
    expect(repo.logCommits().map((c) => c.message)).toEqual(['Add b properly', 'Add a']);
  });
});

describe('log / diff / show', () => {
  beforeEach(() => repo.init());

  it('log lists newest first, reachable only', () => {
    commitFile('a.txt', '1', 'first');
    commitFile('a.txt', '2', 'second');
    const msgs = repo.logCommits().map((c) => c.message);
    expect(msgs).toEqual(['second', 'first']);
  });

  it('diff (unstaged) and --staged split correctly', () => {
    commitFile('a.txt', 'one', 'Add a');
    repo.writeFile('a.txt', 'two');
    let out = cli.run('git diff');
    expect(out.lines.join('\n')).toContain('-one');
    expect(out.lines.join('\n')).toContain('+two');
    expect(cli.run('git diff --staged').lines).toEqual([]);

    repo.add(['a.txt']);
    expect(cli.run('git diff').lines).toEqual([]);
    out = cli.run('git diff --staged');
    expect(out.lines.join('\n')).toContain('+two');
  });

  it('show resolves HEAD~1 and prefixes', () => {
    const c1 = commitFile('a.txt', '1', 'first');
    commitFile('a.txt', '2', 'second');
    expect(repo.resolveCommitish('HEAD~1')).toBe(c1.hash);
    expect(repo.resolveCommitish(c1.hash.slice(0, 7))).toBe(c1.hash);
  });
});

describe('branch & switch', () => {
  beforeEach(() => repo.init());

  it('cannot branch before first commit (like git)', () => {
    expect(() => repo.createBranch('feature')).toThrow(/not a valid object name/);
  });

  it('switch -c creates and moves; workdir follows checkout', () => {
    commitFile('a.txt', 'main-1', 'Add a');
    repo.switchCreate('feature/x');
    expect(repo.currentBranch()).toBe('feature/x');
    commitFile('a.txt', 'feat-1', 'Change a on feature');

    repo.switchBranch('main');
    expect(repo.readFile('a.txt')).toBe('main-1');
    repo.switchBranch('-'); // back to feature/x
    expect(repo.currentBranch()).toBe('feature/x');
    expect(repo.readFile('a.txt')).toBe('feat-1');
  });

  it('blocks switch that would overwrite local changes', () => {
    commitFile('a.txt', 'main-1', 'Add a');
    repo.switchCreate('feature/x');
    commitFile('a.txt', 'feat-1', 'Change a');
    repo.writeFile('a.txt', 'dirty');
    expect(() => repo.switchBranch('main')).toThrow(/would be overwritten/);
  });

  it('carries untracked files across switch', () => {
    commitFile('a.txt', '1', 'Add a');
    repo.switchCreate('feature/x');
    repo.writeFile('new.txt', 'wip');
    repo.switchBranch('main');
    expect(repo.readFile('new.txt')).toBe('wip');
  });

  it('checkout <sha> detaches HEAD and emits the event', () => {
    const c1 = commitFile('a.txt', '1', 'first');
    commitFile('a.txt', '2', 'second');
    let detached = false;
    bus.on('head:detached', () => (detached = true));
    repo.checkout(c1.hash.slice(0, 7));
    expect(repo.isDetached()).toBe(true);
    expect(detached).toBe(true);
    expect(repo.readFile('a.txt')).toBe('1');

    let reattached = false;
    bus.on('head:reattached', () => (reattached = true));
    repo.switchBranch('main');
    expect(reattached).toBe(true);
    expect(repo.readFile('a.txt')).toBe('2');
  });

  it('branch -d refuses unmerged, -D forces (like git)', () => {
    commitFile('a.txt', '1', 'base');
    repo.switchCreate('feature/x');
    commitFile('b.txt', 'x', 'feature work');
    repo.switchBranch('main');
    expect(() => repo.deleteBranch('feature/x')).toThrow(/not fully merged/);
    expect(repo.deleteBranch('feature/x', true)[0]).toMatch(/Deleted branch/);
  });

  it('cannot delete the current branch', () => {
    commitFile('a.txt', '1', 'base');
    expect(() => repo.deleteBranch('main')).toThrow(/used by worktree/);
  });
});

describe('restore', () => {
  beforeEach(() => repo.init());

  it('restore discards working changes; --staged unstages', () => {
    commitFile('a.txt', 'one', 'Add a');
    repo.writeFile('a.txt', 'two');
    repo.restore(['a.txt'], false);
    expect(repo.readFile('a.txt')).toBe('one');

    repo.writeFile('a.txt', 'three');
    repo.add(['a.txt']);
    repo.restore(['a.txt'], true);
    const s = repo.status();
    expect(s.staged).toEqual([]);
    expect(s.unstaged).toEqual([{ path: 'a.txt', kind: 'modified' }]);
    expect(repo.readFile('a.txt')).toBe('three'); // workdir untouched
  });
});

describe('merge', () => {
  beforeEach(() => repo.init());

  it('fast-forwards when possible', () => {
    commitFile('a.txt', '1', 'base');
    repo.switchCreate('feature/x');
    const tip = commitFile('b.txt', 'x', 'feature work');
    repo.switchBranch('main');
    const out = repo.merge('feature/x');
    expect(out.join('\n')).toContain('Fast-forward');
    expect(repo.headCommitHash()).toBe(tip.hash);
    expect(repo.readFile('b.txt')).toBe('x');
    // no merge commit created
    expect(repo.headCommit()!.parents.length).toBe(1);
  });

  it('creates a merge commit for diverged branches (no conflict)', () => {
    commitFile('a.txt', 'base', 'base');
    repo.switchCreate('feature/x');
    commitFile('b.txt', 'feat', 'feature adds b');
    repo.switchBranch('main');
    commitFile('c.txt', 'main', 'main adds c');
    const out = repo.merge('feature/x');
    expect(out.join('\n')).toContain("Merge made by the 'ort' strategy");
    const head = repo.headCommit()!;
    expect(head.parents.length).toBe(2);
    expect(repo.readFile('b.txt')).toBe('feat');
    expect(repo.readFile('c.txt')).toBe('main');
  });

  it('already up to date when target is an ancestor', () => {
    commitFile('a.txt', '1', 'base');
    repo.switchCreate('feature/x');
    repo.switchBranch('main');
    expect(repo.merge('feature/x')).toEqual(['Already up to date.']);
  });

  it('conflicting merge writes markers, blocks commit, resolves via add+commit', () => {
    commitFile('hut.txt', 'original hut', 'Build hut');
    repo.switchCreate('feature/x');
    commitFile('hut.txt', 'feature hut', 'Rebuild hut (feature)');
    repo.switchBranch('main');
    commitFile('hut.txt', 'main hut', 'Rebuild hut (main)');

    const out = repo.merge('feature/x');
    expect(out.join('\n')).toContain('CONFLICT (content)');
    const content = repo.readFile('hut.txt')!;
    expect(content).toContain('<<<<<<< HEAD');
    expect(content).toContain('main hut');
    expect(content).toContain('feature hut');
    expect(content).toContain('>>>>>>> feature/x');

    expect(() => repo.commit('too early')).toThrow(/unmerged files/);
    expect(repo.status().unmerged).toEqual(['hut.txt']);

    repo.writeFile('hut.txt', 'combined hut');
    repo.add(['hut.txt']);
    const merged = repo.commit('Merge feature/x resolving hut').commit;
    expect(merged.parents.length).toBe(2);
    expect(repo.mergeState).toBeNull();
    expect(repo.readFile('hut.txt')).toBe('combined hut');
  });

  it('merge --abort restores pre-merge state', () => {
    commitFile('hut.txt', 'original', 'Build hut');
    repo.switchCreate('feature/x');
    commitFile('hut.txt', 'feature', 'feature change');
    repo.switchBranch('main');
    commitFile('hut.txt', 'main', 'main change');
    repo.merge('feature/x');
    expect(repo.mergeState).not.toBeNull();
    repo.mergeAbort();
    expect(repo.mergeState).toBeNull();
    expect(repo.readFile('hut.txt')).toBe('main');
    expect(repo.isClean()).toBe(true);
  });

  it('refuses merge with dirty tree', () => {
    commitFile('a.txt', '1', 'base');
    repo.switchCreate('feature/x');
    commitFile('a.txt', '2', 'feature');
    repo.switchBranch('main');
    repo.writeFile('a.txt', 'dirty');
    expect(() => repo.merge('feature/x')).toThrow(/local changes/);
  });
});

describe('CLI parsing & output', () => {
  it('quoted commit messages parse correctly', () => {
    cli.run('git init');
    repo.writeFile('a.txt', 'x');
    cli.run('git add a.txt');
    const res = cli.run('git commit -m "Add the first file"');
    expect(res.ok).toBe(true);
    expect(repo.headCommit()!.message).toBe('Add the first file');
  });

  it('unknown git subcommand errors with a hint', () => {
    const res = cli.run('git yolo');
    expect(res.ok).toBe(false);
    expect(res.lines.join('\n')).toContain("'yolo' is not a git command");
    expect(res.hint).toBeTruthy();
  });

  it('status output resembles real git', () => {
    cli.run('git init');
    repo.writeFile('a.txt', 'x');
    const res = cli.run('git status');
    const text = res.lines.join('\n');
    expect(text).toContain('On branch main');
    expect(text).toContain('No commits yet');
    expect(text).toContain('Untracked files:');
    expect(text).toContain('a.txt');
  });

  it('log --oneline shows short hash + decoration', () => {
    cli.run('git init');
    repo.writeFile('a.txt', 'x');
    cli.run('git add .');
    cli.run('git commit -m "Add a file to the plot"');
    const res = cli.run('git log --oneline');
    expect(res.lines[0]).toMatch(/^[0-9a-f]{7} \(HEAD -> main\) Add a file to the plot$/);
  });

  it('locked commands point at later acts', () => {
    cli.run('git init');
    const res = cli.run('git rebase main');
    expect(res.ok).toBe(false);
    expect(res.hint).toContain('later Act');
  });
});
