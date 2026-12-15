/**
 * P2 交互前端 · 三维视口（Three.js + InstancedMesh）
 * 仅负责「按内核给出的布局渲染」，不参与任何几何/力学计算。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RULES } from '../core/rules.js';

const MM = 0.001;

const COLORS = {
  floor: 0x0e151d,
  grid: 0x1d2b3a,
  gridCenter: 0x2c4054,
  boundary: 0x3f556b,
  aisle: 0x6b5726,
  aisleLine: 0xd9a53a,
  upright: 0x6f86a0,
  beam: 0xf2a23a,
  brace: 0x4e6074,
  pallet: 0xa87a4b,
  load: 0xc39a68,
  topTie: 0x8a9bb0
};

const COLOR_STOPS = [
  [0.0, new THREE.Color(0x2bc48a)],
  [0.5, new THREE.Color(0x9ad14b)],
  [0.75, new THREE.Color(0xffc233)],
  [0.9, new THREE.Color(0xff7a3d)],
  [1.0, new THREE.Color(0xff4033)],
  [1.3, new THREE.Color(0xff2a2a)]
];

function stressColor(u, out) {
  const x = Math.max(0, Math.min(1.3, Number.isFinite(u) ? u : 0));
  for (let i = 1; i < COLOR_STOPS.length; i++) {
    if (x <= COLOR_STOPS[i][0]) {
      const [a0, c0] = COLOR_STOPS[i - 1];
      const [a1, c1] = COLOR_STOPS[i];
      const k = (x - a0) / (a1 - a0);
      return out.copy(c0).lerp(c1, k);
    }
  }
  return out.copy(COLOR_STOPS[COLOR_STOPS.length - 1][1]);
}

export function createViewport({ canvas, container, onPick }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0f15);
  scene.fog = new THREE.FogExp2(0x0a0f15, 0.0062);

  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 3000);
  camera.position.set(46, 36, 52);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.085;
  controls.maxPolarAngle = Math.PI / 2 - 0.035;
  controls.minDistance = 2.5;
  controls.maxDistance = 340;
  controls.zoomSpeed = 0.9;
  controls.screenSpacePanning = true;
  controls.target.set(0, 2, 0);

  // 灯光
  const hemi = new THREE.HemisphereLight(0xd9ecff, 0x0a0e14, 1.05);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1dd, 2.15);
  key.position.set(38, 62, 30);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x7fb3ff, 0.75);
  fill.position.set(-42, 26, -36);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffc46b, 0.45);
  rim.position.set(-10, 12, -50);
  scene.add(rim);

  const world = new THREE.Group();
  scene.add(world);

  const state = {
    scheme: null,
    input: null,
    geo: null,
    stress: false,
    explode: 0,
    pickables: [],
    palletInfo: [],
    dims: { L: 60, D: 40, H: 9, rackH: 5 },
    tween: null,
    raycaster: new THREE.Raycaster(),
    pointerDown: null
  };

  const tmpMatrix = new THREE.Matrix4();
  const tmpColor = new THREE.Color();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();

  function disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    group.clear();
  }

  function addBoxInstance(mesh, index, x, y, z, sx, sy, sz, rotX = 0) {
    tmpPos.set(x, y, z);
    tmpEuler.set(rotX, 0, 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
    mesh.setMatrixAt(index, tmpMatrix);
  }

  function setInstanceColors(mesh, colors) {
    for (let i = 0; i < colors.length; i++) mesh.setColorAt(i, colors[i]);
    mesh.instanceColor.needsUpdate = true;
  }

  function rebuild() {
    disposeGroup(world);
    state.pickables = [];
    state.palletInfo = [];
    const { scheme, input, geo } = state;
    if (!scheme || !input || !geo) return;

    const layout = scheme.layout;
    const g = RULES.geometry;
    const L = input.warehouse.length * MM;
    const D = input.warehouse.depth * MM;
    const H = input.warehouse.clearHeight * MM;
    const rackDepth = geo.rackDepth * MM;
    const aisle = geo.aisleWidth * MM;
    const beamLen = geo.beamLength * MM;
    const bayPitch = geo.bayPitch * MM;
    const upAlong = g.uprightAlongRow * MM;
    const baseBeamTop = g.baseBeamTop * MM;
    const topReserve = g.topReserve * MM;
    const palletW = input.pallet.length * MM;
    const palletD = input.pallet.width * MM;
    const palletH = input.pallet.height * MM;
    const gap = g.palletGap * MM;
    const explodeExtra = state.explode * 0.62; // 视觉层间展开量（m）
    const levelPitch = geo.levelPitch * MM + explodeExtra;
    const rackH = baseBeamTop + (layout.levels - 1) * levelPitch + palletH + topReserve;
    const usedLength = layout.usedLength * MM;
    const usedDepth = layout.usedDepth * MM;
    state.dims = { L, D, H, rackH };

    // ---------- 基础环境：地面、网格、边界、通道 ----------
    const floorGeo = new THREE.PlaneGeometry(L + 8, D + 8);
    const floorMat = new THREE.MeshStandardMaterial({ color: COLORS.floor, roughness: 0.96, metalness: 0.02 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    world.add(floor);

    const gridSize = Math.ceil(Math.max(L, D) * 1.12 / 2) * 2;
    const grid = new THREE.GridHelper(gridSize, Math.round(gridSize / 2), COLORS.gridCenter, COLORS.grid);
    grid.material.transparent = true;
    grid.material.opacity = 0.55;
    grid.position.y = 0.002;
    world.add(grid);

    // 仓库地坪边界
    const boundPts = [
      new THREE.Vector3(-L / 2, 0.01, -D / 2),
      new THREE.Vector3(L / 2, 0.01, -D / 2),
      new THREE.Vector3(L / 2, 0.01, D / 2),
      new THREE.Vector3(-L / 2, 0.01, D / 2)
    ];
    const boundLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(boundPts),
      new THREE.LineBasicMaterial({ color: COLORS.boundary, transparent: true, opacity: 0.85 })
    );
    world.add(boundLine);

    // 布局起点（在仓库内居中）
    const zAreaStart = -D / 2 + (D - usedDepth) / 2;
    const xAreaStart = -L / 2 + (L - usedLength) / 2;
    const xFirstFrame = xAreaStart + upAlong / 2;

    // 通道地面带及边线
    let cursorZ = zAreaStart + g.wallSideMargin * MM;
    const aisleMat = new THREE.MeshBasicMaterial({ color: COLORS.aisle, transparent: true, opacity: 0.3, depthWrite: false });
    const aisleEdgeMat = new THREE.MeshBasicMaterial({ color: COLORS.aisleLine, transparent: true, opacity: 0.6, depthWrite: false });
    const aisleSpans = [];
    for (let a = 0; a <= layout.blocks; a++) {
      const z0 = cursorZ;
      const aisleGeo = new THREE.PlaneGeometry(L - 0.4, aisle);
      const strip = new THREE.Mesh(aisleGeo, aisleMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.004, z0 + aisle / 2);
      world.add(strip);
      // 两侧警戒线
      for (const zz of [z0 + 0.045, z0 + aisle - 0.045]) {
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.4, 0.045), aisleEdgeMat);
        edge.rotation.x = -Math.PI / 2;
        edge.position.set(0, 0.006, zz);
        world.add(edge);
      }
      aisleSpans.push({ z0, z1: z0 + aisle });
      cursorZ += aisle;
      if (a < layout.blocks) cursorZ += 2 * rackDepth;
    }

    // ---------- 实例几何与材质 ----------
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const makeInstMaterial = (opts = {}) =>
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.18, ...opts });

    const rows = layout.rows;
    const frames = layout.framesPerRow;
    const bays = layout.baysPerRow;
    const levels = layout.levels;

    const uprightCount = rows * frames * 2;
    const beamCount = rows * bays * 2 * levels;
    const braceTiers = layout.braceTiers;
    const braceCount = rows * frames * braceTiers * 2; // 每道：1 斜撑 + 1 横撑
    const palletCount = layout.positions;

    const uprightMesh = new THREE.InstancedMesh(boxGeo.clone(), makeInstMaterial({ roughness: 0.5, metalness: 0.35 }), uprightCount);
    const beamMesh = new THREE.InstancedMesh(boxGeo.clone(), makeInstMaterial({ roughness: 0.5, metalness: 0.3 }), beamCount);
    const braceMesh = new THREE.InstancedMesh(boxGeo.clone(), makeInstMaterial({ roughness: 0.6, metalness: 0.25 }), braceCount);
    const palletMesh = new THREE.InstancedMesh(boxGeo.clone(), makeInstMaterial({ roughness: 0.9, metalness: 0.02 }), palletCount);
    const loadMesh = new THREE.InstancedMesh(boxGeo.clone(), makeInstMaterial({ roughness: 0.92, metalness: 0.0 }), palletCount);
    const topTieMesh = layout.needsTopTie
      ? new THREE.InstancedMesh(boxGeo.clone(), makeInstMaterial({ color: COLORS.topTie, roughness: 0.5, metalness: 0.3 }), rows)
      : null;

    const uprightColors = new Array(uprightCount);
    const beamColors = new Array(beamCount);
    const braceColors = new Array(braceCount).fill(new THREE.Color(COLORS.brace));
    const palletColors = new Array(palletCount).fill(new THREE.Color(COLORS.pallet));
    const loadColors = new Array(palletCount).fill(new THREE.Color(COLORS.load));

    const uprightInfos = new Array(uprightCount);
    const beamInfos = new Array(beamCount);
    const braceInfos = new Array(braceCount).fill(null);
    const palletInfos = new Array(palletCount);

    // 颜色（基色 / 应力色）
    const beamUtil = Math.max(scheme.beamResult.utilBend, scheme.beamResult.utilDefl, scheme.beamResult.utilShear);
    const uprightUtil = scheme.uprightResult.util;
    const baseUpright = new THREE.Color(COLORS.upright);
    const baseBeam = new THREE.Color(COLORS.beam);
    const baseBrace = new THREE.Color(COLORS.brace);
    const basePallet = new THREE.Color(COLORS.pallet);
    const baseLoad = new THREE.Color(COLORS.load);
    const stressBeam = stressColor(beamUtil, new THREE.Color());
    const stressUpright = stressColor(uprightUtil, new THREE.Color());
    const stressOn = state.stress;

    // ---------- 逐构件布置 ----------
    let ui = 0;
    let bi = 0;
    let bri = 0;
    let pi = 0;
    const frameX = (i) => xFirstFrame + i * bayPitch;

    // 每个区块内两排的 Z 坐标（背靠背布置）
    const blockRowsZ = [];
    {
      let z = zAreaStart + g.wallSideMargin * MM + aisle;
      for (let b = 0; b < layout.blocks; b++) {
        // 两排背靠背
        blockRowsZ.push([z + rackDepth / 2, z + rackDepth + rackDepth / 2]);
        z += 2 * rackDepth + aisle;
      }
    }

    const rowLabel = (rowIndex) => `第${Math.floor(rowIndex / 2) + 1}区块·${rowIndex % 2 === 0 ? '前' : '后'}排`;

    for (let block = 0; block < layout.blocks; block++) {
      const rowZs = blockRowsZ[block];
      for (let r = 0; r < 2; r++) {
        const rowIndex = block * 2 + r;
        const rowZ = rowZs[r];
        const frontZ = rowZ + rackDepth / 2 - 0.035;
        const backZ = rowZ - rackDepth / 2 + 0.035;

        // 立柱
        for (let f = 0; f < frames; f++) {
          const fx = frameX(f);
          for (const uz of [frontZ, backZ]) {
            addBoxInstance(uprightMesh, ui, fx, rackH / 2, uz, upAlong, rackH, 0.07);
            uprightColors[ui] = stressOn ? stressUpright : baseUpright;
            uprightInfos[ui] = {
              kind: '立柱',
              code: scheme.upright.label,
              title: `立柱 ${scheme.upright.label}`,
              detail: `${rowLabel(rowIndex)} · 第${f + 1} 榀立柱片 · 高度 ${rackH.toFixed(2)} m`,
              metric: `轴压稳定利用率 ${(uprightUtil * 100).toFixed(0)}%`
            };
            // note: colors assigned after loop via array
            ui++;
          }
        }

        // 横梁 + 托盘（按层、组）
        for (let lv = 0; lv < levels; lv++) {
          const beamTopY = baseBeamTop + lv * levelPitch;
          const beamH = scheme.beam.h * MM;
          const beamB = Math.max(0.04, scheme.beam.b * MM);
          for (let by = 0; by < bays; by++) {
            const bayStartX = frameX(by) + upAlong / 2;
            const cx = bayStartX + beamLen / 2;
            for (const bz of [frontZ, backZ]) {
              addBoxInstance(beamMesh, bi, cx, beamTopY - beamH / 2, bz, beamLen, beamH, beamB);
              beamInfos[bi] = {
                kind: '横梁',
                code: scheme.beam.label,
                title: `横梁 ${scheme.beam.label}`,
                detail: `${rowLabel(rowIndex)} · 第${by + 1}组 · 第${lv + 1}层 · 跨度 ${Math.round(geo.beamLength)} mm`,
                metric: `抗弯 ${(scheme.beamResult.utilBend * 100).toFixed(0)}% · 挠度 ${(scheme.beamResult.utilDefl * 100).toFixed(0)}% · 抗剪 ${(scheme.beamResult.utilShear * 100).toFixed(0)}%`
              };
              bi++;
            }
            // 托盘货位
            for (let p = 0; p < input.palletsPerBay; p++) {
              const px = bayStartX + gap + palletW / 2 + p * (palletW + gap);
              const baseH = 0.14;
              const loadH = Math.max(0.08, palletH - baseH);
              // 托盘底座
              addBoxInstance(palletMesh, pi, px, beamTopY + baseH / 2, rowZ, palletW - 0.12, baseH, palletD - 0.12);
              palletColors[pi] = stressOn ? new THREE.Color(0x3a4654).lerp(new THREE.Color(0xa87a4b), 0.55) : basePallet.clone().offsetHSL(0, 0, (((pi * 37) % 11) - 5) * 0.008);
              // 货物（箱体错落一点，露出横梁与货架边界）
              addBoxInstance(loadMesh, pi, px, beamTopY + baseH + loadH / 2, rowZ, palletW - 0.24, loadH - 0.08, palletD - 0.24);
              loadColors[pi] = stressOn ? new THREE.Color(0x3a4654).lerp(new THREE.Color(0xc39a68), 0.5) : baseLoad.clone().offsetHSL(0, 0.01 * (((pi * 13) % 7) - 3), 0.028 * (((pi * 29) % 9) - 4));
              palletInfos[pi] = {
                kind: '托盘货位',
                code: `${palletW.toFixed(1)}×${palletD.toFixed(1)} m`,
                title: `托盘货位 · ${rowLabel(rowIndex)} 第${by + 1}组 第${lv + 1}层`,
                detail: `货物高度 ${input.pallet.height} mm（含托盘）· 单托 ${input.pallet.weight} kg`,
                metric: `设计荷载 ${(input.pallet.weight * RULES.loads.gravity / 1000).toFixed(1)} kN/托`
              };
              pi++;
            }
          }
        }

        // 框架斜撑（横撑 + 交替斜撑）
        const tierStep = (rackH - baseBeamTop) / braceTiers;
        const braceDepth = rackDepth - 0.12;
        for (let f = 0; f < frames; f++) {
          const fx = frameX(f);
          for (let t = 0; t < braceTiers; t++) {
            const y0 = baseBeamTop + t * tierStep;
            const y1 = y0 + tierStep;
            // 横撑
            addBoxInstance(braceMesh, bri, fx, y1, rowZ, 0.035, 0.035, braceDepth);
            braceInfos[bri] = { kind: '框架斜撑', code: 'L40×4', title: '框架横撑 L40×4 角钢', detail: `${rowLabel(rowIndex)} · 第${f + 1} 榀框架 · 第${t + 1} 道`, metric: `层间节距 ${Math.round(geo.levelPitch)} mm` };
            bri++;
            // 斜撑
            const diagLen = Math.sqrt(braceDepth * braceDepth + tierStep * tierStep);
            const sign = (t + f) % 2 === 0 ? 1 : -1;
            const angle = Math.atan2(-tierStep * sign, braceDepth);
            addBoxInstance(braceMesh, bri, fx, (y0 + y1) / 2, rowZ, 0.03, 0.03, diagLen, angle);
            braceInfos[bri] = null;
            bri++;
          }
        }
      }
    }

    // 顶部拉结件（高宽比 > 6 时）
    if (topTieMesh) {
      for (let rowIndex = 0; rowIndex < rows; rowIndex++) {
        const z = blockRowsZ[Math.floor(rowIndex / 2)][rowIndex % 2];
        addBoxInstance(topTieMesh, rowIndex, 0, rackH + 0.06, z, (L - 0.8), 0.06, 0.06);
      }
      topTieMesh.instanceMatrix.needsUpdate = true;
      world.add(topTieMesh);
    }

    // 写入颜色与矩阵
    for (let i = 0; i < uprightCount; i++) uprightColors[i] = stressOn ? stressUpright : baseUpright;
    for (let i = 0; i < beamCount; i++) beamColors[i] = stressOn ? stressBeam : baseBeam;
    setInstanceColors(uprightMesh, uprightColors);
    setInstanceColors(beamMesh, beamColors);
    setInstanceColors(braceMesh, braceColors);
    setInstanceColors(palletMesh, palletColors);
    setInstanceColors(loadMesh, loadColors);

    uprightMesh.instanceMatrix.needsUpdate = true;
    beamMesh.instanceMatrix.needsUpdate = true;
    braceMesh.instanceMatrix.needsUpdate = true;
    palletMesh.instanceMatrix.needsUpdate = true;
    loadMesh.instanceMatrix.needsUpdate = true;

    uprightMesh.userData.info = uprightInfos;
    beamMesh.userData.info = beamInfos;
    braceMesh.userData.info = braceInfos;
    palletMesh.userData.info = palletInfos;
    loadMesh.userData.info = palletInfos;

    uprightMesh.computeBoundingSphere();
    beamMesh.computeBoundingSphere();
    braceMesh.computeBoundingSphere();
    palletMesh.computeBoundingSphere();
    loadMesh.computeBoundingSphere();

    uprightMesh.frustumCulled = false;
    beamMesh.frustumCulled = false;
    braceMesh.frustumCulled = false;
    palletMesh.frustumCulled = false;
    loadMesh.frustumCulled = false;

    // 应力着色时降低货物不透明度，突出结构
    if (stressOn) {
      loadMesh.material.transparent = true;
      loadMesh.material.opacity = 0.22;
      loadMesh.material.depthWrite = false;
      palletMesh.material.transparent = true;
      palletMesh.material.opacity = 0.5;
      palletMesh.material.depthWrite = false;
    }

    world.add(uprightMesh, beamMesh, braceMesh, palletMesh, loadMesh);
    state.pickables = [uprightMesh, beamMesh, braceMesh, palletMesh, loadMesh];
    state.palletInfo = palletInfos;
    state.meshes = { uprightMesh, beamMesh, braceMesh, palletMesh, loadMesh };
  }

  // ---------- 相机视角 ----------
  function computeView(view) {
    const { L, D, H, rackH } = state.dims;
    const span = Math.max(L, D);
    const dist = span * 0.92 + Math.max(H, rackH) * 1.6 + 4;
    const ty = Math.min(rackH * 0.42, H * 0.45);
    const target = new THREE.Vector3(0, ty, 0);
    let pos;
    switch (view) {
      case 'front':
        pos = new THREE.Vector3(0, ty + rackH * 0.18, dist * 0.92);
        break;
      case 'side':
        pos = new THREE.Vector3(dist * 0.95, ty + rackH * 0.18, 0.001);
        break;
      case 'top':
        pos = new THREE.Vector3(0.001, dist * 1.02, 0.001);
        target.set(0, 0, 0);
        break;
      case 'iso':
      default:
        pos = new THREE.Vector3(dist * 0.6, dist * 0.46, dist * 0.66);
        break;
    }
    return { pos, target };
  }

  function setView(view, animate = true) {
    const { pos, target } = computeView(view);
    if (!animate) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      state.tween = null;
      return;
    }
    state.tween = {
      fromPos: camera.position.clone(),
      toPos: pos,
      fromTarget: controls.target.clone(),
      toTarget: target,
      t0: performance.now(),
      dur: 520
    };
  }

  // ---------- 公开方法 ----------
  function setScheme(scheme, input, geo, { resetCamera = true } = {}) {
    state.scheme = scheme;
    state.input = input;
    state.geo = geo;
    rebuild();
    if (resetCamera) setView('iso', true);
  }

  function setEmpty() {
    state.scheme = null;
    state.input = null;
    state.geo = null;
    disposeGroup(world);
    state.pickables = [];
    state.meshes = null;
  }

  function setStress(on) {
    if (state.stress === on) return;
    state.stress = on;
    rebuild();
  }

  function setExplode(v) {
    const next = Math.max(0, Math.min(1, v));
    if (Math.abs(next - state.explode) < 0.001) return;
    state.explode = next;
    rebuild();
  }

  // ---------- 交互：点击拾取 ----------
  function handlePointerDown(e) {
    state.pointerDown = { x: e.clientX, y: e.clientY, t: performance.now() };
  }

  function handlePointerUp(e) {
    const d = state.pointerDown;
    state.pointerDown = null;
    if (!d || !state.pickables.length) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (moved > 5 || performance.now() - d.t > 450) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    state.raycaster.setFromCamera(ndc, camera);
    const hits = state.raycaster.intersectObjects(state.pickables, false);
    if (!hits.length) {
      onPick?.(null);
      return;
    }
    const hit = hits[0];
    const info = hit.object.userData.info?.[hit.instanceId];
    onPick?.(info || null);
  }
  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointerup', handlePointerUp);

  // ---------- 尺寸自适应 ----------
  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();
  setView('iso', false);

  // ---------- 渲染循环 ----------
  let raf = 0;
  let lastT = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (state.tween) {
      const tw = state.tween;
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
      controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
      if (k >= 1) state.tween = null;
    }
    controls.update();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function dispose() {
    cancelAnimationFrame(raf);
    ro.disconnect();
    canvas.removeEventListener('pointerdown', handlePointerDown);
    canvas.removeEventListener('pointerup', handlePointerUp);
    controls.dispose();
    disposeGroup(world);
    renderer.dispose();
  }

  return {
    setScheme,
    setEmpty,
    setStress,
    setExplode,
    setView,
    dispose,
    getState: () => ({ stress: state.stress, explode: state.explode })
  };
}
