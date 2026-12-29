/**
 * The Keeper's Terminal (blueprint §6) — xterm.js + a small line editor.
 * Accepts real Git syntax; errors come with HEAD's plain-language hints.
 * Story-mode buttons *type into this terminal visibly* so button users
 * still see real syntax.
 */
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { EventBus } from '../core/EventBus';
import { GitCLI } from '../git/GitCLI';
import { Repository } from '../git/Repository';
import { shortHash } from '../git/hash';

const GIT_SUBCOMMANDS = [
  'init', 'status', 'add', 'commit', 'log', 'diff', 'show', 'checkout',
  'switch', 'restore', 'branch', 'merge', 'config', 'rm', 'mv',
];

export class TerminalUI {
  private term: Terminal;
  private fit: FitAddon;
  private panel: HTMLElement;
  private cli: GitCLI;
  private repo: Repository;
  private bus: EventBus;

  private buffer = '';
  private cursor = 0;
  private history: string[] = [];
  private historyIndex = -1;
  private typing = false; // true while a story button is "typing" for the player
  private getLane: () => string;

  constructor(cli: GitCLI, repo: Repository, bus: EventBus, getLane: () => string) {
    this.cli = cli;
    this.repo = repo;
    this.bus = bus;
    this.getLane = getLane;
    this.panel = document.getElementById('terminal-panel')!;

    this.term = new Terminal({
      fontFamily: 'Consolas, "Cascadia Mono", monospace',
      fontSize: 14,
      cursorBlink: true,
      theme: {
        background: '#0a0d14',
        foreground: '#d8e0f0',
        cursor: '#58d5a2',
        selectionBackground: '#2c3550',
      },
      convertEol: true,
    });
    this.fit = new FitAddon();
    this.term.loadAddon(this.fit);
    this.term.open(document.getElementById('terminal-mount')!);

    this.term.onData((data) => this.onData(data));
    window.addEventListener('resize', () => this.isOpen() && this.fit.fit());

    document.getElementById('terminal-close')!.addEventListener('click', () => this.close());
    document.getElementById('terminal-btn')!.addEventListener('click', () => this.toggle());
    window.addEventListener('keydown', (e) => {
      if (e.key === '`' || e.key === '~') {
        // toggle from the game; inside xterm the onData handler catches it
        if (!this.isOpen()) {
          e.preventDefault();
          this.open();
        }
      }
    });

    this.term.writeln('\x1b[33mWelcome, Keeper. This terminal speaks real Git.\x1b[0m');
    this.term.writeln('\x1b[90mType `help` to see every command this region understands.\x1b[0m');
    this.prompt();
  }

  isOpen(): boolean {
    return this.panel.classList.contains('open');
  }

  open(): void {
    this.panel.classList.add('open');
    setTimeout(() => {
      this.fit.fit();
      this.term.focus();
    }, 260);
    this.bus.emit('terminal:opened');
  }

  close(): void {
    this.panel.classList.remove('open');
    this.term.blur();
    this.bus.emit('terminal:closed');
  }

  toggle(): void {
    this.isOpen() ? this.close() : this.open();
  }

  // ------------------------------------------------------------- prompt

  private promptText(): string {
    let loc = '';
    if (this.repo.initialized) {
      const branch = this.repo.currentBranch();
      loc = branch
        ? ` \x1b[35m(${branch}${this.repo.mergeState ? '|MERGING' : ''})\x1b[0m`
        : ` \x1b[31m(HEAD detached at ${shortHash(this.repo.headCommitHash() ?? '')})\x1b[0m`;
    }
    return `\x1b[32mkeeper@reposia\x1b[0m:\x1b[34m~/village\x1b[0m${loc}$ `;
  }

  private prompt(): void {
    this.term.write(this.promptText());
  }

  private redrawLine(): void {
    this.term.write('\r\x1b[K' + this.promptText() + this.buffer);
    const back = this.buffer.length - this.cursor;
    if (back > 0) this.term.write(`\x1b[${back}D`);
  }

  // ------------------------------------------------------------- input

  private onData(data: string): void {
    if (this.typing) return; // ignore player input while a button types

    switch (data) {
      case '\r':
        this.execute();
        return;
      case '\x7f': // backspace
        if (this.cursor > 0) {
          this.buffer = this.buffer.slice(0, this.cursor - 1) + this.buffer.slice(this.cursor);
          this.cursor--;
          this.redrawLine();
        }
        return;
      case '\x03': // ctrl+c
        this.term.write('^C\r\n');
        this.buffer = '';
        this.cursor = 0;
        this.prompt();
        return;
      case '\x0c': // ctrl+l
        this.term.clear();
        this.redrawLine();
        return;
      case '\t':
        this.autocomplete();
        return;
      case '`':
      case '~':
        this.close();
        return;
      case '\x1b[A': { // up
        if (this.history.length === 0) return;
        if (this.historyIndex === -1) this.historyIndex = this.history.length;
        this.historyIndex = Math.max(0, this.historyIndex - 1);
        this.buffer = this.history[this.historyIndex] ?? '';
        this.cursor = this.buffer.length;
        this.redrawLine();
        return;
      }
      case '\x1b[B': { // down
        if (this.historyIndex === -1) return;
        this.historyIndex++;
        this.buffer = this.historyIndex >= this.history.length ? '' : this.history[this.historyIndex];
        if (this.historyIndex >= this.history.length) this.historyIndex = -1;
        this.cursor = this.buffer.length;
        this.redrawLine();
        return;
      }
      case '\x1b[C': // right
        if (this.cursor < this.buffer.length) {
          this.cursor++;
          this.term.write('\x1b[C');
        }
        return;
      case '\x1b[D': // left
        if (this.cursor > 0) {
          this.cursor--;
          this.term.write('\x1b[D');
        }
        return;
      case '\x1b[3~': // delete
        if (this.cursor < this.buffer.length) {
          this.buffer = this.buffer.slice(0, this.cursor) + this.buffer.slice(this.cursor + 1);
          this.redrawLine();
        }
        return;
    }

    // printable text (also handles paste)
    const printable = data.split('').filter((ch) => ch >= ' ' && ch !== '\x7f').join('');
    if (printable) {
      this.buffer = this.buffer.slice(0, this.cursor) + printable + this.buffer.slice(this.cursor);
      this.cursor += printable.length;
      this.redrawLine();
    }
  }

  private autocomplete(): void {
    if (this.getLane() === 'speedrun') return; // no training wheels in Speedrun
    const upToCursor = this.buffer.slice(0, this.cursor);
    const tokens = upToCursor.split(/\s+/);
    const last = tokens[tokens.length - 1] ?? '';
    if (last === '') return;

    let candidates: string[] = [];
    if (tokens.length === 1) {
      candidates = ['git', 'ls', 'cat', 'help', 'clear'];
    } else if (tokens[0] === 'git' && tokens.length === 2) {
      candidates = GIT_SUBCOMMANDS;
    } else {
      candidates = [
        ...this.repo.listFiles(),
        ...(this.repo.initialized ? this.repo.branchList().map((b) => b.name) : []),
      ];
    }
    const matches = candidates.filter((c) => c.startsWith(last));
    if (matches.length === 1) {
      const completion = matches[0].slice(last.length);
      this.buffer = this.buffer.slice(0, this.cursor) + completion + this.buffer.slice(this.cursor);
      this.cursor += completion.length;
      this.redrawLine();
    } else if (matches.length > 1) {
      this.term.write('\r\n' + matches.join('   ') + '\r\n');
      this.redrawLine();
    }
  }

  // ------------------------------------------------------------- execute

  private execute(): void {
    const input = this.buffer;
    this.term.write('\r\n');
    this.buffer = '';
    this.cursor = 0;
    if (input.trim() !== '') {
      this.history.push(input);
    }
    this.historyIndex = -1;

    const result = this.cli.run(input);
    if (result.clear) {
      this.term.clear();
    } else {
      for (const line of result.lines) {
        this.term.writeln(result.ok ? line : `\x1b[31m${line}\x1b[0m`);
      }
      if (result.hint) {
        this.term.writeln(`\x1b[36m🏮 HEAD: ${result.hint}\x1b[0m`);
      }
    }
    this.prompt();
  }

  /**
   * Story-mode buttons call this: the command is typed character by
   * character *visibly*, so the player always sees real syntax.
   */
  async typeAndRun(command: string): Promise<void> {
    if (this.typing) return;
    this.open();
    await new Promise((r) => setTimeout(r, 300));
    this.typing = true;
    // clear anything half-typed
    this.buffer = '';
    this.cursor = 0;
    this.redrawLine();
    for (const ch of command) {
      this.buffer += ch;
      this.cursor++;
      this.redrawLine();
      await new Promise((r) => setTimeout(r, 26));
    }
    await new Promise((r) => setTimeout(r, 220));
    this.typing = false;
    this.execute();
  }
}
