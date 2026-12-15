/**
 * P1 设计内核 · 方案枚举、截面匹配与多目标择优
 * 设计原则：确定性、可复现、无随机数；相同输入必得相同排序与造价。
 */
import { RULES } from './rules.js';
import { validateInput, deriveGeometry, buildLayout } from './layout.js';
import { beamLibrary, uprightLibrary } from './sections.js';
import { checkBeam, checkUpright, evaluateChecks, strengthUtilization } from './mechanics.js';
import { buildBOM } from './bom.js';

export const FAIL_CODES = {
  INVALID_INPUT: 'INVALID_INPUT',
  NO_BAYS: 'NO_BAYS',
  NO_LAYOUT: 'NO_LAYOUT',
  NO_SECTION: 'NO_SECTION'
};

function makeFailure(code, reason, details = [], partial = {}) {
  return { ok: false, code, reason, details, ...partial };
}

/** 主入口：给定需求，返回可行方案集合 */
export function optimize(rawInput) {
  const validation = validateInput(rawInput);
  if (!validation.ok) {
    return makeFailure(FAIL_CODES.INVALID_INPUT, '输入参数未通过校验', validation.errors);
  }
  const input = validation.input;
  const geo = deriveGeometry(input);

  if (geo.baysPerRow < 1) {
    return makeFailure(
      FAIL_CODES.NO_BAYS,
      `库区长度 ${input.warehouse.length} mm 放不下一组横梁（横梁长 ${geo.beamLength} mm + 两端立柱/余量）`,
      [`单跨横梁长度 = ${input.palletsPerBay}×${input.pallet.length} + ${(input.palletsPerBay + 1)}×100 = ${geo.beamLength} mm`],
      { geo }
    );
  }
  if (geo.maxLevels < 1) {
    return makeFailure(
      FAIL_CODES.NO_LAYOUT,
      `库区净高 ${input.warehouse.clearHeight} mm 不足以布置一层货架（至少需 ${RULES.geometry.baseBeamTop + input.pallet.height + RULES.geometry.topReserve + RULES.geometry.ceilingMargin} mm）`,
      [],
      { geo }
    );
  }
  if (geo.maxBlocks < 1) {
    return makeFailure(
      FAIL_CODES.NO_LAYOUT,
      `库区进深 ${input.warehouse.depth} mm 在通道 ${geo.aisleWidth} mm 下放不下一个双排货架区块（需 ${2 * geo.rackDepth + 2 * geo.aisleWidth + 2 * RULES.geometry.wallSideMargin} mm）`,
      [],
      { geo }
    );
  }

  const maxPositions = geo.maxBlocks * 2 * geo.baysPerRow * geo.maxLevels * input.palletsPerBay;
  if (maxPositions < input.targetPositions) {
    return makeFailure(
      FAIL_CODES.NO_LAYOUT,
      `空间极限仅能布置 ${maxPositions} 个库位，低于目标 ${input.targetPositions} 托`,
      [
        `最多 ${geo.maxBlocks} 个双排区块 × 2 排 × ${geo.baysPerRow} 组/排 × ${geo.maxLevels} 层 × ${input.palletsPerBay} 托/组 = ${maxPositions} 托`,
        '建议：降低目标库位数、缩短通道宽度（更换搬运设备）、提高净高或扩大库区'
      ],
      { geo, maxPositions }
    );
  }

  const beams = beamLibrary();
  const uprights = uprightLibrary();
  const pref = RULES.preferences[input.preference];
  let layoutsEvaluated = 0;
  let combosEvaluated = 0;
  let feasibleLayouts = 0;
  const allCandidates = [];
  const skippedReasons = [];

  for (let blocks = 1; blocks <= geo.maxBlocks; blocks++) {
    for (let levels = 1; levels <= geo.maxLevels; levels++) {
      const layout = buildLayout(input, geo, blocks, levels);
      if (layout.positions < input.targetPositions) continue;
      layoutsEvaluated++;

      // 对每个布局：评估全部 梁×柱 组合，保留可行组合
      const feasibleForLayout = [];
      for (const beam of beams) {
        const beamResult = checkBeam(beam, geo, input);
        for (const upright of uprights) {
          combosEvaluated++;
          const uprightResult = checkUpright(upright, geo, input, layout);
          if (!beamResult.ok || !uprightResult.ok) continue;
          const maxUtil = strengthUtilization(beamResult, uprightResult);
          // 安全冗余偏好要求利用率低于软上限；若布局本身无低利用率组合则该布局不进入候选
          if (maxUtil > pref.utilSoftCap + 1e-9) continue;
          const bom = buildBOM({ input, geo, layout, beam, upright });
          feasibleForLayout.push({ beam, upright, beamResult, uprightResult, maxUtil, bom });
        }
      }
      if (!feasibleForLayout.length) {
        skippedReasons.push({ key: layout.key, reason: '无满足利用率上限的梁柱截面组合' });
        continue;
      }
      // 每个布局只保留造价最低的组合（同一布局下方案差异仅来自截面升级，由偏好软上限控制）
      feasibleForLayout.sort((a, b) => a.bom.totalCost - b.bom.totalCost);
      const best = feasibleForLayout[0];
      feasibleLayouts++;
      allCandidates.push(makeCandidate({ input, geo, layout, ...best, pref }));
    }
  }

  if (!allCandidates.length) {
    return makeFailure(
      FAIL_CODES.NO_SECTION,
      '存在几何可行的布局，但标准截面库内没有满足强度/稳定/利用率要求的截面组合',
      skippedReasons.slice(0, 8).map((s) => `${s.key}：${s.reason}`),
      { geo }
    );
  }

  // 评分：造价 × (1 + 安全权重 × 最大利用率²)
  for (const c of allCandidates) {
    c.score = c.bom.totalCost * (1 + pref.safetyWeight * c.maxUtil ** 2);
  }
  const byScore = [...allCandidates].sort((a, b) => a.score - b.score || a.bom.totalCost - b.bom.totalCost);
  const byCost = [...allCandidates].sort((a, b) => a.bom.totalCost - b.bom.totalCost || a.maxUtil - b.maxUtil);
  const bySafety = [...allCandidates].sort((a, b) => a.maxUtil - b.maxUtil || a.bom.totalCost - b.bom.totalCost);

  const schemes = [];
  const used = new Set();
  const take = (candidate, tag, label) => {
    if (!candidate || used.has(candidate.layout.key + '|' + candidate.beam.id + '|' + candidate.upright.id)) return null;
    const scheme = { ...candidate, tag, label, rank: schemes.length + 1 };
    schemes.push(scheme);
    used.add(candidate.layout.key + '|' + candidate.beam.id + '|' + candidate.upright.id);
    return scheme;
  };
  take(byScore[0], 'recommended', pref.key === 'cost' ? '成本优先推荐' : pref.key === 'safety' ? '安全冗余推荐' : '均衡推荐');
  take(byCost[0], 'cheapest', '成本最低');
  take(bySafety[0], 'safest', '安全裕度最高');
  // 补足至 3 个（若有更多不同布局方案）
  for (const c of byScore) {
    if (schemes.length >= 3) break;
    take(c, 'alternative', '备选方案');
  }

  return {
    ok: true,
    input,
    geo,
    preference: pref,
    schemes,
    summary: {
      layoutsEvaluated,
      combosEvaluated,
      feasibleLayouts,
      totalFeasibleSchemes: allCandidates.length,
      maxPositions,
      skipped: skippedReasons.length
    }
  };
}

function makeCandidate({ input, geo, layout, beam, upright, beamResult, uprightResult, maxUtil, bom, pref }) {
  const checks = evaluateChecks({ input, geo, layout, beam, beamResult, upright, uprightResult });
  const warnings = [];
  if (layout.needsTopTie) {
    warnings.push(`整架高宽比 ${layout.heightDepthRatio.toFixed(2)} 超过 6.0：已计入顶部拉结件，安装时须可靠连墙/排间拉结`);
  }
  if (maxUtil > 0.9) {
    warnings.push(`最大承载力利用率 ${(maxUtil * 100).toFixed(0)}%，安全裕度偏低，建议结合厂家载荷表复核`);
  }
  const positionsUtil = layout.positions / input.targetPositions;
  const volume = input.warehouse.length * input.warehouse.depth * input.warehouse.clearHeight;
  const cargoVolume = layout.positions * input.pallet.length * input.pallet.width * input.pallet.height;
  return {
    id: `${layout.key}-${beam.id}-${upright.id}`,
    layout,
    beam,
    upright,
    beamResult,
    uprightResult,
    maxUtil,
    checks,
    warnings,
    bom,
    metrics: {
      positions: layout.positions,
      targetPositions: input.targetPositions,
      targetRatio: positionsUtil,
      blocks: layout.blocks,
      rows: layout.rows,
      baysPerRow: layout.baysPerRow,
      levels: layout.levels,
      rackHeight: layout.rackHeight,
      usedLength: layout.usedLength,
      usedDepth: layout.usedDepth,
      floorUtilization: (layout.usedLength * layout.usedDepth) / (input.warehouse.length * input.warehouse.depth),
      volumeUtilization: cargoVolume / volume,
      steelWeight: bom.totalWeight,
      totalCost: bom.totalCost,
      costPerPosition: bom.costPerPosition,
      steelPerPosition: bom.steelPerPosition,
      heightDepthRatio: layout.heightDepthRatio,
      maxUtil
    }
  };
}
