/**
 * Minimal line-based diff (LCS). Game files are tiny, so an O(n*m)
 * dynamic program is more than fast enough and keeps output deterministic.
 */
export interface DiffLine {
  type: 'context' | 'add' | 'del';
  text: string;
}

function splitLines(text: string): string[] {
  if (text === '') return [];
  return text.split('\n');
}

export function diffLines(oldText: string, newText: string): DiffLine[] {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  const n = a.length;
  const m = b.length;

  // LCS length table
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'context', text: a[i] });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i] });
      i++;
    } else {
      out.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < n) out.push({ type: 'del', text: a[i++] });
  while (j < m) out.push({ type: 'add', text: b[j++] });
  return out;
}

export function countChanges(oldText: string, newText: string): { insertions: number; deletions: number } {
  const lines = diffLines(oldText, newText);
  return {
    insertions: lines.filter((l) => l.type === 'add').length,
    deletions: lines.filter((l) => l.type === 'del').length,
  };
}

/** Unified-diff-style text block for one file, mirroring real `git diff` output. */
export function formatUnified(path: string, oldText: string | undefined, newText: string | undefined): string[] {
  const out: string[] = [];
  out.push(`diff --git a/${path} b/${path}`);
  if (oldText === undefined) out.push('new file mode 100644');
  if (newText === undefined) out.push('deleted file mode 100644');
  out.push(`--- ${oldText === undefined ? '/dev/null' : 'a/' + path}`);
  out.push(`+++ ${newText === undefined ? '/dev/null' : 'b/' + path}`);

  const lines = diffLines(oldText ?? '', newText ?? '');
  const oldCount = lines.filter((l) => l.type !== 'add').length;
  const newCount = lines.filter((l) => l.type !== 'del').length;
  out.push(`@@ -${oldCount === 0 ? 0 : 1},${oldCount} +${newCount === 0 ? 0 : 1},${newCount} @@`);
  for (const l of lines) {
    out.push((l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' ') + l.text);
  }
  return out;
}
