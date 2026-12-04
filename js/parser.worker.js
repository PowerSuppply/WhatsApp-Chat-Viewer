// Web Worker: parse + stats + search, keeping the UI thread responsive.
import { parseChat } from './parser.js';
import { computeStats } from './stats.js';
import { createSearcher } from './search.js';

let searcher = null;

self.onmessage = (e) => {
  const { id, op, args } = e.data;
  try {
    if (op === 'parse') {
      let last = 0;
      const res = parseChat(args[0], {
        onProgress: (p) => {
          if (p - last >= 0.02 || p === 1) {
            last = p;
            self.postMessage({ type: 'progress', p });
          }
        },
      });
      res.stats = computeStats(res.messages, res.senders);
      searcher = createSearcher(res.messages);
      self.postMessage({ id, result: res });
    } else if (op === 'search') {
      self.postMessage({ id, result: searcher ? searcher(args[0]) : [] });
    }
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
