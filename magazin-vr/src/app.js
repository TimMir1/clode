import { createProductDisplays } from './products3d.js';
import catalog from './catalog.json';
import { createShopping, money, categories } from './shopping.js';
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

let shopping;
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
// 2. СЦЕНА: ДЕНЬ, УЛИЦА, МАГАЗИН 14×10 = 140 м²
// ============================================================================
const SW = 14, SD = 10, SH = 3.6;         // ширина, глубина, высота потолка
const DOOR0 = 6.2, DOOR1 = 7.8;           // вход с улицы
const mount = document.getElementById("vrCanvasMount");
const scene = new THREE.Scene();
const SKY = 0xa9d8ff;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 60, 160);

const W = new THREE.Group();              // весь мир (его можно уменьшать в VR)
scene.add(W);

const camera = new THREE.PerspectiveCamera(68, 1, 0.08, 180);
const cameraRig = new THREE.Group();
cameraRig.add(camera);
scene.add(cameraRig);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
mount.appendChild(renderer.domElement);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.enabled = false;

scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8bd, 1.5));
scene.add(new THREE.AmbientLight(0xffffff, 0.45));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(-12, 24, -18);
sun.target.position.set(7, 0, 4);
scene.add(sun, sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 });
sun.shadow.bias = -0.0005;

const matCache = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({
    color, roughness: o.r ?? 0.7, metalness: o.m ?? 0.05,
    transparent: o.a != null, opacity: o.a ?? 1, map: o.map ?? null }));
  return matCache.get(key);
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);
function box(parent, x, y, z, w, h, d, material, shadow = false) {
  const m = new THREE.Mesh(unitBox, material);
  m.scale.set(w, h, d);
  m.position.set(x + w / 2, y + h / 2, z + d / 2);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// --- коллизии в локальных координатах мира
const obstacles = [];
const obstacle = (x, z, w, d) => obstacles.push({ x0: x, x1: x + w, z0: z, z1: z + d });
const BODY_R = 0.22;
function canStandLocal(x, z) {
  if (x < -15 || x > 29 || z < -15.5 || z > SD - 0.1) return false;
  for (const o of obstacles)
    if (x > o.x0 - BODY_R && x < o.x1 + BODY_R && z > o.z0 - BODY_R && z < o.z1 + BODY_R) return false;
  return true;
}

// --- текстура окон для домов
function windowTexture(wall, glass) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const c = cv.getContext("2d");
  c.fillStyle = wall; c.fillRect(0, 0, 128, 128);
  c.fillStyle = "#ffffff"; c.fillRect(30, 24, 68, 76);
  c.fillStyle = glass; c.fillRect(36, 30, 56, 64);
  c.fillStyle = "rgba(255,255,255,0.5)"; c.fillRect(40, 34, 14, 56);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function building(x, z, w, d, y0, h, wall, glass) {
  const t = windowTexture(wall, glass);
  t.repeat.set(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3.2)));
  const ts = t.clone(); ts.needsUpdate = true; ts.repeat.set(Math.max(1, Math.round(d / 3)), t.repeat.y);
  const mFront = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  const mSide = new THREE.MeshStandardMaterial({ map: ts, roughness: 0.85 });
  const mRoof = mat(0xbfb8ad);
  const m = new THREE.Mesh(unitBox, [mSide, mSide, mRoof, mRoof, mFront, mFront]);
  m.scale.set(w, h, d);
  m.position.set(x + w / 2, y0 + h / 2, z + d / 2);
  m.receiveShadow = true;
  W.add(m);
  return m;
}

// --- земля, улица
const floorMeshes = [];
function floorPlane(x, z, w, d, color, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color, { r: 0.9 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x + w / 2, y, z + d / 2);
  m.receiveShadow = true;
  m.userData.floor = true;
  W.add(m); floorMeshes.push(m);
  return m;
}
floorPlane(-40, -40, 110, 80, 0xb9c7a4, -0.02);       // газон/земля
floorPlane(-30, -4, 70, 4, 0xdedad2, 0.01);           // тротуар у магазина
floorPlane(-30, -12, 70, 8, 0x8b9096, 0.005);         // дорога
floorPlane(-30, -16, 70, 4, 0xdedad2, 0.01);          // тротуар напротив
box(W, -30, 0, -4.15, 70, 0.14, 0.15, mat(0xc9c4ba));  // бордюры
box(W, -30, 0, -12.0, 70, 0.14, 0.15, mat(0xc9c4ba));
for (let x = -28; x < 40; x += 4) box(W, x, 0.012, -8.06, 2, 0.002, 0.12, mat(0xffffff)); // разметка
for (let i = 0; i < 6; i++) box(W, 5.8 + i * 0.5, 0.013, -11.6, 0.3, 0.002, 7.2, mat(0xffffff)); // зебра
// плитка на тротуаре у входа
floorPlane(4.5, -3.9, 5, 3.9, 0xe9e4da, 0.015);

// --- дома вокруг (улица живая)
building(-0.3, -0.3, SW + 0.6, SD + 0.6, SH, 12, "#f3e3c3", "#8ec5ea");   // дом над магазином
building(-14, 0, 13.6, 12, 0, 15, "#e7d4e8", "#9cc9ec");                   // сосед слева
building(14.4, 0, 14, 12, 0, 18, "#d7ead9", "#8cc0e6");                     // сосед справа
building(-26, -30, 14, 12, 0, 20, "#f6d8c8", "#9fcdee");                    // напротив
building(-10, -30, 12, 12, 0, 14, "#dfe7f3", "#90c3e8");
building(4, -30, 16, 12, 0, 22, "#f4ecc9", "#99c8ea");
building(22, -30, 12, 12, 0, 16, "#e6dcf2", "#93c4e9");
obstacle(-14, -0.2, 13.7, 12.5); obstacle(14.3, -0.2, 14, 12.5);

// --- деревья, фонари, скамейка
const trunkMat = mat(0x8b6b4a), leafMat = mat(0x6fae5b, { r: 0.9 }), leafMat2 = mat(0x88c070, { r: 0.9 });
const leafGeo = new THREE.IcosahedronGeometry(1.4, 1);
function tree(x, z, s = 1) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.17 * s, 3.0 * s, 8), trunkMat);
  t.position.set(x, 1.5 * s, z); t.castShadow = true; W.add(t);
  const l = new THREE.Mesh(leafGeo, (x * 7) % 2 > 1 ? leafMat2 : leafMat);
  l.position.set(x, 3.6 * s, z); l.scale.setScalar(s); l.castShadow = true; W.add(l);
  obstacle(x - 0.2, z - 0.2, 0.4, 0.4);
}
[-9, -3, 2.5, 11.5, 17, 23].forEach(x => tree(x, -3.4));
[-20, -12, -4, 4, 12, 20, 28].forEach(x => tree(x, -14.2, 0.9));
function lamp(x, z) {
  box(W, x - 0.06, 0, z - 0.06, 0.12, 4.2, 0.12, mat(0x6b7280, { m: 0.6 }), true);
  box(W, x - 0.06, 4.1, z - 0.06, 0.9, 0.08, 0.12, mat(0x6b7280, { m: 0.6 }));
  box(W, x + 0.6, 3.95, z - 0.15, 0.4, 0.15, 0.3, mat(0xfff7d6));
  obstacle(x - 0.1, z - 0.1, 0.2, 0.2);
}
[-6, 9.6, 20].forEach(x => lamp(x, -3.6));
box(W, 1.0, 0.42, -1.2, 1.8, 0.08, 0.5, mat(0xb07a4f), true);
box(W, 1.1, 0, -1.1, 0.1, 0.42, 0.3, mat(0x4b5563)); box(W, 2.6, 0, -1.1, 0.1, 0.42, 0.3, mat(0x4b5563));
obstacle(1.0, -1.2, 1.8, 0.5);

// --- машины на дороге
const cars = [];
function makeCar(color) {
  const g = new THREE.Group();
  box(g, -2, 0.3, -0.9, 4, 0.7, 1.8, mat(color, { r: 0.35, m: 0.3 }), true);
  box(g, -1.1, 1.0, -0.8, 2.2, 0.6, 1.6, mat(0xcfe8f7, { r: 0.1, a: 0.85 }));
  const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.25, 14);
  for (const [wx, wz] of [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]]) {
    const w = new THREE.Mesh(wg, mat(0x2a2a2a)); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.33, wz); g.add(w);
  }
  W.add(g);
  return g;
}
cars.push({ g: makeCar(0xe74c3c), x: -30, z: -6.2, v: 6 });
cars.push({ g: makeCar(0x3b82f6), x: 40, z: -9.8, v: -5 });
cars.push({ g: makeCar(0xf5f5f5), x: 5, z: -6.2, v: 6 });

// ============================================================================
// 3. МАГАЗИН
// ============================================================================
const shopGroup = new THREE.Group(); W.add(shopGroup);
const wallGroup = new THREE.Group(); shopGroup.add(wallGroup);
const ceilingGroup = new THREE.Group(); shopGroup.add(ceilingGroup);
const upperFloors = W.children.find(o => o.position.y > SH && o.position.x > 5 && o.position.x < 9);
const wallMeshes = [];
const wallM = mat(0xf8f6f1), partM = mat(0x90a99c), glassM = mat(0xcfeefe, { r: 0.05, a: 0.28 }), frameM = mat(0x4a5560, { m: 0.5, r: 0.4 });
function wall(x, z, w, d, h = SH, m = wallM, y0 = 0, solid = true) {
  const mesh = box(wallGroup, x, y0, z, w, h, d, m);
  wallMeshes.push(mesh);
  if (solid) obstacle(x, z, w, d);
  return mesh;
}
// Textured tile surface and contrasting structural trim give the room depth.
const tileCanvas=document.createElement('canvas');tileCanvas.width=tileCanvas.height=256;
const tc=tileCanvas.getContext('2d');tc.fillStyle='#b9b3a5';tc.fillRect(0,0,256,256);
for(let y=0;y<256;y+=128)for(let x=0;x<256;x+=128){tc.fillStyle=(x===y)?'#d8d1c2':'#cec7b8';tc.fillRect(x+2,y+2,124,124);}
for(let i=0;i<5000;i++){const x=(i*73)%256,y=(i*131+Math.floor(i/256)*17)%256;tc.fillStyle=i%2?'#ffffff0b':'#00000006';tc.fillRect(x,y,2,1)}
const floorTex=new THREE.CanvasTexture(tileCanvas);floorTex.colorSpace=THREE.SRGBColorSpace;floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;floorTex.repeat.set(14,10);floorTex.anisotropy=4;
const tiledFloor=new THREE.Mesh(new THREE.PlaneGeometry(SW,SD),new THREE.MeshStandardMaterial({map:floorTex,roughness:.72,metalness:.02}));tiledFloor.rotation.x=-Math.PI/2;tiledFloor.position.set(SW/2,.024,SD/2);tiledFloor.receiveShadow=true;shopGroup.add(tiledFloor);
// One visible floor surface; no near-coplanar grid or duplicate plane.
tiledFloor.userData.floor=true;floorMeshes.push(tiledFloor);

// фасад: витрины + вход
wall(0, 0, 0.5, 0.15);                                   // угол
wall(SW - 0.5, 0, 0.5, 0.15);
for (const [a, b] of [[0.5, DOOR0], [DOOR1, SW - 0.5]]) {
  box(wallGroup, a, 0, 0, b - a, 0.45, 0.15, wallM);      // цоколь
  const g = box(wallGroup, a, 0.45, 0.04, b - a, 2.45, 0.06, glassM); wallMeshes.push(g);
  for (let x = a; x <= b + 0.01; x += (b - a) / Math.max(1, Math.round((b - a) / 1.9)))
    box(wallGroup, x - 0.04, 0.45, 0.02, 0.08, 2.45, 0.1, frameM);
  obstacle(a, 0, b - a, 0.15);
}
wall(0, 0, SW, 0.15, SH - 2.9, wallM, 2.9, false);        // над витринами
box(wallGroup, DOOR0, 0, 0.0, 0.08, 2.9, 0.15, frameM); box(wallGroup, DOOR1 - 0.08, 0, 0.0, 0.08, 2.9, 0.15, frameM);
wall(0, 0, 0.15, SD, SH, mat(0xb2c5bd)); wall(SW - 0.15, 0, 0.15, SD, SH, mat(0xdac6a6)); wall(0, SD - 0.15, SW, 0.15, SH, mat(0x698a80));
for (const x of [0.16, SW-0.21]) {
 box(wallGroup,x,.03,.16,.05,.16,SD-.32,mat(0x354e46));
 box(wallGroup,x,3.15,.16,.05,.08,SD-.32,mat(0x354e46));
 for(let z=.2;z<SD;z+=2)box(wallGroup,x,0,z,.06,SH,.065,mat(0x466459));
}
box(wallGroup,.16,.03,7.44,5.3,.16,.06,mat(0x354e46));
box(wallGroup,7,.03,7.44,6.8,.16,.06,mat(0x354e46));
// перегородка зал | подсобка (проём 5.5..7.0)
wall(0, 7.5, 5.5, 0.12, SH, partM); wall(7.0, 7.5, SW - 7.0, 0.12, SH, partM); wall(5.5, 7.5, 1.5, 0.12, SH - 2.3, partM, 2.3, false);
// подсобка: три комнаты с проходами
wall(5.0, 7.6, 0.1, 0.6, SH, partM); wall(5.0, 9.2, 0.1, 0.8, SH, partM);
wall(10.0, 7.6, 0.1, 0.6, SH, partM); wall(10.0, 9.2, 0.1, 0.8, SH, partM);
// потолок и светильники
box(ceilingGroup, 0, SH-.09, 0, SW, 0.06, SD, mat(0xf7f6f2));
for (let x = 1.5; x < SW; x += 2.75) for (let z = 1.5; z < 7.5; z += 2.4)
  {
    box(ceilingGroup,x-.05,SH-.20,z-.05,1.3,.12,.4,mat(0xe7e5e4));
    box(ceilingGroup,x,SH-.22,z,1.2,.025,.3,new THREE.MeshBasicMaterial({color:0xfff0cf}));
  }
const inLight = new THREE.PointLight(0xfffaf0, 1.2, 16, 1.2); inLight.position.set(7, 3.2, 3.8); shopGroup.add(inLight);

// Ceiling ribs and warm lighting rails remain cheap enough for standalone VR.
for(let z=1;z<7.5;z+=2.4)box(ceilingGroup,.2,SH-.19,z,SW-.4,.10,.10,mat(0xdedbd5));
// --- оборудование
const interactables = [];
const propBatches = new Map();
function prop(x, y, z, w, h, d, color) {
  if (!propBatches.has(color)) propBatches.set(color, []);
  propBatches.get(color).push(new THREE.Matrix4().compose(new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2), new THREE.Quaternion(), new THREE.Vector3(w, h, d)));
}
const PACKS = [0xe63946, 0xf4a261, 0x2a9d8f, 0xe9c46a, 0x457b9d, 0xffffff, 0x8ecae6, 0xffb703, 0x90be6d, 0xf28482];
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// товары на полках вдоль X (лицом к -Z или +Z) или вдоль Z
function fillShelves() {} // Actual catalog packages are built below.

function equip(id, x, z, w, h, d, color) {
  const openShelf = ['dairy','meat','deli_fr','bread','grocery','drk_isl','house_sh'].includes(id);
  const m = box(shopGroup, x, 0, z, w, openShelf ? .16 : h, d, mat(color), true);
  if(openShelf){
    const side=id==='house_sh',island=['grocery','drk_isl'].includes(id);
    const levels=id==='bread'?[.45,.85,1.25]:side?[.2,.62,1.04,1.46]:island?[.2,.58,.96,1.34]:[.3,.72,1.14,1.56];
    const back=box(shopGroup,x+.04,.17,side?z+.04:island?z+d/2-.025:z+d-.055,side?.04:w-.08,h-.17,side?d-.08:.05,mat(0xf3f1ec));back.userData.equipId=id;interactables.push(back);
    for(const level of levels){
      const shelf=box(shopGroup,x+.04,level-.052,z+.035,w-.08,.04,d-.07,mat(0xae7848));shelf.userData.equipId=id;interactables.push(shelf);
      if(!side){
        box(shopGroup,x+.04,level-.082,z-.025,w-.08,.07,.045,mat(0x7cc39a));
        if(island)box(shopGroup,x+.04,level-.082,z+d-.02,w-.08,.07,.045,mat(0x7cc39a));
      }else box(shopGroup,x+w-.025,level-.082,z+.04,.045,.07,d-.08,mat(0x7cc39a));
    }
    if(side){for(const zz of [z,z+d-.035])box(shopGroup,x,.17,zz,w,h-.17,.035,mat(0xe2e0db));}else for(const xx of [x,x+w-.035])box(shopGroup,xx,.17,z,.035,h-.17,d,mat(0xe2e0db));
  }
  m.userData.equipId = id;
  interactables.push(m);
  obstacle(x, z, w, d);
  return m;
}
// холодильники у задней перегородки (лицом в зал)
function fridge(id, x, w) {
  equip(id, x, 6.8, w, 2.05, 0.7, 0xf5f7f8);
  box(shopGroup, x + 0.05, 0.25, 6.77, w - 0.1, 1.7, 0.03, glassM);
  for (let i = 1; i < Math.round(w / 0.8); i++) box(shopGroup, x + i * w / Math.round(w / 0.8) - 0.02, 0.25, 6.75, 0.04, 1.7, 0.05, frameM);
  fillShelves(x + 0.05, 6.85, w - 0.1, 0.5, 4, 0.3, 0.42, true, 0.22);
}
fridge("dairy", 0.4, 4.9);
fridge("meat", 7.3, 2.0);
fridge("deli_fr", 9.5, 2.0);
equip("bread", 11.8, 6.85, 1.6, 1.6, 0.6, 0xc9a27a);
fillShelves(11.85, 6.9, 1.5, 0.5, 3, 0.45, 0.4, true, 0.16);
// гондолы с проходами по 1,8–2,6 м
function gondola(id, x, len, color) {
  equip(id, x, 3.4, len, 1.6, 0.8, color);

  fillShelves(x, 3.4, len, 0.38, 4, 0.2, 0.38, true);
  fillShelves(x, 3.88, len, 0.38, 4, 0.2, 0.38, true);
}
gondola("grocery", 1.8, 3.6, 0xf3efe6);
gondola("drk_isl", 7.2, 3.6, 0xeef3f6);
// хозтовары вдоль левой стены
equip("house_sh", 0.15, 2.6, 0.6, 1.8, 3.6, 0xf3f0ea);
fillShelves(0.2, 2.65, 3.5, 0.55, 4, 0.2, 0.42, false);
// морозильные лари у левой стены ближе ко входу
equip("freezer1", 0.4, 0.7, 0.85, 0.65, 1.4, 0xffffff);
box(shopGroup, .45,.65,.75,.75,.025,1.3,mat(0xd8e7eb));
equip("freezer2", 1.5, 0.7, 0.85, 0.65, 1.4, 0xffffff);
box(shopGroup,1.55,.65,.75,.75,.025,1.3,mat(0xd8e7eb));
// овощи и фрукты — наклонные стеллажи у правой стены
function produce(id, z, colors) {
  equip(id, SW - 0.9, z, 0.75, 0.95, 2.0, 0xb88a5a);
  for (let i = 0; i < 4; i++) {
    box(shopGroup, SW-.85,.95,z+.06+i*.48,.65,.08,.42,mat(0x684d32));

  }
}
produce("veg", 2.2, [0xd94f3d, 0x6fb24a, 0xc79a52, 0xf0a33c]);
produce("fruit", 4.5, [0xf5d547, 0xe2533b, 0x8fc94a, 0xf39c34]);
// касса у входа справа
equip("pos", 9.6, 0.9, 2.0, 1.0, 0.6, 0x7fb7a8);
box(shopGroup, 10.3, 1.0, 1.15, 0.45, 0.32, 0.06, mat(0x9ca3af));
box(shopGroup, 10.33, 1.03, 1.12, 0.39, 0.26, 0.02, mat(0x60a5fa));
// подсобка
equip("pick_tbl", 0.8, 8.4, 2.8, 0.92, 0.9, 0xd9c6a5);
prop(1.0, 0.92, 8.5, 0.45, 0.35, 0.45, 0x2a9d8f); prop(1.7, 0.92, 8.5, 0.45, 0.35, 0.45, 0xf4a261);
equip("cold_buf", 5.6, 8.7, 2.0, 2.0, 1.1, 0xdbeafe);
equip("wc_box", 8.0, 8.8, 1.8, 2.2, 1.0, 0xe5e7eb);
equip("wh_racks", 10.5, 8.2, 3.2, 2.2, 1.6, 0xd6b98c);
for (let i = 0; i < 6; i++) prop(10.6 + (i % 3) * 1.05, 0.1 + Math.floor(i / 3) * 1.05, 8.3, 0.9, 0.8, 1.4, 0xc8a271);
for (const [color, list] of propBatches) {
  const im = new THREE.InstancedMesh(unitBox, mat(color, { r: 0.6 }), list.length);
  list.forEach((m, i) => im.setMatrixAt(i, m));
  im.receiveShadow = true;
  shopGroup.add(im);
}

const productDisplays=createProductDisplays(shopGroup);
const selectedOutline=new THREE.BoxHelper(undefined,0xf5c54c);selectedOutline.visible=false;scene.add(selectedOutline);
// ============================================================================
// 4. ТАБЛО ПРОСТЫМИ СЛОВАМИ
// ============================================================================
function canvasPlane(cw, ch, pw, ph, opts = {}) {
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph),
    new THREE.MeshBasicMaterial({ map: tex, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!opts.transparent, toneMapped: false }));
  return { cv, ctx: cv.getContext("2d"), tex, mesh };
}
function hang(p, x, y, z, ry) { p.mesh.position.set(x, y, z); p.mesh.rotation.y = ry; shopGroup.add(p.mesh); return p; }
// Табло 1: куда уходят деньги (висит над центральным проходом, видно с улицы)
const boardMoney = hang(canvasPlane(1200, 600, 3.0, 1.5), 6.25, 2.82, 7.2, Math.PI);
// Табло 2: дешевле ли, чем в сети (левая стена)
const boardChain = hang(canvasPlane(1200, 600, 2.8, 1.4), 0.42, 2.86, 4.4, Math.PI / 2);
// Табло 3: первые месяцы и риски (правая стена)
const boardStart = hang(canvasPlane(1200, 600, 2.8, 1.4), SW - 0.42, 2.86, 4.35, -Math.PI / 2);
// вывеска и штендер на улице
const sign = canvasPlane(1024, 200, 4.6, 0.9);
sign.mesh.position.set(7, 3.2, -0.04); sign.mesh.rotation.y = Math.PI; W.add(sign.mesh);
const chalk = canvasPlane(500, 700, 0.75, 1.05, { double: true });
chalk.mesh.position.set(8.9, 0.75, -1.1); chalk.mesh.rotation.y = Math.PI - 0.3; W.add(chalk.mesh);
obstacle(8.6, -1.3, 0.6, 0.4);

const fmtRub = n => Math.round(n).toLocaleString("ru-RU") + " ₽";
const fmtK = n => n >= 1e6 ? (n / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " млн ₽" : fmtRub(n);
const pct1 = x => (x * 100).toFixed(1) + "%";
const GREEN = "#15803d", RED = "#dc2626", INK = "#1e293b", GREY = "#64748b";

function title(c, w, text, color = "#0f766e") {
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, 600);
  c.fillStyle = color; c.fillRect(0, 0, w, 96);
  c.fillStyle = "#ffffff"; c.font = "bold 52px sans-serif"; c.textAlign = "left";
  c.fillText(text, 40, 66);
}
(() => {
  const c = sign.ctx;
  c.fillStyle = "#0f766e"; c.fillRect(0, 0, 1024, 200);
  c.fillStyle = "#ffffff"; c.font = "bold 84px sans-serif"; c.textAlign = "center";
  c.fillText("НАРОДНЫЙ МАГАЗИН", 512, 110);
  c.fillStyle = "#ccfbf1"; c.font = "bold 40px sans-serif";
  c.fillText("Цена без секретов · версия 3.6", 512, 170);
  sign.tex.needsUpdate = true;
})();

// сколько покупателей нужно, чтобы стать дешевле сети
function trafficToBeatChain() {
  const keep = S.offC;
  let need = null;
  for (let v = 80; v <= 2000; v += 10) { S.offC = v; if (calcEconomics().saveRub >= 0) { need = v; break; } }
  S.offC = keep;
  return need;
}

function drawBoards(e) {
  const perC = DAYS * e.totC;
  const parts = [
    ["Поставщику за товар", S.cogsBasket, "#3b82f6"],
    ["Аренда, зарплата, свет", e.fixedTotal / perC, "#f59e0b"],
    ["Порча товара и банк", e.varCost / perC, "#a855f7"],
    ["Налоги государству", (e.usn + e.vat) / perC, "#ef4444"],
    ["На новые магазины", Math.max(0, e.netAfterTax) / perC, "#22c55e"],
  ];
  // --- табло 1
  let c = boardMoney.ctx;
  title(c, 1200, `Куда уходят ваши ${fmtRub(e.checkSell)}`);
  let x = 40;
  const total = parts.reduce((s, p) => s + p[1], 0);
  parts.forEach(([, v, col]) => { const w = 1120 * v / total; c.fillStyle = col; c.fillRect(x, 125, w, 70); x += w; });
  c.font = "38px sans-serif";
  parts.forEach(([label, v, col], i) => {
    const y = 262 + i * 64;
    c.fillStyle = col; c.fillRect(40, y - 34, 40, 40);
    c.fillStyle = INK; c.textAlign = "left"; c.fillText(label, 100, y);
    c.textAlign = "right"; c.font = "bold 40px sans-serif"; c.fillText(fmtRub(v), 1160, y); c.font = "38px sans-serif";
  });
  c.textAlign = "left"; c.fillStyle = GREY; c.font = "28px sans-serif";
  c.fillText("Это средняя покупка. Себе магазин ничего сверху не берёт.", 40, 585);
  boardMoney.tex.needsUpdate = true;

  // Published chain observations and our target are deliberately separate.
  c=boardChain.ctx;title(c,1200,'ВСЕ РАСХОДЫ + 5% НАЦЕНКИ','#17603c');
  c.textAlign='left';c.fillStyle=INK;c.font='bold 44px sans-serif';c.fillText('180 товаров · одинаковые фасовки',40,170);
  c.font='36px sans-serif';c.fillText('Нажмите на товар: цепочка цены над упаковкой.',40,240);
  c.fillText('Сеть: московский каталог 1–7 декабря 2026.',40,310);
  c.fillStyle='#956325';c.fillText('Закупка плановая — для цены ниже сети.',40,390);
  c.font='32px sans-serif';c.fillText('Производитель → доставка → расходы → 5%.',40,465);
  c.fillText('Реальную цену подтвердят договоры с поставщиками.',40,530);boardChain.tex.needsUpdate=true;

  // --- табло 3
  c = boardStart.ctx;
  title(c, 1200, "Первые месяцы — самое трудное", "#b45309");
  c.textAlign = "left"; c.fillStyle = INK; c.font = "36px sans-serif";
  c.fillText(`В 1-й месяц придёт меньше людей: ~${e.m1C} в день вместо ${S.offC + S.onC}.`, 40, 160);
  c.fillText("Расходы те же, а делятся на меньше покупок —", 40, 210);
  c.fillText(`честная цена была бы на ${pct1(e.m1HonestMk)} выше закупки.`, 40, 256);
  c.fillStyle = "#b45309"; c.font = "bold 44px sans-serif";
  c.fillText(`Чтобы цены были низкими сразу,`, 40, 330);
  c.fillText(`нужно вложить ${fmtRub(e.rampSubsidy)} на 5 месяцев.`, 40, 384);
  c.fillStyle = GREY; c.font = "32px sans-serif";
  c.fillText(`Ещё риск: сломался холодильник — и деньги на новые`, 40, 460);
  c.fillText(`магазины (${fmtRub(Math.max(0, e.netAfterTax))} в месяц) уйдут на ремонт.`, 40, 504);
  c.fillText(e.totC > POS_LIMIT ? `Касса не успевает: ${e.totC} покупок в день — нужна вторая.` : `Одна касса справляется: ${e.totC} покупок в день.`, 40, 560);
  boardStart.tex.needsUpdate = true;

  // --- штендер у входа
  c = chalk.ctx;
  c.fillStyle = "#2f4f3f"; c.fillRect(0, 0, 500, 700);
  c.strokeStyle = "#c8a46a"; c.lineWidth = 18; c.strokeRect(9, 9, 482, 682);
  c.fillStyle = "#ffffff"; c.textAlign = "center"; c.font = "bold 46px sans-serif";
  c.fillText("КАК У НАС", 250, 90); c.fillText("СЧИТАЕТСЯ ЦЕНА", 250, 145);
  c.font = "38px sans-serif"; c.fillStyle = "#e2f5ea";
  ["цена поставщика", "+ аренда и зарплата", "+ налоги", "+ 5% сверху", "после всех расходов"].forEach((t, i) => c.fillText(t, 250, 230 + i * 56));
  c.fillStyle = "#fde68a"; c.font = "bold 40px sans-serif";
  c.fillText("Заходите — всё", 250, 560); c.fillText("написано внутри", 250, 610);
  chalk.tex.needsUpdate = true;

  drawTags(e);
  drawPanel(e);
}

// --- ценники
const TAGS = [
  ["dairy", 2.85, 2.35, 6.7, Math.PI], ["meat", 8.3, 2.35, 6.7, Math.PI], ["deli_fr", 10.5, 2.35, 6.7, Math.PI],
  ["bread", 12.6, 1.95, 6.75, Math.PI], ["grocery", 3.6, 2.05, 3.35, Math.PI], ["drk_isl", 9.0, 2.05, 3.35, Math.PI],
  ["house_sh", 0.8, 1.86, 2.95, Math.PI / 2], ["freezer1", .18, 2.1, 1.4, Math.PI], ["veg", SW - .21, 1.86, 2.75, -Math.PI / 2],
  ["fruit", SW - .21, 1.86, 5.95, -Math.PI / 2],
];
const tagMeshes = TAGS.map(([id, x, y, z, ry]) => {
  const t = canvasPlane(520, 300, 0.85, 0.49);
  t.mesh.position.set(x, y, z); t.mesh.rotation.y = ry;
  t.mesh.userData = { equipId: id, t };
  const backSide = new THREE.Mesh(t.mesh.geometry, t.mesh.material); backSide.rotation.y = Math.PI;
  backSide.userData = t.mesh.userData; t.mesh.add(backSide); interactables.push(backSide);
  shopGroup.add(t.mesh); interactables.push(t.mesh);
  return t.mesh;
});
function drawTag(c, spec, e, w, h) {
  c.fillStyle='#f8fbf2';c.fillRect(0,0,w,h);c.fillStyle='#214d39';c.fillRect(0,0,w,70);
  c.textAlign='left';c.font='bold 30px sans-serif';c.fillStyle='#ffffff';c.fillText(categories[spec.id]||spec.title,18,46);
  const count=catalog.filter(p=>p.category===spec.id).length;
  c.fillStyle='#214d39';c.font='bold 64px sans-serif';c.fillText(`${count} товаров`,22,150);
  c.font='27px sans-serif';c.fillText('Выбрать → добавить в корзину',22,208);
  c.fillStyle='#6b795f';c.font='22px sans-serif';c.fillText('Москва · цены каталога 1–7 декабря',22,254);

}
function drawTags(e) {
  tagMeshes.forEach(m => {
    const spec = SAMPLE_SKUS.find(s => s.id === m.userData.equipId);
    drawTag(m.userData.t.ctx, spec, e, 520, 300);
    m.userData.t.tex.needsUpdate = true;
  });
}

// --- пульт у входа
const PW = 1024, PH = 760;
const panel = canvasPlane(PW, PH, 1.2, 0.89);
panel.mesh.position.set(4.6, 1.35, 1.6);
panel.mesh.lookAt(6.9, 1.35, -1.0);
panel.mesh.userData.panel = true;
shopGroup.add(panel.mesh); interactables.push(panel.mesh);
const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 0.95, 12), mat(0x94a3b8, { m: 0.5 }));
stand.position.set(4.6, 0.47, 1.6); shopGroup.add(stand);
obstacle(4.45, 1.45, 0.3, 0.3);
let panelButtons = [];
function drawPanel(e) {
  const c = panel.ctx;
  panelButtons = [];
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, PW, PH);
  c.fillStyle = "#0f766e"; c.fillRect(0, 0, PW, 84);
  c.fillStyle = "#fff"; c.font = "bold 44px sans-serif"; c.textAlign = "left";
  c.fillText("ПУЛЬТ: что будет, если…", 30, 58);
  const btn = (x, y, w, h, label, act, on = false) => {
    c.fillStyle = on ? "#0d9488" : "#e2e8f0"; c.fillRect(x, y, w, h);
    c.fillStyle = on ? "#ffffff" : INK; c.font = "bold 32px sans-serif"; c.textAlign = "center";
    c.fillText(label, x + w / 2, y + h / 2 + 12); c.textAlign = "left";
    panelButtons.push({ x, y, w, h, act });
  };
  const row = (y, label, value, dec, inc) => {
    c.fillStyle = INK; c.font = "32px sans-serif"; c.fillText(label, 30, y + 44);
    btn(600, y, 84, 64, "−", dec);
    c.fillStyle = "#0369a1"; c.font = "bold 34px sans-serif"; c.textAlign = "center"; c.fillText(value, 790, y + 45); c.textAlign = "left";
    btn(900, y, 84, 64, "+", inc);
  };
  row(104, "Покупателей в день", String(S.offC), () => setVal("offC", S.offC - 20, 80, 1500), () => setVal("offC", S.offC + 20, 80, 1500));
  row(184, "Какой месяц работаем", `${S.monthIdx}-й`, () => setVal("monthIdx", S.monthIdx - 1, 1, 12), () => setVal("monthIdx", S.monthIdx + 1, 1, 12));
  row(264, "Сеть берёт товар дешевле на", `${S.gapPct}%`, () => setVal("gapPct", S.gapPct - 2, 0, 25), () => setVal("gapPct", S.gapPct + 2, 0, 25));
  c.fillStyle = INK; c.font = "32px sans-serif"; c.fillText("Налог НДС", 30, 390);
  btn(300, 346, 220, 64, "по закону", () => setSeg("taxMode", "auto"), S.taxMode === "auto");
  btn(532, 346, 220, 64, "нет", () => setSeg("taxMode", "none"), S.taxMode === "none");
  btn(764, 346, 220, 64, "есть", () => setSeg("taxMode", "vat"), S.taxMode === "vat");
  c.fillStyle = INK; c.fillText("Цена", 30, 470);
  btn(300, 426, 330, 64, "честная", () => setSeg("priceMode", "auto"), S.priceMode === "auto");
  btn(654, 426, 330, 64, `обещанная +${S.capMk}%`, () => setSeg("priceMode", "cap"), S.priceMode === "cap");
  c.fillStyle='#e7f1df';c.fillRect(20,520,PW-40,220);c.fillStyle=GREEN;c.font='bold 48px sans-serif';
  c.fillText('Все расходы + 5% наценки',44,585);
  c.fillStyle=INK;c.font='30px sans-serif';c.fillText('Курок по полке → товары и корзина.',44,645);
  c.fillText('Настройки меняют расходы и допустимую закупку.',44,704);
  panel.tex.needsUpdate = true;
}
function setVal(key, v, min, max) {
  S[key] = Math.max(min, Math.min(max, v));
  const map = { offC: "inOffC", monthIdx: "inMonth", gapPct: "inGap" };
  if (map[key]) document.getElementById(map[key]).value = S[key];
  refreshUI();
}
function setSeg(key, val) { S[key] = val; syncSegButtons(); refreshUI(); }
function syncSegButtons() {
  const groups = { priceModeGroup: ["pm", S.priceMode], delivModeGroup: ["dm", S.delivMode], taxGroup: ["tx", S.taxMode] };
  for (const [id, [attr, val]] of Object.entries(groups))
    document.querySelectorAll(`#${id} .seg-b`).forEach(b => b.classList.toggle("active", b.dataset[attr] === val));
  document.getElementById("capMarkupWrap").style.display = S.priceMode === "cap" ? "block" : "none";
}
function pressPanel(uv) {
  const px = uv.x * PW, py = (1 - uv.y) * PH;
  const b = panelButtons.find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (b) b.act();
}

// --- карточка в VR
const vrCard = canvasPlane(520, 300, 0.78, 0.45, { transparent: true });
vrCard.mesh.visible = false; vrCard.mesh.renderOrder = 10; vrCard.mesh.material.depthTest = false;
scene.add(vrCard.mesh);
function drawVRCard(id, e) {
  const spec = SAMPLE_SKUS.find(s => s.id === id);
  if (!spec) return false;
  const c = vrCard.ctx;
  if (spec.inCost > 0) drawTag(c, spec, e, 520, 300);
  else {
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, 520, 300);
    c.fillStyle = "#0f766e"; c.fillRect(0, 0, 520, 14);
    c.fillStyle = INK; c.textAlign = "left"; c.font = "bold 36px sans-serif"; c.fillText(spec.title, 22, 64);
    c.font = "26px sans-serif"; c.fillStyle = GREY; wrapText(c, spec.desc, 22, 112, 476, 34);
    c.fillStyle = INK; c.font = "bold 30px sans-serif"; c.fillText(`Сейчас: ${e.totC} покупок в день`, 22, 270);
  }
  vrCard.tex.needsUpdate = true;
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

// VR catalogue uses the same cart and integer kopeck calculations as desktop.
const shopVR=canvasPlane(1200,1000,1.32,1.10);
shopVR.mesh.visible=false;shopVR.mesh.userData.shop=true;shopVR.mesh.renderOrder=20;shopVR.mesh.material.depthTest=false;scene.add(shopVR.mesh);
let vrCategory='',vrPage=0,vrBasket=false,vrSelected=null,vrButtons=[];
function placeShopVR(point){const p=camera.getWorldPosition(new THREE.Vector3()),d=new THREE.Vector3();camera.getWorldDirection(d);d.y=0;d.normalize();shopVR.mesh.position.copy(p).addScaledVector(d,1.15);shopVR.mesh.position.y=p.y-.12;shopVR.mesh.lookAt(p);shopVR.mesh.visible=true;vrCard.mesh.visible=false;}
function drawShopVR(){if(!shopping)return;const c=shopVR.ctx;c.fillStyle='#f7f7f2';c.fillRect(0,0,1200,1000);vrButtons=[];
 const text=(s,x,y,size=26,color='#193b2e')=>{c.font=`${size}px sans-serif`;c.fillStyle=color;c.textAlign='left';c.fillText(s,x,y)};
 const btn=(s,x,y,w,h,act)=>{c.fillStyle='#d5e5c4';c.fillRect(x,y,w,h);text(s,x+14,y+h*.65,26);vrButtons.push({x,y,w,h,act})};
 c.fillStyle='#173f32';c.fillRect(0,0,1200,96);text('НАРОДНЫЙ · МОСКВА · 180 ТОВАРОВ',26,48,32,'#ffffff');text('Сеть: каталог декабря · Народный: расходы +5%',26,80,22,'#d7e6c6');
 btn('Закрыть',1030,14,150,60,()=>{shopVR.mesh.visible=false});
 btn(vrBasket?'Все товары':'Корзина',24,108,210,56,()=>{vrBasket=!vrBasket;vrPage=0;drawShopVR()});
 btn('Все отделы',250,108,230,56,()=>{vrCategory='';vrPage=0;drawShopVR()});
 text(categories[vrCategory]||'Выбирай товар и нажимай +',500,145,26);
 const cart=shopping.getCart(),items=shopping.catalog.filter(p=>(!vrCategory||p.category===vrCategory)&&(!vrBasket||cart[p.id]));
 const pages=Math.max(1,Math.ceil(items.length/5));vrPage=Math.min(vrPage,pages-1);
 items.slice(vrPage*5,vrPage*5+5).forEach((p,i)=>{const y=184+i*98,v=shopping.getPrice(p);c.fillStyle=i%2?'#edf2e8':'#ffffff';c.fillRect(20,y,1160,90);
 const name=p.name.length>57?p.name.slice(0,55)+'…':p.name;text(name,34,y+32,25);text(`Народный (расходы +5%): ${money(v.ours)}   Сеть: ${money(v.chain)}`,34,y+66,23);
 btn('?',825,y+12,55,64,()=>{vrSelected=p.id;drawShopVR()});btn('−',895,y+12,60,64,()=>shopping.change(p.id,-1));text(String(cart[p.id]||0),974,y+52,28);btn('+',1045,y+12,90,64,()=>shopping.change(p.id,1));});
 if(!items.length)text('Корзина пуста. Добавьте товары кнопкой +.',40,240,30);
 btn('←',24,690,90,55,()=>{vrPage=Math.max(0,vrPage-1);drawShopVR()});text(`${vrPage+1} / ${pages}`,145,728,26);btn('→',275,690,90,55,()=>{vrPage=Math.min(pages-1,vrPage+1);drawShopVR()});
 const chosen=shopping.catalog.find(p=>p.id===vrSelected)||items[vrPage*5];if(chosen){const v=shopping.getPrice(chosen);text(chosen.name.slice(0,65),24,790,24);text(`Производитель ${money(v.producer)} + посредник ${money(v.middle)} + доставка ${money(v.delivery)}`,24,827,23);text(`Все расходы ${money(v.totalCost)} + 5% ${money(v.profit)} = ${money(v.ours)}`,24,863,25);text(`Закупка: план / ваш ввод. Итог = все расходы + 5%.`,24,896,21,'#856222')}
 const t=shopping.getTotals(),d=t.chain-t.ours;c.fillStyle='#173f32';c.fillRect(0,920,1200,80);text(`Корзина ${t.count} · Народный ${money(t.ours)} · Сеть ${money(t.chain)}`,24,951,27,'#fff');text(`${d>=0?'Экономия по плану':'Переплата'}: ${money(Math.abs(d))}`,24,983,26,'#dbe9a6');shopVR.tex.needsUpdate=true;}
function pressShopVR(uv){const x=uv.x*1200,y=(1-uv.y)*1000;vrButtons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.act()}

// A selected package owns one price card. No category list is opened on shelf clicks.
const singleCard=canvasPlane(900,1000,.76,.845);
singleCard.mesh.visible=false;singleCard.mesh.userData.singleCard=true;singleCard.mesh.renderOrder=25;singleCard.mesh.material.depthTest=false;scene.add(singleCard.mesh);
let singleSelected=null,singleButtons=[];
function selectProduct(id,focus=false){
 const mesh=productDisplays.byId.get(id);if(!mesh||!shopping)return;
 if(singleSelected!==id)penClearCard();singleSelected=id;shopVR.mesh.visible=false;vrCard.mesh.visible=false;
 if(focus&&!renderer.xr.isPresenting){
  setCamMode('walk');scene.updateMatrixWorld(true);
  const p=mesh.getWorldPosition(new THREE.Vector3()),n=mesh.userData.normal.clone();if(n.y>.5)n.set(0,0,-1);
  const tangent=new THREE.Vector3(-n.z,0,n.x),ray=new THREE.Raycaster(),targets=pickTargets();let destination=null,fallback=null;
  for(const distance of [1.25,.85,.55,.4,1.65,2.1]){
   for(const shift of [0,.45,-.45,.9,-.9]){
    const dest=p.clone().addScaledVector(n,distance).addScaledVector(tangent,shift);dest.y=0;
    if(!canStand(dest.x,dest.z))continue;if(!fallback)fallback=dest;
    const eye=dest.clone();eye.y=1.65;ray.set(eye,p.clone().sub(eye).normalize());
    const hit=ray.intersectObjects(targets,false)[0];if(hit?.object.userData.productId===id){destination=dest;break;}
   }if(destination)break;
  }
  if(!destination){
   outer:for(const distance of [.5,.75,1,1.25,1.5,1.75,2,2.25])for(let angle=0;angle<Math.PI*2;angle+=Math.PI/12){
    const dest=new THREE.Vector3(p.x+Math.cos(angle)*distance,0,p.z+Math.sin(angle)*distance);
    if(dest.x<.4||dest.x>SW-.4||dest.z<.38||dest.z>7.25||!canStand(dest.x,dest.z))continue;
    const eye=dest.clone();eye.y=1.65;ray.set(eye,p.clone().sub(eye).normalize());
    if(ray.intersectObjects(targets,false)[0]?.object.userData.productId===id){destination=dest;break outer;}
   }
  }
  if(destination||fallback)cameraRig.position.copy(destination||fallback);
  cameraRig.rotation.set(0,0,0);camera.position.set(0,1.65,0);
  const head=camera.getWorldPosition(new THREE.Vector3()),dir=p.clone().sub(head);
  yaw=Math.atan2(-dir.x,-dir.z);pitch=Math.max(-1.1,Math.min(1.1,Math.atan2(dir.y,Math.hypot(dir.x,dir.z))));
  camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);scene.updateMatrixWorld(true);

 }
 selectedOutline.setFromObject(mesh);selectedOutline.visible=true;shopping.select(id,!renderer.xr.isPresenting);drawSingleCard();updateSingleCardPosition();
}
function drawSingleCard(){if(!singleSelected||!shopping)return;const p=catalog.find(p=>p.id===singleSelected),v=shopping.getPrice(p),c=singleCard.ctx;singleButtons=[];
 const T=(s,x,y,size,color='#14261c',align='left')=>{c.font=`bold ${size}px sans-serif`;c.fillStyle=color;c.textAlign=align;c.fillText(s,x,y)};
 c.fillStyle='#ffffff';c.fillRect(0,0,900,1000);
 c.fillStyle='#14532d';c.fillRect(0,0,900,132);c.font='bold 40px sans-serif';c.fillStyle='#fff';c.textAlign='left';wrapText(c,p.name,24,52,850,44);
 const cheaper=v.diff>=0,pct=v.chain?Math.abs(v.diff)/v.chain*100:0;
 c.fillStyle=cheaper?'#16a34a':'#dc2626';c.fillRect(16,146,868,150);
 T(cheaper?`ЭКОНОМИЯ ${money(Math.abs(v.diff))}`:`ДОРОЖЕ НА ${money(Math.abs(v.diff))}`,450,215,58,'#fff','center');
 T(`${cheaper?'дешевле':'дороже'} сети на ${pct.toFixed(0)}%  ·  у нас ${money(v.ours)}  ·  в сети ${money(v.chain)}`,450,270,27,'#fff','center');
 const parts=[['Производителю',v.producer,'#2563eb'],['Посреднику',v.middle,'#9333ea'],['Доставка до магазина',v.delivery,'#ea580c'],['Работа магазина и налоги',v.expenses,'#dc2626'],['Наценка 5% (на новые магазины)',v.profit,'#16a34a']];
 let x=24;const W0=852,sum=parts.reduce((a,q)=>a+q[1],0)||1;parts.forEach(([,val,col])=>{const w=W0*val/sum;c.fillStyle=col;c.fillRect(x,312,w,34);x+=w});
 parts.forEach(([label,val,col],k)=>{const y=398+k*52;c.fillStyle=col;c.fillRect(24,y-26,26,26);T(label,64,y,31);T(money(val),876,y,33,col,'right')});
 c.fillStyle='#14261c';c.fillRect(24,648,852,3);T('ЦЕНА У НАС',24,698,34);T(money(v.ours),876,698,40,'#14532d','right');
 const button=(label,x,y,w,act,col='#15803d')=>{c.fillStyle=col;c.fillRect(x,y,w,74);T(label,x+w/2,y+50,32,'#fff','center');singleButtons.push({x,y,w,h:74,act})};
 button('−',24,738,96,()=>shopping.change(p.id,-1),'#64748b');T(`${shopping.getCart()[p.id]||0} в тележке`,140,788,30);button('+ В ТЕЛЕЖКУ',430,738,340,()=>shopping.change(p.id,1));button('×',790,738,86,()=>shopping.closeProduct(),'#64748b');
 T(v.custom?'Суммы поставщика — ваши':'Закупка — план, не цена поставщика',24,862,26,'#92400e');T('Сеть: каталог Москвы 1–7 декабря 2026',24,906,26,'#475569');T('Маркер: A, потом наведи правый луч сюда и держи курок',24,950,24,'#2563eb');
 singleCard.tex.needsUpdate=true;
}
function pressSingleCard(uv){const x=uv.x*900,y=(1-uv.y)*1000;singleButtons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.act()}
const singleAnchor=new THREE.Vector3();
function updateSingleCardPosition(){
 if(!singleSelected||!shopping)return;const mesh=productDisplays.byId.get(singleSelected);mesh.getWorldPosition(singleAnchor);singleAnchor.y+=mesh.userData.height*.5*W.scale.y+.035;selectedOutline.setFromObject(mesh);
 if(renderer.xr.isPresenting){const hand=controllers.find(c=>c.userData.handedness==='left')||controllers[0];if(singleCard.mesh.parent!==hand){hand.add(singleCard.mesh);singleCard.mesh.position.set(0,.2,-.08);singleCard.mesh.rotation.set(-.55,0,0);singleCard.mesh.scale.setScalar(.5);}singleCard.mesh.visible=true;}
 else{if(singleCard.mesh.parent!==scene){scene.add(singleCard.mesh);singleCard.mesh.scale.setScalar(1);}singleCard.mesh.visible=false;const point=singleAnchor.clone().project(camera),rect=renderer.domElement.getBoundingClientRect();shopping.position(rect.left+(point.x+1)*rect.width/2,rect.top+(1-point.y)*rect.height/2,point.z>=-1&&point.z<=1&&Math.abs(point.x)<1.3&&Math.abs(point.y)<1.3);}
}

// ============================================================================
// 5. ЛЮДИ (руки, ноги, походка) — у каждого свой маршрут, никто не толкается
// ============================================================================
const SKIN = [0xf1c7a5, 0xe0ac86, 0xc68c64, 0xf5d3b8];
const capsule = new THREE.CapsuleGeometry(0.075, 0.42, 4, 8);
const armGeo = new THREE.CapsuleGeometry(0.05, 0.42, 4, 8);
const headGeo = new THREE.SphereGeometry(0.115, 14, 12);
const torsoGeo = new THREE.CapsuleGeometry(0.17, 0.36, 4, 10);
function person(shirt, pants, skin, hair, extra) {
  const g = new THREE.Group();
  const limb = (geo, m, x, y) => { const piv = new THREE.Group(); piv.position.set(x, y, 0); const l = new THREE.Mesh(geo, m); l.position.y = -0.27; l.castShadow = true; piv.add(l); g.add(piv); return piv; };
  const legL = limb(capsule, mat(pants), -0.09, 0.86), legR = limb(capsule, mat(pants), 0.09, 0.86);
  const torso = new THREE.Mesh(torsoGeo, mat(shirt)); torso.position.y = 1.15; torso.scale.set(1, 1, 0.7); torso.castShadow = true; g.add(torso);
  const armL = limb(armGeo, mat(shirt), -0.23, 1.42), armR = limb(armGeo, mat(shirt), 0.23, 1.42);
  const head = new THREE.Mesh(headGeo, mat(skin)); head.position.y = 1.62; head.castShadow = true; g.add(head);
  const hr = new THREE.Mesh(headGeo, mat(hair)); hr.position.set(0, 1.66, 0.02); hr.scale.set(1.04, 0.75, 1.04); g.add(hr);
  if (extra === "basket") box(g, 0.2, 0.7, -0.15, 0.32, 0.2, 0.22, mat(0xe11d48));
  if (extra === "courier") box(g, -0.22, 1.0, 0.14, 0.44, 0.46, 0.34, mat(0x22c55e));
  W.add(g);
  return { g, legL, legR, armL, armR, phase: Math.random() * 6 };
}
function animateWalk(p, moving, dt) {
  p.phase += dt * (moving ? 7 : 0);
  const s = moving ? Math.sin(p.phase) * 0.55 : 0;
  p.legL.rotation.x = s; p.legR.rotation.x = -s; p.armL.rotation.x = -s * 0.8; p.armR.rotation.x = s * 0.8;
}
// маршрут: замкнутый (loop) или туда-обратно с паузами
function walker(p, pts, speed, loop, offset = 0) {
  const segs = []; let L = 0;
  const all = loop ? [...pts, pts[0]] : pts;
  for (let i = 0; i < all.length - 1; i++) { const l = Math.hypot(all[i + 1][0] - all[i][0], all[i + 1][1] - all[i][1]); segs.push(l); L += l; }
  return { p, all, segs, L, speed, loop, d: offset * L, dir: 1, wait: 0 };
}
function stepWalker(w, dt) {
  let moving = true;
  if (w.wait > 0) { w.wait -= dt; moving = false; }
  else {
    w.d += w.speed * dt * w.dir;
    if (w.loop) w.d = ((w.d % w.L) + w.L) % w.L;
    else if (w.d >= w.L || w.d <= 0) { w.d = Math.max(0, Math.min(w.L, w.d)); w.dir *= -1; w.wait = 2.5; }
  }
  let d = w.d, i = 0;
  while (i < w.segs.length - 1 && d > w.segs[i]) { d -= w.segs[i]; i++; }
  const a = w.all[i], b = w.all[i + 1], f = Math.min(1, d / w.segs[i]);
  const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
  w.p.g.position.set(x, 0, z);
  if (moving) { const dx = (b[0] - a[0]) * w.dir, dz = (b[1] - a[1]) * w.dir; w.p.g.rotation.y = Math.atan2(dx, dz); }
  animateWalk(w.p, moving, dt);
}
const LOOP_A = [[1.5, 2.8], [5.7, 2.8], [5.7, 4.9], [1.5, 4.9]];
const LOOP_B = [[6.9, 2.8], [11.6, 2.8], [11.6, 4.9], [6.9, 4.9]];
const LANE_C = [[1.2, 6.15], [12.4, 6.15]];
const shoppers = [
  walker(person(0x60a5fa, 0x334155, SKIN[0], 0x3f2a1d, "basket"), LOOP_A, 0.55, true, 0),
  walker(person(0xf472b6, 0x1e3a8a, SKIN[1], 0x111111, "basket"), LOOP_B, 0.5, true, 0.1),
  walker(person(0xfbbf24, 0x475569, SKIN[3], 0x8b5a2b), LANE_C, 0.45, false, 0.3),
  walker(person(0x34d399, 0x3f3f46, SKIN[2], 0x1f1f1f, "basket"), LOOP_A, 0.55, true, 0.5),
  walker(person(0xc084fc, 0x27272a, SKIN[0], 0xd4a373), LOOP_B, 0.5, true, 0.6),
];
const cashier = person(0x0d9488, 0x1f2937, SKIN[1], 0x2b1b10);
cashier.g.position.set(10.6, 0, 0.45);
const buyer = person(0xef4444, 0x1e3a8a, SKIN[3], 0x6b4423, "basket");
buyer.g.position.set(10.6, 0, 1.95); buyer.g.rotation.y = Math.PI;
const couriers = [
  walker(person(0x16a34a, 0x1f2937, SKIN[2], 0x111111, "courier"), [[-14, -2.6], [5.6, -2.6], [6.6, -0.55]], 1.1, false, 0),
  walker(person(0x16a34a, 0x1f2937, SKIN[0], 0x3a2a1a, "courier"), [[24, -1.9], [8.4, -1.9], [7.4, -0.55]], 1.0, false, 0.5),
];
const passers = [
  walker(person(0x93c5fd, 0x52525b, SKIN[1], 0x222222), [[-26, -14.6], [34, -14.6]], 1.2, false, 0.2),
  walker(person(0xfca5a5, 0x3f3f46, SKIN[0], 0x7c4a2a), [[34, -13.4], [-26, -13.4]], 1.1, false, 0.7),
];

// ============================================================================
// 6. БОКОВЫЕ ПАНЕЛИ (ПК / 2D-окно)
// ============================================================================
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
  $("vMonth").textContent = `${S.monthIdx}-й (людей ${Math.round(eco.pct * 100)}%)`;
  $("vOpex").textContent = fmtRub(S.opex);
  $("vShrink").textContent = S.shrinkPct.toFixed(1) + "%";
  $("vRiskBuf").textContent = S.riskBufPct.toFixed(1) + "%";
  $("vWallMode").textContent = S.wallH === 100 ? "Полный зал" : S.wallH + "%";
  $("lblModeTag").textContent = S.priceMode === "auto" ? "честная" : `обещанная +${S.capMk}%`;

  const ok = eco.saveRub >= 0, perC = DAYS * eco.totC;
  const set = (id, t, cls) => { const el = $(id); el.textContent = t; el.className = "v " + (cls || ""); };
  set("hudMk", fmtRub(eco.checkSell), "");
  set("hudSave", ok ? `дешевле на ${fmtRub(eco.saveRub)}` : `дороже на ${fmtRub(-eco.saveRub)}`, ok ? "ok" : "bad");
  set("hudFund", (eco.netAfterTax >= 0 ? "+" : "") + fmtRub(eco.netAfterTax) + " в мес.", eco.netAfterTax >= 0 ? "ok" : "bad");
  set("hudNet", String(eco.totC), eco.totC > POS_LIMIT ? "warn" : "");

  $("heroCard").classList.toggle("neg", !ok);
  $("heroSaveBig").textContent = ok ? `Дешевле сети на ${fmtRub(eco.saveRub)}` : `Дороже сети на ${fmtRub(-eco.saveRub)}`;
  $("heroSaveBig").style.color = ok ? "#047857" : "#be123c";
  const need = ok ? null : trafficToBeatChain();
  $("heroSaveSub").innerHTML = ok
    ? `Покупка у нас <b>${fmtRub(eco.checkSell)}</b>, в сети <b>${fmtRub(eco.checkNetSell)}</b>. Семья, которая ходит каждый день, сэкономит <b>≈${fmtRub(eco.saveRub * 30)}</b> в месяц.`
    : `Покупка у нас <b>${fmtRub(eco.checkSell)}</b>, в сети <b>${fmtRub(eco.checkNetSell)}</b>. Главная причина: сеть покупает товар на ${S.gapPct}% дешевле. ${need ? `Стать дешевле можно при <b>${need}</b> покупателях в день.` : "Нужно закупать дешевле."}`;
  const parts = [[S.cogsBasket, "#3b82f6", "товар"], [eco.fixedTotal / perC, "#f59e0b", "аренда и зарплата"], [eco.varCost / perC, "#a855f7", "порча и банк"], [(eco.usn + eco.vat) / perC, "#ef4444", "налоги"], [Math.max(0, eco.netAfterTax) / perC, "#22c55e", "новые магазины"]];
  const tot = parts.reduce((s, p) => s + p[0], 0);
  $("rubBar").innerHTML = parts.map(p => `<div style="width:${Math.max(0.8, p[0] / tot * 100)}%;background:${p[1]}"></div>`).join("");
  $("rubLegend").innerHTML = parts.map(p => `<span><b style="color:${p[1]}">■</b> ${p[2]} ${fmtRub(p[0])}</span>`).join("");

  $("openLedger").innerHTML = [
    ["Поставщику за товар", S.cogsBasket],
    ["Аренда, зарплата продавцов, свет", eco.fixedTotal / perC],
    ["Испорченный товар, пакеты, комиссия банка", eco.varCost / perC],
    ["Налог с прибыли (УСН)", eco.usn / perC],
    [eco.vatOn ? "НДС 5% (обязателен: оборот больше 20 млн в год)" : "НДС (пока не платим)", eco.vat / perC],
    ["Откладываем на новые магазины", eco.netAfterTax / perC],
  ].map(([l, v]) => `<div class="exp-row"><span>${l}</span><b>${v >= 0 ? "" : "−"}${fmtRub(Math.abs(v))}</b></div>`).join("")
    + `<div class="exp-row" style="border-top:1px solid #cbd5e1;padding-top:5px;margin-top:3px;"><b>Покупатель платит</b><b style="color:#0f766e">${fmtRub(eco.checkSell)}</b></div>`;

  const risks = [
    ["Первые месяцы", eco.rampSubsidy > 0 ? "warn" : "ok", `В 1-й месяц людей почти вдвое меньше. Чтобы цены были низкими сразу, нужно вложить <b>${fmtRub(eco.rampSubsidy)}</b>.`],
    ["Сеть закупает дешевле", S.gapPct >= eco.breakEvenGap * 100 ? "bad" : "ok", `Сейчас разница ${S.gapPct}%. Мы дешевле сети, только если она меньше <b>${Math.max(0, eco.breakEvenGap * 100).toFixed(0)}%</b>. Помогает общий закуп с другими магазинами.`],
    ["Налог НДС", eco.annRev > VAT_LIMIT && !eco.vatOn ? "bad" : "ok", `Продаём на ${fmtK(eco.annRev)} в год. ${eco.annRev > VAT_LIMIT ? (eco.vatOn ? `Это больше 20 млн, поэтому платим НДС: <b>+${fmtRub(eco.vat / perC)}</b> в каждой покупке.` : "<b>НДС обязателен, а он выключен</b> — цена занижена.") : "До 20 млн в год НДС не нужен."}`],
    ["Поломки", S.riskBufPct > 0 ? "ok" : "warn", `На новые магазины остаётся ${fmtRub(Math.max(0, eco.netAfterTax))} в месяц. Сломанный холодильник может съесть всё.`],
    ["Касса", eco.totC > POS_LIMIT ? "warn" : "ok", eco.totC > POS_LIMIT ? `${eco.totC} покупок в день — одна касса не успеет, нужна вторая.` : `${eco.totC} покупок в день — одна касса справляется.`],
  ];
  $("hiddenRisks").innerHTML = risks.map(([t, tag, txt]) => `<div class="risk-card"><div class="risk-head"><span>${t}</span><span class="tag ${tag}">${tag === "ok" ? "нормально" : tag === "warn" ? "внимание" : "проблема"}</span></div><div>${txt}</div></div>`).join("");

  wallGroup.scale.y = S.wallH / 100;
  [...shoppers.map(w => w.p), ...couriers.map(w => w.p), ...passers.map(w => w.p), cashier, buyer].forEach(p => { p.g.visible = S.people; });
  tagMeshes.forEach(m => { m.visible = S.tags; });
  drawBoards(eco);
  shopping?.render();
  updateBasketSummary();
  if(shopping)drawSingleCard();
  if(shopping && shopVR.mesh.visible)drawShopVR();
  if (S.selectedObjId) updateInspector(S.selectedObjId);
}

function updateInspector(id) {
  if(categories[id]) {document.getElementById('inspTitle').textContent=categories[id];document.getElementById('inspSub').textContent='Нажмите на конкретную упаковку: цепочка цены появится над ней.';document.getElementById('inspGrid').innerHTML='<div class="insp-cell">Сеть: каталог декабря</div><div class="insp-cell">Народный: расчёт</div>';return;}
  const spec = SAMPLE_SKUS.find(s => s.id === id);
  if (!spec) return;
  document.getElementById("inspTitle").textContent = spec.inCost > 0 ? spec.sku : spec.title;
  document.getElementById("inspSub").textContent = spec.desc;
  const g = document.getElementById("inspGrid");
  if (spec.inCost > 0) {
    const p = skuPrices(spec, eco);
    g.innerHTML = `<div class="insp-cell">Цена у нас<b>${p.sellP.toFixed(2)} ₽</b></div>
      <div class="insp-cell">В сети<b style="color:${p.diff >= 0 ? '#047857' : '#be123c'}">≈ ${p.netP.toFixed(0)} ₽</b></div>
      <div class="insp-cell">Поставщику<b>${spec.inCost.toFixed(2)} ₽</b></div>
      <div class="insp-cell">Магазину + новые<b>${(p.expPart + p.devPart).toFixed(2)} ₽</b></div>`;
  } else {
    g.innerHTML = `<div class="insp-cell">Покупок в день<b>${eco.totC}</b></div><div class="insp-cell">Из них онлайн<b>${eco.onC}</b></div>`;
  }
  if (renderer.xr.isPresenting && vrCard.mesh.visible) drawVRCard(id, eco);
}

// ============================================================================
// 7. УПРАВЛЕНИЕ: ПК, ТЕЛЕФОН, 2D-ОКНО
// ============================================================================
let yaw = Math.PI, pitch = 0;
const keys = {}, padState = { f: 0, b: 0, tl: 0, tr: 0 };
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const START = [6.9, 1.0];

function applyCutaway() {
  const cut = S.camMode === "iso" || S.camMode === "plan" || W.scale.x < 0.6;
  if (upperFloors) upperFloors.visible = !cut;
  ceilingGroup.visible = !cut;
}
function setCamMode(mode) {
  S.camMode = mode;
  document.querySelectorAll("#camBar .btn").forEach(b => b.classList.toggle("active", b.dataset.cam === mode));
  cameraRig.rotation.set(0, 0, 0);
  document.getElementById("movePad").style.display = (mode === "walk" || mode === "wall") ? "grid" : "none";
  if (mode === "walk" || mode === "wall") {
    orbit.enabled = false;
    if (mode === "walk") { cameraRig.position.set(START[0], 0, START[1]); yaw = Math.PI; pitch = 0.02; }
    else { cameraRig.position.set(6.5, 0, -0.4); yaw = Math.PI; pitch = 0.24; }
    camera.position.set(0, 1.65, 0);
  } else {
    cameraRig.position.set(0, 0, 0);
    if (mode === "iso") { camera.position.set(7, 13, -13); orbit.target.set(7, 1, 4); }
    else { camera.position.set(7, 24, 5.01); orbit.target.set(7, 0, 5); }
    orbit.enabled = true; orbit.update();
  }
  applyCutaway();
}
window.addEventListener("keydown", e => { if(shopping?.isOpen() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return; keys[e.code] = true; });
window.addEventListener("keyup", e => { keys[e.code] = false; });

const dom = renderer.domElement;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;
dom.addEventListener("pointerdown", e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; try { dom.setPointerCapture(e.pointerId); } catch (_) {} });
dom.addEventListener("pointermove", e => {
  if (!drag || drag.id !== e.pointerId || orbit.enabled || renderer.xr.isPresenting) return;
  yaw -= (e.clientX - drag.x) * 0.0045;
  pitch = Math.max(-1.1, Math.min(1.1, pitch - (e.clientY - drag.y) * 0.0045));
  drag.x = e.clientX; drag.y = e.clientY;
});
dom.addEventListener("pointerup", e => {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  drag = null;
  if (moved < 8) {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    handlePick(raycaster.intersectObjects(pickTargets(), false), null);
  }
});
dom.addEventListener("pointercancel", () => { drag = null; });
document.querySelectorAll("#movePad button").forEach(b => {
  const k = b.dataset.mv, off = () => { padState[k] = 0; };
  b.addEventListener("pointerdown", e => { e.preventDefault(); padState[k] = 1; });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, off));
});

const pickList = () => [...(cart3d.visible?cartParts:[]), ...productDisplays.meshes, ...(singleCard.mesh.visible?[singleCard.mesh]:[]), ...interactables, ...wallMeshes, ...floorMeshes, ...(shopVR.mesh.visible ? [shopVR.mesh] : [])];
function pickTargets() { return pickList().filter(o => o.visible !== false && (!o.parent || o.parent.visible !== false)); }

function handlePick(hits, ctrl) {
  const hit = hits.find(h=>h.object.userData.singleCard) || hits[0];
  if (!hit) return;
  const o = hit.object;
  if(o.userData.singleCard&&hit.uv){pressSingleCard(hit.uv);return;}
  if(o.userData.cart){cartPick(hit);return;}
  if(o.userData.productId){selectProduct(o.userData.productId,false);return;}
  if(o.userData.shop && hit.uv){pressShopVR(hit.uv);return;}
  if (o.userData.panel && hit.uv) { pressPanel(hit.uv); return; }
  if (o.userData.equipId) {
    S.selectedObjId = o.userData.equipId;
    if(shopping && S.selectedObjId==='pos'){
      if(renderer.xr.isPresenting){vrBasket=true;vrCategory='';vrPage=0;drawShopVR();placeShopVR(hit.point);}else shopping.open();return;
    }
    if(categories[S.selectedObjId]){document.getElementById('inspSub').textContent='Нажмите на конкретную упаковку на полке';return;}

    updateInspector(S.selectedObjId);
    if (renderer.xr.isPresenting && drawVRCard(S.selectedObjId, eco)) placeVRCard(hit.point);
    return;
  }
  if (o.userData.floor && ctrl) {
    if (W.scale.x < 0.95) enterAt(W.worldToLocal(hit.point.clone()));
    else teleportTo(hit.point);
  }
}

// ============================================================================
// 8. VR: ходьба, телепорт, поворот, «макет» (уменьшить/увеличить мир)
// ============================================================================
const headPos = new THREE.Vector3();
const getHead = () => camera.getWorldPosition(headPos);
function canStand(x, z) {
  const s = W.scale.x;
  if (s < 0.95) return true;
  return canStandLocal((x - W.position.x) / s, (z - W.position.z) / s);
}
function moveHeadBy(dx, dz) {
  const h = getHead().clone();
  let nx = h.x, nz = h.z;
  if (canStand(h.x + dx, h.z)) nx = h.x + dx;
  if (canStand(nx, h.z + dz)) nz = h.z + dz;
  cameraRig.position.x += nx - h.x; cameraRig.position.z += nz - h.z;
}
function teleportTo(p) {
  if (!canStand(p.x, p.z)) return;
  const h = getHead();
  cameraRig.position.x += p.x - h.x; cameraRig.position.z += p.z - h.z;
}
function turnAroundHead(a) {
  const h = getHead().clone();
  cameraRig.position.sub(h).applyAxisAngle(Y_AXIS, a).add(h);
  cameraRig.rotation.y += a;
}
function pointAhead(dist) {
  const h = getHead().clone(), f = new THREE.Vector3();
  camera.getWorldDirection(f); f.y = 0; f.normalize();
  return h.addScaledVector(f, dist).setY(0);
}
function resetWorld() {
  W.scale.setScalar(1); W.position.set(0, 0, 0); applyCutaway();
  cameraRig.rotation.set(0, Math.PI, 0);
  const h = getHead();
  cameraRig.position.x += START[0] - h.x; cameraRig.position.z += START[1] - h.z;
  vrCard.mesh.visible = false;
}
function setWorldScale(ns, pivot) {
  const os = W.scale.x;
  const lx = (pivot.x - W.position.x) / os, lz = (pivot.z - W.position.z) / os;
  W.scale.setScalar(ns);
  W.position.set(pivot.x - lx * ns, (1 - ns) * 0.85, pivot.z - lz * ns);
  if (ns >= 0.999) W.position.y = 0;
  applyCutaway();
}
// из макета — «запрыгнуть» в магазин в выбранную точку
function enterAt(local) {
  if (!canStandLocal(local.x, local.z)) return;
  W.scale.setScalar(1); W.position.set(0, 0, 0); applyCutaway();
  const h = getHead();
  cameraRig.position.x += local.x - h.x; cameraRig.position.z += local.z - h.z;
}

const controllers = [];
// --- МАРКЕР: X — включить/выключить, левый курок — рисовать, Y — стереть последнюю линию, нажатие левого стика — цвет
const PEN_COLORS=[0xe11d48,0x2563eb,0x16a34a,0xf59e0b,0x111827];
const penInk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.004,.004,1,6,1,true).rotateX(Math.PI/2).translate(0,0,.5),new THREE.MeshBasicMaterial({color:0xffffff}),40000);
penInk.count=0;penInk.frustumCulled=false;penInk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(penInk);
const penDots=new THREE.InstancedMesh(new THREE.SphereGeometry(.004,6,4),new THREE.MeshBasicMaterial({color:0xffffff}),40000);
penDots.count=0;penDots.frustumCulled=false;scene.add(penDots);
const pen={on:false,color:0,drawing:false,last:null,strokes:[]};
const penTipMesh=new THREE.Mesh(new THREE.ConeGeometry(.012,.07,10).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:PEN_COLORS[0]}));penTipMesh.position.z=-.06;penTipMesh.visible=false;
const _pm=new THREE.Matrix4(),_pq=new THREE.Quaternion(),_pc=new THREE.Color(),_pz=new THREE.Vector3(0,0,1);
const cardInk=new THREE.InstancedMesh(penInk.geometry,new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false}),6000);cardInk.count=0;cardInk.frustumCulled=false;cardInk.renderOrder=30;cardInk.scale.set(2.6,2.6,1);cardInk.position.z=.004;
function penClearCard(){pen.strokes=pen.strokes.filter(s=>s[2]!==cardInk);cardInk.count=0;}
function nearCard(p){if(!singleCard.mesh.visible)return false;if(cardInk.parent!==singleCard.mesh)singleCard.mesh.add(cardInk);const l=singleCard.mesh.worldToLocal(p.clone());return Math.abs(l.z)<.08&&Math.abs(l.x)<.4&&Math.abs(l.y)<.44;}
function penTip(ctrl){return penTipMesh.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,0,-.035).applyQuaternion(ctrl.getWorldQuaternion(new THREE.Quaternion())));}
function penAdd(a,b){
  if(pen.target===cardInk){const la=cardInk.worldToLocal(a.clone()),lb=cardInk.worldToLocal(b.clone());la.z=lb.z=0;const i=cardInk.count;if(i>=6000)return;const d=lb.clone().sub(la),len=Math.max(d.length(),.002);_pq.setFromUnitVectors(_pz,d.lengthSq()>1e-10?d.normalize():new THREE.Vector3(1,0,0));_pm.compose(la,_pq,new THREE.Vector3(1,1,len));cardInk.setMatrixAt(i,_pm);_pc.setHex(PEN_COLORS[pen.color]);cardInk.setColorAt(i,_pc);cardInk.count=i+1;cardInk.instanceMatrix.needsUpdate=true;cardInk.instanceColor.needsUpdate=true;return;}
  const i=penInk.count;if(i>=40000)return;const d=b.clone().sub(a),len=d.length();
  _pq.setFromUnitVectors(_pz,d.normalize());_pm.compose(a,_pq,new THREE.Vector3(1,1,len));penInk.setMatrixAt(i,_pm);
  _pc.setHex(PEN_COLORS[pen.color]);penInk.setColorAt(i,_pc);penInk.count=i+1;penInk.instanceMatrix.needsUpdate=true;penInk.instanceColor.needsUpdate=true;
  _pm.makeTranslation(b.x,b.y,b.z);penDots.setMatrixAt(penDots.count,_pm);penDots.setColorAt(penDots.count,_pc);penDots.count++;penDots.instanceMatrix.needsUpdate=true;penDots.instanceColor.needsUpdate=true;
}
function cardHit(ctrl){if(!singleCard.mesh.visible)return null;if(cardInk.parent!==singleCard.mesh)singleCard.mesh.add(cardInk);setRayFrom(ctrl);return raycaster.intersectObject(singleCard.mesh,false)[0]||null;}
function penStart(ctrl){const h=cardHit(ctrl);const p=h?h.point.clone():penTip(ctrl);pen.drawing=true;pen.last=p;pen.target=h?cardInk:penInk;pen.strokes.push(pen.target===cardInk?[cardInk.count,0,cardInk]:[penInk.count,penDots.count,penInk]);penAdd(p,p.clone().add(new THREE.Vector3(0,0,.0005)));}
function penMove(ctrl){if(!pen.drawing)return;let p;if(pen.target===cardInk){const h=cardHit(ctrl);if(!h)return;p=h.point.clone();}else p=penTip(ctrl);if(p.distanceTo(pen.last)>.003){penAdd(pen.last,p);pen.last=p;}}
function penUndo(){const s=pen.strokes.pop();if(!s)return;if(s[2]===cardInk)cardInk.count=s[0];else{penInk.count=s[0];penDots.count=s[1];}}
function penToggle(ctrl){pen.on=!pen.on;pen.drawing=false;penTipMesh.visible=pen.on;if(pen.on&&penTipMesh.parent!==ctrl)ctrl.add(penTipMesh);ctrl.userData.ray.material.color.setHex(pen.on?PEN_COLORS[pen.color]:0x0d9488);}
function penNextColor(){pen.color=(pen.color+1)%PEN_COLORS.length;penTipMesh.material.color.setHex(PEN_COLORS[pen.color]);const r=controllers.find(c=>c.userData.handedness==='right');if(r)r.userData.ray.material.color.setHex(PEN_COLORS[pen.color]);}
const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x0d9488 }));
  ray.scale.z = 5; ctrl.add(ray);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.12), mat(0x64748b)); body.position.z = 0.04; ctrl.add(body);
  ctrl.userData = { ray, handedness: "", snapReady: true, btnPrev: false };
  ctrl.addEventListener("connected", e => { ctrl.userData.handedness = e.data.handedness; });
  ctrl.addEventListener("selectstart", () => {
    if (!renderer.xr.isPresenting) return;
    if (pen.on && ctrl.userData.handedness === "right") { penStart(ctrl); return; }
    setRayFrom(ctrl);
    handlePick(raycaster.intersectObjects(pickTargets(), false), ctrl);
  });
  ctrl.addEventListener("selectend", () => { if (ctrl.userData.handedness === "right") pen.drawing = false; });
  ctrl.addEventListener("squeezestart", () => { vrCard.mesh.visible = false; shopVR.mesh.visible=false;shopping?.closeProduct(); });
  cameraRig.add(ctrl); controllers.push(ctrl);
}
const teleRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 24), new THREE.MeshBasicMaterial({ color: 0x0d9488, side: THREE.DoubleSide }));
teleRing.rotation.x = -Math.PI / 2; teleRing.visible = false; scene.add(teleRing);
const tempMat = new THREE.Matrix4();
function setRayFrom(ctrl) {
  tempMat.identity().extractRotation(ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat);
}
function placeVRCard(point) {
  const h = getHead();
  const dir = new THREE.Vector3(h.x - point.x, 0, h.z - point.z);
  const dist = dir.length(); dir.normalize();
  const d = Math.min(Math.max(dist - 0.9, 0.3), dist * 0.6);
  vrCard.mesh.position.set(point.x + dir.x * d, h.y - 0.1, point.z + dir.z * d);
  vrCard.mesh.lookAt(h.x, h.y - 0.1, h.z);
  vrCard.mesh.visible = true;
}

const btnVR = document.getElementById("btnEnterVR"), btnBig = document.getElementById("btnBigVR");
let currentSession = null, xrOK = false;
(async () => {
  try { xrOK = !!(navigator.xr && await navigator.xr.isSessionSupported("immersive-vr")); } catch (_) {}
  btnVR.textContent = xrOK ? "Войти в VR" : "VR: нужен Quest";
  btnVR.classList.toggle("disabled", !xrOK);
  btnBig.classList.toggle("show", xrOK);
})();
async function toggleVR() {
  if (currentSession) { currentSession.end(); return; }
  if (!xrOK) { document.getElementById("questModal").classList.add("open"); return; }
  try {
    const session = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] });
    currentSession = session;
    session.addEventListener("end", onSessionEnd);
    orbit.enabled = false;
    S.camMode = "walk";
    sun.castShadow = false;
    W.scale.setScalar(1); W.position.set(0, 0, 0); applyCutaway();
    cameraRig.position.set(START[0], 0, START[1]);
    cameraRig.rotation.set(0, Math.PI, 0);
    camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
    await renderer.xr.setSession(session);
    try { renderer.xr.setFoveation(1); } catch (_) {}
    btnVR.textContent = "Выйти из VR"; btnBig.classList.remove("show");
  } catch (err) {
    currentSession = null;
    document.getElementById("inspSub").textContent = "Не удалось войти в VR: " + (err && err.message ? err.message : err);
  }
}
function onSessionEnd() {
  shopVR.mesh.visible=false;shopping?.closeProduct();
  currentSession = null;
  vrCard.mesh.visible = false; teleRing.visible = false; sun.castShadow = true;
  W.scale.setScalar(1); W.position.set(0, 0, 0);
  btnVR.textContent = "Войти в VR"; btnBig.classList.toggle("show", xrOK);
  setCamMode("walk"); onResize();
}
btnVR.addEventListener("click", toggleVR);
btnBig.addEventListener("click", toggleVR);

// ============================================================================
// 9. ЦИКЛ
// ============================================================================
const clock = new THREE.Clock();
const fwd = new THREE.Vector3(), right = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  cartTick(dt);
  if (renderer.xr.isPresenting) {
    const session = renderer.xr.getSession();
    for (const src of (session ? session.inputSources : [])) {
      const gp = src.gamepad;
      if (!gp || !gp.axes || gp.axes.length < 4) continue;
      const ax = gp.axes[2], ay = gp.axes[3];
      const ctrl = controllers.find(c => c.userData.handedness === src.handedness) || { userData: {} };
      const st = ctrl.userData;
      // A / X — макет ↔ полный размер
      const pressed = !!(gp.buttons[4] && gp.buttons[4].pressed);
      const isLeft = src.handedness === "left", isRight = src.handedness === "right";
      // A — макет ↔ полный размер; X — маркер вкл/выкл
      if (pressed && !st.btnPrev) { if (isRight && ctrl.getWorldPosition) penToggle(ctrl); else setWorldScale(W.scale.x > 0.5 ? 0.06 : 1, pointAhead(W.scale.x > 0.5 ? 0.9 : 0.3)); }
      st.btnPrev = pressed;
      // B — вернуть магазин и встать на улице; Y — с маркером стирает последнюю линию
      const back = !!(gp.buttons[5] && gp.buttons[5].pressed);
      if (back && !st.backPrev) { if (isRight && pen.on) penUndo(); else resetWorld(); }
      st.backPrev = back;
      // нажатие левого стика при маркере — сменить цвет
      const stickBtn = !!(gp.buttons[3] && gp.buttons[3].pressed);
      if (isRight && pen.on && stickBtn && !st.stickPrev) penNextColor();
      st.stickPrev = stickBtn;
      if (isRight && pen.on && ctrl.getWorldPosition) penMove(ctrl);
      // Боковая кнопка (grip) зажата — тянем магазин рукой
      const grip = !!(gp.buttons[1] && gp.buttons[1].pressed);
      if (grip && ctrl.getWorldPosition) {
        const cp = ctrl.getWorldPosition(new THREE.Vector3());
        if (st.gripPrev) {
          W.position.x += cp.x - st.gripPrev.x; W.position.z += cp.z - st.gripPrev.z;
          if (W.scale.x < 0.95) W.position.y += cp.y - st.gripPrev.y;
        }
        st.gripPrev = cp;
      } else st.gripPrev = null;
      if (src.handedness === "left") {
        const sx = Math.abs(ax) > 0.15 ? ax : 0, sy = Math.abs(ay) > 0.15 ? ay : 0;
        if (sx || sy) {
          camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
          right.crossVectors(fwd, Y_AXIS).normalize();
          const sp = 1.8 * dt;
          moveHeadBy((-sy * fwd.x + sx * right.x) * sp, (-sy * fwd.z + sx * right.z) * sp);
        }
      } else if (src.handedness === "right") {
        if (Math.abs(ax) > 0.7 && Math.abs(ax) > Math.abs(ay) && st.snapReady !== false) { turnAroundHead(ax > 0 ? -Math.PI / 6 : Math.PI / 6); st.snapReady = false; }
        if (Math.abs(ax) < 0.3) st.snapReady = true;
        if (Math.abs(ay) > 0.5 && Math.abs(ay) > Math.abs(ax)) {
          const ns = THREE.MathUtils.clamp(W.scale.x * Math.exp(-ay * dt * 1.6), 0.04, 1);
          setWorldScale(ns, pointAhead(0.9));
        }
      }
    }
    teleRing.visible = false;
    const targets = pickTargets();
    const prev = controllers.find(c => c.userData.handedness === "right") || controllers[0];
    for (const ctrl of controllers) {
      setRayFrom(ctrl);
      const hit = raycaster.intersectObjects(targets, false)[0];
      ctrl.userData.ray.scale.z = hit ? Math.max(0.05, hit.distance) : 5;
      if (ctrl === prev && hit && hit.object.userData.floor) {
        const ok = W.scale.x < 0.95 ? canStandLocal(...(p => [p.x, p.z])(W.worldToLocal(hit.point.clone()))) : canStand(hit.point.x, hit.point.z);
        if (ok) { teleRing.visible = true; teleRing.position.set(hit.point.x, hit.point.y + 0.01, hit.point.z); teleRing.scale.setScalar(W.scale.x < 0.95 ? 0.25 : 1); }
      }
    }
  } else if (!orbit.enabled) {
    yaw += (padState.tl - padState.tr) * 1.6 * dt;
    camera.rotation.order = "YXZ";
    camera.rotation.set(pitch, yaw, 0);
    const sp = shopping?.isOpen() ? 0 : 2.8 * dt;
    fwd.set(0, 0, -1).applyAxisAngle(Y_AXIS, yaw); right.set(1, 0, 0).applyAxisAngle(Y_AXIS, yaw);
    const f = (keys.KeyW || keys.ArrowUp || padState.f ? 1 : 0) - (keys.KeyS || keys.ArrowDown || padState.b ? 1 : 0);
    const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const mx = (fwd.x * f + right.x * r) * sp, mz = (fwd.z * f + right.z * r) * sp;
    if (mx || mz) {
      const p = cameraRig.position;
      if (canStandLocal(p.x + mx, p.z)) p.x += mx;
      if (canStandLocal(p.x, p.z + mz)) p.z += mz;
    }
  } else orbit.update();

  if (S.people) {
    const nShop = Math.max(1, Math.min(5, Math.round(eco.offC / 90)));
    shoppers.forEach((w, i) => { w.p.g.visible = i < nShop; if (i < nShop) stepWalker(w, dt); });
    const nCour = eco.onC > 0 ? Math.min(2, Math.max(1, Math.round(eco.onC / 50))) : 0;
    couriers.forEach((w, i) => { w.p.g.visible = i < nCour; if (i < nCour) stepWalker(w, dt); });
    passers.forEach(w => stepWalker(w, dt));
    animateWalk(cashier, false, dt); animateWalk(buyer, false, dt);
  }
  cars.forEach(c => {
    c.x += c.v * dt;
    if (c.x > 45) c.x = -35; if (c.x < -35) c.x = 45;
    c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.v > 0 ? 0 : Math.PI;
  });
  updateSingleCardPosition();
  renderer.render(scene, camera);
});
function onResize() {
  if (renderer.xr.isPresenting) return;
  const w = Math.max(1, mount.clientWidth), h = Math.max(1, mount.clientHeight);
  camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
}
window.addEventListener("resize", onResize);
new ResizeObserver(onResize).observe(mount);
onResize();

// ============================================================================
// 10. ПРИВЯЗКА ЭЛЕМЕНТОВ
// ============================================================================
const bind = (id, key, isFloat = true) => document.getElementById(id).addEventListener("input", e => {
  S[key] = isFloat ? parseFloat(e.target.value) : parseInt(e.target.value, 10); refreshUI();
});
bind("inCapMk", "capMk"); bind("inDevPct", "devPct"); bind("inNetMk", "netMk", false); bind("inGap", "gapPct", false);
bind("inOffC", "offC", false); bind("inOnC", "onC", false); bind("inCogsBasket", "cogsBasket", false);
bind("inMonth", "monthIdx", false); bind("inOpex", "opex", false); bind("inShrink", "shrinkPct");
bind("inRiskBuf", "riskBufPct"); bind("inWallH", "wallH", false);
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
shopping = createShopping({getMarkup:()=>Math.max(0,(eco.fixedTotal+eco.varCost+eco.tax)/eco.C),onSelect:selectProduct,onCloseProduct:()=>{singleSelected=null;singleCard.mesh.visible=false;selectedOutline.visible=false},onChange:()=>{updateBasketSummary();updateCart3D();drawSingleCard();if(shopVR.mesh.visible)drawShopVR()}});
const settingsButton=document.createElement('button');settingsButton.className='btn';settingsButton.textContent='Расходы';settingsButton.onclick=()=>{document.querySelector('.layout').classList.toggle('show-economy');onResize()};document.querySelector('.cam-bar').appendChild(settingsButton);
updateBasketSummary();
function updateBasketSummary(){
 if(!shopping)return;const t=shopping.getTotals(),d=t.chain-t.ours;
 document.getElementById('hudMk').textContent=money(t.ours);
 document.getElementById('hudSave').textContent=t.count?`${d>=0?'Дешевле':'Дороже'} на ${money(Math.abs(d))}`:'Все расходы + 5%';
 document.getElementById('hudSave').className='v ok';
 document.getElementById('heroCard').classList.remove('neg');
 document.getElementById('heroSaveBig').style.color='#176847';
 document.getElementById('rubBar').style.display='none';document.getElementById('rubLegend').style.display='none';
 document.getElementById('heroSaveBig').textContent=t.count?`${d>=0?'Экономия':'Переплата'} ${money(Math.abs(d))}`:'Все расходы + 5%';
 document.getElementById('heroSaveSub').textContent=t.count?`Ваша корзина: Народный ${money(t.ours)}, сеть ${money(t.chain)}. Закупка по плану; все расходы + 5%.`:'Нажмите на отдельный товар. Над ним появится цепочка цены: все расходы и 5% сверху.';
}
// --- ТЕЛЕЖКА: курок по красной ручке — взять/оставить; курок по корзине — показать/спрятать сумму
const cart3d=new THREE.Group(),cartParts=[];scene.add(cart3d);
const CW=.5,CL=.78,CY=.46,CH=.38;
{const rods=[],rod=(x,y,z,w,h,d)=>rods.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion(),new THREE.Vector3(w,h,d))),t=.012;
 for(let x=-CW/2;x<=CW/2+1e-6;x+=CW/8){rod(x,CY,0,t,t,CL);rod(x,CY+CH/2,-CL/2,t,CH,t);rod(x,CY+CH/2,CL/2,t,CH,t);}
 for(let z=-CL/2;z<=CL/2+1e-6;z+=CL/12){rod(0,CY,z,CW,t,t);rod(-CW/2,CY+CH/2,z,t,CH,t);rod(CW/2,CY+CH/2,z,t,CH,t);}
 for(const y of[CY+CH*.5,CY+CH]){rod(-CW/2,y,0,t*1.6,t*1.6,CL);rod(CW/2,y,0,t*1.6,t*1.6,CL);rod(0,y,-CL/2,CW,t*1.6,t*1.6);rod(0,y,CL/2,CW,t*1.6,t*1.6);}
 for(const x of[-.2,.2]){rod(x,.1,0,.025,.025,CL+.1);}for(const x of[-.2,.2])for(const z of[-.36,.36])rod(x,.25,z,.022,.32,.022);
 for(const x of[-.24,.24])rod(x,(CY+CH+1.0)/2,CL/2+.06,.022,1.0-CY-CH+.02,.022);
 const wire=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat(0xd7dde3,{m:.75,r:.3}),rods.length);rods.forEach((m,k)=>wire.setMatrixAt(k,m));cart3d.add(wire);
 for(const x of[-.2,.2])for(const z of[-.36,.36]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.035,14).rotateZ(Math.PI/2),mat(0x475569));w.position.set(x,.05,z);cart3d.add(w);}
}
const cartHandle=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.56,12).rotateZ(Math.PI/2),mat(0xdc2626,{r:.4}));cartHandle.position.set(0,1.0,CL/2+.08);cartHandle.userData.cart='handle';cart3d.add(cartHandle);
const handleHit=new THREE.Mesh(new THREE.BoxGeometry(.66,.14,.14),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));handleHit.position.copy(cartHandle.position);handleHit.userData.cart='handle';cart3d.add(handleHit);
const basketHit=new THREE.Mesh(new THREE.BoxGeometry(CW+.04,CH+.04,CL+.04),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));basketHit.position.set(0,CY+CH/2,0);basketHit.userData.cart='basket';cart3d.add(basketHit);
cartParts.push(handleHit,basketHit);
const cartGoods=new THREE.Group();cart3d.add(cartGoods);
const cartPop=canvasPlane(700,360,.62,.32);cartPop.mesh.visible=false;cartPop.mesh.userData.cart='pop';cartPop.mesh.renderOrder=20;scene.add(cartPop.mesh);cartParts.push(cartPop.mesh);
const cartState={held:false,popUntil:0};cart3d.position.set(5.4,0,1.0);cart3d.rotation.y=Math.PI;
function cartTotals(){const cart=shopping?shopping.getCart():{};let n=0,ours=0,chain=0;for(const p of catalog){const q=cart[p.id]||0;if(!q)continue;const v=shopping.getPrice(p);n+=q;ours+=v.ours*q;chain+=v.chain*q;}return{n,ours,chain}}
function drawCartPop(){const t=cartTotals(),c=cartPop.ctx,save=t.chain-t.ours;
 c.fillStyle='#fff';c.fillRect(0,0,700,360);c.fillStyle='#14532d';c.fillRect(0,0,700,70);c.textAlign='center';c.fillStyle='#fff';c.font='bold 36px sans-serif';c.fillText(`В ТЕЛЕЖКЕ ${t.n} шт.`,350,48);
 c.fillStyle='#14261c';c.font='bold 54px sans-serif';c.fillText(money(t.ours),350,140);c.fillStyle='#475569';c.font='bold 28px sans-serif';c.fillText(`в сети было бы ${money(t.chain)}`,350,184);
 c.fillStyle=save>=0?'#16a34a':'#dc2626';c.fillRect(20,206,660,90);c.fillStyle='#fff';c.font='bold 46px sans-serif';c.fillText(t.n?(save>=0?`ЭКОНОМИЯ ${money(save)}`:`ДОРОЖЕ НА ${money(-save)}`):'тележка пустая',350,268);
 c.fillStyle='#64748b';c.font='bold 22px sans-serif';c.fillText('курок по табличке — список покупок',350,334);cartPop.tex.needsUpdate=true;}
function updateCart3D(){
 cartGoods.clear();const cart=shopping?shopping.getCart():{};let k=0;
 for(const p of catalog){for(let q=0;q<(cart[p.id]||0)&&k<48;q++,k++){const src=productDisplays.byId.get(p.id);if(!src)continue;const m=new THREE.Mesh(src.geometry,src.material);const layer=Math.floor(k/12),cell=k%12;
  m.position.set(-.15+(cell%3)*.15,CY+.06+layer*.11+(src.userData.height||.1)*.0,-.3+Math.floor(cell/3)*.19);m.rotation.y=(cell%2)*.3;m.scale.setScalar(.7);cartGoods.add(m);}}
 if(cartPop.mesh.visible)drawCartPop();
}
function showCartPop(on){cartPop.mesh.visible=on;if(on){drawCartPop();cartState.popUntil=performance.now()+12000;}}
function cartPick(hit){const part=hit.object.userData.cart;
 if(part==='handle'){cartState.held=!cartState.held;cartHandle.material.color.setHex(cartState.held?0x16a34a:0xdc2626);return;}
 if(part==='pop'){showCartPop(false);if(renderer.xr.isPresenting){drawShopVR();placeShopVR(hit.point);}else document.getElementById('openShop')?.click();return;}
 showCartPop(!cartPop.mesh.visible);
}
const _ch=new THREE.Vector3(),_cf=new THREE.Vector3(),_cp=new THREE.Vector3();
function cartTick(dt){
 cart3d.visible=W.scale.x>.95;if(!cart3d.visible){cartPop.mesh.visible=false;return;}
 camera.getWorldPosition(_ch);
 if(cartState.held){camera.getWorldDirection(_cf);_cf.y=0;if(_cf.lengthSq()>1e-6){_cf.normalize();
  const tx=_ch.x+_cf.x*.8,tz=_ch.z+_cf.z*.8,k=Math.min(1,dt*6);
  cart3d.position.x+=(tx-cart3d.position.x)*k;cart3d.position.z+=(tz-cart3d.position.z)*k;cart3d.position.y=0;
  const ty=Math.atan2(-_cf.x,-_cf.z);let d=ty-cart3d.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));cart3d.rotation.y+=d*k;}}
 if(cartPop.mesh.visible){if(performance.now()>cartState.popUntil){cartPop.mesh.visible=false;return;}
  _cp.set(0,1.32,0).applyMatrix4(cart3d.matrixWorld);cartPop.mesh.position.copy(_cp);cartPop.mesh.lookAt(_ch.x,_cp.y,_ch.z);}
}
updateCart3D();
window.__magazin = { penStart, penMove, pen, cardInk, cartPick, cart3d, cartParts, cartState, showCartPop, raycaster, productDisplays, selectProduct, singleCard, pressSingleCard, pickTargets, handlePick, camera, shopping, renderer, scene, shopVR, drawShopVR, pressShopVR, S, calcEconomics, refreshUI, canStandLocal, setCamMode, cameraRig, W, setWorldScale };
