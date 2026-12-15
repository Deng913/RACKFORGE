/**
 * P1 设计内核 · 截面特性与稳定系数
 * 所有公式为简化工程模型，输入输出均为 SI 派生单位（mm、N、MPa）。
 */
import { RULES } from './rules.js';

/** 冷弯 C 型横梁截面特性（忽略卷边与圆角） */
export function beamProps(section) {
  const { id, label, h, b, t } = section;
  const A = t * (h + 2 * b); // mm²
  const I = (t * h ** 3) / 12 + 2 * (b * t * (h / 2 - t / 2) ** 2); // mm⁴
  const W = I / (h / 2); // mm³
  const massPerM = (A * 1e-6) * RULES.steel.density; // kg/m
  const webArea = (h - 2 * t) * t; // mm²
  return { id, label, h, b, t, A, I, W, massPerM, webArea };
}

/** 矩形冷弯空心立柱截面特性（取弱轴） */
export function uprightProps(section) {
  const { id, label, h, b, t } = section;
  const hi = h - 2 * t;
  const bi = b - 2 * t;
  const A = h * b - hi * bi; // mm²
  const Ix = (b * h ** 3 - bi * hi ** 3) / 12;
  const Iy = (h * b ** 3 - hi * bi ** 3) / 12;
  const Imin = Math.min(Ix, Iy);
  const i = Math.sqrt(Imin / A); // 回转半径 mm
  const massPerM = (A * 1e-6) * RULES.steel.density;
  return { id, label, h, b, t, A, Imin, i, massPerM };
}

/**
 * GB 50017-2017 b 类截面轴心受压稳定系数 φ
 * λn = (λ/π)·√(fy/E)
 */
export function stabilityFactor(lambda, fy = RULES.steel.fy, E = RULES.steel.E) {
  const ln = (lambda / Math.PI) * Math.sqrt(fy / E);
  if (ln <= 0.215) return 1 - 0.65 * ln * ln;
  const a2 = 0.965;
  const a3 = 0.300;
  const term = a2 + a3 * ln + ln * ln;
  const disc = Math.max(0, term * term - 4 * ln * ln);
  const phi = (term - Math.sqrt(disc)) / (2 * ln * ln);
  return Math.min(1, Math.max(0, phi));
}

export function beamLibrary() {
  return RULES.sections.beams.map(beamProps);
}

export function uprightLibrary() {
  return RULES.sections.uprights.map(uprightProps);
}

export function findBeam(id) {
  const s = RULES.sections.beams.find((x) => x.id === id);
  return s ? beamProps(s) : null;
}

export function findUpright(id) {
  const s = RULES.sections.uprights.find((x) => x.id === id);
  return s ? uprightProps(s) : null;
}
