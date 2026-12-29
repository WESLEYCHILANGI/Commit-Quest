import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/EventBus';
import { Repository } from '../../git/Repository';
import { GitCLI } from '../../git/GitCLI';
import { QuestEngine } from '../QuestEngine';
import { ACT1_LEVELS } from '../levels/act1';
import { scoreMessage } from '../messageQuality';

describe('message quality heuristic', () => {
  it('punishes filler and rewards specific imperative messages', () => {
    expect(scoreMessage('stuff').score).toBeLessThan(30);
    expect(scoreMessage('fix').score).toBeLessThan(30);
    expect(scoreMessage('Repaired the well roof').score).toBeLessThan(
      scoreMessage('Repair the well roof with cedar shingles').score
    );
    expect(scoreMessage('Repair the well roof with cedar shingles').score).toBeGreaterThanOrEqual(75);
  });
});

describe('quest engine — Act 1 playthrough via real commands', () => {
  let bus: EventBus;
  let repo: Repository;
  let cli: GitCLI;
  let quests: QuestEngine;

  beforeEach(() => {
    bus = new EventBus();
    repo = new Repository(bus);
    cli = new GitCLI(repo, bus);
    quests = new QuestEngine(repo, bus, ACT1_LEVELS);
    quests.start();
  });

  it('completes level 1.1 and 1.2 with any valid git solution', () => {
    // 1.1: meet Octavia
    bus.emit('flag:set', { flag: 'met-octavia' });
    expect(quests.currentStep()!.id).toBe('git-init');

    cli.run('git init');
    expect(quests.currentStep()!.id).toBe('place-deed');

    // world places the deed
    repo.writeFile('plot-deed.txt', 'Land deed: the plot is claimed.');
    expect(quests.currentStep()!.id).toBe('run-status');

    cli.run('git status');
    expect(quests.currentStep()!.id).toBe('q-dotgit');
    bus.emit('flag:set', { flag: 'q-dotgit-correct' });

    // now in level 1.2
    expect(quests.currentLevel()!.id).toBe('1.2');
    expect(quests.currentStep()!.id).toBe('commit-deed');

    cli.run('git add plot-deed.txt');
    cli.run('git commit -m "Claim the plot with a land deed"');
    expect(quests.currentStep()!.id).toBe('repair-roof');

    // world repairs roof
    repo.writeFile('well/roof.txt', 'roof repaired');
    bus.emit('flag:set', { flag: 'roof-repaired' });
    expect(quests.currentStep()!.id).toBe('commit-roof');

    // deliberately try a non-atomic commit: repair bucket too, add everything
    repo.writeFile('well/bucket.txt', 'bucket repaired');
    cli.run('git add .');
    cli.run('git commit -m "Repair the well roof and bucket"');
    // commit touches two files with only:true → step must NOT pass
    expect(quests.currentStep()!.id).toBe('commit-roof');

    // recover: amend-free path — make atomic commits for remaining parts
    // (roof+bucket already committed together; the check requires a roof-only commit)
    repo.writeFile('well/roof.txt', 'roof repaired v2 with cedar shingles');
    cli.run('git add well/roof.txt');
    cli.run('git commit -m "Repair the well roof with cedar shingles"');
    expect(quests.currentStep()!.id).toBe('commit-bucket');

    repo.writeFile('well/bucket.txt', 'bucket repaired v2');
    bus.emit('flag:set', { flag: 'bucket-repaired' });
    cli.run('git add well/bucket.txt');
    cli.run('git commit -m "Hang a new oak bucket on the well rope"');
    expect(quests.currentStep()!.id).toBe('commit-stones');

    repo.writeFile('well/stones.txt', 'stones repaired');
    bus.emit('flag:set', { flag: 'stones-repaired' });
    cli.run('git add well/stones.txt');
    cli.run('git commit -m "Rebuild the cracked well stonework"');
    expect(quests.currentStep()!.id).toBe('review-log');

    cli.run('git log');
    expect(quests.finished).toBe(true);
  });

  it('rejects low-quality commit messages for graded steps', () => {
    bus.emit('flag:set', { flag: 'met-octavia' });
    cli.run('git init');
    repo.writeFile('plot-deed.txt', 'deed');
    cli.run('git status');
    bus.emit('flag:set', { flag: 'q-dotgit-correct' });

    // "stuff" scores below the 25 threshold → step must not advance
    cli.run('git add plot-deed.txt');
    cli.run('git commit -m "stuff"');
    expect(quests.currentStep()!.id).toBe('commit-deed');
  });
});
