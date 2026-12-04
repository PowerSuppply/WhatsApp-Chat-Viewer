// Runs parsing, statistics and search off the main thread (Web Worker), with a
// same-thread fallback for environments where module workers are unavailable.
import { parseChat } from './parser.js';
import { computeStats } from './stats.js';
import { createSearcher } from './search.js';

export function createEngine() {
  let worker = null;
  try {
    worker = new Worker(new URL('./parser.worker.js', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  return worker ? workerEngine(worker) : inlineEngine();
}

function workerEngine(worker) {
  let seq = 0;
  const pending = new Map();
  let onProgress = null;
  let broken = false;
  let fallback = null;

  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'progress') { onProgress?.(msg.p); return; }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error));
    else p.resolve(msg.result);
  };
  worker.onerror = (e) => {
    // Module workers fail to start on file:// or very old browsers: fall back.
    e.preventDefault?.();
    broken = true;
    fallback = fallback || inlineEngine();
    for (const [id, p] of pending) {
      pending.delete(id);
      fallback[p.op](...p.args).then(p.resolve, p.reject);
    }
  };

  const call = (op, args, transfer) => {
    if (broken) return fallback[op](...args);
    return new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject, op, args });
      worker.postMessage({ id, op, args: op === 'parse' ? [args[0]] : args }, transfer || []);
    });
  };

  return {
    parse(text, progress) {
      onProgress = progress;
      return call('parse', [text, progress]);
    },
    search(query) {
      return call('search', [query]);
    },
  };
}

function inlineEngine() {
  let searcher = null;
  return {
    async parse(text, progress) {
      const res = parseChat(text, { onProgress: progress });
      res.stats = computeStats(res.messages, res.senders);
      searcher = createSearcher(res.messages);
      return res;
    },
    async search(query) {
      return searcher ? searcher(query) : [];
    },
  };
}
