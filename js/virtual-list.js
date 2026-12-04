// Virtualized list with variable, measured row heights.
//
// Only the rows near the viewport exist in the DOM, so a chat with a million
// messages scrolls as smoothly as one with ten. Heights start as estimates and
// are replaced by real measurements (ResizeObserver) as rows are rendered; the
// scroll position is compensated so content never jumps under the reader.
//
// Browsers cap element heights (~17M px in Firefox), so very tall lists are
// mapped onto a shorter physical scroll range (ratio > 1).

const MAX_PHYSICAL = 10_000_000;

export class VirtualList {
  /**
   * @param {HTMLElement} scroller  element with overflow: auto
   * @param {{estimate:(i:number)=>number, render:(i:number)=>HTMLElement, overscan?:number, onScroll?:(first:number)=>void}} opts
   */
  constructor(scroller, opts) {
    this.scroller = scroller;
    this.opts = { overscan: 800, ...opts };
    this.content = document.createElement('div');
    this.content.className = 'vl-content';
    scroller.appendChild(this.content);
    this.count = 0;
    this.nodes = new Map(); // index -> element
    this.ratio = 1;
    this.adjust = 0;
    this.frame = 0;
    this.target = null;
    this.stickBottom = false;

    this.ro = new ResizeObserver((entries) => {
      let changed = false;
      for (const en of entries) {
        const i = +en.target.dataset.vi;
        if (this.nodes.get(i) !== en.target) continue;
        const h = en.borderBoxSize?.[0]?.blockSize ?? en.target.offsetHeight;
        if (this.setHeight(i, h)) changed = true;
      }
      if (changed) this.schedule();
    });
    this.sro = new ResizeObserver(() => this.schedule());
    this.sro.observe(scroller);
    scroller.addEventListener('scroll', () => {
      this.stickBottom = this.atBottom();
      this.schedule();
    }, { passive: true });
  }

  setCount(n, { keepScroll = false } = {}) {
    for (const el of this.nodes.values()) { this.ro.unobserve(el); el.remove(); }
    this.nodes.clear();
    this.count = n;
    this.heights = new Float64Array(n);
    this.offsets = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) this.heights[i] = this.opts.estimate(i);
    this.dirtyFrom = 0;
    this.ensureOffsets();
    this.applyHeight();
    if (!keepScroll) this.scroller.scrollTop = 0;
    this.schedule();
  }

  /** Re-render visible rows (content changed but row count did not). */
  refresh() {
    for (const [i, el] of this.nodes) { this.ro.unobserve(el); el.remove(); this.nodes.delete(i); }
    this.schedule();
  }

  setHeight(i, h) {
    if (!(h > 0) || Math.abs(this.heights[i] - h) < 0.5) return false;
    const delta = h - this.heights[i];
    this.heights[i] = h;
    if (i < this.dirtyFrom) this.dirtyFrom = i;
    if (!this.stickBottom && !this.target && i < this.firstVisible) this.adjust += delta;
    return true;
  }

  ensureOffsets() {
    const { offsets, heights, count } = this;
    for (let i = this.dirtyFrom; i < count; i++) offsets[i + 1] = offsets[i] + heights[i];
    this.dirtyFrom = count;
  }

  get total() {
    return this.offsets[this.count];
  }

  applyHeight() {
    const vh = this.scroller.clientHeight || 1;
    const total = this.total;
    const phys = Math.min(total, MAX_PHYSICAL);
    this.ratio = total > MAX_PHYSICAL ? (total - vh) / (phys - vh) : 1;
    this.content.style.height = `${phys}px`;
  }

  get virtualTop() {
    return this.scroller.scrollTop * this.ratio;
  }

  /** Index of the row at virtual offset y. */
  indexAt(y) {
    const { offsets, count } = this;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (offsets[mid] <= y) lo = mid;
      else hi = mid - 1;
    }
    return Math.max(0, lo);
  }

  atBottom() {
    const s = this.scroller;
    return s.scrollHeight - s.scrollTop - s.clientHeight < 4;
  }

  schedule() {
    if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.render(); });
  }

  render(pass = 0) {
    if (!this.count) return;
    this.ensureOffsets();
    this.applyHeight();

    const s = this.scroller;
    if (this.adjust) {
      s.scrollTop += this.adjust / this.ratio;
      this.adjust = 0;
    }
    if (this.target) {
      const { i, align } = this.target;
      const vh = s.clientHeight;
      let y = this.offsets[i];
      if (align === 'center') y -= (vh - this.heights[i]) / 2;
      else if (align === 'start') y -= 8;
      s.scrollTop = Math.max(0, y / this.ratio);
    } else if (this.stickBottom) {
      s.scrollTop = s.scrollHeight;
    }

    const vt = this.virtualTop;
    const vh = s.clientHeight;
    const { overscan } = this.opts;
    const first = this.indexAt(Math.max(0, vt - overscan));
    let last = this.indexAt(vt + vh + overscan);
    this.firstVisible = this.indexAt(vt);

    // Remove rows outside the window.
    for (const [i, el] of this.nodes) {
      if (i < first || i > last) { this.ro.unobserve(el); el.remove(); this.nodes.delete(i); }
    }
    // Add missing rows.
    const added = [];
    for (let i = first; i <= last; i++) {
      if (this.nodes.has(i)) continue;
      const el = this.opts.render(i);
      el.classList.add('vl-row');
      el.dataset.vi = i;
      this.nodes.set(i, el);
      this.content.appendChild(el);
      added.push(i);
    }
    // Measure new rows synchronously so the layout settles in one frame.
    let changed = false;
    for (const i of added) {
      const el = this.nodes.get(i);
      if (this.setHeight(i, el.offsetHeight)) changed = true;
      this.ro.observe(el);
    }
    if (changed && pass < 3) return this.render(pass + 1);

    const shift = s.scrollTop - vt; // non-zero only when ratio > 1
    for (const [i, el] of this.nodes) el.style.transform = `translateY(${this.offsets[i] + shift}px)`;

    if (this.target && pass >= 0) {
      // Keep the target pinned for a couple of frames while images settle.
      if (--this.target.frames <= 0) this.target = null;
      else this.schedule();
    }
    this.opts.onScroll?.(this.firstVisible);
  }

  scrollToIndex(i, align = 'center') {
    if (!this.count) return;
    this.stickBottom = false;
    this.target = { i: Math.max(0, Math.min(this.count - 1, i)), align, frames: 4 };
    this.adjust = 0;
    this.schedule();
  }

  scrollToBottom() {
    this.target = null;
    this.stickBottom = true;
    this.scroller.scrollTop = this.scroller.scrollHeight;
    this.schedule();
  }

  scrollToTop() {
    this.target = null;
    this.stickBottom = false;
    this.scroller.scrollTop = 0;
    this.schedule();
  }

  getNode(i) {
    return this.nodes.get(i) || null;
  }
}
