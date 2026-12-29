/**
 * Commit-message quality heuristic (blueprint §8): length, imperative mood,
 * specificity vs. filler like "stuff"/"fix". Writing good messages is a
 * scored game skill — Octavia comments on the result.
 */
export interface MessageScore {
  score: number; // 0..100
  notes: string[];
}

const FILLER = ['stuff', 'things', 'changes', 'change', 'update', 'updates', 'fix', 'fixes', 'wip', 'asdf', 'test', 'misc', 'more'];
const PAST_TENSE = /^(added|fixed|updated|changed|removed|repaired|made|did|created)\b/i;
const GERUND = /^(adding|fixing|updating|changing|removing|repairing|making|creating)\b/i;

export function scoreMessage(message: string): MessageScore {
  const subject = message.split('\n')[0].trim();
  const notes: string[] = [];
  let score = 50;

  if (subject.length < 8) {
    score -= 30;
    notes.push('Too short — a future Keeper reading the Chronicle learns nothing from it.');
  } else if (subject.length <= 72) {
    score += 15;
  } else {
    score -= 10;
    notes.push('The subject line is long; keep it under ~72 characters and put detail in the body.');
  }

  const words = subject.toLowerCase().split(/\s+/);
  if (words.length === 1 && FILLER.includes(words[0])) {
    score -= 35;
    notes.push(`"${subject}" says nothing about *what* changed. Name the thing you touched.`);
  } else if (FILLER.includes(words[0]) && words.length < 3) {
    score -= 20;
    notes.push('Vague filler words hide the story. Be specific: which part, what about it?');
  }

  if (PAST_TENSE.test(subject)) {
    score -= 10;
    notes.push('Convention: write in the imperative — "Repair the roof", not "Repaired the roof". Read it as: "this commit will…"');
  } else if (GERUND.test(subject)) {
    score -= 10;
    notes.push('Convention: imperative mood — "Repair the roof", not "Repairing the roof".');
  } else if (words.length >= 2) {
    score += 15;
  }

  if (words.length >= 3) {
    score += 10; // enough words to carry specifics
  }
  if (/\b(roof|bucket|stones?|well|deed|plot|beam|bridge|orchard|recipe)\b/i.test(subject)) {
    score += 10; // names a concrete thing
  }

  score = Math.max(0, Math.min(100, score));
  if (score >= 75 && notes.length === 0) notes.push('A worthy inscription — clear, specific, imperative. Gold standard.');
  else if (score >= 50 && notes.length === 0) notes.push('Decent. Name the thing you changed to make it shine.');
  return { score, notes };
}
