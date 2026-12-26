/**
 * MIT License
 *
 * Copyright (c) Phil Pluckthun
 * Copyright (c) 650 Industries, Inc. (aka Expo)
 *
 * Adapted from `toqr` for dependency-free QR SVG generation in web client/SSR environments.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

for (let i = 0, v = 1; i < 255; i++) {
  GF_EXP[i] = v;
  GF_LOG[v] = i;
  v <<= 1;
  if (256 & v) v ^= 285;
}
for (let i = 255; i < 512; i++) {
  GF_EXP[i] = GF_EXP[i - 255];
}

const gmul = (a: number, b: number) => (a > 0 && b > 0 ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0);
const gpow = (a: number, b: number) => GF_EXP[(b * GF_LOG[a]) % 255];

const genRS = (ecCount: number): Uint8Array => {
  const next = new Uint8Array(ecCount + 2);
  const poly = new Uint8Array(ecCount + 1);
  poly[0] = 1;
  for (let i = 0; i < ecCount; i++) {
    const p = gpow(2, i);
    next.fill(0, 0, i + 2);
    for (let j = 0; j < i + 1; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gmul(poly[j], p);
    }
    for (let j = 0; j < i + 2; j++) {
      poly[j] = next[j];
    }
  }
  return poly;
};

const encodeRS = (data: Uint8Array, ecCount: number): Uint8Array => {
  const poly = genRS(ecCount);
  const out = new Uint8Array(data.byteLength + poly.byteLength - 1);
  out.set(data);
  for (let i = 0; i < data.byteLength; i++) {
    const factor = out[i];
    if (factor) {
      for (let j = 1; j < poly.byteLength; j++) {
        out[i + j] ^= gmul(poly[j], factor);
      }
    }
  }
  return out.subarray(data.byteLength);
};

const TOTAL_CODEWORDS = [
  0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655, 733, 815, 901, 991,
  1085, 1156, 1258, 1364, 1474, 1588, 1706, 1828, 1921, 2051, 2185, 2323, 2465, 2611, 2761, 2876,
  3034, 3196, 3362, 3532, 3706,
];

const EC_CODEWORDS = [
  [0, 0, 0, 0], [10, 7, 17, 13], [16, 10, 28, 22], [26, 15, 44, 36], [36, 20, 64, 52],
  [48, 26, 88, 72], [64, 36, 112, 96], [72, 40, 130, 108], [88, 48, 156, 132], [110, 60, 192, 160],
  [130, 72, 224, 192], [150, 80, 264, 224], [176, 96, 308, 260], [198, 104, 352, 288], [216, 120, 384, 320],
  [240, 132, 432, 360], [280, 144, 480, 408], [308, 168, 532, 448], [338, 180, 588, 504], [364, 196, 650, 546],
  [416, 224, 700, 600], [442, 224, 750, 644], [476, 252, 816, 690], [504, 270, 900, 750], [560, 300, 960, 810],
  [588, 312, 1050, 870], [644, 336, 1110, 952], [700, 360, 1200, 1020], [728, 390, 1260, 1050],
  [784, 420, 1350, 1140], [812, 450, 1440, 1200], [868, 480, 1530, 1290], [924, 510, 1620, 1350],
  [980, 540, 1710, 1440], [1036, 570, 1800, 1530], [1064, 570, 1890, 1590], [1120, 600, 1980, 1680],
  [1204, 630, 2100, 1770], [1260, 660, 2220, 1860], [1316, 720, 2310, 1950], [1372, 750, 2430, 2040],
];

const BLOCKS = [
  [0, 0, 0, 0], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 2, 2], [2, 1, 4, 2], [2, 1, 4, 4], [4, 2, 4, 4],
  [4, 2, 5, 6], [4, 2, 6, 6], [5, 2, 8, 8], [5, 4, 8, 8], [5, 4, 11, 8], [8, 4, 11, 10], [9, 4, 16, 12],
  [9, 4, 16, 16], [10, 6, 18, 12], [10, 6, 16, 17], [11, 6, 19, 16], [13, 6, 21, 18], [14, 7, 25, 21],
  [16, 8, 25, 20], [17, 8, 25, 23], [17, 9, 34, 23], [18, 9, 30, 25], [20, 10, 32, 27], [21, 12, 35, 29],
  [23, 12, 37, 34], [25, 12, 40, 34], [26, 13, 42, 35], [28, 14, 45, 38], [29, 15, 48, 40], [31, 16, 51, 43],
  [33, 17, 54, 45], [35, 18, 57, 48], [37, 19, 60, 51], [38, 19, 63, 53], [40, 20, 66, 56], [43, 21, 70, 59],
  [45, 22, 74, 62], [47, 24, 77, 65], [49, 25, 81, 68],
];

const SIZES = [
  0, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85, 89, 93, 97,
  101, 105, 109, 113, 117, 121, 125, 129, 133, 137, 141, 145, 149, 153, 157, 161, 165, 169, 173, 177,
];

const ALIGNMENT: number[][] = [
  [], [], [4, 16], [4, 20], [4, 24], [4, 28], [4, 32], [4, 20, 36], [4, 22, 40], [4, 24, 44],
  [4, 26, 48], [4, 28, 52], [4, 30, 56], [4, 32, 60], [4, 24, 44, 64], [4, 24, 46, 68], [4, 24, 48, 72],
  [4, 28, 52, 76], [4, 28, 54, 80], [4, 28, 56, 84], [4, 32, 60, 88], [4, 26, 48, 70, 92],
  [4, 24, 48, 72, 96], [4, 28, 52, 76, 100], [4, 26, 52, 78, 104], [4, 30, 56, 82, 108],
  [4, 28, 56, 84, 112], [4, 32, 60, 88, 116], [4, 24, 48, 72, 96, 120], [4, 28, 52, 76, 100, 124],
  [4, 24, 50, 76, 102, 128], [4, 28, 54, 80, 106, 132], [4, 32, 58, 84, 110, 136],
  [4, 28, 56, 84, 112, 140], [4, 32, 60, 88, 116, 144], [4, 28, 52, 76, 100, 124, 148],
  [4, 22, 48, 74, 100, 126, 152], [4, 26, 52, 78, 104, 130, 156], [4, 30, 56, 82, 108, 134, 160],
  [4, 24, 52, 80, 108, 136, 164], [4, 28, 56, 84, 112, 140, 168],
];

const getBestVersion = (bytes: Uint8Array, ecLevel: number): number => {
  for (let ver = 1; ver <= 40; ver++) {
    let capacity = TOTAL_CODEWORDS[ver] - EC_CODEWORDS[ver][ecLevel];
    capacity -= ver > 9 ? 3 : 2;
    if (capacity >= bytes.byteLength) return ver;
  }
  throw new RangeError("QR input exceeds max capacity");
};

const makeSegments = (bytes: Uint8Array, ver: number, ecLevel: number): Uint8Array => {
  const cap = TOTAL_CODEWORDS[ver] - EC_CODEWORDS[ver][ecLevel];
  const out = new Uint8Array(cap);
  let carry = 0;
  let pos = 0;
  if (ver > 9) {
    const len = 0xffff & bytes.byteLength;
    out[0] = 64 | ((len >>> 12) & 15);
    out[1] = (len >>> 4) & 255;
    carry = (15 & len) << 4;
    pos = 2;
  } else {
    const len = 255 & bytes.byteLength;
    out[0] = 64 | ((len >>> 4) & 15);
    carry = (15 & len) << 4;
    pos = 1;
  }
  let idx = 0;
  while (idx + 1 < bytes.byteLength) {
    const pair = (bytes[idx++] << 8) | bytes[idx++];
    out[pos++] = carry | (pair >>> 12);
    out[pos++] = (pair >>> 4) & 255;
    carry = (pair << 4) & 240;
  }
  if (idx < bytes.byteLength) {
    out[pos++] = carry | (bytes[idx] >>> 4);
    carry = (bytes[idx] << 4) & 240;
  }
  out[pos++] = carry;
  for (let padIdx = 0; pos < cap; padIdx++) {
    out[pos++] = padIdx & 1 ? 17 : 236;
  }
  return out;
};

const encodeData = (seg: Uint8Array, ver: number, ecLevel: number): Uint8Array => {
  const total = seg.byteLength + EC_CODEWORDS[ver][ecLevel];
  const blocks = BLOCKS[ver][ecLevel];
  const shortBlocks = blocks - (total % blocks);
  const shortLen = (seg.byteLength / blocks) | 0;
  const ecPerBlock = ((total / blocks) | 0) - shortLen;
  const out = new Uint8Array(total);
  for (let b = 0, src = 0; b < blocks; b++) {
    const blockLen = b < shortBlocks ? shortLen : shortLen + 1;
    const ec = encodeRS(seg.subarray(src, src + blockLen), ecPerBlock);
    for (let i = 0; i < blockLen; i++) {
      out[i < shortLen ? i * blocks + b : shortLen * blocks + (b - shortBlocks)] = seg[src + i];
    }
    for (let i = 0; i < ecPerBlock; i++) {
      out[seg.byteLength + i * blocks + b] = ec[i];
    }
    src += blockLen;
  }
  return out;
};

const setSquare = (mat: Uint8Array, dim: number, r: number, c: number, size: number) => {
  const end = (r + size) * dim;
  for (let row = r * dim; row < end; row += dim) mat.fill(1, row + c, row + c + size);
};

const setPattern = (mat: Uint8Array, dim: number, r: number, c: number, size: number) => {
  const base = r * dim + c;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x < size - 1 - x ? x : size - 1 - x;
      const dy = y < size - 1 - y ? y : size - 1 - y;
      mat[base + y * dim + x] = (dx < dy ? dx : dy) !== 1 ? 1 : 0;
    }
  }
};

function buildQrModules(bytes: Uint8Array, ecLevel = 0): Uint8Array {
  const ver = getBestVersion(bytes, ecLevel);
  const seg = makeSegments(bytes, ver, ecLevel);
  const cw = encodeData(seg, ver, ecLevel);
  const dim = SIZES[ver];
  const mat = new Uint8Array(dim * dim);
  const reserved = new Uint8Array(dim * dim);

  const edge = dim - 7;
  setPattern(mat, dim, 0, 0, 7);
  setPattern(mat, dim, edge, 0, 7);
  setPattern(mat, dim, 0, edge, 7);
  setSquare(reserved, dim, 0, 0, 8);
  setSquare(reserved, dim, edge - 1, 0, 8);
  setSquare(reserved, dim, 0, edge - 1, 8);

  const pts = ALIGNMENT[ver];
  for (let i = 0; i < pts.length; i++) {
    for (let j = 0; j < pts.length; j++) {
      if ((i || j % (pts.length - 1)) && (j || i % (pts.length - 1))) {
        setPattern(mat, dim, pts[i], pts[j], 5);
        setSquare(reserved, dim, pts[i], pts[j], 5);
      }
    }
  }

  for (let s = 8; s < edge; s++) {
    if (!reserved[s * dim + 6]) {
      reserved[s * dim + 6] = 1;
      mat[s * dim + 6] = (s + 1) % 2;
    }
    if (!reserved[6 * dim + s]) {
      reserved[6 * dim + s] = 1;
      mat[6 * dim + s] = (s + 1) % 2;
    }
  }

  const fmtEdge = dim - 8;
  reserved[8 * dim + 8] = 1;
  for (let i = 0; i < 8; i++) {
    reserved[i * dim + 8] = 1;
    reserved[8 * dim + i] = 1;
    reserved[(fmtEdge + i) * dim + 8] = 1;
    reserved[8 * dim + fmtEdge + i] = 1;
  }

  if (ver >= 7) {
    const vEdge = dim - 11;
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 3; x++) {
        reserved[(vEdge + x) * dim + y] = 1;
        reserved[y * dim + vEdge + x] = 1;
      }
    }
  }

  let byteIdx = 0;
  let col = dim - 1;
  let dir = -1;
  let bitIdx = 7;
  while (byteIdx < cw.byteLength && col >= 0) {
    if (col === 6) col--;
    for (let row = 0; row < dim; row++) {
      for (let d = 0; d < 2; d++) {
        const c = col - d;
        const r = dir === -1 ? dim - row - 1 : row;
        if (reserved[r * dim + c]) continue;
        mat[r * dim + c] = (cw[byteIdx] >>> bitIdx) & 1;
        if (bitIdx-- === 0) {
          bitIdx = 7;
          if (++byteIdx >= cw.byteLength) break;
        }
      }
      if (byteIdx >= cw.byteLength) break;
    }
    dir = -dir;
    col -= 2;
  }

  const maskFns = [
    (r: number, c: number) => ((r + c) & 1) === 0,
    (r: number) => (r & 1) === 0,
    (_r: number, c: number) => c % 3 === 0,
    (r: number, c: number) => (r + c) % 3 === 0,
    (r: number, c: number) => ((((r / 2) | 0) + ((c / 3) | 0)) & 1) === 0,
    (r: number, c: number) => ((r * c) & 1) + ((r * c) % 3) === 0,
    (r: number, c: number) => (((((r * c) & 1) + ((r * c) % 3)) & 1)) === 0,
    (r: number, c: number) => ((((r * c) % 3) + ((r + c) & 1)) & 1) === 0,
  ];

  const applyMask = (arr: Uint8Array, maskIdx: number) => {
    const fn = maskFns[maskIdx];
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        const idx = r * dim + c;
        if (!reserved[idx] && fn(r, c)) arr[idx] ^= 1;
      }
    }
  };

  const penalty = (arr: Uint8Array) => {
    let score = 0;
    let dark = 0;
    for (let r = 0; r < dim; r++) {
      let runH = 1;
      let runV = 1;
      let patH = 0;
      let patV = 0;
      for (let c = 0; c < dim; c++) {
        const hIdx = r * dim + c;
        const vIdx = c * dim + r;
        dark += arr[hIdx];
        if (c > 0) {
          if (arr[hIdx - 1] === arr[hIdx]) runH++;
          else { if (runH >= 5) score += runH - 2; runH = 1; }
          if (arr[vIdx - dim] === arr[vIdx]) runV++;
          else { if (runV >= 5) score += runV - 2; runV = 1; }
        }
        if (r < dim - 1 && c < dim - 1 && arr[hIdx] === arr[hIdx + 1] && arr[hIdx] === arr[hIdx + dim] && arr[hIdx] === arr[hIdx + dim + 1]) {
          score += 3;
        }
        patH = ((patH << 1) & 2047) | arr[hIdx];
        patV = ((patV << 1) & 2047) | arr[vIdx];
        if (c >= 10) {
          if (patH === 1488 || patH === 93) score += 40;
          if (patV === 1488 || patV === 93) score += 40;
        }
      }
      if (runH >= 5) score += runH - 2;
      if (runV >= 5) score += runV - 2;
    }
    const diff = 100 * Math.abs(dark / arr.byteLength - 0.5);
    return score + 10 * Math.floor(diff / 5);
  };

  let bestScore = Infinity;
  let bestMask = 0;
  const trial = new Uint8Array(mat.byteLength);
  for (let m = 0; m <= 7; m++) {
    trial.set(mat);
    applyMask(trial, m);
    const p = penalty(trial);
    if (p < bestScore) {
      bestScore = p;
      bestMask = m;
    }
  }
  applyMask(mat, bestMask);

  const fmtData = ((ecLevel << 3) | bestMask) << 10;
  let remFmt = fmtData;
  for (let i = 0; i < 5; i++) {
    if (remFmt & (1 << (14 - i))) remFmt ^= 1335 << (4 - i);
  }
  const fmt = 21522 ^ (remFmt | fmtData);
  let bit = 14;
  for (let i = 0; i < 6; i++) mat[8 * dim + i] = (fmt >> bit--) & 1;
  mat[8 * dim + 7] = (fmt >> bit--) & 1;
  mat[8 * dim + 8] = (fmt >> bit--) & 1;
  mat[7 * dim + 8] = (fmt >> bit--) & 1;
  for (let i = 0; i < 6; i++) mat[(5 - i) * dim + 8] = (fmt >> bit--) & 1;
  bit = 14;
  for (let i = 0; i < 7; i++) mat[(dim - 1 - i) * dim + 8] = (fmt >> bit--) & 1;
  mat[(dim - 8) * dim + 8] = 1;
  for (let i = 0; i < 8; i++) mat[8 * dim + dim - 8 + i] = (fmt >> bit--) & 1;

  if (ver >= 7) {
    const vData = ver << 12;
    let remVer = vData;
    for (let i = 0; i < 6; i++) {
      if (remVer & (1 << (17 - i))) remVer ^= 7973 << (5 - i);
    }
    const verInfo = remVer | vData;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const b = (verInfo >>> (3 * i + j)) & 1;
        mat[(dim - 11 + j) * dim + i] = b;
        mat[i * dim + dim - 11 + j] = b;
      }
    }
  }

  return mat;
}

export function generateQrMatrix(content: string): { size: number; modules: Uint8Array } {
  const bytes = new TextEncoder().encode(content);
  const modules = buildQrModules(bytes, 0);
  const size = Math.round(Math.sqrt(modules.byteLength));
  return { size, modules };
}
