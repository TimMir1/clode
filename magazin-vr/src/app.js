import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ============================================================================
// 1. ЭКОНОМИКА «ЗАКУП + РАСХОДЫ + 1%»
// ============================================================================
const RAMP = [0.45, 0.60, 0.75, 0.88, 0.95, 1.00, 1.02, 1.05, 1.05, 1.08, 1.10, 1.15];
const DAYS = 30;
const ACQ = 0.014;          // эквайринг / СБП
const PACK = 0.006;         // пакеты, упаковка
const COURIER_COST = 180;
const VAT_RATE = 0.05;      // УСН, ставка 5% без вычетов
const VAT_LIMIT = 20000000; // порог освобождения от НДС на УСН в 2026
const USN_RATE = 0.15;      // УСН «доходы минус расходы»
const USN_MIN = 0.01;       // минимальный налог 1% от доходов
const POS_LIMIT = 320;      // чеков в день на одну кассу

const S = {
  priceMode: "auto", capMk: 25.0, devPct: 1.0, netMk: 34, gapPct: 8,
  offC: 250, onC: 50, cogsBasket: 750, monthIdx: 6,
  opex: 785000, shrinkPct: 2.5, riskBufPct: 0.5,
  delivMode: "client", taxMode: "auto",
  people: true, tags: true, wallH: 100, camMode: "walk", selectedObjId: null,
};

// coef — доля расходов, которую несёт категория (ниже = дешевле для покупателя)
// netCoef — наценка сети на эту категорию относительно её средней (условная оценка)
const SAMPLE_SKUS = [
  { id: "dairy",   title: "Молочная горка",      sku: "Молоко 2,5% (1 л)",       inCost: 73.80,  coef: 0.72, netCoef: 0.60, desc: "Соцтовар: закладываем меньше расходов. Но и сети держат на молоке низкую наценку" },
  { id: "bread",   title: "Хлебный стеллаж",     sku: "Батон нарезной (300 г)",  inCost: 36.90,  coef: 0.68, netCoef: 0.60, desc: "Ежедневный трафик-магнит, минимальная доля расходов" },
  { id: "veg",     title: "Овощной развал",      sku: "Картофель / томаты (кг)", inCost: 46.10,  coef: 1.05, netCoef: 1.25, desc: "Закуп у фермеров плюс учёт списаний скоропорта" },
  { id: "fruit",   title: "Фруктовый стеллаж",   sku: "Яблоки Голден (кг)",      inCost: 97.40,  coef: 1.05, netCoef: 1.25, desc: "Сезонные фрукты, обновление каждые 3–4 дня" },
  { id: "grocery", title: "Остров бакалеи",      sku: "Гречка / масло (уп)",     inCost: 61.50,  coef: 1.00, netCoef: 0.90, desc: "Сухой запас на 14 дней, низкие потери" },
  { id: "meat",    title: "Мясной шкаф",         sku: "Курица / яйцо С1",        inCost: 194.75, coef: 0.88, netCoef: 0.80, desc: "Охлаждённый белок, «Меркурий» и контроль холода" },
  { id: "deli_fr", title: "Колбасы и сыры",      sku: "Сыр полутвёрдый (200 г)", inCost: 148.60, coef: 1.15, netCoef: 1.10, desc: "Сбалансированное покрытие аренды и витрин" },
  { id: "freezer1",title: "Морозильный ларь",    sku: "Пельмени (800 г)",        inCost: 220.40, coef: 1.12, netCoef: 1.00, desc: "Два отдельных ларя по требованиям СанПиН" },
  { id: "freezer2",title: "Морозильный ларь 2",  sku: "Рыба с/м (кг)",           inCost: 310.00, coef: 1.10, netCoef: 1.00, desc: "Рыба и полуфабрикаты отдельно от готовой продукции" },
  { id: "drk_isl", title: "Напитки и кофе",      sku: "Кофе / вода / чай",       inCost: 215.25, coef: 1.25, netCoef: 1.30, desc: "Чуть выше доля расходов, у сетей наценка тут ещё выше" },
  { id: "house_sh",title: "Хозтовары и соусы",   sku: "Туалетная бумага / соусы",inCost: 76.90,  coef: 1.30, netCoef: 1.20, desc: "Бытовая категория с высокой оборачиваемостью" },
  { id: "pos",     title: "Кассовый узел",       sku: "ККТ + СБП + весы",        inCost: 0, coef: 1, netCoef: 1, desc: `Одна касса пропускает около ${POS_LIMIT} чеков в день` },
  { id: "pick_tbl",title: "Зона сборки онлайн",  sku: "Термотара + курьеры",     inCost: 0, coef: 1, netCoef: 1, desc: "Отдельный учёт онлайн-заказов и курьеров (180 ₽ за заказ)" },
  { id: "wh_racks",title: "Сухой склад",         sku: "Стеллажи 12 м²",          inCost: 0, coef: 1, netCoef: 1, desc: "Запас бакалеи и напитков на 1–2 недели" },
  { id: "cold_buf",title: "Приёмка и холод",     sku: "Холодильная камера",      inCost: 0, coef: 1, netCoef: 1, desc: "Приёмка товара, буфер охлаждёнки" },
  { id: "wc_box",  title: "Персонал и санузел",  sku: "10 м²",                   inCost: 0, coef: 1, netCoef: 1, desc: "Обязательная зона для смены продавцов" },
];

// Один месяц: что получится при выручке rev
function settle(rev, C, fixed, vatOn) {
  const varRate = ACQ + PACK + S.shrinkPct / 100 + S.riskBufPct / 100;
  const vat = vatOn ? rev * VAT_RATE / (1 + VAT_RATE) : 0;
  const inc = rev - vat;                       // доход для УСН без НДС
  const varCost = rev * varRate;
  const ebitda = inc - C - varCost - fixed;
  const usn = Math.max(inc * USN_MIN, Math.max(0, ebitda) * USN_RATE);
  const net = ebitda - usn;
  return { rev, vat, inc, varCost, ebitda, usn, net };
}

function vatOnFor(annualRev) {
  if (S.taxMode === "vat") return true;
  if (S.taxMode === "none") return false;
  return annualRev > VAT_LIMIT;
}

// Выручка, при которой после всех расходов и налогов в фонде остаётся ровно devPct%
function autoRevenue(C, fixed) {
  const dev = S.devPct / 100;
  const solve = vatOn => {
    let lo = C, hi = C * 4 + fixed * 4;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      const r = settle(mid, C, fixed, vatOn);
      if (r.net - dev * mid < 0) lo = mid; else hi = mid;
    }
    return hi;
  };
  let rev = solve(false);
  let vatOn = vatOnFor(rev * 12);
  if (vatOn) rev = solve(true);
  return { rev, vatOn };
}

function monthBase(trafficFactor) {
  const offC = Math.round(S.offC * trafficFactor);
  const onC = Math.round(S.onC * trafficFactor);
  const totC = Math.max(1, offC + onC);
  const C = DAYS * totC * S.cogsBasket;
  const deliv = S.delivMode === "subsidy" ? DAYS * onC * COURIER_COST : 0;
  return { offC, onC, totC, C, deliv, fixed: S.opex + deliv };
}

function calcEconomics() {
  const pct = RAMP[S.monthIdx - 1];
  const b = monthBase(pct);

  const auto = autoRevenue(b.C, b.fixed);
  let rev, vatOn;
  if (S.priceMode === "auto") { rev = auto.rev; vatOn = auto.vatOn; }
  else { rev = b.C * (1 + S.capMk / 100); vatOn = vatOnFor(rev * 12); }
  const r = settle(rev, b.C, b.fixed, vatOn);
  const actualMk = rev / b.C - 1;

  // Сравнение с сетью: сеть закупает дешевле на gapPct
  const chainCogs = S.cogsBasket / (1 + S.gapPct / 100);
  const checkSell = rev / (DAYS * b.totC);
  const checkNetSell = chainCogs * (1 + S.netMk / 100);
  const saveRub = checkNetSell - checkSell;
  const savePct = saveRub / checkNetSell;
  const breakEvenGap = S.cogsBasket * (1 + S.netMk / 100) / checkSell - 1;

  // Разгон: какая наценка честна в 1-й месяц и сколько дотировать, если держать целевую
  const full = monthBase(1);
  const fullAuto = autoRevenue(full.C, full.fixed);
  const tgtMk = S.priceMode === "auto" ? fullAuto.rev / full.C - 1 : S.capMk / 100;
  const m1 = monthBase(RAMP[0]);
  const m1HonestMk = autoRevenue(m1.C, m1.fixed).rev / m1.C - 1;
  let rampSubsidy = 0;
  RAMP.slice(0, 5).forEach(rp => {
    const mb = monthBase(rp);
    const mr = mb.C * (1 + tgtMk);
    const res = settle(mr, mb.C, mb.fixed, vatOnFor(mr * 12));
    if (res.net < 0) rampSubsidy += -res.net;
  });

  const tax = r.usn + r.vat;
  return {
    pct, ...b, vatOn, actualRev: rev, actualMk, autoMk: auto.rev / b.C - 1,
    varCost: r.varCost, usn: r.usn, vat: r.vat, tax, ebitda: r.ebitda, netAfterTax: r.net,
    fixedTotal: b.fixed, delivSubsidyMonthly: b.deliv,
    checkSell, checkNetSell, chainCogs, saveRub, savePct, breakEvenGap,
    rampSubsidy, m1HonestMk, tgtMk, m1C: m1.totC,
    shareGoods: b.C / rev, shareFixed: b.fixed / rev, shareVarTax: (r.varCost + tax) / rev,
    shareDev: Math.max(0, r.net) / rev, annRev: rev * 12,
  };
}

function skuPrices(spec, e) {
  const sellP = spec.inCost * (1 + e.actualMk * spec.coef);
  const devPart = sellP * (S.devPct / 100);
  const expPart = sellP - spec.inCost - devPart;
  const netP = spec.inCost / (1 + S.gapPct / 100) * (1 + (S.netMk / 100) * spec.netCoef);
  return { sellP, devPart, expPart, netP, diff: netP - sellP };
}

// ============================================================================
// 2. СЦЕНА
// ============================================================================
const mount = document.getElementById("vrCanvasMount");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x09131a);
scene.fog = new THREE.Fog(0x09131a, 14, 34);

const camera = new THREE.PerspectiveCamera(68, Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight), 0.05, 60);
const cameraRig = new THREE.Group();
cameraRig.add(camera);
scene.add(cameraRig);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
mount.appendChild(renderer.domElement);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.enabled = false;

scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.15));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
dirLight.position.set(5, 9, 4);
dirLight.target.position.set(5, 0, 4);
scene.add(dirLight.target);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
Object.assign(dirLight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
scene.add(dirLight);
const pLight1 = new THREE.PointLight(0x99f6e4, 0.85, 11); pLight1.position.set(3.0, 2.7, 3.0); scene.add(pLight1);
const pLight2 = new THREE.PointLight(0xe0f2fe, 0.75, 10); pLight2.position.set(7.8, 2.7, 4.0); scene.add(pLight2);

const groundOutside = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ color: 0x0b151c, roughness: 0.95 }));
groundOutside.rotation.x = -Math.PI / 2;
groundOutside.position.set(5, -0.01, 4);
groundOutside.receiveShadow = true;
scene.add(groundOutside);

const floorZones = [
  { x: 0,    z: 0,   w: 6.33, d: 6.0, col: 0x182b36 },
  { x: 0,    z: 6.0, w: 6.0,  d: 2.0, col: 0x201d38 },
  { x: 6.0,  z: 5.5, w: 4.0,  d: 2.5, col: 0x1e262c },
  { x: 6.33, z: 2.2, w: 3.67, d: 3.3, col: 0x2a2319 },
  { x: 6.33, z: 0,   w: 3.67, d: 2.2, col: 0x152736 },
];
const teleportFloors = [groundOutside];
floorZones.forEach(z => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.d), new THREE.MeshStandardMaterial({ color: z.col, roughness: 0.8 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(z.x + z.w / 2, 0.002, z.z + z.d / 2);
  m.receiveShadow = true;
  scene.add(m);
  teleportFloors.push(m);
});
groundOutside.userData.floor = true;
teleportFloors.forEach(m => { m.userData.floor = true; });

const grid = new THREE.GridHelper(10, 10, 0x2dd4bf, 0x1e3a47);
grid.position.set(5, 0.006, 4);
grid.material.opacity = 0.25; grid.material.transparent = true;
scene.add(grid);

// --- Коллизии: прямоугольники в плане (X/Z)
const obstacles = [];
function addObstacle(x, z, w, d) { obstacles.push({ x0: x, x1: x + w, z0: z, z1: z + d }); }
const BODY_R = 0.2;
function canStand(x, z) {
  if (x < -3 || x > 13 || z < -4 || z > 7.8) return false;
  for (const o of obstacles) {
    if (x > o.x0 - BODY_R && x < o.x1 + BODY_R && z > o.z0 - BODY_R && z < o.z1 + BODY_R) return false;
  }
  return true;
}

// --- Стены
const wallGroup = new THREE.Group();
scene.add(wallGroup);
const wallMeshes = [];
const wallMat = new THREE.MeshStandardMaterial({ color: 0x223440, roughness: 0.85 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.3, roughness: 0.1 });
const partMat = new THREE.MeshStandardMaterial({ color: 0x2b414f, roughness: 0.8 });
function addWall(x, z, w, d, h = 2.9, mat = wallMat, y0 = 0, solid = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x + w / 2, y0 + h / 2, z + d / 2);
  mesh.castShadow = true; mesh.receiveShadow = true;
  wallGroup.add(mesh);
  wallMeshes.push(mesh);
  if (solid) addObstacle(x, z, w, d);
}
addWall(0, 7.92, 10, 0.08);      // задняя
addWall(9.92, 0, 0.08, 8);       // правая
addWall(0, 0, 0.08, 8);          // левая
addWall(0, 0, 2.0, 0.08);        // фасад слева от входа
addWall(3.6, 0, 6.4, 0.08);      // фасад справа от входа
addWall(2.0, 0, 1.6, 0.06, 0.45, glassMat, 2.45, false); // стеклянная фрамуга над входом
addWall(6.3, 0, 0.08, 4.4, 2.9, partMat);    // зал | склад (проход z 4.4..5.5)
addWall(1.6, 5.96, 4.4, 0.08, 2.7, partMat); // зал | сборка (проход x 0..1.6)
addWall(5.96, 5.5, 0.08, 2.5, 2.9, partMat); // сборка | персонал

const lampMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
const lampGeo = new THREE.BoxGeometry(1.4, 0.05, 0.14);
for (const lx of [2.5, 5.0, 8.0]) for (const lz of [2.0, 5.0]) {
  const bar = new THREE.Mesh(lampGeo, lampMat);
  bar.position.set(lx, 2.86, lz);
  wallGroup.add(bar);
}

// ============================================================================
// 3. ОБОРУДОВАНИЕ, ТОВАРЫ (инстансинг для Quest), ТАБЛО
// ============================================================================
const interactables = [];
const shelfTagMeshes = [];
const matCache = new Map();
function stdMat(color, alpha) {
  const key = color + "_" + (alpha ?? 1);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, transparent: alpha != null, opacity: alpha ?? 1 }));
  }
  return matCache.get(key);
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);

// Мелкие товары копим и потом рисуем одним InstancedMesh на цвет
const propBatches = new Map();
function addProp(x, y, z, w, h, d, color, alpha) {
  const key = color + "_" + (alpha ?? 1);
  if (!propBatches.has(key)) propBatches.set(key, { color, alpha, mats: [] });
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2), new THREE.Quaternion(), new THREE.Vector3(w, h, d));
  propBatches.get(key).mats.push(m);
}
function flushProps() {
  for (const { color, alpha, mats } of propBatches.values()) {
    const im = new THREE.InstancedMesh(unitBox, stdMat(color, alpha), mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.receiveShadow = true;
    scene.add(im);
  }
}

function makeEquip(id, x, z, w, h, d, color, propsFn) {
  const base = new THREE.Mesh(unitBox, stdMat(color));
  base.scale.set(w, h, d);
  base.position.set(x + w / 2, h / 2, z + d / 2);
  base.castShadow = true; base.receiveShadow = true;
  base.userData.equipId = id;
  scene.add(base);
  interactables.push(base);
  addObstacle(x, z, w, d);
  if (propsFn) propsFn(x, z, w, h, d);
}

makeEquip("dairy", 0.4, 5.25, 2.5, 2.0, 0.7, 0x1e3a5f, (x, z, w) => {
  addProp(x + 0.08, 0.35, z - 0.02, w - 0.16, 1.45, 0.02, 0x38bdf8, 0.3);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 10; i++)
    addProp(x + 0.14 + i * 0.23, 0.42 + s * 0.44, z + 0.08, 0.14, 0.24, 0.14, [0xf8fafc, 0x7dd3fc, 0xfef08a][s]);
});
makeEquip("meat", 3.05, 5.25, 1.3, 2.0, 0.7, 0x3b1d2e, (x, z) => {
  addProp(x + 0.08, 0.35, z - 0.02, 1.14, 1.45, 0.02, 0xfb7185, 0.3);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) addProp(x + 0.14 + i * 0.26, 0.45 + s * 0.42, z + 0.12, 0.2, 0.12, 0.25, 0xfda4af);
});
makeEquip("deli_fr", 4.5, 5.25, 1.3, 2.0, 0.7, 0x3a2618, (x, z) => {
  addProp(x + 0.08, 0.35, z - 0.02, 1.14, 1.45, 0.02, 0xf97316, 0.3);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) addProp(x + 0.15 + i * 0.25, 0.45 + s * 0.42, z + 0.12, 0.16, 0.2, 0.2, 0xfdba74);
});
makeEquip("freezer1", 5.45, 3.85, 0.75, 0.9, 1.25, 0x1e3a8a, (x, z) => addProp(x + 0.05, 0.9, z + 0.06, 0.65, 0.03, 1.13, 0x93c5fd, 0.55));
makeEquip("freezer2", 5.45, 2.45, 0.75, 0.9, 1.25, 0x1d4ed8, (x, z) => addProp(x + 0.05, 0.9, z + 0.06, 0.65, 0.03, 1.13, 0xbfdbfe, 0.55));
makeEquip("veg", 4.1, 0.45, 1.8, 1.05, 0.8, 0x166534, (x, z) => {
  for (let i = 0; i < 4; i++) addProp(x + 0.1 + i * 0.42, 1.05, z + 0.08, 0.36, 0.16, 0.64, i % 2 ? 0xef4444 : 0x22c55e);
});
makeEquip("fruit", 4.1, 1.45, 1.8, 1.05, 0.8, 0x3f6212, (x, z) => {
  for (let i = 0; i < 4; i++) addProp(x + 0.1 + i * 0.42, 1.05, z + 0.08, 0.36, 0.16, 0.64, i % 2 ? 0xfacc15 : 0xf97316);
});
makeEquip("bread", 5.4, 0.45, 0.8, 1.65, 1.4, 0x78350f, (x, z) => {
  for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) addProp(x - 0.02, 0.5 + s * 0.38, z + 0.15 + i * 0.28, 0.45, 0.14, 0.2, 0xfbbf24);
});
makeEquip("grocery", 1.9, 2.75, 2.6, 1.55, 0.78, 0x78350f, (x, z) => {
  for (let s = 0; s < 3; s++) for (let i = 0; i < 8; i++) addProp(x + 0.1 + i * 0.3, 0.3 + s * 0.4, z - 0.02, 0.22, 0.24, 0.82, i % 2 ? 0xf59e0b : 0xfde68a);
});
makeEquip("drk_isl", 1.9, 3.95, 2.6, 1.55, 0.78, 0x4c1d95, (x, z) => {
  for (let s = 0; s < 3; s++) for (let i = 0; i < 8; i++) addProp(x + 0.1 + i * 0.3, 0.3 + s * 0.4, z - 0.02, 0.22, 0.26, 0.82, i % 2 ? 0xc084fc : 0x38bdf8);
});
makeEquip("house_sh", 0.35, 3.2, 0.65, 1.6, 1.7, 0x115e59, (x, z) => {
  for (let s = 0; s < 3; s++) addProp(x + 0.5, 0.35 + s * 0.4, z + 0.15, 0.2, 0.24, 1.4, 0x2dd4bf);
});
makeEquip("pos", 0.35, 1.15, 1.1, 1.0, 1.45, 0x881337, (x, z) => {
  addProp(x + 0.35, 1.0, z + 0.55, 0.35, 0.28, 0.08, 0x0f172a);
  addProp(x + 0.38, 1.04, z + 0.52, 0.29, 0.20, 0.02, 0x38bdf8);
});
makeEquip("pick_tbl", 1.2, 6.55, 2.6, 0.92, 0.9, 0x581c87, (x, z) => {
  addProp(x + 0.2, 0.92, z + 0.2, 0.4, 0.35, 0.4, 0xa855f7);
  addProp(x + 0.8, 0.92, z + 0.2, 0.4, 0.35, 0.4, 0x2dd4bf);
});
makeEquip("wh_racks", 7.1, 2.6, 2.4, 2.1, 2.2, 0x78350f, null);
makeEquip("cold_buf", 7.2, 0.45, 2.2, 1.6, 1.2, 0x0369a1, null);
makeEquip("wc_box",   6.8, 6.0,  2.8, 1.9, 1.6, 0x334155, null);
flushProps();

function canvasPlane(cw, ch, pw, ph, opts = {}) {
  const cv = document.createElement("canvas");
  cv.width = cw; cv.height = ch;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph),
    new THREE.MeshBasicMaterial({ map: tex, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!opts.transparent }));
  return { cv, ctx: cv.getContext("2d"), tex, mesh };
}

// Большое табло «Открытая экономика» — на левой стене над кассой, видно от входа
const truth = canvasPlane(1024, 512, 2.7, 1.35);
truth.mesh.position.set(0.1, 2.15, 1.85);
truth.mesh.rotation.y = Math.PI / 2;
scene.add(truth.mesh);

// Табло рисков — на перегородке склада, над морозильными ларями
const risk = canvasPlane(800, 480, 2.8, 1.68);
risk.mesh.position.set(6.27, 1.8, 3.2);
risk.mesh.rotation.y = -Math.PI / 2;
scene.add(risk.mesh);

// Вывеска над входом (снаружи)
const sign = canvasPlane(768, 160, 3.2, 0.67);
(() => {
  const c = sign.ctx;
  c.fillStyle = "#064e3b"; c.fillRect(0, 0, 768, 160);
  c.strokeStyle = "#2dd4bf"; c.lineWidth = 8; c.strokeRect(6, 6, 756, 148);
  c.fillStyle = "#ffffff"; c.font = "bold 46px sans-serif"; c.textAlign = "center";
  c.fillText("НАРОДНЫЙ МАГАЗИН", 384, 74);
  c.fillStyle = "#6ee7b7"; c.font = "bold 28px sans-serif";
  c.fillText("ЧЕСТНАЯ ЦЕНА: ЗАКУП + РАСХОДЫ + 1%", 384, 126);
  sign.tex.needsUpdate = true;
})();
sign.mesh.position.set(2.8, 2.62, -0.05);
sign.mesh.rotation.y = Math.PI; // смотрит на улицу (−Z)
scene.add(sign.mesh);

// Ценники над полками
const TAG_SPECS = [
  { id: "dairy",   x: 1.65, y: 2.3,  z: 5.15, ry: Math.PI },
  { id: "meat",    x: 3.7,  y: 2.3,  z: 5.15, ry: Math.PI },
  { id: "deli_fr", x: 5.15, y: 2.3,  z: 5.15, ry: Math.PI },
  { id: "veg",     x: 4.0,  y: 1.55, z: 0.85, ry: -Math.PI / 2 },
  { id: "fruit",   x: 4.0,  y: 1.55, z: 1.85, ry: -Math.PI / 2 },
  { id: "bread",   x: 5.3,  y: 2.0,  z: 1.15, ry: -Math.PI / 2 },
  { id: "grocery", x: 3.2,  y: 1.95, z: 2.7,  ry: Math.PI },
  { id: "drk_isl", x: 3.2,  y: 1.95, z: 3.9,  ry: Math.PI },
  { id: "freezer1",x: 5.35, y: 1.3,  z: 4.45, ry: -Math.PI / 2 },
  { id: "house_sh",x: 1.1,  y: 1.95, z: 4.05, ry: Math.PI / 2 },
];
TAG_SPECS.forEach(sp => {
  const t = canvasPlane(440, 240, 0.95, 0.52, { double: true });
  t.mesh.position.set(sp.x, sp.y, sp.z);
  t.mesh.rotation.y = sp.ry;
  t.mesh.userData = { equipId: sp.id, canvas: t.cv, tex: t.tex };
  scene.add(t.mesh);
  shelfTagMeshes.push(t.mesh);
  interactables.push(t.mesh);
});

// --- ПУЛЬТ у входа: меняет модель прямо в VR
const PANEL_W = 1024, PANEL_H = 700;
const panel = canvasPlane(PANEL_W, PANEL_H, 1.25, 0.855);
panel.mesh.position.set(3.5, 1.3, 2.2);
panel.mesh.lookAt(2.5, 1.3, 1.0);
panel.mesh.userData.panel = true;
scene.add(panel.mesh);
interactables.push(panel.mesh);
const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.9, 12), stdMat(0x334155));
stand.position.set(3.5, 0.45, 2.2);
scene.add(stand);
addObstacle(3.35, 2.05, 0.3, 0.3);
let panelButtons = [];

// --- Карточка ценника в VR (висит в мире перед полкой)
const vrHud = canvasPlane(640, 380, 0.84, 0.5, { transparent: true });
vrHud.mesh.visible = false;
vrHud.mesh.renderOrder = 10;
vrHud.mesh.material.depthTest = false;
scene.add(vrHud.mesh);

// --- Покупатели
const peopleGroup = new THREE.Group();
scene.add(peopleGroup);
const agents = [];
const bodyGeo = new THREE.CylinderGeometry(0.16, 0.18, 1.25, 10);
const headGeo = new THREE.SphereGeometry(0.14, 10, 10);
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, stdMat(i < 10 ? 0x38bdf8 : 0xc084fc));
  body.position.y = 0.65;
  const head = new THREE.Mesh(headGeo, stdMat(0xf1f5f9));
  head.position.y = 1.45;
  g.add(body, head);
  peopleGroup.add(g);
  agents.push({ g, t: i / 12, speed: 0.04 + (i % 4) * 0.008, isCourier: i >= 10, lane: i % 2 });
}

// ============================================================================
// 4. ОТРИСОВКА ТАБЛО И ИНТЕРФЕЙСА
// ============================================================================
const fmtRub = n => Math.round(n).toLocaleString("ru-RU") + " ₽";
const fmtMln = n => (n / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " млн ₽";
const pct1 = x => (x * 100).toFixed(1) + "%";

function redraw3DBoards(e) {
  const c = truth.ctx;
  c.fillStyle = "#081720"; c.fillRect(0, 0, 1024, 512);
  c.strokeStyle = "#2dd4bf"; c.lineWidth = 8; c.strokeRect(8, 8, 1008, 496);
  c.fillStyle = "#99f6e4"; c.font = "bold 34px sans-serif"; c.textAlign = "left";
  c.fillText("ОТКРЫТАЯ ЭКОНОМИКА «НАРОДНОГО»", 36, 56);
  c.fillStyle = "#94a3b8"; c.font = "24px sans-serif";
  c.fillText(`Поток: ${e.totC} чеков/день · расходы ${fmtRub(S.opex)}/мес · месяц ${S.monthIdx} · ${e.vatOn ? "с НДС 5%" : "без НДС"}`, 36, 94);

  const bx = 36, by = 120, bw = 952, bh = 56;
  const w1 = bw * e.shareGoods;
  const w3 = Math.max(10, bw * e.shareDev);
  const w2 = Math.max(0, bw - w1 - w3);
  c.fillStyle = "#0284c7"; c.fillRect(bx, by, w1, bh);
  c.fillStyle = "#d97706"; c.fillRect(bx + w1, by, w2, bh);
  c.fillStyle = "#10b981"; c.fillRect(bx + w1 + w2, by, w3, bh);
  c.strokeStyle = "#fff"; c.lineWidth = 2; c.strokeRect(bx, by, bw, bh);
  c.fillStyle = "#fff"; c.font = "bold 22px sans-serif"; c.textAlign = "center";
  c.fillText(`Товар ${pct1(e.shareGoods)}`, bx + w1 / 2, by + 36);
  if (w2 > 150) c.fillText(`Расходы и налоги ${pct1(e.shareFixed + e.shareVarTax)}`, bx + w1 + w2 / 2, by + 36);

  c.textAlign = "left";
  c.fillStyle = "#0f2532"; c.fillRect(36, 200, 460, 280);
  c.strokeStyle = "#38bdf8"; c.lineWidth = 3; c.strokeRect(36, 200, 460, 280);
  c.fillStyle = "#7dd3fc"; c.font = "bold 24px sans-serif"; c.fillText("КУДА ИДЁТ ВАШ ЧЕК:", 56, 238);
  c.fillStyle = "#e2e8f0"; c.font = "22px sans-serif";
  const perC = DAYS * e.totC;
  c.fillText(`• Закуп + логистика: ${fmtRub(S.cogsBasket)}`, 56, 278);
  c.fillText(`• Аренда, зарплаты, свет: +${fmtRub(e.fixedTotal / perC)}`, 56, 312);
  c.fillText(`• Списания, эквайринг, налоги: +${fmtRub((e.varCost + e.tax) / perC)}`, 56, 346);
  c.fillText(`• Фонд новых магазинов: ${e.netAfterTax >= 0 ? "+" : ""}${fmtRub(e.netAfterTax / perC)}`, 56, 380);
  c.fillStyle = "#fde047"; c.font = "bold 28px sans-serif";
  c.fillText(`Наценка ${pct1(e.actualMk)} → чек ${fmtRub(e.checkSell)}`, 56, 444);

  const pos = e.saveRub >= 0;
  c.fillStyle = pos ? "#063b2c" : "#450a18"; c.fillRect(528, 200, 460, 280);
  c.strokeStyle = pos ? "#10b981" : "#f43f5e"; c.lineWidth = 3; c.strokeRect(528, 200, 460, 280);
  c.fillStyle = pos ? "#6ee7b7" : "#fda4af"; c.font = "bold 24px sans-serif";
  c.fillText("ВЫГОДА ДЛЯ ПОКУПАТЕЛЯ:", 550, 238);
  c.fillStyle = "#e2e8f0"; c.font = "22px sans-serif";
  c.fillText(`Сеть (наценка ${S.netMk}%, закуп −${S.gapPct}%):`, 550, 278);
  c.fillText(`${fmtRub(e.checkNetSell)}`, 550, 308);
  c.fillText(`Народный магазин: ${fmtRub(e.checkSell)}`, 550, 342);
  c.fillStyle = pos ? "#34d399" : "#fb7185"; c.font = "bold 36px sans-serif";
  c.fillText(pos ? `Экономия ${fmtRub(e.saveRub)}` : `Дороже на ${fmtRub(-e.saveRub)}`, 550, 398);
  c.fillStyle = "#cbd5e1"; c.font = "21px sans-serif";
  c.fillText(pos ? `≈ ${fmtRub(e.saveRub * 30)} в месяц на семью` : "Нужно больше чеков или закуп дешевле", 550, 446);
  truth.tex.needsUpdate = true;

  const rc = risk.ctx;
  rc.fillStyle = "#1a1412"; rc.fillRect(0, 0, 800, 480);
  rc.strokeStyle = "#f59e0b"; rc.lineWidth = 6; rc.strokeRect(6, 6, 788, 468);
  rc.fillStyle = "#fcd34d"; rc.font = "bold 28px sans-serif"; rc.textAlign = "left";
  rc.fillText("СКРЫТЫЕ РИСКИ МОДЕЛИ «РАСХОДЫ + 1%»", 28, 50);
  const lines = [
    [`1. Месяц 1: честная наценка ${pct1(e.m1HonestMk)}`, `   держать ${pct1(e.tgtMk)} с 1-го дня → дотация ${fmtRub(e.rampSubsidy)}`],
    [`2. Закуп дороже сети на ${S.gapPct}%`, `   выгода исчезает при разнице > ${pct1(Math.max(0, e.breakEvenGap))}`],
    [`3. Оборот ${fmtMln(e.annRev)}/год`, e.vatOn ? "   выше 20 млн → НДС 5% уже в цене" : (e.annRev > VAT_LIMIT ? "   НДС обязателен, но ОТКЛЮЧЁН!" : "   ниже порога НДС")],
    [`4. Списания +1% или поломка ≈ весь фонд +${S.devPct}%`, `   буфер на поломки: ${S.riskBufPct}%`],
    [`5. Касса: ${e.totC} из ${POS_LIMIT} чеков/день`, S.delivMode === "client" ? "   доставку оплачивает заказчик" : "   зал дотирует онлайн-доставку!"],
  ];
  let y = 98;
  lines.forEach(([a, b]) => {
    rc.fillStyle = "#f8fafc"; rc.font = "23px sans-serif"; rc.fillText(a, 28, y);
    rc.fillStyle = "#94a3b8"; rc.font = "19px sans-serif"; rc.fillText(b, 28, y + 27);
    y += 70;
  });
  risk.tex.needsUpdate = true;

  shelfTagMeshes.forEach(mesh => {
    const spec = SAMPLE_SKUS.find(s => s.id === mesh.userData.equipId);
    if (!spec || spec.inCost <= 0) return;
    const ctx = mesh.userData.canvas.getContext("2d");
    const p = skuPrices(spec, e);
    ctx.fillStyle = "#0b1922"; ctx.fillRect(0, 0, 440, 240);
    ctx.strokeStyle = p.diff >= 0 ? "#2dd4bf" : "#f43f5e"; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 432, 232);
    ctx.fillStyle = "#99f6e4"; ctx.font = "bold 26px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(spec.sku, 18, 38);
    ctx.fillStyle = "#cbd5e1"; ctx.font = "20px sans-serif";
    ctx.fillText(`Закуп + доставка: ${spec.inCost.toFixed(2)} ₽`, 18, 76);
    ctx.fillText(`Расходы и налоги: +${p.expPart.toFixed(2)} ₽`, 18, 104);
    ctx.fillText(`Фонд ${S.devPct}%: +${p.devPart.toFixed(2)} ₽`, 18, 132);
    ctx.fillStyle = "#fde047"; ctx.font = "bold 38px sans-serif";
    ctx.fillText(`${p.sellP.toFixed(2)} ₽`, 18, 196);
    ctx.fillStyle = p.diff >= 0 ? "#34d399" : "#fb7185"; ctx.font = "bold 21px sans-serif";
    ctx.fillText(`Сеть ≈ ${p.netP.toFixed(0)} ₽`, 230, 176);
    ctx.fillText(p.diff >= 0 ? `дешевле на ${p.diff.toFixed(0)} ₽` : `дороже на ${(-p.diff).toFixed(0)} ₽`, 230, 204);
    mesh.userData.tex.needsUpdate = true;
  });

  drawPanel(e);
}

// --- Пульт (кнопки рисуются на canvas, нажатие — по UV-координате луча)
function drawPanel(e) {
  const c = panel.ctx;
  panelButtons = [];
  c.fillStyle = "#0a1820"; c.fillRect(0, 0, PANEL_W, PANEL_H);
  c.strokeStyle = "#2dd4bf"; c.lineWidth = 8; c.strokeRect(6, 6, PANEL_W - 12, PANEL_H - 12);
  c.fillStyle = "#99f6e4"; c.font = "bold 40px sans-serif"; c.textAlign = "left";
  c.fillText("ПУЛЬТ МОДЕЛИ", 36, 62);
  c.fillStyle = "#94a3b8"; c.font = "24px sans-serif";
  c.fillText("Наведи луч и нажми курок", 400, 60);

  const btn = (x, y, w, h, label, act, on = false) => {
    c.fillStyle = on ? "#0f766e" : "#1e293b"; c.fillRect(x, y, w, h);
    c.strokeStyle = on ? "#5eead4" : "#475569"; c.lineWidth = 3; c.strokeRect(x, y, w, h);
    c.fillStyle = "#f1f5f9"; c.font = "bold 30px sans-serif"; c.textAlign = "center";
    c.fillText(label, x + w / 2, y + h / 2 + 11);
    c.textAlign = "left";
    panelButtons.push({ x, y, w, h, act });
  };
  const row = (y, label, value, dec, inc) => {
    c.fillStyle = "#e2e8f0"; c.font = "28px sans-serif"; c.fillText(label, 36, y + 44);
    btn(560, y, 90, 64, "−", dec);
    c.fillStyle = "#7dd3fc"; c.font = "bold 32px sans-serif"; c.textAlign = "center";
    c.fillText(value, 760, y + 44); c.textAlign = "left";
    btn(870, y, 90, 64, "+", inc);
  };
  row(96, "Покупателей в день", String(S.offC), () => setVal("offC", S.offC - 20, 80, 500), () => setVal("offC", S.offC + 20, 80, 500));
  row(176, "Месяц разгона", `${S.monthIdx} (${Math.round(RAMP[S.monthIdx - 1] * 100)}%)`, () => setVal("monthIdx", S.monthIdx - 1, 1, 12), () => setVal("monthIdx", S.monthIdx + 1, 1, 12));
  row(256, "Закуп дороже сети", `${S.gapPct}%`, () => setVal("gapPct", S.gapPct - 2, 0, 25), () => setVal("gapPct", S.gapPct + 2, 0, 25));

  c.fillStyle = "#e2e8f0"; c.font = "28px sans-serif"; c.fillText("НДС", 36, 380);
  btn(250, 336, 230, 64, "Авто 20 млн", () => setSeg("taxMode", "auto"), S.taxMode === "auto");
  btn(495, 336, 220, 64, "Без НДС", () => setSeg("taxMode", "none"), S.taxMode === "none");
  btn(730, 336, 230, 64, "НДС 5%", () => setSeg("taxMode", "vat"), S.taxMode === "vat");
  c.fillStyle = "#e2e8f0"; c.fillText("Цена", 36, 460);
  btn(250, 416, 345, 64, "Расходы + 1%", () => setSeg("priceMode", "auto"), S.priceMode === "auto");
  btn(615, 416, 345, 64, `Фикс ${S.capMk}%`, () => setSeg("priceMode", "cap"), S.priceMode === "cap");

  const pos = e.saveRub >= 0;
  c.fillStyle = pos ? "#063b2c" : "#450a18"; c.fillRect(36, 508, PANEL_W - 72, 160);
  c.fillStyle = "#fde047"; c.font = "bold 34px sans-serif";
  c.fillText(`Наценка ${pct1(e.actualMk)} · чек ${fmtRub(e.checkSell)}`, 60, 556);
  c.fillStyle = pos ? "#34d399" : "#fb7185"; c.font = "bold 34px sans-serif";
  c.fillText(pos ? `Дешевле сети на ${fmtRub(e.saveRub)} (${pct1(e.savePct)})` : `Дороже сети на ${fmtRub(-e.saveRub)}`, 60, 604);
  c.fillStyle = e.netAfterTax >= 0 ? "#a7f3d0" : "#fda4af"; c.font = "28px sans-serif";
  c.fillText(`Фонд развития: ${fmtRub(e.netAfterTax)} в месяц`, 60, 648);
  panel.tex.needsUpdate = true;
}

function setVal(key, v, min, max) {
  S[key] = Math.max(min, Math.min(max, v));
  const map = { offC: "inOffC", monthIdx: "inMonth", gapPct: "inGap" };
  if (map[key]) document.getElementById(map[key]).value = S[key];
  refreshUI();
}
function setSeg(key, val) {
  S[key] = val;
  syncSegButtons();
  refreshUI();
}
function syncSegButtons() {
  const groups = { priceModeGroup: ["pm", S.priceMode], delivModeGroup: ["dm", S.delivMode], taxGroup: ["tx", S.taxMode] };
  for (const [id, [attr, val]] of Object.entries(groups)) {
    document.querySelectorAll(`#${id} .seg-b`).forEach(b => b.classList.toggle("active", b.dataset[attr] === val));
  }
  document.getElementById("capMarkupWrap").style.display = S.priceMode === "cap" ? "block" : "none";
}
function pressPanel(uv) {
  const px = uv.x * PANEL_W, py = (1 - uv.y) * PANEL_H;
  const b = panelButtons.find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (b) { b.act(); return true; }
  return false;
}

function drawVRCard(id, e) {
  const spec = SAMPLE_SKUS.find(s => s.id === id);
  if (!spec) return false;
  const c = vrHud.ctx;
  c.clearRect(0, 0, 640, 380);
  c.fillStyle = "rgba(8, 18, 26, 0.95)"; c.fillRect(0, 0, 640, 380);
  c.strokeStyle = "#2dd4bf"; c.lineWidth = 6; c.strokeRect(4, 4, 632, 372);
  c.fillStyle = "#99f6e4"; c.font = "bold 32px sans-serif"; c.textAlign = "left";
  c.fillText(spec.title, 26, 50);
  c.fillStyle = "#cbd5e1"; c.font = "22px sans-serif";
  c.fillText(spec.sku, 26, 84);
  if (spec.inCost > 0) {
    const p = skuPrices(spec, e);
    c.fillText(`Закуп + доставка: ${spec.inCost.toFixed(2)} ₽`, 26, 134);
    c.fillText(`Расходы магазина и налоги: +${p.expPart.toFixed(2)} ₽`, 26, 168);
    c.fillText(`Фонд новых магазинов (${S.devPct}%): +${p.devPart.toFixed(2)} ₽`, 26, 202);
    c.fillStyle = "#fde047"; c.font = "bold 40px sans-serif";
    c.fillText(`${p.sellP.toFixed(2)} ₽`, 26, 268);
    c.fillStyle = p.diff >= 0 ? "#34d399" : "#fb7185"; c.font = "bold 28px sans-serif";
    c.fillText(`Сеть ≈ ${p.netP.toFixed(0)} ₽ · ${p.diff >= 0 ? "дешевле" : "дороже"} на ${Math.abs(p.diff).toFixed(0)} ₽`, 26, 316);
  } else {
    wrapText(c, spec.desc, 26, 140, 590, 30);
    c.fillStyle = "#fde047"; c.font = "bold 30px sans-serif";
    c.fillText(`Поток сейчас: ${e.totC} чеков/день`, 26, 270);
  }
  c.fillStyle = "#64748b"; c.font = "18px sans-serif";
  c.fillText("Боковая кнопка (grip) — закрыть", 26, 360);
  vrHud.tex.needsUpdate = true;
  return true;
}
function wrapText(c, text, x, y, maxW, lh) {
  let line = "";
  for (const w of text.split(" ")) {
    const t = line ? line + " " + w : w;
    if (c.measureText(t).width > maxW && line) { c.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  if (line) c.fillText(line, x, y);
}

let eco = calcEconomics();

function refreshUI() {
  eco = calcEconomics();
  const $ = id => document.getElementById(id);
  $("vCapMk").textContent = S.capMk.toFixed(1) + "%";
  $("vDevPct").textContent = S.devPct.toFixed(1) + "%";
  $("vNetMk").textContent = S.netMk + "%";
  $("vGap").textContent = S.gapPct + "%";
  $("vOffC").textContent = S.offC;
  $("vOnC").textContent = S.onC;
  $("vCogsBasket").textContent = S.cogsBasket + " ₽";
  $("vMonth").textContent = `Мес ${S.monthIdx} (${Math.round(eco.pct * 100)}%)`;
  $("vOpex").textContent = fmtRub(S.opex);
  $("vShrink").textContent = S.shrinkPct.toFixed(1) + "%";
  $("vRiskBuf").textContent = S.riskBufPct.toFixed(1) + "%";
  $("vWallMode").textContent = S.wallH === 100 ? "Полный зал" : S.wallH + "%";
  $("lblModeTag").textContent = S.priceMode === "auto" ? "Расходы + " + S.devPct + "%" : `Фикс ${S.capMk}%`;

  const mkEl = $("hudMk");
  mkEl.textContent = pct1(eco.actualMk) + (eco.vatOn ? " (с НДС)" : "");
  mkEl.className = "v " + (eco.actualMk * 100 <= S.netMk - 5 ? "ok" : "warn");
  const svEl = $("hudSave");
  svEl.textContent = eco.saveRub >= 0 ? `−${fmtRub(eco.saveRub)} за чек` : `дороже на ${fmtRub(-eco.saveRub)}`;
  svEl.className = "v " + (eco.saveRub >= 0 ? "ok" : "bad");
  const fEl = $("hudFund");
  fEl.textContent = (eco.netAfterTax >= 0 ? "+" : "") + fmtRub(eco.netAfterTax) + "/мес";
  fEl.className = "v " + (eco.netAfterTax >= 0 ? "ok" : "bad");
  const nEl = $("hudNet");
  if (eco.netAfterTax < 0) {
    $("hudNetK").textContent = "Дотация собственника";
    nEl.textContent = fmtRub(-eco.netAfterTax) + "/мес"; nEl.className = "v bad";
  } else {
    $("hudNetK").textContent = "Выручка в месяц";
    nEl.textContent = fmtRub(eco.actualRev); nEl.className = "v";
  }

  const heroCard = $("heroCard"), heroBig = $("heroSaveBig"), heroSub = $("heroSaveSub");
  heroCard.classList.toggle("neg", eco.saveRub < 0);
  if (eco.saveRub >= 0) {
    heroBig.textContent = `Дешевле сети на ${fmtRub(eco.saveRub)} (−${pct1(eco.savePct)})`;
    heroBig.style.color = "#6ee7b7";
    heroSub.innerHTML = `Чек в «Народном»: <b>${fmtRub(eco.checkSell)}</b>, в обычной сети <b>${fmtRub(eco.checkNetSell)}</b>.<br>При 30 покупках в месяц семья экономит <b>≈${fmtRub(eco.saveRub * 30)}</b>, за год <b>≈${fmtRub(eco.saveRub * 365)}</b>.`;
  } else {
    heroBig.textContent = `Дороже сети на ${fmtRub(-eco.saveRub)}`;
    heroBig.style.color = "#fda4af";
    heroSub.innerHTML = `Чек <b>${fmtRub(eco.checkSell)}</b> против <b>${fmtRub(eco.checkNetSell)}</b> в сети.<br>Помогут: больше покупателей, закуп дешевле (сейчас +${S.gapPct}% к сети) или ниже аренда.`;
  }
  const sg = eco.shareGoods * 100, sd = eco.shareDev * 100, se = Math.max(0, 100 - sg - sd);
  $("rubBar").innerHTML = `<div style="width:${sg}%;background:#38bdf8;"></div><div style="width:${se}%;background:#f59e0b;"></div><div style="width:${Math.max(0.8, sd)}%;background:#10b981;"></div>`;
  $("rubLegend").innerHTML = `<span>Товар ${sg.toFixed(1)}%</span><span>Расходы и налоги ${se.toFixed(1)}%</span><span>Фонд ${sd.toFixed(1)}%</span>`;

  const perC = DAYS * eco.totC;
  const devC = eco.netAfterTax / perC;
  $("openLedger").innerHTML = `
    <div class="exp-row"><span>1. Закупка у поставщика + логистика</span><b>${fmtRub(S.cogsBasket)}</b></div>
    <div class="exp-row"><span>2. Аренда, зарплаты, свет${eco.delivSubsidyMonthly ? ", курьеры" : ""}</span><b>+${fmtRub(eco.fixedTotal / perC)}</b></div>
    <div class="exp-row"><span>3. Списания ${S.shrinkPct}%, эквайринг, упаковка, буфер</span><b>+${fmtRub(eco.varCost / perC)}</b></div>
    <div class="exp-row"><span>4. УСН (15% от прибыли, мин. 1%)</span><b>+${fmtRub(eco.usn / perC)}</b></div>
    <div class="exp-row"><span>5. НДС 5% ${eco.vatOn ? "(оборот выше 20 млн)" : "(не платим)"}</span><b>+${fmtRub(eco.vat / perC)}</b></div>
    <div class="exp-row"><span>6. Фонд новых магазинов (${S.devPct}%)</span><b style="color:${devC >= 0 ? '#6ee7b7' : '#fda4af'}">${devC >= 0 ? '+' : ''}${fmtRub(devC)}</b></div>
    <div class="exp-row" style="border-top:1px solid rgba(255,255,255,0.2);padding-top:5px;margin-top:3px;"><b>ИТОГО ЧЕК НА КАССЕ</b><b style="color:#fde047">${fmtRub(eco.checkSell)}</b></div>`;

  const vatMust = eco.annRev > VAT_LIMIT;
  const posRisk = eco.totC > POS_LIMIT;
  const risks = [
    { t: "1. Ловушка первого месяца", tag: eco.m1HonestMk * 100 > S.netMk ? "bad" : "warn", badge: `Мес 1: ${pct1(eco.m1HonestMk)}`,
      txt: `На старте (≈${eco.m1C} чеков в день) честная наценка взлетает до <b>${pct1(eco.m1HonestMk)}</b>. Чтобы сразу держать ${pct1(eco.tgtMk)}, нужна дотация <b>${fmtRub(eco.rampSubsidy)}</b> за первые 5 месяцев.` },
    { t: "2. Закупка дороже, чем у сети", tag: S.gapPct >= eco.breakEvenGap * 100 ? "bad" : (S.gapPct >= eco.breakEvenGap * 70 ? "warn" : "ok"), badge: `+${S.gapPct}% к сети`,
      txt: `Сеть покупает эту корзину примерно за ${fmtRub(eco.chainCogs)}, мы за ${fmtRub(S.cogsBasket)}. Выгода для покупателя пропадает, когда наша закупка дороже на <b>${pct1(Math.max(0, eco.breakEvenGap))}</b>. Выход — закупочный кооператив с другими магазинами.` },
    { t: "3. НДС на УСН", tag: vatMust && !eco.vatOn ? "bad" : (eco.vatOn ? "warn" : "ok"), badge: vatMust ? "Оборот > 20 млн" : "До порога",
      txt: `Выручка ${fmtMln(eco.annRev)} в год. ${vatMust && !eco.vatOn ? "<b>НДС обязателен, а ты его отключил</b>: цены в модели занижены." : eco.vatOn ? `НДС 5% уже в цене: <b>+${fmtRub(eco.vat / perC)}</b> в каждом чеке, без вычета входящего.` : "НДС пока не платим."}` },
    { t: "4. Хрупкость фонда +1%", tag: S.riskBufPct > 0 ? "ok" : "warn", badge: S.riskBufPct > 0 ? "Буфер есть" : "Нет буфера",
      txt: `Фонд даёт <b>${fmtRub(Math.max(0, eco.netAfterTax))} в месяц</b>. Один сломанный холодильник или +1% списаний его обнулят. ${S.riskBufPct > 0 ? `Заложен буфер ${S.riskBufPct}%.` : "Добавь буфер хотя бы 0,5%."}` },
    { t: "5. Наценка сети на соцтовары ниже", tag: "warn", badge: "Молоко, хлеб",
      txt: "На молоко и хлеб сети ставят наценку ниже средней, поэтому на ценниках этих полок разница с сетью меньше, чем в среднем чеке. Коэффициенты по категориям условные, их стоит сверить с реальными ценами." },
    { t: "6. Касса и доставка", tag: posRisk || S.delivMode === "subsidy" ? "warn" : "ok", badge: posRisk ? "Нужна 2-я касса" : `${eco.totC}/${POS_LIMIT}`,
      txt: `${posRisk ? `При ${eco.totC} чеках в день одна касса не справится.` : "Одна касса справляется."} ${S.delivMode === "subsidy" ? "Офлайн-покупатели сейчас оплачивают курьеров онлайн-заказов." : "Доставку оплачивает заказчик."}` },
  ];
  $("hiddenRisks").innerHTML = risks.map(r => `<div class="risk-card"><div class="risk-head"><span>${r.t}</span><span class="tag ${r.tag}">${r.badge}</span></div><div style="color:#cbd5e1">${r.txt}</div></div>`).join("");

  wallGroup.scale.y = S.wallH / 100;
  peopleGroup.visible = S.people;
  shelfTagMeshes.forEach(m => { m.visible = S.tags; });
  redraw3DBoards(eco);
  if (S.selectedObjId) updateInspector(S.selectedObjId);
}

function updateInspector(id) {
  const spec = SAMPLE_SKUS.find(s => s.id === id);
  if (!spec) return;
  document.getElementById("inspTitle").textContent = `${spec.title} · ${spec.sku}`;
  document.getElementById("inspSub").textContent = spec.desc;
  const g = document.getElementById("inspGrid");
  if (spec.inCost > 0) {
    const p = skuPrices(spec, eco);
    g.innerHTML = `
      <div class="insp-cell">Закуп + доставка<b>${spec.inCost.toFixed(2)} ₽</b></div>
      <div class="insp-cell">Расходы и налоги<b>+${p.expPart.toFixed(2)} ₽</b></div>
      <div class="insp-cell">Фонд ${S.devPct}%<b>+${p.devPart.toFixed(2)} ₽</b></div>
      <div class="insp-cell">Цена / сеть<b style="color:${p.diff >= 0 ? '#6ee7b7' : '#fda4af'}">${p.sellP.toFixed(2)} ₽ / ${p.netP.toFixed(0)} ₽</b></div>`;
  } else {
    g.innerHTML = `
      <div class="insp-cell">Поток сейчас<b>${eco.totC} чеков/день</b></div>
      <div class="insp-cell">Офлайн + онлайн<b>${eco.offC} + ${eco.onC}</b></div>
      <div class="insp-cell">Курьер за заказ<b>${COURIER_COST} ₽</b></div>
      <div class="insp-cell">Касса<b>${eco.totC > POS_LIMIT ? "Перегрузка!" : "В норме"}</b></div>`;
  }
  if (renderer.xr.isPresenting && vrHud.mesh.visible) drawVRCard(id, eco);
}

// ============================================================================
// 5. УПРАВЛЕНИЕ НА ПК / ТЕЛЕФОНЕ / В 2D-ОКНЕ QUEST
// ============================================================================
let yaw = Math.PI, pitch = -0.05;
const keys = {};
const padState = { f: 0, b: 0, tl: 0, tr: 0 };
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function setCamMode(mode) {
  S.camMode = mode;
  document.querySelectorAll("#camBar .btn").forEach(b => b.classList.toggle("active", b.dataset.cam === mode));
  cameraRig.rotation.set(0, 0, 0);
  document.getElementById("movePad").style.display = (mode === "walk" || mode === "wall") ? "grid" : "none";
  if (mode === "walk") {
    orbit.enabled = false;
    cameraRig.position.set(2.8, 0, 0.9);
    camera.position.set(0, 1.65, 0);
    yaw = Math.PI; pitch = -0.04;
  } else if (mode === "wall") {
    orbit.enabled = false;
    cameraRig.position.set(3.0, 0, 2.0);
    camera.position.set(0, 1.7, 0);
    yaw = Math.PI / 2; pitch = 0.08;
  } else {
    cameraRig.position.set(0, 0, 0);
    if (mode === "iso") { camera.position.set(-4.5, 10.5, -5.5); orbit.target.set(5, 0.7, 4); }
    else { camera.position.set(5, 13.8, 3.99); orbit.target.set(5, 0, 4); }
    orbit.enabled = true;
    orbit.update();
  }
}

window.addEventListener("keydown", e => { keys[e.code] = true; });
window.addEventListener("keyup", e => { keys[e.code] = false; });

const dom = renderer.domElement;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;

dom.addEventListener("pointerdown", e => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
  try { dom.setPointerCapture(e.pointerId); } catch (_) {}
});
dom.addEventListener("pointermove", e => {
  if (!drag || drag.id !== e.pointerId || orbit.enabled || renderer.xr.isPresenting) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  yaw -= dx * 0.0045;
  pitch = Math.max(-1.1, Math.min(1.1, pitch - dy * 0.0045));
});
dom.addEventListener("pointerup", e => {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  drag = null;
  if (moved < 8) {
    const rect = dom.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    handlePick(raycaster.intersectObjects(pickTargets(), false), null);
  }
});
dom.addEventListener("pointercancel", () => { drag = null; });

document.querySelectorAll("#movePad button").forEach(b => {
  const k = b.dataset.mv;
  const on = e => { e.preventDefault(); padState[k] = 1; };
  const off = () => { padState[k] = 0; };
  b.addEventListener("pointerdown", on);
  b.addEventListener("pointerup", off);
  b.addEventListener("pointerleave", off);
  b.addEventListener("pointercancel", off);
});

function pickTargets() {
  const t = [...interactables, ...wallMeshes, ...teleportFloors];
  return t.filter(o => o.visible !== false);
}

// Общая обработка попадания луча (мышь или контроллер)
function handlePick(hits, ctrl) {
  const hit = hits.find(h => h.object.visible);
  if (!hit) return;
  const o = hit.object;
  if (o.userData.panel && hit.uv) { pressPanel(hit.uv); return; }
  if (o.userData.equipId) {
    S.selectedObjId = o.userData.equipId;
    updateInspector(S.selectedObjId);
    if (renderer.xr.isPresenting && drawVRCard(S.selectedObjId, eco)) placeVRCard(hit.point);
    return;
  }
  if (o.userData.floor && ctrl) teleportTo(hit.point);
}

// ============================================================================
// 6. WEBXR: КОНТРОЛЛЕРЫ, ТЕЛЕПОРТ, ПОВОРОТ, СТЕНЫ
// ============================================================================
const headPos = new THREE.Vector3();
function getHead() { camera.getWorldPosition(headPos); return headPos; }

function moveHeadBy(dx, dz) {
  const h = getHead().clone();
  let nx = h.x, nz = h.z;
  if (canStand(h.x + dx, h.z)) nx = h.x + dx;
  if (canStand(nx, h.z + dz)) nz = h.z + dz;
  cameraRig.position.x += nx - h.x;
  cameraRig.position.z += nz - h.z;
}
function teleportTo(p) {
  if (!canStand(p.x, p.z)) return;
  const h = getHead();
  cameraRig.position.x += p.x - h.x;
  cameraRig.position.z += p.z - h.z;
}
function turnAroundHead(angle) {
  const h = getHead().clone();
  cameraRig.position.sub(h).applyAxisAngle(Y_AXIS, angle).add(h);
  cameraRig.rotation.y += angle;
}

const controllers = [];
const ctrlBodyGeo = new THREE.BoxGeometry(0.04, 0.03, 0.12);
const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x2dd4bf }));
  ray.scale.z = 5;
  ctrl.add(ray);
  const body = new THREE.Mesh(ctrlBodyGeo, stdMat(0x94a3b8));
  body.position.z = 0.04;
  ctrl.add(body);
  ctrl.userData = { ray, handedness: "", snapReady: true };
  ctrl.addEventListener("connected", e => { ctrl.userData.handedness = e.data.handedness; ctrl.userData.gamepad = e.data.gamepad; ctrl.visible = true; });
  ctrl.addEventListener("disconnected", () => { ctrl.visible = false; });
  ctrl.addEventListener("selectstart", () => {
    if (!renderer.xr.isPresenting) return;
    setRayFrom(ctrl);
    handlePick(raycaster.intersectObjects(pickTargets(), false), ctrl);
  });
  ctrl.addEventListener("squeezestart", () => { vrHud.mesh.visible = false; });
  cameraRig.add(ctrl);
  controllers.push(ctrl);
}

const teleRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 24), new THREE.MeshBasicMaterial({ color: 0x2dd4bf, side: THREE.DoubleSide }));
teleRing.rotation.x = -Math.PI / 2;
teleRing.visible = false;
scene.add(teleRing);

const tempMat = new THREE.Matrix4();
function setRayFrom(ctrl) {
  tempMat.identity().extractRotation(ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat);
}

function placeVRCard(point) {
  const h = getHead();
  const dir = new THREE.Vector3(h.x - point.x, 0, h.z - point.z);
  const dist = dir.length();
  dir.normalize();
  // Ставим карточку между полкой и человеком, на уровне глаз
  const d = Math.min(Math.max(dist - 0.9, 0.3), dist * 0.6);
  vrHud.mesh.position.set(point.x + dir.x * d, h.y - 0.1, point.z + dir.z * d);
  vrHud.mesh.lookAt(h.x, h.y - 0.1, h.z);
  vrHud.mesh.visible = true;
}

const btnVR = document.getElementById("btnEnterVR");
const btnBig = document.getElementById("btnBigVR");
let currentSession = null;
let xrOK = false;

async function checkXR() {
  try { xrOK = !!(navigator.xr && await navigator.xr.isSessionSupported("immersive-vr")); } catch (_) { xrOK = false; }
  btnVR.textContent = xrOK ? "Войти в VR" : "VR: нужен Quest";
  btnVR.classList.toggle("disabled", !xrOK);
  btnBig.classList.toggle("show", xrOK);
}
checkXR();

async function toggleVR() {
  if (currentSession) { currentSession.end(); return; }
  if (!xrOK) { document.getElementById("questModal").classList.add("open"); return; }
  try {
    const session = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] });
    currentSession = session;
    session.addEventListener("end", onSessionEnd);
    orbit.enabled = false;
    dirLight.castShadow = false;          // Quest: без теней, держим 72 к/с
    cameraRig.position.set(2.8, 0, 0.7);
    cameraRig.rotation.set(0, Math.PI, 0); // лицом в зал (+Z)
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    await renderer.xr.setSession(session);
    try { renderer.xr.setFoveation(1); } catch (_) {}
    btnVR.textContent = "Выйти из VR";
    btnBig.classList.remove("show");
  } catch (err) {
    currentSession = null;
    alertBox("Не удалось войти в VR: " + (err && err.message ? err.message : err));
  }
}
function onSessionEnd() {
  currentSession = null;
  vrHud.mesh.visible = false;
  teleRing.visible = false;
  dirLight.castShadow = true;
  btnVR.textContent = "Войти в VR";
  btnBig.classList.toggle("show", xrOK);
  setCamMode(S.camMode); // сброс вида и направления ходьбы после VR
  onResize();
}
function alertBox(msg) {
  document.getElementById("inspTitle").textContent = "Сообщение";
  document.getElementById("inspSub").textContent = msg;
}
btnVR.addEventListener("click", toggleVR);
btnBig.addEventListener("click", toggleVR);

// ============================================================================
// 7. ЦИКЛ АНИМАЦИИ
// ============================================================================
const clock = new THREE.Clock();
const fwd = new THREE.Vector3(), right = new THREE.Vector3();

function previewController() {
  return controllers.find(c => c.userData.handedness === "right" && c.visible) || controllers.find(c => c.visible);
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());

  if (renderer.xr.isPresenting) {
    const session = renderer.xr.getSession();
    if (session) {
      for (const src of session.inputSources) {
        const gp = src.gamepad;
        if (!gp || !gp.axes || gp.axes.length < 4) continue;
        const ax = gp.axes[2], ay = gp.axes[3];
        if (src.handedness === "left") {
          const sx = Math.abs(ax) > 0.15 ? ax : 0, sy = Math.abs(ay) > 0.15 ? ay : 0;
          if (sx || sy) {
            camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
            right.crossVectors(fwd, Y_AXIS).normalize();
            const sp = 1.8 * dt;
            moveHeadBy((-sy * fwd.x + sx * right.x) * sp, (-sy * fwd.z + sx * right.z) * sp);
          }
        } else if (src.handedness === "right") {
          const ctrl = controllers.find(c => c.userData.handedness === "right");
          const st = ctrl ? ctrl.userData : (window.__snap = window.__snap || { snapReady: true });
          if (Math.abs(ax) > 0.7 && st.snapReady) { turnAroundHead(ax > 0 ? -Math.PI / 6 : Math.PI / 6); st.snapReady = false; }
          if (Math.abs(ax) < 0.3) st.snapReady = true;
        }
      }
    }
    // Луч: укорачиваем до точки попадания, показываем кольцо телепорта
    teleRing.visible = false;
    const targets = pickTargets();
    for (const ctrl of controllers) {
      if (!ctrl.visible) continue;
      setRayFrom(ctrl);
      const hit = raycaster.intersectObjects(targets, false)[0];
      ctrl.userData.ray.scale.z = hit ? Math.max(0.05, hit.distance) : 5;
      if (ctrl === previewController() && hit && hit.object.userData.floor && canStand(hit.point.x, hit.point.z)) {
        teleRing.visible = true;
        teleRing.position.set(hit.point.x, 0.02, hit.point.z);
      }
    }
  } else if (!orbit.enabled) {
    yaw += (padState.tl - padState.tr) * 1.6 * dt;
    camera.rotation.order = "YXZ";
    camera.rotation.set(pitch, yaw, 0);
    const speed = 2.6 * dt;
    fwd.set(0, 0, -1).applyAxisAngle(Y_AXIS, yaw);
    right.set(1, 0, 0).applyAxisAngle(Y_AXIS, yaw);
    let mx = 0, mz = 0;
    const f = (keys.KeyW || keys.ArrowUp || padState.f ? 1 : 0) - (keys.KeyS || keys.ArrowDown || padState.b ? 1 : 0);
    const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    mx = (fwd.x * f + right.x * r) * speed;
    mz = (fwd.z * f + right.z * r) * speed;
    if (mx || mz) {
      const p = cameraRig.position;
      if (canStand(p.x + mx, p.z)) p.x += mx;
      if (canStand(p.x, p.z + mz)) p.z += mz;
    }
  } else {
    orbit.update();
  }

  if (S.people) {
    const activeShoppers = Math.max(2, Math.min(10, Math.round((eco.offC / 250) * 10)));
    const activeCouriers = eco.onC > 0 ? Math.max(1, Math.min(2, Math.round((eco.onC / 50) * 2))) : 0;
    agents.forEach((ag, i) => {
      ag.t = (ag.t + dt * ag.speed) % 1;
      if (!ag.isCourier && i >= activeShoppers) { ag.g.visible = false; return; }
      if (ag.isCourier && (i - 10) >= activeCouriers) { ag.g.visible = false; return; }
      ag.g.visible = true;
      const pts = ag.isCourier
        ? [[1.0, 7.0], [0.9, 5.4], [1.5, 4.95], [1.6, 2.7], [2.7, 0.5], [1.6, 2.7], [1.5, 4.95], [0.9, 5.4], [1.0, 7.0]]
        : (ag.lane === 0
            ? [[2.8, 0.4], [2.6, 1.6], [1.7, 2.3], [1.65, 4.95], [4.95, 4.95], [4.95, 2.45], [4.95, 4.95], [1.65, 4.95], [1.7, 2.3], [2.6, 1.6], [2.8, 0.4]]
            : [[2.8, 0.4], [2.4, 1.6], [1.65, 2.3], [1.65, 3.74], [4.8, 3.74], [4.95, 4.9], [4.8, 3.74], [1.65, 3.74], [1.65, 2.3], [2.4, 1.6], [2.8, 0.4]]);
      const seg = ag.t * (pts.length - 1);
      const idx = Math.floor(seg), fr = seg - idx;
      const p0 = pts[idx], p1 = pts[Math.min(idx + 1, pts.length - 1)];
      ag.g.position.set(p0[0] + (p1[0] - p0[0]) * fr, 0, p0[1] + (p1[1] - p0[1]) * fr);
    });
  }

  renderer.render(scene, camera);
});

function onResize() {
  if (renderer.xr.isPresenting) return;
  const w = Math.max(1, mount.clientWidth), h = Math.max(1, mount.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener("resize", onResize);
new ResizeObserver(onResize).observe(mount);

// ============================================================================
// 8. ПРИВЯЗКА ЭЛЕМЕНТОВ УПРАВЛЕНИЯ
// ============================================================================
const bind = (id, key, isFloat = true) => {
  document.getElementById(id).addEventListener("input", e => {
    S[key] = isFloat ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
    refreshUI();
  });
};
bind("inCapMk", "capMk");
bind("inDevPct", "devPct");
bind("inNetMk", "netMk", false);
bind("inGap", "gapPct", false);
bind("inOffC", "offC", false);
bind("inOnC", "onC", false);
bind("inCogsBasket", "cogsBasket", false);
bind("inMonth", "monthIdx", false);
bind("inOpex", "opex", false);
bind("inShrink", "shrinkPct");
bind("inRiskBuf", "riskBufPct");
bind("inWallH", "wallH", false);
document.getElementById("chkPeople").addEventListener("change", e => { S.people = e.target.checked; refreshUI(); });
document.getElementById("chkTags").addEventListener("change", e => { S.tags = e.target.checked; refreshUI(); });
document.querySelectorAll("#priceModeGroup .seg-b").forEach(b => b.addEventListener("click", () => setSeg("priceMode", b.dataset.pm)));
document.querySelectorAll("#delivModeGroup .seg-b").forEach(b => b.addEventListener("click", () => setSeg("delivMode", b.dataset.dm)));
document.querySelectorAll("#taxGroup .seg-b").forEach(b => b.addEventListener("click", () => setSeg("taxMode", b.dataset.tx)));
document.querySelectorAll("#camBar .btn").forEach(b => b.addEventListener("click", () => setCamMode(b.dataset.cam)));
document.getElementById("btnQuestHelp").addEventListener("click", () => document.getElementById("questModal").classList.add("open"));
document.getElementById("btnCloseModal").addEventListener("click", () => document.getElementById("questModal").classList.remove("open"));

S.selectedObjId = "dairy";
refreshUI();
setCamMode("walk");

// Для автотестов
window.__magazin = { S, calcEconomics, refreshUI, canStand, pressPanel, setCamMode, cameraRig };
