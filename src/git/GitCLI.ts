/**
 * The faithful parser (blueprint §6): accepts real Git syntax, maps it to
 * ts-git-sim, and produces output that mirrors real Git — plus a
 * plain-language hint from HEAD on errors ("error empathy").
 */
import { EventBus } from '../core/EventBus';
import { Repository, GitError, StatusReport, Commit } from './Repository';
import { formatUnified } from './diff';
import { shortHash } from './hash';

export interface CliResult {
  lines: string[];
  ok: boolean;
  hint?: string;
  clear?: boolean;
}

/** Tokenize respecting single/double quotes. */
export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  return tokens;
}

interface JournalEntry {
  command: string;
  description: string;
  examples: string[];
}

const COMMAND_DESCRIPTIONS: Record<string, string> = {
  init: 'Create a new repository (found a Chronicle)',
  status: 'Show working tree status — what changed, what is staged',
  add: 'Stage changes (put them in the Satchel) for the next commit',
  commit: 'Record staged changes as a permanent snapshot (Save Crystal)',
  log: 'Show commit history (read the Chronicle)',
  diff: 'Show line-by-line changes (the Diff Mirror)',
  show: 'Show a commit and what it changed',
  checkout: 'Move HEAD to a branch or commit (time-walk)',
  switch: 'Switch branches (step between dimensions)',
  restore: 'Restore files from the index or a commit',
  branch: 'List, create, or delete branches (Dimension Rifts)',
  merge: 'Join branch histories together (the Fusion Altar)',
  config: 'Set repository options like your Keeper name',
  rm: 'Remove a file from the working tree and the index',
  mv: 'Move or rename a tracked file',
};

export class GitCLI {
  readonly repo: Repository;
  readonly bus: EventBus;
  readonly journal = new Map<string, JournalEntry>();

  constructor(repo: Repository, bus: EventBus) {
    this.repo = repo;
    this.bus = bus;
  }

  run(input: string): CliResult {
    const trimmed = input.trim();
    if (trimmed === '') return { lines: [], ok: true };
    const argv = tokenize(trimmed);
    const cmd = argv[0];

    try {
      let result: CliResult;
      switch (cmd) {
        case 'git':
          result = this.runGit(argv.slice(1), trimmed);
          break;
        case 'ls':
          result = { lines: this.repo.listFiles().length ? this.repo.listFiles() : ['(empty)'], ok: true };
          break;
        case 'cat': {
          const content = argv[1] ? this.repo.readFile(argv[1]) : undefined;
          result = content !== undefined
            ? { lines: content.split('\n'), ok: true }
            : { lines: [`cat: ${argv[1] ?? ''}: No such file`], ok: false };
          break;
        }
        case 'pwd':
          result = { lines: ['~/village'], ok: true };
          break;
        case 'echo':
          result = { lines: [argv.slice(1).join(' ')], ok: true };
          break;
        case 'clear':
          result = { lines: [], ok: true, clear: true };
          break;
        case 'help':
          result = { lines: this.helpText(), ok: true };
          break;
        default:
          result = {
            lines: [`${cmd}: command not found`],
            ok: false,
            hint: 'Keeper commands start with `git`. Try `help` for everything this terminal understands.',
          };
      }
      this.bus.emit('command:run', { command: cmd === 'git' ? `git ${argv[1] ?? ''}`.trim() : cmd, argv, ok: result.ok, input: trimmed });
      return result;
    } catch (err) {
      const ge = err instanceof GitError ? err : new GitError(String(err));
      this.bus.emit('command:run', { command: cmd === 'git' ? `git ${argv[1] ?? ''}`.trim() : cmd, argv, ok: false, input: trimmed });
      return { lines: ge.message.split('\n'), ok: false, hint: ge.hint };
    }
  }

  private recordJournal(sub: string, fullInput: string): void {
    if (!COMMAND_DESCRIPTIONS[sub]) return;
    let entry = this.journal.get(sub);
    if (!entry) {
      entry = { command: `git ${sub}`, description: COMMAND_DESCRIPTIONS[sub], examples: [] };
      this.journal.set(sub, entry);
    }
    if (!entry.examples.includes(fullInput) && entry.examples.length < 5) {
      entry.examples.push(fullInput);
    }
  }

  exportJournalMarkdown(): string {
    const lines = [
      '# My Keeper Command Journal',
      '',
      '_A personal Git cheatsheet, auto-generated from my own playthrough of Commit Quest._',
      '',
    ];
    for (const entry of this.journal.values()) {
      lines.push(`## \`${entry.command}\``, '', entry.description, '', '```sh', ...entry.examples, '```', '');
    }
    return lines.join('\n');
  }

  // ------------------------------------------------------------- git dispatch

  private runGit(args: string[], fullInput: string): CliResult {
    if (args.length === 0) {
      return { lines: this.helpText(), ok: true };
    }
    const sub = args[0];
    const rest = args.slice(1);
    const repo = this.repo;

    const done = (lines: string[]): CliResult => {
      this.recordJournal(sub, fullInput);
      return { lines, ok: true };
    };

    switch (sub) {
      case 'init':
        return done(repo.init());

      case 'status':
        return done(this.formatStatus(repo.status()));

      case 'add': {
        const paths = rest.filter((a) => a !== '-A' && a !== '--all' ? true : true);
        return done(repo.add(paths));
      }

      case 'commit': {
        let message: string | null = null;
        let amend = false;
        for (let i = 0; i < rest.length; i++) {
          if (rest[i] === '-m' || rest[i] === '--message') {
            message = rest[i + 1] ?? '';
            i++;
          } else if (rest[i] === '--amend') {
            amend = true;
          } else if (rest[i] === '-am' || rest[i] === '-a') {
            throw new GitError(
              "error: '-a' is not supported in Commit Quest (yet)",
              'Stage deliberately with `git add` — the Satchel is the whole point!'
            );
          }
        }
        if (message === null && amend) {
          message = repo.headCommit()?.message ?? '';
        }
        if (message === null) {
          throw new GitError(
            'error: no commit message given',
            'This terminal has no editor — pass the inscription inline: `git commit -m "your message"`.'
          );
        }
        const { commit, summary } = repo.commit(message, { amend });
        void commit;
        return done(summary);
      }

      case 'log':
        return done(this.formatLog(rest));

      case 'diff':
        return done(this.formatDiff(rest));

      case 'show': {
        const ref = rest.find((a) => !a.startsWith('-')) ?? 'HEAD';
        const hash = repo.resolveCommitish(ref);
        const c = repo.commits.get(hash)!;
        const lines = this.commitHeader(c);
        const parentTree = repo.treeOf(c.parents[0] ?? null);
        const thisTree = repo.treeOf(c.hash);
        for (const { path } of repo.changedPaths(c)) {
          lines.push('', ...formatUnified(path, parentTree.get(path), thisTree.get(path)));
        }
        return done(lines);
      }

      case 'checkout': {
        if (rest.length === 0) throw new GitError('fatal: you must specify a branch or commit');
        if (rest[0] === '-b') {
          if (!rest[1]) throw new GitError('fatal: -b needs a branch name');
          return done(repo.switchCreate(rest[1]));
        }
        return done(repo.checkout(rest[0]));
      }

      case 'switch': {
        if (rest[0] === '-c' || rest[0] === '--create') {
          if (!rest[1]) throw new GitError('fatal: -c needs a branch name');
          return done(repo.switchCreate(rest[1]));
        }
        if (!rest[0]) throw new GitError('fatal: missing branch or commit argument');
        return done(repo.switchBranch(rest[0]));
      }

      case 'restore': {
        const staged = rest.includes('--staged');
        const paths = rest.filter((a) => !a.startsWith('-'));
        repo.restore(paths, staged);
        return done([]);
      }

      case 'branch': {
        if (rest.length === 0) {
          return done(repo.branchList().map((b) => `${b.current ? '* ' : '  '}${b.name}`));
        }
        if (rest[0] === '-d' || rest[0] === '-D') {
          if (!rest[1]) throw new GitError('fatal: branch name required');
          return done(repo.deleteBranch(rest[1], rest[0] === '-D'));
        }
        repo.createBranch(rest[0]);
        return done([]);
      }

      case 'merge': {
        if (rest[0] === '--abort') return done(repo.mergeAbort());
        const noFF = rest.includes('--no-ff');
        const name = rest.find((a) => !a.startsWith('-'));
        if (!name) throw new GitError('fatal: no branch specified to merge');
        return done(repo.merge(name, { noFF }));
      }

      case 'config': {
        if (rest.length >= 2) {
          repo.config.set(rest[0], rest.slice(1).join(' '));
          return done([]);
        }
        if (rest.length === 1) {
          const v = repo.config.get(rest[0]);
          return done(v !== undefined ? [v] : []);
        }
        return done([...repo.config.entries()].map(([k, v]) => `${k}=${v}`));
      }

      case 'rm': {
        const path = rest.find((a) => !a.startsWith('-'));
        if (!path) throw new GitError('fatal: no path specified');
        if (!repo.index.has(path)) {
          throw new GitError(`fatal: pathspec '${path}' did not match any files`);
        }
        repo.index.delete(path);
        repo.deleteFile(path);
        return done([`rm '${path}'`]);
      }

      case 'mv': {
        const [from, to] = rest.filter((a) => !a.startsWith('-'));
        if (!from || !to) throw new GitError('fatal: git mv needs a source and destination');
        const content = repo.readFile(from);
        if (content === undefined || !repo.index.has(from)) {
          throw new GitError(`fatal: not under version control, source=${from}`);
        }
        repo.index.delete(from);
        repo.deleteFile(from);
        repo.writeFile(to, content);
        repo.index.set(to, content);
        return done([]);
      }

      case 'push':
      case 'pull':
      case 'fetch':
      case 'clone':
      case 'remote':
        throw new GitError(
          `fatal: the Guild Ledger is unreachable from Init Village`,
          'Remotes are taught in Act 3 — Guild City of Remotia. One region at a time, Keeper!'
        );

      case 'rebase':
      case 'cherry-pick':
      case 'reflog':
      case 'reset':
      case 'bisect':
      case 'stash':
      case 'tag':
      case 'blame':
      case 'revert':
        throw new GitError(
          `fatal: '${sub}' is a Keeper art you haven't learned yet`,
          `\`git ${sub}\` unlocks in a later Act. The Chronicle reveals its secrets in order.`
        );

      default:
        throw new GitError(
          `git: '${sub}' is not a git command. See 'help'.`,
          'Check the spelling — or `help` lists every art this terminal knows.'
        );
    }
  }

  // ------------------------------------------------------------- formatters

  private helpText(): string[] {
    return [
      'Commit Quest terminal — real Git syntax works here.',
      '',
      'Git commands available in this region (Act 1–2 subset):',
      ...Object.entries(COMMAND_DESCRIPTIONS).map(
        ([c, d]) => `  git ${c.padEnd(9)} ${d}`
      ),
      '',
      'Shell commands: ls, cat <file>, pwd, echo, clear, help',
      'Tip: press ~ to open/close this terminal. Tab autocompletes (except in Speedrun lane).',
    ];
  }

  private formatStatus(s: StatusReport): string[] {
    const lines: string[] = [];
    if (s.detachedAt) lines.push(`HEAD detached at ${shortHash(s.detachedAt)}`);
    else lines.push(`On branch ${s.branch}`);
    if (s.noCommitsYet) lines.push('', 'No commits yet');

    if (s.merging) {
      lines.push('', 'You have unmerged paths.', '  (fix conflicts and run "git commit")', '  (use "git merge --abort" to abort the merge)');
    }
    if (s.staged.length > 0) {
      lines.push('', 'Changes to be committed:', '  (use "git restore --staged <file>..." to unstage)');
      for (const f of s.staged) lines.push(`\t${f.kind}:   ${f.path}`);
    }
    if (s.unmerged.length > 0) {
      lines.push('', 'Unmerged paths:', '  (use "git add <file>..." to mark resolution)');
      for (const p of s.unmerged) lines.push(`\tboth modified:   ${p}`);
    }
    if (s.unstaged.length > 0) {
      lines.push('', 'Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)');
      for (const f of s.unstaged) lines.push(`\t${f.kind}:   ${f.path}`);
    }
    if (s.untracked.length > 0) {
      lines.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)');
      for (const p of s.untracked) lines.push(`\t${p}`);
    }
    if (s.staged.length === 0 && s.unstaged.length === 0 && s.untracked.length === 0 && s.unmerged.length === 0) {
      lines.push('', s.noCommitsYet ? 'nothing to commit (create/copy files and use "git add" to track)' : 'nothing to commit, working tree clean');
    }
    return lines;
  }

  private commitHeader(c: Commit): string[] {
    const refsHere = [...this.repo.refs.entries()]
      .filter(([, h]) => h === c.hash)
      .map(([name]) => name);
    const headHash = this.repo.headCommitHash();
    const decorations: string[] = [];
    if (headHash === c.hash) {
      decorations.push(this.repo.isDetached() ? 'HEAD' : `HEAD -> ${this.repo.currentBranch()}`);
    }
    decorations.push(...refsHere.filter((r) => r !== this.repo.currentBranch() || this.repo.isDetached()));
    const deco = decorations.length ? ` (${decorations.join(', ')})` : '';
    return [
      `commit ${c.hash}${deco}`,
      ...(c.parents.length > 1 ? [`Merge: ${c.parents.map(shortHash).join(' ')}`] : []),
      `Author: ${c.author} <keeper@reposia>`,
      `Date:   Chronicle tick ${String(c.tick).padStart(4, '0')}`,
      '',
      ...c.message.split('\n').map((l) => `    ${l}`),
    ];
  }

  private formatLog(flags: string[]): string[] {
    const repo = this.repo;
    const commits = repo.logCommits();
    if (commits.length === 0) {
      throw new GitError(
        `fatal: your current branch '${repo.currentBranch() ?? 'HEAD'}' does not have any commits yet`,
        'The Chronicle is blank — make your first commit and history will begin.'
      );
    }
    const oneline = flags.includes('--oneline');
    const graph = flags.includes('--graph');
    const patch = flags.includes('-p') || flags.includes('--patch');

    const decorate = (c: Commit): string => {
      const names: string[] = [];
      const headHash = repo.headCommitHash();
      if (headHash === c.hash) names.push(repo.isDetached() ? 'HEAD' : `HEAD -> ${repo.currentBranch()}`);
      for (const [name, h] of repo.refs) {
        if (h === c.hash && name !== repo.currentBranch()) names.push(name);
        else if (h === c.hash && repo.isDetached()) names.push(name);
      }
      return names.length ? ` (${[...new Set(names)].join(', ')})` : '';
    };

    if (oneline || graph) {
      // simple lane-tracking graph renderer
      const lines: string[] = [];
      let lanes: (string | null)[] = [];
      for (const c of commits) {
        let col = lanes.indexOf(c.hash);
        if (col === -1) {
          col = lanes.indexOf(null);
          if (col === -1) { col = lanes.length; lanes.push(c.hash); }
          else lanes[col] = c.hash;
        }
        const marks = lanes.map((h, i) => (i === col ? '*' : h ? '|' : ' ')).join(' ');
        const label = `${shortHash(c.hash)}${decorate(c)} ${c.message.split('\n')[0]}`;
        lines.push(graph ? `${marks} ${label}` : label);

        // advance lanes
        const [p0, p1] = c.parents;
        lanes[col] = p0 ?? null;
        if (p1) {
          const existing = lanes.indexOf(p1);
          if (existing === -1) {
            const free = lanes.indexOf(null, col + 1);
            if (free === -1) lanes.push(p1);
            else lanes[free] = p1;
            if (graph) {
              // draw the fork row under a merge commit, e.g. "|\"
              lines.push(lanes.map((h, i) => (i === col ? '|' : h ? '\\' : ' ')).join(' ').trimEnd());
            }
          }
        }
        // collapse duplicate lanes (merge points)
        for (let i = 0; i < lanes.length; i++) {
          for (let j = i + 1; j < lanes.length; j++) {
            if (lanes[i] && lanes[i] === lanes[j]) lanes[j] = null;
          }
        }
        while (lanes.length && lanes[lanes.length - 1] === null) lanes.pop();
      }
      return lines;
    }

    const out: string[] = [];
    for (const c of commits) {
      out.push(...this.commitHeader(c));
      if (patch) {
        const parentTree = repo.treeOf(c.parents[0] ?? null);
        const thisTree = repo.treeOf(c.hash);
        for (const { path } of repo.changedPaths(c)) {
          out.push('', ...formatUnified(path, parentTree.get(path), thisTree.get(path)));
        }
      }
      out.push('');
    }
    if (out[out.length - 1] === '') out.pop();
    return out;
  }

  private formatDiff(flags: string[]): string[] {
    const repo = this.repo;
    repo.status(); // throws if uninitialized
    const staged = flags.includes('--staged') || flags.includes('--cached');
    const out: string[] = [];
    if (staged) {
      const headTree = repo.headTree();
      const paths = new Set([...repo.index.keys(), ...headTree.keys()]);
      for (const path of [...paths].sort()) {
        const a = headTree.get(path);
        const b = repo.index.get(path);
        if (a !== b) out.push(...formatUnified(path, a, b));
      }
    } else {
      for (const path of [...repo.index.keys()].sort()) {
        const a = repo.index.get(path);
        const b = repo.workdir.get(path);
        if (a !== b) out.push(...formatUnified(path, a, b));
      }
    }
    return out;
  }
}
