// 共用純函式工具（從 index.html 抽離，無全域依賴）。

/** Fisher-Yates 洗牌（使用外部注入的 rng，維持確定性）。 */
export function shuffleWithRng(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 陣列原地壓縮（移除 !alive 的元素）。 */
export function compact(arr, aliveKey = 'alive') {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i][aliveKey]) {
      if (w !== i) arr[w] = arr[i];
      w++;
    }
  }
  arr.length = w;
  return arr;
}

/** 距離平方（熱路徑取代 Math.hypot）。 */
export function distSq(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function rectsOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
  return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

export function clampPosWithPrecision(v, precision) {
  return Math.round(v / precision) * precision;
}
