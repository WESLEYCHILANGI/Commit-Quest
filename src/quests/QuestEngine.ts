/**
 * Assessment engine (blueprint §10): goal checking is assertions on repo
 * state — "a commit touching only well/roof.txt with a good message exists" —
 * never on which buttons were pressed. Any valid Git solution passes,
 * just like real life.
 */
import { EventBus } from '../core/EventBus';
import { Repository, Commit } from '../git/Repository';
import { scoreMessage } from './messageQuality';
import { Check, LevelDef, QuestStep } from './types';

export class QuestEngine {
  private repo: Repository;
  private bus: EventBus;
  private levels: LevelDef[];

  levelIndex = 0;
  stepIndex = 0;
  finished = false;

  readonly flags = new Set<string>();
  private commandsRun = new Set<string>();
  /** step ids whose intro dialogue has been played */
  private introduced = new Set<string>();

  constructor(repo: Repository, bus: EventBus, levels: LevelDef[]) {
    this.repo = repo;
    this.bus = bus;
    this.levels = levels;

    bus.on('repo:changed', () => this.evaluate());
    bus.on('command:run', (p: { command: string; ok: boolean }) => {
      if (p.ok) this.commandsRun.add(p.command);
      this.evaluate();
    });
    bus.on('flag:set', (p: { flag: string }) => {
      this.flags.add(p.flag);
      this.evaluate();
    });
    bus.on('dialogue:ended', () => this.evaluate());
  }

  start(): void {
    const level = this.currentLevel();
    if (level) {
      this.bus.emit('level:started', { level });
      this.bus.emit('dialogue:queue', { lines: level.intro });
      this.activateStep();
    }
  }

  currentLevel(): LevelDef | null {
    return this.levels[this.levelIndex] ?? null;
  }

  currentStep(): QuestStep | null {
    return this.currentLevel()?.steps[this.stepIndex] ?? null;
  }

  stepsWithState(): { step: QuestStep; state: 'done' | 'current' | 'locked' }[] {
    const level = this.currentLevel();
    if (!level) return [];
    return level.steps.map((step, i) => ({
      step,
      state: i < this.stepIndex ? 'done' : i === this.stepIndex ? 'current' : 'locked',
    }));
  }

  private activateStep(): void {
    const step = this.currentStep();
    if (!step || this.introduced.has(step.id)) {
      this.bus.emit('quest:updated');
      return;
    }
    this.introduced.add(step.id);
    if (step.intro) this.bus.emit('dialogue:queue', { lines: step.intro });
    if (step.quiz) this.bus.emit('quiz:show', { stepId: step.id, quiz: step.quiz });
    this.bus.emit('quest:updated');
  }

  /** Re-check the current step's assertion; advance on success. */
  evaluate(): void {
    if (this.finished) return;
    const step = this.currentStep();
    if (!step) return;
    if (!this.checkPasses(step.check)) {
      this.bus.emit('quest:updated');
      return;
    }

    // step complete
    this.stepIndex++;
    this.bus.emit('quest:stepCompleted', { step });
    if (step.outro) this.bus.emit('dialogue:queue', { lines: step.outro });

    const level = this.currentLevel()!;
    if (this.stepIndex >= level.steps.length) {
      this.bus.emit('quest:levelCompleted', { level });
      this.bus.emit('dialogue:queue', { lines: level.outro });
      this.levelIndex++;
      this.stepIndex = 0;
      const next = this.currentLevel();
      if (next) {
        this.bus.emit('level:started', { level: next });
        this.bus.emit('dialogue:queue', { lines: next.intro });
      } else {
        this.finished = true;
        this.bus.emit('quest:campaignCompleted');
      }
    }
    this.activateStep();
    // a completing step may immediately satisfy the next one
    this.evaluate();
  }

  // ------------------------------------------------------------- assertions

  checkPasses(check: Check): boolean {
    const repo = this.repo;
    switch (check.type) {
      case 'flag':
        return this.flags.has(check.flag);
      case 'repoInitialized':
        return repo.initialized;
      case 'commandRun':
        return this.commandsRun.has(check.command);
      case 'fileUntracked': {
        if (!repo.initialized) return false;
        const s = repo.status();
        return s.untracked.includes(check.path);
      }
      case 'fileStaged': {
        if (!repo.initialized) return false;
        const inIndex = repo.index.get(check.path);
        return inIndex !== undefined && inIndex !== repo.headTree().get(check.path);
      }
      case 'commitCount':
        return repo.allCommits().length >= check.atLeast;
      case 'commitTouching':
        return repo.allCommits().some((c) => this.commitMatches(c, check));
      case 'all':
        return check.of.every((c) => this.checkPasses(c));
    }
  }

  private commitMatches(
    c: Commit,
    check: Extract<Check, { type: 'commitTouching' }>
  ): boolean {
    const changed = this.repo.changedPaths(c).map((p) => p.path);
    if (!check.paths.some((p) => changed.includes(p))) return false;
    if (check.only && changed.some((p) => !check.paths.includes(p))) return false;
    if (check.minMessageScore !== undefined && scoreMessage(c.message).score < check.minMessageScore) {
      return false;
    }
    return true;
  }
}
