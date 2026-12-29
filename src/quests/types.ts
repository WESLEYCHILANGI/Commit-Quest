/**
 * Levels as data (blueprint §10): each level is a declarative definition —
 * objectives, hints, dialogue, and *assertions on repo state* (never on
 * which buttons were pressed), so any valid Git solution passes.
 */
export interface DialogueLine {
  speaker: 'Octavia' | 'HEAD' | 'Narrator';
  text: string;
}

export interface DialogueChoice {
  text: string;
  correct: boolean;
  response: string;
}

/** Declarative goal checks, evaluated by the assessment engine. */
export type Check =
  | { type: 'flag'; flag: string }
  | { type: 'repoInitialized' }
  | { type: 'commandRun'; command: string }
  | { type: 'fileUntracked'; path: string }
  | { type: 'fileStaged'; path: string }
  | { type: 'commitCount'; atLeast: number }
  | {
      type: 'commitTouching';
      /** commit must change at least one of these paths */
      paths: string[];
      /** if true, the commit may touch ONLY these paths (atomic commit) */
      only?: boolean;
      minMessageScore?: number;
    }
  | { type: 'all'; of: Check[] };

export interface StoryButton {
  label: string;
  command: string;
}

export interface QuestStep {
  id: string;
  objective: string;
  hint: string;
  check: Check;
  /** dialogue played when the step becomes active */
  intro?: DialogueLine[];
  /** dialogue played when the step completes */
  outro?: DialogueLine[];
  /** multiple-choice quiz shown when the step becomes active; sets flag `<id>-answered` (+`-correct`) */
  quiz?: { question: string; choices: DialogueChoice[] };
  /** Story-mode contextual buttons that type the command into the terminal */
  buttons?: StoryButton[];
}

export interface LevelDef {
  id: string;
  title: string;
  intro: DialogueLine[];
  steps: QuestStep[];
  outro: DialogueLine[];
}
