/**
 * P1 设计内核 · BOM 与造价估算
 */
import { RULES } from './rules.js';

export function buildBOM({ input, geo, layout, beam, upright }) {
  const p = RULES.prices;
  const items = [];
  const push = (item) => {
    items.push({ totalWeight: 0, cost: 0, note: '', ...item });
  };

  // 1) 立柱（按重量计价）
  const uprightUnitWeight = (upright.massPerM * layout.rackHeight) / 1000;
  push({
    key: 'upright',
    name: '立柱',
    spec: `${upright.label} · H=${Math.round(layout.rackHeight)} mm`,
    qty: layout.uprights,
    unit: '根',
    unitWeight: uprightUnitWeight,
    totalWeight: uprightUnitWeight * layout.uprights,
    unitPrice: p.uprightPerKg,
    pricing: 'weight',
    cost: uprightUnitWeight * layout.uprights * p.uprightPerKg
  });

  // 2) 横梁（按重量计价）
  const beamUnitWeight = (beam.massPerM * geo.beamLength) / 1000;
  push({
    key: 'beam',
    name: '横梁',
    spec: `${beam.label} · L=${Math.round(geo.beamLength)} mm`,
    qty: layout.beams,
    unit: '根',
    unitWeight: beamUnitWeight,
    totalWeight: beamUnitWeight * layout.beams,
    unitPrice: p.beamPerKg,
    pricing: 'weight',
    cost: beamUnitWeight * layout.beams * p.beamPerKg
  });

  // 3) 框架斜撑组件（每个立柱片按高度设置斜撑道数）
  const braceUnitLength = 2 * geo.rackDepth + Math.sqrt(geo.rackDepth ** 2 + geo.levelPitch ** 2); // mm
  const braceUnitWeight = (braceUnitLength / 1000) * p.braceAngleSteelPerM;
  const braceQty = layout.totalFrames * layout.braceTiers;
  push({
    key: 'brace',
    name: '框架斜撑组件',
    spec: `L40×4 角钢 · 每片 ${layout.braceTiers} 道`,
    qty: braceQty,
    unit: '组',
    unitWeight: braceUnitWeight,
    totalWeight: braceUnitWeight * braceQty,
    unitPrice: p.bracePerKg,
    pricing: 'weight',
    cost: braceUnitWeight * braceQty * p.bracePerKg
  });

  // 4) 附件（计件）
  const anchors = layout.uprights * p.anchorsPerUpright;
  push({
    key: 'anchor',
    name: '地脚膨胀螺栓',
    spec: 'M12 × 120',
    qty: anchors,
    unit: '套',
    unitPrice: p.anchorBoltPerSet,
    pricing: 'piece',
    cost: anchors * p.anchorBoltPerSet
  });

  const pins = layout.beams * p.safetyPinsPerBeam;
  push({
    key: 'safetyPin',
    name: '横梁安全销',
    spec: '弹簧销 φ8',
    qty: pins,
    unit: '个',
    unitPrice: p.safetyPinUnit,
    pricing: 'piece',
    cost: pins * p.safetyPinUnit
  });

  const protectors = layout.blocks * p.protectorsPerBlock;
  push({
    key: 'protector',
    name: '立柱防撞护栏',
    spec: 'L 型 400 mm',
    qty: protectors,
    unit: '个',
    unitPrice: p.protectorUnit,
    pricing: 'piece',
    cost: protectors * p.protectorUnit
  });

  if (layout.needsTopTie) {
    const ties = layout.rows * p.topTiesPerRow;
    push({
      key: 'topTie',
      name: '顶部拉结件',
      spec: '连墙/排间拉杆（高宽比 > 6 必配）',
      qty: ties,
      unit: '处',
      unitPrice: p.topTieUnit,
      pricing: 'piece',
      cost: ties * p.topTieUnit
    });
  }

  const totalWeight = items.reduce((s, it) => s + it.totalWeight, 0); // kg（仅钢材）
  const totalCost = items.reduce((s, it) => s + it.cost, 0); // 元
  return {
    items,
    totalWeight,
    totalCost,
    currency: p.currency,
    steelWeight: totalWeight,
    costPerPosition: totalCost / layout.positions,
    steelPerPosition: totalWeight / layout.positions
  };
}

/** BOM → CSV 文本（带 UTF-8 BOM，便于 Excel 直接打开） */
export function bomToCSV(bom) {
  const header = ['序号', '名称', '规格', '数量', '单位', '单重(kg)', '总重(kg)', '单价(元)', '计价方式', '合价(元)', '备注'];
  const rows = bom.items.map((it, i) => [
    i + 1,
    it.name,
    it.spec,
    it.qty,
    it.unit,
    it.unitWeight ? it.unitWeight.toFixed(2) : '—',
    it.totalWeight ? it.totalWeight.toFixed(2) : '—',
    it.unitPrice.toFixed(2),
    it.pricing === 'weight' ? '元/kg' : '元/件',
    it.cost.toFixed(2),
    it.note || ''
  ]);
  const tail = [
    ['', '合计', '', '', '', '', bom.totalWeight.toFixed(2), '', '', bom.totalCost.toFixed(2), `单托位造价 ${bom.costPerPosition.toFixed(1)} 元/托`]
  ];
  const esc = (v) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [header, ...rows, ...tail].map((r) => r.map(esc).join(',')).join('\r\n');
}
