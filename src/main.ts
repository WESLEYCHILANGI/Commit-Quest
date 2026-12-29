/**
 * Composition root. One EventBus, one Repository (ts-git-sim), and every
 * subsystem — terminal, Chronicle Map, HUD, quest engine, Phaser world —
 * subscribes to it (blueprint §10 architecture).
 */
import Phaser from 'phaser';
import { EventBus } from './core/EventBus';
import { Repository } from './git/Repository';
import { GitCLI } from './git/GitCLI';
import { QuestEngine } from './quests/QuestEngine';
import { ACT1_LEVELS } from './quests/levels/act1';
import { scoreMessage } from './quests/messageQuality';
import { TerminalUI } from './ui/TerminalUI';
import { ChronicleMap } from './ui/ChronicleMap';
import { Hud } from './ui/Hud';
import { VillageScene } from './game/VillageScene';

const bus = new EventBus();
const repo = new Repository(bus);
const cli = new GitCLI(repo, bus);
const quests = new QuestEngine(repo, bus, ACT1_LEVELS);

const terminal: TerminalUI = new TerminalUI(cli, repo, bus, () => hud.lane);
const hud: Hud = new Hud(bus, quests, cli, terminal);
new ChronicleMap(repo, bus);

// Octavia grades the level 1.2 inscriptions (message-quality trend, blueprint §8)
bus.on('quest:levelCompleted', (p: { level: { id: string } }) => {
  if (p.level.id !== '1.2') return;
  const commits = repo.allCommits();
  if (commits.length === 0) return;
  const scores = commits.map((c) => ({ msg: c.message.split('\n')[0], ...scoreMessage(c.message) }));
  const avg = Math.round(scores.reduce((a, s) => a + s.score, 0) / scores.length);
  const worst = scores.reduce((a, s) => (s.score < a.score ? s : a));
  const verdict =
    avg >= 75
      ? `Average inscription quality: ${avg}/100. Gold-standard chronicling — future Keepers will thank you.`
      : avg >= 50
        ? `Average inscription quality: ${avg}/100. Solid. Your weakest was "${worst.msg}" — ${worst.notes[0] ?? 'be more specific.'}`
        : `Average inscription quality: ${avg}/100. We must talk about "${worst.msg}"… ${worst.notes[0] ?? ''} The Chronicle remembers *forever*, Keeper.`;
  bus.emit('dialogue:queue', { lines: [{ speaker: 'Octavia', text: verdict }] });
});

bus.on('quest:campaignCompleted', () => {
  hud.toast('🎉 P0 slice complete — Sandbox Isle unlocked (this village, free play)');
});

// --- Phaser boot
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 960,
  height: 540,
  backgroundColor: '#0e1116',
  physics: { default: 'arcade' },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [new VillageScene(repo, bus)],
});

// kick off the campaign once the world exists
bus.on('scene:ready', () => quests.start());

// expose for playtesting / debugging in the console
(window as any).cq = { bus, repo, cli, quests, terminal, hud };
