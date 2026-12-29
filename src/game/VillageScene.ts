/**
 * Init Village — greybox (P0). The plot is the working directory made
 * physical: objects you place/repair are files; their visual state always
 * mirrors real repo state (untracked = ghostly, staged = glowing,
 * committed = solid). HEAD is a floating lantern that visibly detaches
 * on `git checkout <sha>`.
 */
import Phaser from 'phaser';
import { EventBus } from '../core/EventBus';
import { Repository } from '../git/Repository';

const W = 960;
const H = 540;

interface Interactable {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  radius: number;
  onInteract: () => void;
  /** file path whose git state drives this object's look (optional) */
  path?: string;
}

const WELL_PARTS: { id: string; path: string; label: string; content: string; flag: string }[] = [
  { id: 'roof', path: 'well/roof.txt', label: 'roof', content: 'The well roof: repaired with fresh cedar shingles.', flag: 'roof-repaired' },
  { id: 'bucket', path: 'well/bucket.txt', label: 'bucket', content: 'The well bucket: a new oak bucket hangs on the rope.', flag: 'bucket-repaired' },
  { id: 'stones', path: 'well/stones.txt', label: 'stones', content: 'The well stonework: cracked stones replaced and mortared.', flag: 'stones-repaired' },
];

export class VillageScene extends Phaser.Scene {
  private repo!: Repository;
  private bus!: EventBus;

  private player!: Phaser.Physics.Arcade.Sprite;
  private lantern!: Phaser.GameObjects.Container;
  private lanternDetached = false;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private keyE!: Phaser.Input.Keyboard.Key;
  private interactables: Interactable[] = [];
  private promptText!: Phaser.GameObjects.Text;
  private greyOverlay!: Phaser.GameObjects.Rectangle;
  private crystal!: Phaser.GameObjects.Sprite;
  private deedSprite: Phaser.GameObjects.Sprite | null = null;
  private repaired = new Set<string>();

  constructor(repo: Repository, bus: EventBus) {
    super('village');
    this.repo = repo;
    this.bus = bus;
  }

  // ------------------------------------------------------------ textures

  private makeTextures(): void {
    const g = this.add.graphics();
    const tex = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
      g.clear();
      draw(g);
      g.generateTexture(key, w, h);
    };

    // player: little keeper in a teal cloak
    tex('player', 20, 26, (g) => {
      g.fillStyle(0x2b6d5c); g.fillRoundedRect(3, 8, 14, 16, 4); // cloak
      g.fillStyle(0xf0c8a0); g.fillCircle(10, 6, 5); // head
      g.fillStyle(0x1a4438); g.fillRect(5, 22, 4, 4); g.fillRect(11, 22, 4, 4); // feet
    });
    // Octavia: purple octopus-cat
    tex('octavia', 30, 30, (g) => {
      g.fillStyle(0x9b59d0); g.fillCircle(15, 12, 10); // head
      g.fillTriangle(6, 6, 10, 0, 12, 7); g.fillTriangle(24, 6, 20, 0, 18, 7); // ears
      for (let i = 0; i < 4; i++) { g.fillRect(4 + i * 6, 20, 4, 9); } // tentacles
      g.fillStyle(0xffffff); g.fillCircle(11, 11, 2); g.fillCircle(19, 11, 2);
    });
    tex('crate', 26, 22, (g) => {
      g.fillStyle(0x8a6134); g.fillRect(0, 0, 26, 22);
      g.lineStyle(2, 0x5e4020); g.strokeRect(1, 1, 24, 20); g.lineBetween(0, 11, 26, 11);
    });
    tex('sign', 24, 28, (g) => {
      g.fillStyle(0x6e5230); g.fillRect(10, 10, 4, 18);
      g.fillStyle(0xa07840); g.fillRoundedRect(0, 0, 24, 14, 3);
    });
    tex('crystal', 26, 34, (g) => {
      g.fillStyle(0x39d5ff, 0.95);
      g.fillTriangle(13, 0, 26, 17, 13, 34);
      g.fillTriangle(13, 0, 0, 17, 13, 34);
      g.fillStyle(0xbdf0ff, 0.9); g.fillTriangle(13, 4, 20, 17, 13, 30);
    });
    tex('lantern', 16, 18, (g) => {
      g.fillStyle(0x3a3f52); g.fillRect(6, 0, 4, 3);
      g.fillStyle(0xffd166); g.fillRoundedRect(2, 3, 12, 13, 4);
      g.fillStyle(0xfff3c4); g.fillCircle(8, 9, 3);
    });
    // well pieces — broken and repaired variants
    tex('stones-broken', 56, 30, (g) => {
      g.fillStyle(0x5a5a66); g.fillRoundedRect(0, 6, 56, 24, 6);
      g.fillStyle(0x2c2c33); g.fillTriangle(12, 6, 22, 6, 16, 22); g.fillRect(36, 12, 8, 14); // cracks/holes
    });
    tex('stones-fixed', 56, 30, (g) => {
      g.fillStyle(0x8f97a8); g.fillRoundedRect(0, 6, 56, 24, 6);
      g.lineStyle(2, 0x656d80);
      for (let i = 0; i < 4; i++) g.lineBetween(8 + i * 12, 8, 8 + i * 12, 28);
      g.lineBetween(0, 18, 56, 18);
    });
    tex('bucket-fixed', 18, 16, (g) => {
      g.fillStyle(0x9a6b2f); g.fillRect(2, 4, 14, 11);
      g.lineStyle(2, 0x6b4a20); g.strokeRect(2, 4, 14, 11); g.lineBetween(2, 4, 9, 0); g.lineBetween(16, 4, 9, 0);
    });
    tex('roof-broken', 70, 26, (g) => {
      g.fillStyle(0x74452a); g.fillTriangle(0, 26, 35, 0, 44, 26); // half-collapsed roof
      g.fillStyle(0x3c2415); g.fillTriangle(44, 26, 52, 14, 70, 26);
    });
    tex('roof-fixed', 70, 26, (g) => {
      g.fillStyle(0xb0662f); g.fillTriangle(0, 26, 35, 0, 70, 26);
      g.lineStyle(2, 0x7c451e); g.lineBetween(8, 22, 35, 3); g.lineBetween(62, 22, 35, 3);
    });
    g.destroy();
  }

  // ------------------------------------------------------------ create

  create(): void {
    this.makeTextures();
    this.drawGround();

    // plot "grey / unrecorded" overlay — lifts when the Chronicle is founded
    this.greyOverlay = this.add.rectangle(W / 2, H / 2, W, H, 0x555560, 0.42).setDepth(5);
    if (this.repo.initialized) this.greyOverlay.setAlpha(0);

    // --- static actors
    const octavia = this.add.sprite(300, 200, 'octavia').setScale(2).setDepth(10);
    const crate = this.add.sprite(660, 330, 'crate').setScale(2).setDepth(10);
    const sign = this.add.sprite(590, 320, 'sign').setScale(2).setDepth(10);
    this.crystal = this.add.sprite(220, 380, 'crystal').setScale(1.6).setDepth(10);
    this.tweens.add({ targets: this.crystal, y: 372, duration: 1400, yoyo: true, repeat: -1, ease: 'sine.inout' });

    // --- the well (three parts)
    const wellX = 470, wellY = 250;
    const stones = this.add.sprite(wellX, wellY + 18, 'stones-broken').setScale(2).setDepth(9);
    const bucket = this.add.sprite(wellX, wellY - 6, 'bucket-fixed').setScale(1.6).setDepth(10).setVisible(false);
    const bucketBroken = this.add.sprite(wellX + 26, wellY + 30, 'bucket-fixed').setScale(1.4).setDepth(10).setAngle(105).setTint(0x777777);
    const roof = this.add.sprite(wellX, wellY - 34, 'roof-broken').setScale(2).setDepth(11);
    const partSprites: Record<string, Phaser.GameObjects.Sprite> = { stones, bucket, roof };

    this.add.text(wellX, wellY + 52, 'the village well', { fontSize: '11px', color: '#9aa3ba' }).setOrigin(0.5).setDepth(9);
    this.add.text(300, 232, 'Octavia', { fontSize: '11px', color: '#d99bff' }).setOrigin(0.5).setDepth(9);
    this.add.text(220, 412, 'save crystal', { fontSize: '11px', color: '#7fd7e8' }).setOrigin(0.5).setDepth(9);

    // --- player + HEAD lantern
    this.player = this.physics.add.sprite(160, 300, 'player').setScale(2).setDepth(20);
    this.player.setCollideWorldBounds(true);
    const lanternSprite = this.add.sprite(0, 0, 'lantern');
    const glow = this.add.circle(0, 6, 14, 0xffd166, 0.18);
    this.lantern = this.add.container(this.player.x + 22, this.player.y - 26, [glow, lanternSprite]).setDepth(21);

    this.promptText = this.add.text(0, 0, '', { fontSize: '12px', color: '#ffe9a8', backgroundColor: '#000000aa', padding: { x: 6, y: 3 } })
      .setOrigin(0.5, 1).setDepth(30).setVisible(false);

    // --- input
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys('W,A,S,D') as VillageScene['wasd'];
    this.keyE = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.E);

    // --- interactables
    this.interactables = [
      {
        id: 'octavia', sprite: octavia, radius: 60,
        onInteract: () => {
          this.bus.emit('flag:set', { flag: 'met-octavia' });
          this.bus.emit('dialogue:queue', {
            lines: [{ speaker: 'Octavia', text: this.repo.initialized
              ? 'When in doubt, ask the Chronicle: `git status` tells you the truth of this plot.'
              : 'This plot of yours is *unrecorded*, young Keeper. Open the terminal with ~ and speak: `git init`' }],
          });
        },
      },
      {
        id: 'crate', sprite: crate, radius: 50,
        onInteract: () => {
          if (!this.repo.initialized) {
            this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: 'The crate is sealed by old magic… nothing here can be *recorded* until the Chronicle exists. `git init` first!' }] });
            return;
          }
          if (this.repo.readFile('plot-deed.txt') !== undefined) {
            this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: 'The crate is empty — the deed is already out. Check on it with `git status`.' }] });
            return;
          }
          this.repo.writeFile('plot-deed.txt', 'Land deed: this plot of Init Village belongs to the new Keeper.');
          this.deedSprite = this.add.sprite(618, 372, 'sign').setScale(1.4).setDepth(10);
          this.add.text(618, 396, 'plot-deed.txt', { fontSize: '10px', color: '#9aa3ba' }).setOrigin(0.5).setDepth(9);
          this.interactables.push({
            id: 'deed', sprite: this.deedSprite, radius: 40, path: 'plot-deed.txt',
            onInteract: () => this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: this.fileStateLine('plot-deed.txt', 'the deed') }] }),
          });
          this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: 'You placed the land deed on the plot. Notice its ghostly shimmer — the Chronicle doesn\'t know it exists yet. Ask `git status`!' }] });
        },
      },
      {
        id: 'sign', sprite: sign, radius: 40,
        onInteract: () => this.bus.emit('dialogue:queue', { lines: [{ speaker: 'Narrator', text: '"Keeper\'s Plot — Init Village. Terminal: ~ · Move: WASD/arrows · Interact: E"' }] }),
      },
      {
        id: 'crystal', sprite: this.crystal, radius: 55,
        onInteract: () => {
          const s = this.repo.initialized ? this.repo.status() : null;
          const text = !s
            ? 'A dormant save crystal. It answers only to a founded Chronicle. (`git init`)'
            : s.staged.length > 0
              ? `The crystal hums — your satchel holds ${s.staged.length} staged change${s.staged.length === 1 ? '' : 's'}. Crystallize with \`git commit -m "your inscription"\`.`
              : 'The crystal sleeps. Your Staging Satchel is empty — `git add` changes first, then commit.';
          this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text }] });
        },
      },
    ];

    // well parts as interactables
    for (const part of WELL_PARTS) {
      const sprite = partSprites[part.id];
      this.interactables.push({
        id: part.id, sprite, radius: 55, path: part.path,
        onInteract: () => {
          if (!this.repo.initialized) {
            this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: 'Repairs would be forgotten on unrecorded land. Found the Chronicle first: `git init`.' }] });
            return;
          }
          if (this.repaired.has(part.id)) {
            this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: this.fileStateLine(part.path, `the ${part.label}`) }] });
            return;
          }
          this.repaired.add(part.id);
          this.repo.writeFile(part.path, part.content);
          this.bus.emit('flag:set', { flag: part.flag });
          if (part.id === 'roof') roof.setTexture('roof-fixed');
          if (part.id === 'stones') stones.setTexture('stones-fixed');
          if (part.id === 'bucket') { bucket.setVisible(true); bucketBroken.setVisible(false); }
          this.cameras.main.flash(160, 120, 220, 170);
          this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: `The ${part.label} is repaired — in the *working directory*. See it shimmer? Un-saved reality. Stage it (\`git add ${part.path}\`), then crystallize it.` }] });
        },
      });
    }

    // --- repo events → world reactions
    this.bus.on('repo:initialized', () => {
      this.tweens.add({ targets: this.greyOverlay, alpha: 0, duration: 900 });
      this.cameras.main.flash(400, 88, 213, 162);
    });
    this.bus.on('commit:created', () => {
      this.tweens.add({ targets: this.crystal, scale: 2.4, duration: 140, yoyo: true });
      const ring = this.add.circle(this.crystal.x, this.crystal.y, 12, 0x39d5ff, 0.5).setDepth(12);
      this.tweens.add({ targets: ring, radius: 70, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
      this.playChime();
    });
    this.bus.on('repo:changed', () => this.syncFileVisuals());
    this.bus.on('head:detached', () => this.detachLantern());
    this.bus.on('head:reattached', () => this.reattachLantern());

    this.syncFileVisuals();
    (window as any).cqScene = this; // playtest/QA hook
    this.bus.emit('scene:ready');
  }

  private drawGround(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x2f5d3a); g.fillRect(0, 0, W, H); // grass
    // deterministic speckles
    g.fillStyle(0x3a6d46);
    for (let i = 0; i < 240; i++) {
      const x = (i * 97) % W;
      const y = (i * 61 + 23) % H;
      g.fillRect(x, y, 4, 4);
    }
    // dirt plot
    g.fillStyle(0x7a5c3d); g.fillRoundedRect(150, 130, 640, 300, 24);
    g.fillStyle(0x6b4f33); g.fillRoundedRect(162, 142, 616, 276, 20);
    // path
    g.fillStyle(0x9c8258); g.fillRect(0, 290, 160, 40);
  }

  // ------------------------------------------------------------ file-state visuals

  private fileStateLine(path: string, label: string): string {
    const s = this.repo.status();
    if (s.untracked.includes(path)) return `${label} is *untracked* — the Chronicle can't see it. \`git add ${path}\` puts it in the satchel.`;
    if (s.unstaged.some((f) => f.path === path)) return `${label} has changes not yet staged. \`git add ${path}\` to gather them.`;
    if (s.staged.some((f) => f.path === path)) return `${label} is staged and glowing in your satchel — \`git commit -m "..."\` makes it permanent.`;
    return `${label} is safely crystallized in the Chronicle. Solid as history itself.`;
  }

  /** untracked/modified = ghostly · staged = glowing · committed = solid */
  private syncFileVisuals(): void {
    if (!this.repo.initialized) return;
    const s = this.repo.status();
    for (const it of this.interactables) {
      if (!it.path) continue;
      const sprite = it.sprite;
      if (s.untracked.includes(it.path) || s.unstaged.some((f) => f.path === it.path)) {
        sprite.setAlpha(0.55);
        sprite.clearTint();
      } else if (s.staged.some((f) => f.path === it.path)) {
        sprite.setAlpha(1);
        sprite.setTint(0xffe066);
      } else if (this.repo.headTree().has(it.path)) {
        sprite.setAlpha(1);
        sprite.clearTint();
      }
    }
  }

  // ------------------------------------------------------------ HEAD lantern

  private detachLantern(): void {
    if (this.lanternDetached) return;
    this.lanternDetached = true;
    this.tweens.add({ targets: this.lantern, x: 80, y: 80, duration: 900, ease: 'sine.inout' });
    this.cameras.main.setBackgroundColor(0x222228);
    // desaturate the past: dim everything but keep it readable
    const veil = this.add.rectangle(W / 2, H / 2, W, H, 0x9090a8, 0.34).setDepth(40);
    veil.setName('past-veil');
    this.bus.emit('dialogue:queue', {
      lines: [
        { speaker: 'HEAD', text: 'W-whoa — I\'ve come loose! You checked out an old commit, so I\'m *detached* — pointing at a moment in history instead of a branch. The world is read-only-ish here: new commits would belong to no branch.' },
        { speaker: 'HEAD', text: 'When you\'re done sightseeing, `git switch -` (or `git switch main`) reattaches me and returns us to the present.' },
      ],
    });
  }

  private reattachLantern(): void {
    if (!this.lanternDetached) return;
    this.lanternDetached = false;
    this.children.getByName('past-veil')?.destroy();
    this.cameras.main.setBackgroundColor(0x000000);
    this.bus.emit('dialogue:queue', { lines: [{ speaker: 'HEAD', text: 'Snap — reattached! Back on a branch, back in the present. That wasn\'t so scary, was it?' }] });
  }

  private playChime(): void {
    try {
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
      const ctx: AudioContext = (this as any)._audioCtx ?? new Ctx();
      (this as any)._audioCtx = ctx;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.09 + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.09);
        osc.stop(ctx.currentTime + i * 0.09 + 0.4);
      });
    } catch { /* audio is a garnish, never a blocker */ }
  }

  // ------------------------------------------------------------ update

  update(): void {
    const speed = 190;
    const vx = (this.cursors.left.isDown || this.wasd.A.isDown ? -1 : 0) + (this.cursors.right.isDown || this.wasd.D.isDown ? 1 : 0);
    const vy = (this.cursors.up.isDown || this.wasd.W.isDown ? -1 : 0) + (this.cursors.down.isDown || this.wasd.S.isDown ? 1 : 0);
    this.player.setVelocity(vx * speed, vy * speed);

    // lantern follows (unless detached), with a gentle bob
    if (!this.lanternDetached) {
      const bob = Math.sin(this.time.now / 300) * 4;
      this.lantern.x += (this.player.x + 22 - this.lantern.x) * 0.12;
      this.lantern.y += (this.player.y - 26 + bob - this.lantern.y) * 0.12;
    }

    // nearest interactable prompt
    let nearest: Interactable | null = null;
    let best = Infinity;
    for (const it of this.interactables) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, it.sprite.x, it.sprite.y);
      if (d < it.radius + 20 && d < best) {
        best = d;
        nearest = it;
      }
    }
    if (nearest) {
      this.promptText.setVisible(true);
      this.promptText.setPosition(nearest.sprite.x, nearest.sprite.y - nearest.sprite.displayHeight / 2 - 8);
      this.promptText.setText('[E]');
      if (Phaser.Input.Keyboard.JustDown(this.keyE)) nearest.onInteract();
    } else {
      this.promptText.setVisible(false);
    }
  }
}
