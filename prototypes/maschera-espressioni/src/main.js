import * as THREE from 'three';
import { createEmotionalIntent, resolveEmotionalIntent, EFFECT_CATALOG } from './emotion-engine.js';
import './style.css';

const viewport = document.querySelector('#viewport');
const expressionLabel = document.querySelector('#current-expression');
const buttons = [...document.querySelectorAll('[data-expression]')];
const intensityInput = document.querySelector('#emotion-intensity');
const intensityValue = document.querySelector('#intensity-value');
const effectDescription = document.querySelector('#effect-description');
const effectLayer = document.querySelector('#emotion-effects');
let emotionIntensity = 0.6;

function renderEmotionEffects(name) {
  if (!effectLayer) return;
  const intent = resolveEmotionalIntent(createEmotionalIntent(name, emotionIntensity));
  effectLayer.replaceChildren();
  const effects = intent.effects.slice(0, 2);
  effects.forEach((effectName, index) => {
    const effect = EFFECT_CATALOG[effectName];
    if (!effect) return;
    const mark = document.createElement('span');
    mark.className = 'emotion-mark';
    mark.textContent = effect.glyph;
    mark.dataset.effect = effectName;
    mark.style.setProperty('--effect-intensity', String(0.55 + intent.intensity * 0.75));
    mark.style.setProperty('--effect-delay', `${index * 140}ms`);
    effectLayer.append(mark);
  });
  effectDescription.textContent = effects.length
    ? `Effetti visivi: ${effects.map(key => EFFECT_CATALOG[key].label.toLowerCase()).join(', ')}`
    : 'Nessun effetto grafico aggiuntivo';
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
camera.position.set(0, 0.02, 4.65);
camera.lookAt(0, -0.19, 0.16);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setClearColor(0x000000, 0);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x25436d, 1.05));
const key = new THREE.DirectionalLight(0xfff6ea, 1.5);
key.position.set(2.8, 3.7, 4.5);
scene.add(key);
const fill = new THREE.DirectionalLight(0x91c9ff, 0.65);
fill.position.set(-3, 1.2, 2.4);
scene.add(fill);
const rim = new THREE.PointLight(0x72dfff, 1.0, 9);
rim.position.set(-2, 1.4, -2);
scene.add(rim);

const robot = new THREE.Group();
scene.add(robot);
const head = new THREE.Group();
robot.add(head);

function srgb(hex) {
  return new THREE.Color(hex).convertSRGBToLinear();
}
function roundedRect(w, h, r) {
  const x = -w / 2, y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function roundedRectPath(w, h, r, cx = 0, cy = 0) {
  const x = cx - w / 2, y = cy - h / 2;
  const p = new THREE.Path();
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
  return p;
}
function mesh(parent, geometry, material, name, position, scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, material);
  m.name = name;
  m.position.set(...position);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Robottino's original soft shell and recessed mask dimensions.
const plushTextureCanvas = document.createElement('canvas');
plushTextureCanvas.width = plushTextureCanvas.height = 128;
const ctx = plushTextureCanvas.getContext('2d');
const pixels = ctx.createImageData(128, 128);
for (let i = 0; i < pixels.data.length; i += 4) {
  const v = 128 + (Math.random() - 0.5) * 28;
  pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
  pixels.data[i + 3] = 255;
}
ctx.putImageData(pixels, 0, 0);
const bump = new THREE.CanvasTexture(plushTextureCanvas);
bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
bump.repeat.set(8, 8);
const shellMaterial = new THREE.MeshPhysicalMaterial({
  color: srgb('#7babfb'), roughness: 1, metalness: 0,
  bumpMap: bump, bumpScale: 0.008, sheen: 0.7,
  sheenColor: srgb('#c6dcff'), sheenRoughness: 0.85
});
const rimMaterial = shellMaterial.clone();
const maskMaterial = new THREE.MeshStandardMaterial({
  color: srgb('#1447c8'), emissive: srgb('#0b276e'),
  emissiveIntensity: 1, metalness: 0.05, roughness: 0.32
});
const glow = new THREE.MeshStandardMaterial({
  color: srgb('#7df9ff'), emissive: srgb('#22d3ee'),
  emissiveIntensity: 1.35, metalness: 0, roughness: 0.3
});

// Original head frame: rounded shell with a front opening for the inset plate.
const headShape = roundedRect(1.41, 1.01, 0.325);
headShape.holes.push(roundedRectPath(1.38, 0.84, 0.30, 0, -0.07));
const headGeometry = new THREE.ExtrudeGeometry(headShape, {
  depth: 0.1986, bevelEnabled: true, bevelThickness: 0.13,
  bevelSize: 0.11, bevelSegments: 6, curveSegments: 24
});
headGeometry.translate(0, 0, 0.0455);
mesh(head, headGeometry, shellMaterial, 'HeadShell', [0, -0.17, 0.0345]);

// Original inset blue face plate.
const faceGeometry = new THREE.ExtrudeGeometry(roundedRect(1.24, 0.70, 0.24), {
  depth: 0.084, bevelEnabled: true, bevelThickness: 0.042,
  bevelSize: 0.035, bevelSegments: 3, curveSegments: 24
});
mesh(head, faceGeometry, maskMaterial, 'FacePlate', [0, -0.24, 0.2139]);

// Original plush lip/frame around the face opening.
const lipShape = roundedRect(1.41, 0.87, 0.325);
lipShape.holes.push(roundedRectPath(1.28, 0.74, 0.26));
const lipGeometry = new THREE.ExtrudeGeometry(lipShape, {
  depth: 0.03, bevelEnabled: true, bevelThickness: 0.02,
  bevelSize: 0.02, bevelSegments: 3, curveSegments: 24
});
mesh(head, lipGeometry, rimMaterial, 'MaskSetting', [0, -0.24, 0.4016]);

// Original face details: arc/dot eyes, brows, nose and three mouth shapes.
const eyes = [];
const arcEyes = [];
const dotEyes = [];
[-1, 1].forEach((side, index) => {
  const eye = new THREE.Group();
  eye.name = index === 0 ? 'LeftEye' : 'RightEye';
  eye.position.set(side * 0.30, -0.26, 0.3749);
  const arc = mesh(eye, new THREE.TorusGeometry(0.14, 0.033, 10, 28, Math.PI),
    glow, 'EyeArc', [0, -0.05, 0]);
  const dot = mesh(eye, new THREE.SphereGeometry(1, 16, 12),
    glow, 'EyeDot', [0, 0.02, 0], [0.070, 0.090, 0.03]);
  dot.visible = false;
  arcEyes.push(arc);
  dotEyes.push(dot);
  eyes.push(eye);
  head.add(eye);
});
const face = new THREE.Group();
face.name = 'FaceFeatures';
const brows = [];
const browMaterial = new THREE.MeshStandardMaterial({
  color: srgb('#b9eaff'), emissive: srgb('#397fa8'),
  emissiveIntensity: 0.28, metalness: 0, roughness: 0.48
});
[-1, 1].forEach(side => {
  // Short, tapered-looking slanted strokes: deliberately unlike the rounded eye arcs.
  const points = [
    new THREE.Vector3(-side * 0.095, -0.018, 0),
    new THREE.Vector3(-side * 0.025, 0.012, 0),
    new THREE.Vector3(side * 0.085, 0.050, 0)
  ];
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 18, 0.012, 6, false);
  const brow = mesh(face, geometry, browMaterial,
    side < 0 ? 'LeftBrow' : 'RightBrow',
    [side * 0.30, -0.115, 0.3749]);
  brow.rotation.z = side * -0.12;
  brow.userData.side = side;
  brows.push(brow);
});
mesh(face, new THREE.SphereGeometry(1, 16, 12), glow, 'Nose',
  [0, -0.36, 0.382], [0.042, 0.058, 0.030]);
const mouth = mesh(face, new THREE.TorusGeometry(0.125, 0.028, 10, 28, Math.PI),
  glow, 'Mouth', [0, -0.455, 0.3749], [1, 0.8, 1]);
mouth.rotation.z = Math.PI;
const mouthOpen = mesh(face, new THREE.SphereGeometry(1, 16, 12), glow,
  'MouthOpen', [0, -0.475, 0.3749], [0.055, 0.075, 0.025]);
mouthOpen.visible = false;
const mouthO = mesh(face, new THREE.TorusGeometry(0.045, 0.024, 10, 24), glow,
  'MouthO', [0, -0.475, 0.3749], [1, 1.15, 1]);
mouthO.visible = false;
head.add(face);

// Modalità Dolce: geometria ricostruita dai componenti della scheda originale v23.
const dolceFace = new THREE.Group();
dolceFace.name = 'DolceFace';
dolceFace.visible = false;
dolceFace.position.set(0, 0, 0.27);
const outlineMat = new THREE.MeshStandardMaterial({ color: srgb('#4a2c1a'), roughness: 0.7 });
const irisMat = new THREE.MeshStandardMaterial({ color: srgb('#2563eb'), emissive: srgb('#2563eb'), emissiveIntensity: 0.35, roughness: 0.25 });
const pupilMat = new THREE.MeshStandardMaterial({ color: srgb('#1a120b'), roughness: 0.3 });
const whiteMat = new THREE.MeshStandardMaterial({ color: srgb('#ffffff'), roughness: 0.35 });
const sparkleMat = new THREE.MeshStandardMaterial({ color: srgb('#fff3b0'), emissive: srgb('#ffd93d'), emissiveIntensity: 0.9 });
const dolceEyes = [];
function addSparkle(parent, x, y, z, size) {
  const star = new THREE.Group();
  star.position.set(x, y, z);
  mesh(star, new THREE.SphereGeometry(1, 12, 10), sparkleMat, 'SparkleV', [0, 0, 0], [0.16 * size, 0.55 * size, 0.10 * size]);
  mesh(star, new THREE.SphereGeometry(1, 12, 10), sparkleMat, 'SparkleH', [0, 0, 0], [0.55 * size, 0.16 * size, 0.10 * size]);
  parent.add(star);
}
[-1, 1].forEach(side => {
  const eye = new THREE.Group();
  eye.position.set(side * 0.30, -0.26, 0);
  const sphere = new THREE.SphereGeometry(1, 20, 16);
  mesh(eye, sphere, outlineMat, 'DolceEyeOutline', [0, 0, 0.082], [0.176, 0.186, 0.026]);
  mesh(eye, sphere, whiteMat, 'DolceEyeWhite', [0, 0, 0.092], [0.164, 0.174, 0.028]);
  mesh(eye, sphere, irisMat, 'DolceIris', [0, -0.005, 0.110], [0.122, 0.132, 0.030]);
  mesh(eye, sphere, pupilMat, 'DolcePupil', [0, -0.005, 0.128], [0.060, 0.066, 0.028]);
  const highlight = new THREE.MeshStandardMaterial({ color: srgb('#ffffff'), emissive: srgb('#ffffff'), emissiveIntensity: 0.6 });
  mesh(eye, sphere, highlight, 'DolceEyeHighlight', [-0.040, 0.050, 0.142], [0.034, 0.034, 0.012]);
  mesh(eye, sphere, highlight, 'DolceEyeHighlight2', [0.045, -0.055, 0.140], [0.019, 0.019, 0.010]);
  addSparkle(eye, 0.035, 0.030, 0.148, 0.085);
  addSparkle(eye, -0.055, -0.060, 0.146, 0.055);
  dolceFace.add(eye);
  dolceEyes.push(eye);
});
const hairMat = new THREE.MeshStandardMaterial({ color: srgb('#241a16'), roughness: 0.85 });
const dolceHair = new THREE.Group();
[-0.52, -0.36, -0.19, 0, 0.19, 0.36, 0.52].forEach((x, i) => {
  mesh(dolceHair, new THREE.SphereGeometry(1, 16, 12), hairMat, 'DolceFringe',
    [x, 0.075 - (i % 2) * 0.018, 0.072], [0.145, 0.105, 0.030]);
});
[-1, 1].forEach(side => mesh(dolceHair, new THREE.SphereGeometry(1, 16, 12), hairMat,
  side < 0 ? 'DolceLeftSideLock' : 'DolceRightSideLock',
  [side * 0.585, -0.045, 0.070], [0.075, 0.155, 0.028]));
dolceFace.add(dolceHair);
[-1, 1].forEach(side => {
  const brow = mesh(dolceFace, new THREE.TorusGeometry(0.085, 0.011, 8, 24, Math.PI), hairMat,
    side < 0 ? 'DolceLeftBrow' : 'DolceRightBrow',
    [side * 0.30, -0.058, 0.105], [1, 0.55, 1]);
  brow.rotation.z = side * -0.08;
});
const pinkMat = new THREE.MeshStandardMaterial({ color: srgb('#f49ac1'), roughness: 0.65 });
mesh(dolceFace, new THREE.SphereGeometry(1, 16, 12), pinkMat, 'DolceNose',
  [0, -0.380, 0.100], [0.022, 0.028, 0.020]);
const dolceMouth = new THREE.Group();
dolceMouth.name = 'DolceMouth';
dolceMouth.position.set(0, -0.475, 0);
const dolceSmileGroup = new THREE.Group();
dolceSmileGroup.name = 'DolceMouthSorrisetto';
const dolceSmile = mesh(dolceSmileGroup,
  new THREE.TorusGeometry(0.055, 0.016, 10, 28, Math.PI), outlineMat,
  'DolceSmile', [0, 0.010, 0.100], [1, 0.85, 1]);
dolceSmile.rotation.z = Math.PI;
dolceMouth.add(dolceSmileGroup);

const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.045);
heartShape.bezierCurveTo(-0.075, 0.010, -0.055, 0.065, -0.025, 0.065);
heartShape.bezierCurveTo(-0.008, 0.065, 0, 0.050, 0, 0.038);
heartShape.bezierCurveTo(0, 0.050, 0.008, 0.065, 0.025, 0.065);
heartShape.bezierCurveTo(0.055, 0.065, 0.075, 0.010, 0, -0.045);
const heartGroup = new THREE.Group();
heartGroup.name = 'DolceMouthCuoricino';
mesh(heartGroup, new THREE.ShapeGeometry(heartShape, 24), outlineMat,
  'DolceHeartOutline', [0, -0.005, 0.096], [1.22, 1.22, 1]);
const heartMat = new THREE.MeshStandardMaterial({
  color: srgb('#f472b6'), roughness: 0.45, metalness: 0
});
mesh(heartGroup, new THREE.ShapeGeometry(heartShape, 24), heartMat,
  'DolceHeart', [0, -0.005, 0.102]);
heartGroup.visible = false;
dolceMouth.add(heartGroup);

const catGroup = new THREE.Group();
catGroup.name = 'DolceMouthGattino';
[-1, 1].forEach(side => {
  const arc = mesh(catGroup,
    new THREE.TorusGeometry(0.038, 0.014, 10, 24, Math.PI), outlineMat,
    side < 0 ? 'DolceCatArcLeft' : 'DolceCatArcRight',
    [side * 0.038, 0.012, 0.100], [1, 0.9, 1]);
  arc.rotation.z = Math.PI;
});
catGroup.visible = false;
dolceMouth.add(catGroup);
dolceFace.add(dolceMouth);

[-1, 1].forEach(side => mesh(dolceFace, new THREE.SphereGeometry(1, 16, 12), pinkMat,
  side < 0 ? 'DolceLeftBlush' : 'DolceRightBlush',
  [side * 0.50, -0.42, 0.090], [0.125, 0.068, 0.016]));
head.add(dolceFace);

let irisColor = '#2563eb';
let hairColor = '#241a16';
let mouthType = 'sorrisetto';
function setIrisColor(hex) {
  irisColor = hex;
  irisMat.color.set(srgb(hex));
  irisMat.emissive.set(srgb(hex));
  document.querySelectorAll('[data-iris]').forEach(button =>
    button.classList.toggle('active', button.dataset.iris.toLowerCase() === hex.toLowerCase()));
}
function setHairColor(hex) {
  hairColor = hex;
  hairMat.color.set(srgb(hex));
  const picker = document.querySelector('#hair-color');
  if (picker) picker.value = hex;
  document.querySelectorAll('[data-hair]').forEach(button =>
    button.classList.toggle('active', button.dataset.hair.toLowerCase() === hex.toLowerCase()));
}
function setMouthType(type) {
  if (!['cuoricino', 'sorrisetto', 'gattino'].includes(type)) type = 'sorrisetto';
  mouthType = type;
  dolceSmileGroup.visible = type === 'sorrisetto';
  heartGroup.visible = type === 'cuoricino';
  catGroup.visible = type === 'gattino';
  document.querySelectorAll('[data-mouth]').forEach(button =>
    button.classList.toggle('active', button.dataset.mouth === type));
}
document.querySelectorAll('[data-iris]').forEach(button =>
  button.addEventListener('click', () => setIrisColor(button.dataset.iris)));
document.querySelectorAll('[data-hair]').forEach(button =>
  button.addEventListener('click', () => setHairColor(button.dataset.hair)));
document.querySelector('#hair-color')?.addEventListener('input', event => setHairColor(event.target.value));
document.querySelectorAll('[data-mouth]').forEach(button =>
  button.addEventListener('click', () => setMouthType(button.dataset.mouth)));
setIrisColor(irisColor);
setHairColor(hairColor);
setMouthType(mouthType);

// Colori personalizzabili del rivestimento esterno e della piastra frontale.
let shellColor = '#7babfb';
let plateColor = '#1447c8';
function setShellColor(hex) {
  shellColor = hex;
  shellMaterial.color.set(srgb(hex));
  rimMaterial.color.set(srgb(hex));
  const picker = document.querySelector('#shell-color');
  if (picker) picker.value = hex;
  document.querySelectorAll('[data-shell]').forEach(button =>
    button.classList.toggle('active', button.dataset.shell.toLowerCase() === hex.toLowerCase()));
}
function setPlateColor(hex) {
  plateColor = hex;
  maskMaterial.color.set(srgb(hex));
  maskMaterial.emissive.set(srgb(hex));
  const picker = document.querySelector('#plate-color');
  if (picker) picker.value = hex;
  document.querySelectorAll('[data-plate]').forEach(button =>
    button.classList.toggle('active', button.dataset.plate.toLowerCase() === hex.toLowerCase()));
}
document.querySelectorAll('[data-shell]').forEach(button =>
  button.addEventListener('click', () => setShellColor(button.dataset.shell)));
document.querySelectorAll('[data-plate]').forEach(button =>
  button.addEventListener('click', () => setPlateColor(button.dataset.plate)));
document.querySelector('#shell-color')?.addEventListener('input', event => setShellColor(event.target.value));
document.querySelector('#plate-color')?.addEventListener('input', event => setPlateColor(event.target.value));
setShellColor(shellColor);
setPlateColor(plateColor);

let maskType = 'viso';
function setMaskType(type) {
  maskType = type;
  eyes.forEach(eye => { eye.visible = type !== 'dolce'; });
  face.visible = type === 'viso';
  dolceFace.visible = type === 'dolce';
  const dolceOptions = document.querySelector('#dolce-options');
  if (dolceOptions) dolceOptions.hidden = type !== 'dolce';
  document.querySelectorAll('[data-mask]').forEach(button =>
    button.classList.toggle('active', button.dataset.mask === type));
}
document.querySelectorAll('[data-mask]').forEach(button =>
  button.addEventListener('click', () => setMaskType(button.dataset.mask)));
setMaskType('viso');

// The six source presets are retained as the initial expression vocabulary.
const presets = {
  felice:   { arc: true,  eyeScaleX: 1.0,  eyeScaleY: 1.0,  eyeRot: 0,       browY: 0.012, browRot: -0.12, mouth: 'smile', mouthScale: 1.0,  mouthY: -0.455 },
  calmo:    { arc: false, eyeScaleX: 1.0,  eyeScaleY: 0.72, eyeRot: 0,       browY: 0.0,   browRot: -0.05, mouth: 'smile', mouthScale: 0.68, mouthY: -0.465 },
  sorpreso: { arc: false, eyeScaleX: 1.35, eyeScaleY: 1.45, eyeRot: 0,       browY: 0.055, browRot: -0.02, mouth: 'o',     mouthScale: 1.0,  mouthY: -0.475 },
  triste:   { arc: true,  eyeScaleX: 0.95, eyeScaleY: 0.8,  eyeRot: Math.PI,browY: 0.02,  browRot: -0.38, mouth: 'frown', mouthScale: 0.85, mouthY: -0.52 },
  ascolta:  { arc: false, eyeScaleX: 1.12, eyeScaleY: 1.18, eyeRot: 0,       browY: 0.03,  browRot: -0.08, mouth: 'smile', mouthScale: 0.5,  mouthY: -0.47 },
  parla:    { arc: false, eyeScaleX: 1.05, eyeScaleY: 1.05, eyeRot: 0,       browY: 0.018, browRot: -0.10, mouth: 'open',  mouthScale: 1.0,  mouthY: -0.475 }
};
const labels = {
  felice: 'Felice', calmo: 'Calmo', sorpreso: 'Sorpreso',
  triste: 'Triste', ascolta: 'Ascolta', parla: 'Parla'
};
let expression = 'felice';
let current = { ...presets.felice };
let target = presets.felice;
function setExpression(name) {
  if (!presets[name]) return;
  expression = name;
  target = presets[name];
  expressionLabel.textContent = labels[name];
  buttons.forEach(button => button.classList.toggle('active', button.dataset.expression === name));
  renderEmotionEffects(name);
}
buttons.forEach(button => button.addEventListener('click', () => setExpression(button.dataset.expression)));
intensityInput?.addEventListener('input', event => {
  emotionIntensity = Math.max(0, Math.min(1, Number(event.target.value) / 100));
  if (intensityValue) intensityValue.value = `${event.target.value}%`;
  if (intensityValue) intensityValue.textContent = `${event.target.value}%`;
  renderEmotionEffects(expression);
});
renderEmotionEffects(expression);

const clock = new THREE.Clock();
function updateFace(dt, time) {
  const k = 1 - Math.exp(-9 * Math.max(0, dt));
  ['eyeScaleX', 'eyeScaleY', 'browY', 'browRot', 'mouthScale', 'mouthY'].forEach(key => {
    current[key] += (target[key] - current[key]) * k;
  });
  let dRot = target.eyeRot - current.eyeRot;
  while (dRot > Math.PI) dRot -= Math.PI * 2;
  while (dRot < -Math.PI) dRot += Math.PI * 2;
  current.eyeRot += dRot * k;

  const strength = emotionIntensity / 0.6;
  const eyeX = 1 + (current.eyeScaleX - 1) * strength;
  const eyeY = 1 + (current.eyeScaleY - 1) * strength;
  const browLift = current.browY * strength;
  const browTilt = current.browRot * strength;
  const mouthStrength = Math.max(0.22, current.mouthScale * strength);

  if (maskType === 'dolce') {
    dolceEyes.forEach(eye => eye.scale.set(
      Math.max(0.6, Math.min(1.35, eyeX)),
      Math.max(0.35, Math.min(1.45, eyeY)), 1));
    // In the original Dolce mode the mouth stays closed, including while speaking.
    const speakingPulse = expression === 'parla' ? 1 + 0.035 * Math.sin(time * 7) : 1;
    dolceMouth.scale.setScalar(speakingPulse);
  }
  arcEyes.forEach(eye => {
    eye.visible = target.arc;
    eye.scale.set(eyeX, eyeY, 1);
    eye.rotation.z = current.eyeRot;
  });
  dotEyes.forEach(eye => {
    eye.visible = !target.arc;
    eye.scale.set(0.070 * eyeX, 0.090 * eyeY, 0.03);
  });
  brows.forEach(brow => {
    brow.position.y = -0.115 + browLift;
    brow.rotation.z = brow.userData.side * browTilt;
  });
  mouth.visible = target.mouth === 'smile' || target.mouth === 'frown';
  mouth.rotation.z = target.mouth === 'frown' ? 0 : Math.PI;
  mouth.scale.set(mouthStrength, 0.8 * mouthStrength, 1);
  mouth.position.y = current.mouthY;
  mouthO.visible = target.mouth === 'o';
  mouthOpen.visible = target.mouth === 'open';
  if (mouthOpen.visible) {
    const open = 0.55 + 0.45 * Math.sin(time * 8.5) * Math.sin(time * 3.1 + 1.3);
    mouthOpen.scale.set(0.055, 0.030 + 0.055 * Math.max(0.12, open), 0.025);
  }
}

const activePointers = new Map();
let previousX = 0, previousY = 0, pinchDistance = 0;
const canvas = renderer.domElement;
function distanceBetweenPointers() {
  const points = [...activePointers.values()];
  if (points.length < 2) return 0;
  return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
}
canvas.addEventListener('pointerdown', event => {
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  canvas.setPointerCapture(event.pointerId);
  if (activePointers.size === 1) {
    previousX = event.clientX; previousY = event.clientY;
  } else if (activePointers.size === 2) {
    pinchDistance = distanceBetweenPointers();
  }
});
function releasePointer(event) {
  activePointers.delete(event.pointerId);
  pinchDistance = activePointers.size === 2 ? distanceBetweenPointers() : 0;
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('pointermove', event => {
  if (!activePointers.has(event.pointerId)) return;
  const previous = activePointers.get(event.pointerId);
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (activePointers.size >= 2) {
    const nextDistance = distanceBetweenPointers();
    if (pinchDistance > 0 && nextDistance > 0) {
      camera.position.z = THREE.MathUtils.clamp(
        camera.position.z - (nextDistance - pinchDistance) * 0.012, 3.2, 6.5
      );
    }
    pinchDistance = nextDistance;
    return;
  }
  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;
  robot.rotation.y += dx * 0.006;
  robot.rotation.x = THREE.MathUtils.clamp(robot.rotation.x + dy * 0.004, -0.28, 0.28);
});
canvas.addEventListener('wheel', event => {
  camera.position.z = THREE.MathUtils.clamp(camera.position.z + event.deltaY * 0.003, 3.2, 6.5);
}, { passive: true });

function resize() {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(viewport);
resize();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  updateFace(dt, time);
  renderer.render(scene, camera);
}
animate();
