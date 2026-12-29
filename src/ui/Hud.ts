/**
 * HUD: quest objectives, dialogue (with quizzes), story-mode action
 * buttons, the command journal, lane selection, toasts. All DOM,
 * all event-driven.
 */
import { EventBus } from '../core/EventBus';
import { GitCLI } from '../git/GitCLI';
import { QuestEngine } from '../quests/QuestEngine';
import { DialogueLine, DialogueChoice } from '../quests/types';
import { TerminalUI } from './TerminalUI';

type QueueItem =
  | { kind: 'line'; line: DialogueLine }
  | { kind: 'quiz'; stepId: string; question: string; choices: DialogueChoice[] };

export class Hud {
  lane: 'story' | 'adventurer' | 'speedrun' = 'story';

  private bus: EventBus;
  private quests: QuestEngine;
  private cli: GitCLI;
  private terminal: TerminalUI;

  private queue: QueueItem[] = [];
  private showing = false;
  private hintTimer: number | null = null;

  constructor(bus: EventBus, quests: QuestEngine, cli: GitCLI, terminal: TerminalUI) {
    this.bus = bus;
    this.quests = quests;
    this.cli = cli;
    this.terminal = terminal;

    bus.on('quest:updated', () => this.renderQuests());
    bus.on('level:started', () => this.renderQuests());
    bus.on('quest:stepCompleted', (p) => this.toast(`✔ ${p.step.objective}`));
    bus.on('quest:levelCompleted', (p) => this.toast(`🏅 ${p.level.title} complete!`));
    bus.on('dialogue:queue', (p: { lines: DialogueLine[] }) => {
      for (const line of p.lines) this.queue.push({ kind: 'line', line });
      this.pump();
    });
    bus.on('quiz:show', (p) => {
      this.queue.push({ kind: 'quiz', stepId: p.stepId, question: p.quiz.question, choices: p.quiz.choices });
      this.pump();
    });

    // lane selection
    const laneSelect = document.getElementById('lane-select') as HTMLSelectElement;
    laneSelect.addEventListener('change', () => {
      this.lane = laneSelect.value as Hud['lane'];
      this.bus.emit('lane:changed', { lane: this.lane });
      this.renderQuests();
    });

    // dialogue advance
    const dialogueEl = document.getElementById('dialogue')!;
    dialogueEl.addEventListener('click', () => this.advance());
    window.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && this.showing && !this.currentIsQuiz() && !this.terminal.isOpen()) {
        e.preventDefault();
        this.advance();
      }
    });

    // journal
    document.getElementById('journal-btn')!.addEventListener('click', () => this.openJournal());
    document.getElementById('journal-close')!.addEventListener('click', () =>
      document.getElementById('journal-modal')!.classList.add('hidden')
    );
    document.getElementById('journal-export')!.addEventListener('click', () => this.exportJournal());

    this.renderQuests();
  }

  // ------------------------------------------------------------- quests

  private renderQuests(): void {
    const titleEl = document.getElementById('quest-title')!;
    const listEl = document.getElementById('quest-steps')!;
    const hintEl = document.getElementById('quest-hint')!;

    const level = this.quests.currentLevel();
    if (!level) {
      document.getElementById('action-buttons')!.innerHTML = '';
      titleEl.textContent = '🏆 Act 1 (P0 slice) complete — Sandbox unlocked';
      listEl.innerHTML = '';
      const li = document.createElement('li');
      li.className = 'current';
      li.textContent = 'Experiment freely: branch, merge, time-walk. The Chronicle is yours.';
      listEl.appendChild(li);
      hintEl.classList.add('hidden');
      return;
    }

    titleEl.textContent = level.title;
    listEl.innerHTML = '';
    for (const { step, state } of this.quests.stepsWithState()) {
      const li = document.createElement('li');
      li.className = state === 'done' ? 'done' : state === 'current' ? 'current' : '';
      li.textContent = step.objective;
      if (state === 'current') {
        li.title = 'Click for a hint';
        li.style.cursor = 'pointer';
        li.addEventListener('click', () => this.showHint());
      }
      listEl.appendChild(li);
    }

    hintEl.classList.add('hidden');
    this.armAutoHint();
    this.renderActionButtons();
  }

  private showHint(): void {
    const step = this.quests.currentStep();
    if (!step) return;
    const hintEl = document.getElementById('quest-hint')!;
    hintEl.textContent = `💡 ${step.hint}`;
    hintEl.classList.remove('hidden');
  }

  /** Story Mode: auto-hint after 60s stuck on a step (blueprint §2). */
  private armAutoHint(): void {
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => {
      if (this.lane === 'story') this.showHint();
    }, 60_000);
  }

  // ------------------------------------------------------------- action buttons

  private renderActionButtons(): void {
    const host = document.getElementById('action-buttons')!;
    host.innerHTML = '';
    if (this.lane !== 'story') return; // buttons fade out as the player levels up
    const step = this.quests.currentStep();
    if (!step?.buttons) return;
    for (const b of step.buttons) {
      const btn = document.createElement('button');
      btn.innerHTML = `${b.label}<code>${b.command}</code>`;
      btn.addEventListener('click', () => this.terminal.typeAndRun(b.command));
      host.appendChild(btn);
    }
  }

  // ------------------------------------------------------------- dialogue

  private currentIsQuiz(): boolean {
    return this.showing && this.queue[0]?.kind === 'quiz';
  }

  private pump(): void {
    if (this.showing || this.queue.length === 0) return;
    this.showing = true;
    this.renderCurrent();
  }

  private renderCurrent(): void {
    const item = this.queue[0];
    const box = document.getElementById('dialogue')!;
    const speakerEl = document.getElementById('dialogue-speaker')!;
    const textEl = document.getElementById('dialogue-text')!;
    const choicesEl = document.getElementById('dialogue-choices')!;
    const nextEl = document.getElementById('dialogue-next')!;

    if (!item) {
      box.classList.add('hidden');
      this.showing = false;
      this.bus.emit('dialogue:ended');
      return;
    }
    box.classList.remove('hidden');
    choicesEl.innerHTML = '';

    if (item.kind === 'line') {
      speakerEl.textContent = item.line.speaker === 'HEAD' ? '🏮 HEAD' : item.line.speaker === 'Octavia' ? '🐙 Guildmaster Octavia' : '✦';
      speakerEl.className = item.line.speaker.toLowerCase();
      textEl.innerHTML = escapeAndMark(item.line.text);
      nextEl.classList.remove('hidden');
    } else {
      speakerEl.textContent = '🐙 Guildmaster Octavia';
      speakerEl.className = 'octavia';
      textEl.innerHTML = escapeAndMark(item.question);
      nextEl.classList.add('hidden');
      for (const choice of item.choices) {
        const btn = document.createElement('button');
        btn.textContent = choice.text;
        btn.addEventListener('click', () => {
          this.queue.shift();
          this.queue.unshift({ kind: 'line', line: { speaker: 'Octavia', text: choice.response } });
          this.bus.emit('flag:set', { flag: `${item.stepId}-answered` });
          if (choice.correct) {
            this.bus.emit('flag:set', { flag: `${item.stepId}-correct` });
          } else {
            // re-ask after the explanation
            this.queue.splice(1, 0, item);
          }
          this.renderCurrent();
        });
        choicesEl.appendChild(btn);
      }
    }
  }

  private advance(): void {
    if (!this.showing || this.currentIsQuiz()) return;
    this.queue.shift();
    this.renderCurrent();
  }

  // ------------------------------------------------------------- journal

  private openJournal(): void {
    const listEl = document.getElementById('journal-list')!;
    listEl.innerHTML = '';
    if (this.cli.journal.size === 0) {
      listEl.innerHTML = '<p class="muted">Empty so far — every git command you use is recorded here with your own examples.</p>';
    }
    for (const entry of this.cli.journal.values()) {
      const div = document.createElement('div');
      div.className = 'journal-entry';
      div.innerHTML = `<code>${entry.command}</code> — ${entry.description}<div class="uses">${entry.examples
        .map((e) => `$ ${escapeHtml(e)}`)
        .join('<br>')}</div>`;
      listEl.appendChild(div);
    }
    document.getElementById('journal-modal')!.classList.remove('hidden');
  }

  private exportJournal(): void {
    const md = this.cli.exportJournalMarkdown();
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'keeper-command-journal.md';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ------------------------------------------------------------- toast

  toast(text: string): void {
    document.getElementById('toast')?.remove();
    const el = document.createElement('div');
    el.id = 'toast';
    el.textContent = text;
    document.getElementById('main-area')!.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 450);
    }, 2600);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** escape, then render `code spans` */
function escapeAndMark(s: string): string {
  return escapeHtml(s).replace(/`([^`]+)`/g, '<code>$1</code>');
}
