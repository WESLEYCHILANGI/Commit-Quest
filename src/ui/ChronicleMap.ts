/**
 * The Chronicle Map (blueprint §3, §5) — a live, growing commit DAG in the
 * bottom panel. Every command animates it; clicking a node inspects it.
 * By endgame, players read `git log --graph` fluently because they've
 * watched theirs grow for hours.
 */
import { EventBus } from '../core/EventBus';
import { Repository, Commit } from '../git/Repository';
import { shortHash } from '../git/hash';

const SVG_NS = 'http://www.w3.org/2000/svg';
const COL_W = 84;
const ROW_H = 34;
const LEFT_PAD = 46;
const TOP_PAD = 46;

export class ChronicleMap {
  private repo: Repository;
  private svg: SVGSVGElement;
  private scroll: HTMLElement;
  private statusEl: HTMLElement;
  private inspectEl: HTMLElement;
  private rendered = new Set<string>();

  constructor(repo: Repository, bus: EventBus) {
    this.repo = repo;
    this.svg = document.getElementById('chronicle-svg') as unknown as SVGSVGElement;
    this.scroll = document.getElementById('chronicle-scroll')!;
    this.statusEl = document.getElementById('chronicle-status')!;
    this.inspectEl = document.getElementById('chronicle-inspect')!;

    bus.on('repo:changed', () => this.render());
    bus.on('repo:initialized', () => this.render());
    document.addEventListener('click', (e) => {
      if (!this.inspectEl.contains(e.target as Node) && !(e.target as Element).closest?.('.commit-node')) {
        this.inspectEl.classList.add('hidden');
      }
    });
    this.render();
  }

  render(): void {
    const repo = this.repo;
    while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);

    if (!repo.initialized) {
      this.statusEl.textContent = 'no chronicle yet — this land is unrecorded';
      return;
    }

    const commits = repo.allCommits(); // ascending tick
    if (commits.length === 0) {
      this.statusEl.textContent = `chronicle founded · on ${repo.currentBranch() ?? 'main'} · awaiting the first crystal`;
      return;
    }

    const branch = repo.currentBranch();
    this.statusEl.textContent = `${commits.length} commit${commits.length === 1 ? '' : 's'} · ${
      branch ? `on ${branch}` : `HEAD detached at ${shortHash(repo.headCommitHash() ?? '')}`
    }`;

    // --- lane layout: children continue their first parent's lane
    const laneOf = new Map<string, number>();
    const childCount = new Map<string, number>();
    let maxLane = 0;
    commits.forEach((c, i) => {
      let lane: number | undefined;
      const p0 = c.parents[0];
      if (p0 !== undefined) {
        const seen = childCount.get(p0) ?? 0;
        childCount.set(p0, seen + 1);
        if (seen === 0) lane = laneOf.get(p0);
      }
      if (lane === undefined) lane = i === 0 ? 0 : ++maxLane;
      laneOf.set(c.hash, lane);
      maxLane = Math.max(maxLane, lane);
    });

    const posOf = (c: Commit, i: number) => ({
      x: LEFT_PAD + i * COL_W,
      y: TOP_PAD + (laneOf.get(c.hash) ?? 0) * ROW_H,
    });
    const indexOf = new Map(commits.map((c, i) => [c.hash, i]));

    const width = LEFT_PAD + commits.length * COL_W + 60;
    const height = Math.max(TOP_PAD + (maxLane + 1) * ROW_H, 110);
    this.svg.setAttribute('width', String(width));
    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    // --- edges first (under nodes)
    commits.forEach((c, i) => {
      const { x, y } = posOf(c, i);
      for (const p of c.parents) {
        const pi = indexOf.get(p);
        if (pi === undefined) continue;
        const pp = posOf(commits[pi], pi);
        const path = document.createElementNS(SVG_NS, 'path');
        const midX = (pp.x + x) / 2;
        path.setAttribute(
          'd',
          pp.y === y
            ? `M ${pp.x} ${pp.y} L ${x} ${y}`
            : `M ${pp.x} ${pp.y} C ${midX} ${pp.y}, ${midX} ${y}, ${x} ${y}`
        );
        path.setAttribute('class', 'commit-edge');
        this.svg.appendChild(path);
      }
    });

    // --- nodes
    const headHash = repo.headCommitHash();
    commits.forEach((c, i) => {
      const { x, y } = posOf(c, i);
      const g = document.createElementNS(SVG_NS, 'g');
      const isNew = !this.rendered.has(c.hash);
      g.setAttribute('class', `commit-node${c.parents.length > 1 ? ' merge' : ''}${isNew ? ' new' : ''}`);
      this.rendered.add(c.hash);

      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', String(x));
      circle.setAttribute('cy', String(y));
      circle.setAttribute('r', '8');
      g.appendChild(circle);

      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', String(x));
      label.setAttribute('y', String(y + 22));
      label.setAttribute('text-anchor', 'middle');
      label.textContent = shortHash(c.hash);
      g.appendChild(label);

      g.addEventListener('click', () => this.inspect(c));
      this.svg.appendChild(g);

      // branch chips
      const refsHere = [...repo.refs.entries()].filter(([, h]) => h === c.hash).map(([n]) => n);
      refsHere.forEach((name, ri) => {
        const chipY = y - 22 - ri * 16;
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(x));
        text.setAttribute('y', String(chipY));
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('class', 'ref-chip-text');
        text.textContent = name;
        this.svg.appendChild(text);
      });

      // HEAD lantern hovers over the current commit
      if (c.hash === headHash) {
        const lantern = document.createElementNS(SVG_NS, 'text');
        lantern.setAttribute('x', String(x + 14));
        lantern.setAttribute('y', String(y - 8));
        lantern.setAttribute('class', 'head-lantern');
        lantern.textContent = repo.isDetached() ? '🏮⚠' : '🏮';
        this.svg.appendChild(lantern);
      }
    });

    // keep the newest commit visible
    this.scroll.scrollLeft = this.scroll.scrollWidth;
  }

  private inspect(c: Commit): void {
    const changed = this.repo.changedPaths(c);
    this.inspectEl.textContent = [
      `commit ${shortHash(c.hash)}${c.parents.length > 1 ? ' (merge)' : ''}`,
      `author ${c.author} · tick ${c.tick}`,
      '',
      c.message,
      '',
      ...changed.map((f) => `  ${f.kind === 'new file' ? '+' : f.kind === 'deleted' ? '-' : '~'} ${f.path}`),
    ].join('\n');
    this.inspectEl.classList.remove('hidden');
  }
}
