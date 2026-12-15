/**
 * P1 设计内核 · 结构校核（简化静态模型）
 * 每个校核函数返回可追溯的中间量，供界面展示计算过程与评审智能体引用。
 */
import { RULES } from './rules.js';
import { stabilityFactor } from './sections.js';

/** 横梁：抗弯、抗剪、挠度 */
export function checkBeam(beam, geo, input) {
  const { gravity, dynamicFactor } = RULES.loads;
  const { f, E, shearAllow } = RULES.steel;
  const L = geo.beamLength; // mm，横梁计算跨度取净跨
  const G = input.pallet.weight * gravity; // 单托重力 N
  const Pk = (input.palletsPerBay * G) / 2; // 单根横梁承担的标准值荷载（两侧横梁均分）
  const Pd = Pk * dynamicFactor;
  const wk = Pk / L; // N/mm
  const wd = Pd / L;
  const M = (wd * L * L) / 8; // N·mm
  const V = (wd * L) / 2; // N
  const sigma = M / beam.W; // MPa
  const tau = V / beam.webArea; // MPa
  const delta = (5 * wk * L ** 4) / (384 * E * beam.I); // mm
  const deflLimit = L / RULES.limits.beamDeflectionRatio;
  const utilBend = sigma / f;
  const utilShear = tau / shearAllow;
  const utilDefl = delta / deflLimit;

  return {
    L,
    Pk,
    Pd,
    M,
    V,
    sigma,
    tau,
    delta,
    deflLimit,
    utilBend,
    utilShear,
    utilDefl,
    ok: utilBend <= 1 && utilShear <= 1 && utilDefl <= 1
  };
}

/** 立柱：轴压稳定 + 长细比 */
export function checkUpright(upright, geo, input, layout) {
  const { gravity, dynamicFactor, deadFactor, beamSelfWeightFactor } = RULES.loads;
  const { f, E, fy } = RULES.steel;
  // 最不利构件取内柱：内柱一侧受力为每层单托荷载/2（前后梁各半、左右跨对称）
  const payloadPerUpright = (layout.levels * input.palletsPerBay * input.pallet.weight * gravity) / 2;
  const selfWeight = upright.massPerM * (layout.rackHeight / 1000) * gravity;
  const N = dynamicFactor * payloadPerUpright * (1 + beamSelfWeightFactor) + deadFactor * selfWeight;
  const effectiveLength = geo.levelPitch; // 计算长度系数 K=1.0（层间横梁提供侧向支承）
  const lambda = effectiveLength / upright.i;
  const phi = stabilityFactor(lambda, fy, E);
  const capacity = phi * upright.A * f; // N
  const util = N / capacity;
  const slenderMax = RULES.limits.uprightSlendernessMax;

  return {
    payloadPerUpright,
    selfWeight,
    N,
    effectiveLength,
    lambda,
    phi,
    capacity,
    util,
    phiCurve: RULES.steel.phiCurve,
    slendernessOk: lambda <= slenderMax,
    ok: util <= 1 && lambda <= slenderMax
  };
}

/** 汇总所有校核项，返回面向界面的检查清单 */
export function evaluateChecks({ input, geo, layout, beam, beamResult, upright, uprightResult }) {
  const checks = [
    {
      id: 'beam-bend',
      rule: 'R-09',
      name: '横梁抗弯强度',
      value: beamResult.sigma,
      valueText: `${beamResult.sigma.toFixed(1)} MPa`,
      limitText: `≤ ${RULES.steel.f} MPa`,
      util: beamResult.utilBend,
      ok: beamResult.utilBend <= 1,
      calc: `M=${(beamResult.M / 1e6).toFixed(2)} kN·m，W=${(beam.W / 1e3).toFixed(1)} cm³`
    },
    {
      id: 'beam-defl',
      rule: 'R-10',
      name: '横梁挠度',
      valueText: `${beamResult.delta.toFixed(2)} mm`,
      limitText: `≤ L/${RULES.limits.beamDeflectionRatio} = ${beamResult.deflLimit.toFixed(1)} mm`,
      util: beamResult.utilDefl,
      ok: beamResult.utilDefl <= 1,
      calc: `δ=5w_kL⁴/(384EI)，I=${(beam.I / 1e4).toFixed(1)} cm⁴`
    },
    {
      id: 'beam-shear',
      rule: 'R-11',
      name: '横梁抗剪',
      valueText: `${beamResult.tau.toFixed(1)} MPa`,
      limitText: `≤ ${RULES.steel.shearAllow} MPa`,
      util: beamResult.utilShear,
      ok: beamResult.utilShear <= 1,
      calc: `V=${(beamResult.V / 1000).toFixed(2)} kN，τ=V/(h_w·t)`
    },
    {
      id: 'upright-stab',
      rule: 'R-12',
      name: '立柱稳定承载力',
      valueText: `${(uprightResult.N / 1000).toFixed(1)} kN`,
      limitText: `≤ φ·A·f = ${(uprightResult.capacity / 1000).toFixed(1)} kN`,
      util: uprightResult.util,
      ok: uprightResult.util <= 1,
      calc: `λ=${uprightResult.lambda.toFixed(1)}，φ=${uprightResult.phi.toFixed(3)}（b 类截面）`
    },
    {
      id: 'upright-slender',
      rule: 'R-12',
      name: '立柱长细比',
      valueText: `λ = ${uprightResult.lambda.toFixed(1)}`,
      limitText: `≤ ${RULES.limits.uprightSlendernessMax}`,
      util: uprightResult.lambda / RULES.limits.uprightSlendernessMax,
      ok: uprightResult.slendernessOk,
      calc: `计算长度取层间节距 ${uprightResult.effectiveLength} mm`
    }
  ];

  // 构造性与规范性检查（非承载力利用率的提示项）
  checks.push({
    id: 'height-depth',
    rule: 'R-13',
    name: '整架高宽比',
    valueText: `${layout.heightDepthRatio.toFixed(2)}`,
    limitText: `≤ ${RULES.limits.heightDepthRatioLimit.toFixed(1)}`,
    util: Math.min(1, layout.heightDepthRatio / RULES.limits.heightDepthRatioLimit),
    ok: true,
    warn: layout.needsTopTie,
    calc: layout.needsTopTie
      ? `H/D=${(layout.rackHeight / 1000).toFixed(2)}m/${(geo.rackDepth / 1000).toFixed(2)}m > 6，已自动计入顶部拉结件（${layout.rows * RULES.prices.topTiesPerRow} 处）`
      : '高宽比在 6.0 以内，无需顶部拉结'
  });
  checks.push({
    id: 'capacity',
    rule: 'R-08',
    name: '库位容量满足目标',
    valueText: `${layout.positions} 托`,
    limitText: `≥ ${input.targetPositions} 托`,
    util: Math.min(1.5, input.targetPositions / layout.positions),
    ok: layout.positions >= input.targetPositions,
    calc: `N_pos = ${layout.blocks}区块 × 2排 × ${layout.baysPerRow}组 × ${layout.levels}层 × ${input.palletsPerBay}托 = ${layout.positions}`
  });
  return checks;
}

/** 承载力类最大利用率（用于着色、排序与安全裕度） */
export function strengthUtilization(beamResult, uprightResult) {
  return Math.max(
    beamResult.utilBend,
    beamResult.utilDefl,
    beamResult.utilShear,
    uprightResult.util,
    uprightResult.lambda / RULES.limits.uprightSlendernessMax
  );
}
