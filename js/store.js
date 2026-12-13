// Small localStorage wrapper for reading modes and progress.
const KEY = 'wolfs-reader';
const state = Object.assign({ defaults: { manga: 'flip-rtl', manhwa: 'scroll' }, series: {}, progress: {} },
  JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

export const modeFor = g => state.series[g.id] || state.defaults[g.type];
export function setMode(g, mode) { state.series[g.id] = mode; save(); }
export const progressOf = key => state.progress[key];
export function setProgress(key, page, count) { state.progress[key] = { page, count }; save(); }
