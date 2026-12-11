// Screen state that isn't part of the story: which view is open, drafts in
// text boxes, what the AI is busy with. Not saved.
import { cur } from '../story/db';

export interface UIState {
  view: 'home' | 'kick' | 'cop' | string;
  zoom: string;
  prog: any;
  progText: string;
  showHelp: boolean;
  exportOpen: boolean;
  frameOpen: boolean;
  fDraft: any;
  kFrame: any;
  lens: string;
  impTitle: string;
  impText: string;
  note: string;
  tab: string;
  busy: string;
  err: string;
  draft: string;
  pTitle: string;
  pIdea: string;
  pAuthor?: string | null; // Written by, for a new idea (Dec 9, 2026)
  impAuthor?: string | null; // Written by, for an imported script
  kick: any;
  kAns: Record<string, any>;
  kOther: Record<string, string>;
  activeQ: string | null;
  opts: Record<string, any>;
  showPick: boolean;
  other: string;
  roll: any;
  steer: string;
  butOpen: boolean;
  pageM: number;
  stick?: boolean;
  clearPages?: number;
  rename?: string | null;
  revNote?: string;
  // Workspace layout (Dec 8, 2026)
  canonOpen?: boolean;
  edOpen?: boolean;
  // Layout (Dec 9, 2026): see layout.ts
  layoutLoaded?: boolean;
  railMin?: boolean;
  edW?: number;
  revOpen?: boolean; // the tracked-changes panel unfolded (Dec 9, 2026)
  read?: { open: boolean; state: string; direct?: boolean; castOpen?: boolean; from?: number; fromLine?: number; line?: number; pos?: number; total?: number; scene?: number; who?: string; msg?: string; finished?: boolean; expOpen?: boolean; exporting?: boolean; notes?: boolean }; // the table read (Dec 10, 2026)
  checking?: string | null; checkMsg?: string; // the story check running for this story id, and what it found (Dec 10, 2026)
  tpOpen?: boolean; // the title page fields shown on the script stage (Dec 9, 2026)
  revGroups?: Record<string, boolean>;
  openThreads?: Record<string, boolean>;
  menu?: string | null;
  mtab?: string;
  lastZoom?: string;
  edAll?: boolean;
  // Seeing changes (Dec 8, 2026)
  changed?: string[];
  flash?: string[] | null;
  notice?: { id: number; label: string; keys: string[]; canUndo: boolean } | null;
  historyOpen?: boolean;
  // Stage 7, the script (Dec 8, 2026)
  navTab?: string;
  charSel?: string | null;
  charIdx?: number;
  gotoKind?: string;
  gotoN?: string;
  scriptNote?: string;
  // The Library (Dec 8, 2026)
  edScope?: 'selection' | 'scene' | 'all'; // what the Editor reads on the script stage
  scriptZoom?: number | null; // stage 7 zoom; null = fit (Dec 8, 2026)
  libOpen?: string | null;
  libMenu?: boolean;
  libFind?: string;
  impFile?: string;
  files?: Record<string, { name: string; text: string }[]>;
  revKind?: string;
}

export const UI: UIState = { view: cur() ? 'cop' : 'home', zoom: cur() && cur().script != null ? 'script' : 'spine', // a story with a script opens on it (Dec 10, 2026)
  prog: null, progText: '', showHelp: false, exportOpen: false, frameOpen: false, fDraft: null, kFrame: null, lens: '', impTitle: '', impText: '', note: '', tab: 'open', busy: '', err: '', draft: '', pTitle: '', pIdea: '', kick: null, kAns: {}, kOther: {}, activeQ: null, opts: {}, showPick: false, other: '', roll: null, steer: '', butOpen: false, pageM: 1 };
