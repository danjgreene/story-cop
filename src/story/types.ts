// The shape of a story as Story COP saves it. These match the prototype's
// localStorage and backup format exactly, so old backups keep loading.

export interface Beat { n: number; t: string }
export interface Movement { title: string; time: string; summary: string; feel: string; beats: Beat[] }
export interface SpineItem { k: string; v: string }
export interface LockedItem { id: string; text: string; by: 'you' | 'ai' | string }
export interface OpenQuestion { id: string; q: string; job: string; affects: string }
export interface LedgerRow { at: string; aud: string; them: string }
export interface Scene { n: number; m: number; slug: string; does: string }

export interface Frame {
  genre: string;
  genre2: string;
  blend: number;
  tone: string;
  rating: string;
  runtime: number;
  structure: string;
}

export interface Change { kind: string; text: string; resolves?: string; cid?: string; state?: string }

export interface ChatMessage {
  who: 'you' | 'editor' | 'system' | string;
  text: string;
  by?: string;
  affects?: string;
  changes?: Change[];
  // The stage it was sent from (Dec 8, 2026). Older messages have none and show everywhere.
  stage?: string;
  // Files attached to the message: name and text (Dec 8, 2026).
  files?: { name: string; text: string }[];
  // Sent from a revise box's "What do you think?" (Dec 8, 2026).
  take?: 'script' | 'pages';
  kind?: 'selection' | 'scene' | 'all';
  m?: number;
  // The Editor's proposed script changes, and whether they were made (Dec 8, 2026).
  plan?: { title: string; detail: string; scenes: number[]; on: boolean }[];
  planDone?: boolean;
  questions?: string[]; // what the Editor needs settled before the plan is ready (Dec 9, 2026)
  planReady?: boolean; // a draft plan until the Editor or the writer says it's ready
  planResult?: { accepted: number; of: number };
  at?: number; // when it was said (Dec 9, 2026)
}

export interface StructItem { beat: string; n: number | null; status: string; note: string }
export interface StructCheck { model: string; summary: string; stale: boolean; items: StructItem[] }

export interface HistoryEntry { label: string; data: any; at?: number } // at: when (Dec 8, 2026)

export interface Story {
  id: string;
  title: string;
  logline: string;
  tone: string;
  runtime: number;
  spine: SpineItem[];
  movements: Movement[];
  locked: LockedItem[];
  open: OpenQuestion[];
  dead: string[];
  ledger: LedgerRow[];
  scenes: Scene[];
  pages: Record<string, string>;
  chat: ChatMessage[];
  stale: boolean;
  version: number;
  history: HistoryEntry[];
  reviewed: Record<string, boolean>;
  seenGuide: boolean;
  frame: Frame | null;
  author?: string;
  scriptChanged?: boolean; // the script changed since the story was last checked against it (Dec 10, 2026)
  storyCheck?: import('./storyCheck').StoryCheck; // suggested story updates from that check
  cast?: { narrator: { voice: string; rate: number }; chars: Record<string, { voice: string; rate: number }> }; // table read voices (Dec 10, 2026)
  // Stage 7 (Dec 8, 2026): the whole screenplay as Fountain text. Once it exists,
  // it is the master copy and stages 1–6 are reference only.
  script?: string;
  created?: number; // when the story was made (Dec 8, 2026)
  // A script revision waiting for the writer's accept or reject (Dec 8, 2026).
  revision?: import('./revision').Revision;
  imported?: boolean;
  scenesStale?: boolean;
  structCheck?: StructCheck;
}

export interface Database { stories: Record<string, Story>; current: string | null }
