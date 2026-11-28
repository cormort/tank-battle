// 物件池與空間分割網格（從 index.html 抽離，可獨立單元測試）。

export class Pool {
  constructor(factory, reset, initial, maxSize) {
    this._factory = factory;
    this._reset = reset;
    this._pool = [];
    this.active = [];
    this._maxSize = maxSize || initial * 3;
    this._peakActive = 0;
    for (let i = 0; i < initial; i++) this._pool.push(factory());
  }

  acquire() {
    const obj = this._pool.length > 0 ? this._pool.pop() : this._factory();
    this._reset(obj);
    this.active.push(obj);
    if (this.active.length > this._peakActive) this._peakActive = this.active.length;
    return obj;
  }

  release(obj) {
    if (this._pool.length < this._maxSize) this._pool.push(obj);
  }

  sweep() {
    let writeIdx = 0;
    for (let i = 0; i < this.active.length; i++) {
      if (this.active[i].alive) {
        if (writeIdx !== i) this.active[writeIdx] = this.active[i];
        writeIdx++;
      } else {
        this.release(this.active[i]);
      }
    }
    this.active.length = writeIdx;
  }

  clear() {
    for (const obj of this.active) this.release(obj);
    this.active.length = 0;
  }
}

export class SpatialGrid {
  constructor(w, h, cellSize) {
    this.cellSize = cellSize;
    this.cols = Math.ceil(w / cellSize);
    this.rows = Math.ceil(h / cellSize);
    this.cells = [];
    for (let i = 0; i < this.cols * this.rows; i++) this.cells.push([]);
  }

  _idx(cx, cy) {
    return cy * this.cols + cx;
  }

  clear() {
    for (let i = 0; i < this.cells.length; i++) this.cells[i].length = 0;
  }

  insert(entity) {
    if (!entity.alive) return;
    const cx = (entity.x / this.cellSize) | 0;
    const cy = (entity.y / this.cellSize) | 0;
    if (cx >= 0 && cx < this.cols && cy >= 0 && cy < this.rows) {
      this.cells[this._idx(cx, cy)].push(entity);
    }
  }

  queryRect(x, y, w, h, out) {
    out.length = 0;
    const cx1 = Math.max(0, (x / this.cellSize) | 0);
    const cy1 = Math.max(0, (y / this.cellSize) | 0);
    const cx2 = Math.min(this.cols - 1, ((x + w) / this.cellSize) | 0);
    const cy2 = Math.min(this.rows - 1, ((y + h) / this.cellSize) | 0);

    for (let cy = cy1; cy <= cy2; cy++) {
      for (let cx = cx1; cx <= cx2; cx++) {
        const cell = this.cells[this._idx(cx, cy)];
        for (let i = 0; i < cell.length; i++) out.push(cell[i]);
      }
    }
    return out;
  }
}
