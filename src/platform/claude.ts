// Access to the Claude artifact capabilities (sample, dictation, downloads).
// They only exist when Story COP runs inside Claude as an artifact, where the
// AI runs on the writer's own Claude account. Anywhere else use() gives null:
// the app still opens, but the AI says to open it inside Claude.
declare global {
  interface Window { claude?: { use: (name: string) => Promise<any> } }
}

// True when Story COP is running as an artifact inside Claude.
export const inClaude = () => { try { return !!(window.claude && window.claude.use); } catch (e) { return false; } };

export const use = (n: string): Promise<any> => { try { return window.claude && window.claude.use ? window.claude.use(n) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
