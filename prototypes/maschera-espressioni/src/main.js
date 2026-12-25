import * as THREE from 'three';
import {
  createMixedIntent, resolveMixedIntent, EMOTION_CATALOG,
  MIXED_PRESETS, ANTI_CONTRADICTION_NOTES, normalizeTimingControls, normalizeMixWeights
} from './emotion-engine.js';
import {
  NEUTRAL_POSE, createTransition, sampleTransition, isTransitionDone,
  blinkEnvelope, nextBlinkDelay, clampGaze, clamp, mouthRenderParams,
  eyelashRenderParams, donutEyeRenderParams, dolceLidRenderParams,
  DOLCE_EYE_SCALE, dolceEyeRenderParams,
  noseRenderParams, NOSE_Y, simpleEyeRenderParams, dampFactor, browRenderParams, blinkCalibrationParams,
  speakingMouthParams, dolceMouthRenderParams
} from './face-pose.js';
import {
  DOLCE_SKIN_PRESETS, DEFAULT_DOLCE_SKIN, DOLCE_SKIN_STORAGE_KEY,
  makeDolceSkinPalette, parseDolceSkinPaletteFile,
  parseStoredDolceSkinPalette, serializeDolceSkinPalette, mixHexColors
} from './dolce-skin-palette.js';
import {
  EFFECT_CATALOG, EFFECT_GROUPS, normalizeEffectControls, resolveEffectDescriptor
} from './manga-effects.js';
import { AI_CONTRACT_EXAMPLES, AI_CONTRACT_PROMPT, AI_CONTRACT_SCHEMA, resolveAIEmotionContract, validateAIEmotionContract } from './ai-contract.js';
import './style.css';

const viewport = document.querySelector('#viewport');
const expressionLabel = document.querySelector('#current-expression');
const expressionGroupsEl = document.querySelector('#expression-groups');
const EMOTION_GROUPS = [
  ['Base', ['neutro', 'felice', 'calmo', 'sorpreso', 'triste']],
  ['Gioia e affetto', ['gioia', 'entusiasmo', 'tenerezza', 'affetto']],
  ['Tristezza', ['tristezza', 'delusione']],
  ['Rabbia e paura', ['rabbia', 'frustrazione', 'paura', 'preoccupazione']],
  ['Sorpresa e curiosità', ['sorpresa', 'meraviglia', 'curiosita', 'interesse']],
  ['Confusione e pensiero', ['confusione', 'dubbio', 'concentrazione', 'pensiero']],
  ['Stanchezza e orgoglio', ['noia', 'sonnolenza', 'orgoglio', 'soddisfazione']],
  ['Imbarazzo', ['imbarazzo', 'timidezza']],
  ['Azioni', ['ascolta', 'parla']]
];
const buttons = [];
for (const [groupLabel, names] of EMOTION_GROUPS) {
  const group = document.createElement('div');
  group.className = 'expression-group';
  const heading = document.createElement('h3');
  heading.textContent = groupLabel;
  group.append(heading);
  const grid = document.createElement('div');
  grid.className = 'expression-grid';
  for (const name of names) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.expression = name;
    button.textContent = EMOTION_CATALOG[name].label;
    if (name === 'felice') button.classList.add('active');
    grid.append(button);
    buttons.push(button);
  }
  group.append(grid);
  expressionGroupsEl?.append(group);
}
const intensityInput = document.querySelector('#emotion-intensity');
const intensityValue = document.querySelector('#intensity-value');
const effectDescription = document.querySelector('#effect-description');
const effectLayer = document.querySelector('#emotion-effects');
let emotionIntensity = 0.6;
let baselineEmotion = 'felice';
let secondaryEmotion = null;
let primaryWeight = 100;
let secondaryWeight = 0;
let timingControls = normalizeTimingControls({});
let effectControls = normalizeEffectControls({});
let previewEffect = null;
let heldAction = null;
let resolvedEmotion = null;
let autoReturnTimer = null;
let aiContractIntent = null;

function currentIntent() {
  return createMixedIntent({
    primary: baselineEmotion,
    secondary: secondaryEmotion,
    primaryWeight, secondaryWeight,
    intensity: emotionIntensity,
    action: heldAction,
    controls: timingControls,
    effectControls
  });
}

function mixSummaryText() {
  const primaryLabel = EMOTION_CATALOG[baselineEmotion].label;
  const mix = secondaryEmotion && secondaryWeight > 0
    ? `${primaryLabel} ${primaryWeight}% + ${EMOTION_CATALOG[secondaryEmotion].label} ${secondaryWeight}%`
    : `${primaryLabel} 100%`;
  return heldAction ? `${EMOTION_CATALOG[heldAction].label} · ${mix}` : mix;
}

// --- Emozioni miste + controlli tempi UI (sotto la maschera) ---
const mixedSummaryEl = document.querySelector('#mixed-summary');
const mixedPresetsEl = document.querySelector('#mixed-presets');
const secondarySelect = document.querySelector('#secondary-emotion');
const mixWeightInput = document.querySelector('#mix-weight');
const mixWeightValue = document.querySelector('#mix-weight-value');
const holdInput = document.querySelector('#hold-duration');
const holdValue = document.querySelector('#hold-duration-value');
const speedInput = document.querySelector('#transition-speed');
const speedValue = document.querySelector('#transition-speed-value');
const fadeInput = document.querySelector('#fade-duration');
const fadeValue = document.querySelector('#fade-duration-value');
const autoReturnInput = document.querySelector('#auto-return');
const returnNeutralButton = document.querySelector('#return-neutral');
const returnStatusEl = document.querySelector('#return-status');
const mixRulesList = document.querySelector('#mix-rules-list');
if (mixRulesList) {
  for (const note of ANTI_CONTRADICTION_NOTES) {
    const item = document.createElement('li');
    item.textContent = note;
    mixRulesList.append(item);
  }
}
const presetButtons = [];
for (const preset of MIXED_PRESETS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.preset = preset.id;
  button.textContent = preset.label;
  button.addEventListener('click', () => applyMixedPreset(preset.id));
  mixedPresetsEl?.append(button);
  presetButtons.push(button);
}
if (secondarySelect) {
  const none = document.createElement('option');
  none.value = '';
  none.textContent = 'Nessuna (solo primaria)';
  secondarySelect.append(none);
  for (const [groupLabel, names] of EMOTION_GROUPS) {
    const emotions = names.filter(name => EMOTION_CATALOG[name].kind === 'emotion');
    if (!emotions.length) continue;
    const group = document.createElement('optgroup');
    group.label = groupLabel;
    for (const name of emotions) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = EMOTION_CATALOG[name].label;
      group.append(option);
    }
    secondarySelect.append(group);
  }
}

function formatSeconds(ms) {
  return `${(ms / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} s`;
}

function refreshMixedUI() {
  const summary = mixSummaryText();
  if (mixedSummaryEl) mixedSummaryEl.textContent = summary;
  if (expressionLabel) expressionLabel.textContent = summary;
  buttons.forEach(button => button.classList.toggle('active',
    button.dataset.expression === baselineEmotion || button.dataset.expression === heldAction));
  presetButtons.forEach(button => {
    const preset = MIXED_PRESETS.find(item => item.id === button.dataset.preset);
    button.classList.toggle('active', Boolean(preset)
      && preset.primary === baselineEmotion && preset.secondary === secondaryEmotion
      && preset.primaryWeight === primaryWeight && preset.secondaryWeight === secondaryWeight);
  });
  if (secondarySelect) secondarySelect.value = secondaryEmotion ?? '';
  if (mixWeightInput) {
    mixWeightInput.value = String(primaryWeight);
    mixWeightInput.disabled = !secondaryEmotion;
  }
  if (mixWeightValue) mixWeightValue.textContent = `${primaryWeight}% / ${secondaryWeight}%`;
  if (holdInput) holdInput.value = String(Math.round(timingControls.holdMs / 1000));
  if (holdValue) holdValue.textContent = formatSeconds(timingControls.holdMs);
  if (speedInput) speedInput.value = String(timingControls.transitionSpeed);
  if (speedValue) {
    speedValue.textContent = `${timingControls.transitionSpeed.toLocaleString('it-IT')}×`;
  }
  if (fadeInput) fadeInput.value = String(timingControls.fadeMs / 1000);
  if (fadeValue) fadeValue.textContent = formatSeconds(timingControls.fadeMs);
  if (autoReturnInput) autoReturnInput.checked = timingControls.autoReturn;
  if (returnStatusEl) {
    returnStatusEl.textContent = !timingControls.autoReturn
      ? 'Ritorno manuale'
      : heldAction
        ? 'Ritorno automatico in pausa mentre Ascolta/Parla è attivo'
        : baselineEmotion === 'neutro' && !secondaryEmotion
          ? 'Già al neutro'
          : `Ritorno automatico tra ${formatSeconds(timingControls.holdMs)}`;
  }
}

function scheduleAutoReturn() {
  if (autoReturnTimer) { clearTimeout(autoReturnTimer); autoReturnTimer = null; }
  refreshMixedUI();
  if (!timingControls.autoReturn || heldAction) return;
  if (baselineEmotion === 'neutro' && !secondaryEmotion) return;
  autoReturnTimer = setTimeout(() => returnToNeutral(), timingControls.holdMs);
}

function returnToNeutral() {
  if (autoReturnTimer) { clearTimeout(autoReturnTimer); autoReturnTimer = null; }
  baselineEmotion = 'neutro';
  secondaryEmotion = null;
  primaryWeight = 100;
  secondaryWeight = 0;
  heldAction = null;
  refreshMixedUI();
  retargetPose(1, timingControls.fadeMs);
}

function applyMixedPreset(id) {
  aiContractIntent = null;
  const preset = MIXED_PRESETS.find(item => item.id === id);
  if (!preset) return;
  baselineEmotion = preset.primary;
  secondaryEmotion = preset.secondary;
  ({ primaryWeight, secondaryWeight } = normalizeMixWeights(preset.primaryWeight, preset.secondaryWeight));
  refreshMixedUI();
  retargetPose();
  scheduleAutoReturn();
}

function setSecondaryEmotion(name) {
  aiContractIntent = null;
  secondaryEmotion = name && EMOTION_CATALOG[name]?.kind === 'emotion' ? name : null;
  if (secondaryEmotion && secondaryWeight === 0) {
    primaryWeight = 70;
    secondaryWeight = 30;
  }
  if (!secondaryEmotion) { primaryWeight = 100; secondaryWeight = 0; }
  refreshMixedUI();
  retargetPose();
  scheduleAutoReturn();
}

function setMixWeights(primary, secondary) {
  aiContractIntent = null;
  ({ primaryWeight, secondaryWeight } = normalizeMixWeights(primary, secondary));
  refreshMixedUI();
  retargetPose(0.35);
  scheduleAutoReturn();
}

function setTimingControls(controls) {
  timingControls = normalizeTimingControls({ ...timingControls, ...controls });
  refreshMixedUI();
  scheduleAutoReturn();
}

secondarySelect?.addEventListener('change', event => setSecondaryEmotion(event.target.value || null));
mixWeightInput?.addEventListener('input', event => {
  const primary = Number(event.target.value);
  setMixWeights(primary, 100 - primary);
});
holdInput?.addEventListener('input', event => {
  setTimingControls({ holdMs: Number(event.target.value) * 1000 });
});
speedInput?.addEventListener('input', event => {
  setTimingControls({ transitionSpeed: Number(event.target.value) });
  retargetPose(0.35);
});
fadeInput?.addEventListener('input', event => {
  setTimingControls({ fadeMs: Number(event.target.value) * 1000 });
});
autoReturnInput?.addEventListener('change', event => {
  setTimingControls({ autoReturn: event.target.checked });
});
returnNeutralButton?.addEventListener('click', () => returnToNeutral());

function renderEmotionEffects() {
  if (!effectLayer || !resolvedEmotion) return;
  effectLayer.style.transition = `opacity ${effectControls.fadeMs}ms ease`;
  effectLayer.replaceChildren();
  const descriptors = previewEffect
    ? [resolveEffectDescriptor(previewEffect, {
        intensity: Math.max(emotionIntensity, 0.6), controls: effectControls
      })]
    : resolvedEmotion.effectDescriptors;
  descriptors.forEach((effect, index) => {
    const mark = document.createElement('span');
    mark.className = `emotion-mark fx-anim-${effect.animation}`;
    mark.dataset.effect = effect.name;
    mark.style.left = `${effect.anchor.x * 100}%`;
    mark.style.top = `${effect.anchor.y * 100}%`;
    mark.style.setProperty('--effect-color', effect.color);
    mark.style.setProperty('--effect-size', String(effect.size));
    mark.style.setProperty('--effect-rotation', `${effect.rotation}deg`);
    mark.style.setProperty('--effect-intensity', String(0.35 + effect.intensity * 0.65));
    mark.style.setProperty('--effect-delay', `${index * 160}ms`);
    mark.style.setProperty('--effect-duration', `${effect.durationMs / effect.speed}ms`);
    mark.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${effect.svg}</svg>`;
    effectLayer.append(mark);
  });
  const names = descriptors.map(effect => effect.label.toLowerCase());
  effectDescription.textContent = previewEffect
    ? `Anteprima effetto: ${names.join(', ')} (tocca di nuovo per tornare all'emozione)`
    : names.length
      ? `Effetti visivi: ${names.join(', ')}`
      : 'Nessun effetto grafico aggiuntivo';
}

// --- Fase C: controlli + anteprima catalogo effetti manga ---
const effectsEnabledInput = document.querySelector('#effects-enabled');
const effectSizeInput = document.querySelector('#effect-size');
const effectSizeValue = document.querySelector('#effect-size-value');
const effectSpeedInput = document.querySelector('#effect-speed');
const effectSpeedValue = document.querySelector('#effect-speed-value');
const effectFadeInput = document.querySelector('#effect-fade');
const effectFadeValue = document.querySelector('#effect-fade-value');
const effectsSummaryEl = document.querySelector('#effects-summary');
const effectPreviewGroupsEl = document.querySelector('#effect-preview-groups');
const effectPreviewButtons = [];
for (const [groupLabel, names] of EFFECT_GROUPS) {
  const group = document.createElement('div');
  group.className = 'effect-preview-group';
  const heading = document.createElement('h3');
  heading.textContent = groupLabel;
  group.append(heading);
  const grid = document.createElement('div');
  grid.className = 'effect-preview-grid';
  for (const name of names) {
    const effect = EFFECT_CATALOG[name];
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.effectPreview = name;
    button.style.color = effect.color;
    button.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${effect.svg(2)}</svg><span>${effect.label}</span>`;
    button.addEventListener('click', () => setPreviewEffect(previewEffect === name ? null : name));
    grid.append(button);
    effectPreviewButtons.push(button);
  }
  group.append(grid);
  effectPreviewGroupsEl?.append(group);
}
function refreshEffectUI() {
  if (effectsEnabledInput) effectsEnabledInput.checked = effectControls.enabled;
  if (effectSizeInput) effectSizeInput.value = String(Math.round(effectControls.sizeScale * 100));
  if (effectSizeValue) effectSizeValue.textContent = `${Math.round(effectControls.sizeScale * 100)}%`;
  if (effectSpeedInput) effectSpeedInput.value = String(effectControls.speedScale);
  if (effectSpeedValue) effectSpeedValue.textContent = `${effectControls.speedScale.toLocaleString('it-IT')}×`;
  if (effectFadeInput) effectFadeInput.value = String(effectControls.fadeMs / 1000);
  if (effectFadeValue) effectFadeValue.textContent = formatSeconds(effectControls.fadeMs);
  if (effectsSummaryEl) {
    effectsSummaryEl.textContent = !effectControls.enabled
      ? 'Spenti'
      : previewEffect ? `Anteprima: ${EFFECT_CATALOG[previewEffect].label}` : 'Attivi';
  }
  effectPreviewButtons.forEach(button =>
    button.classList.toggle('active', button.dataset.effectPreview === previewEffect));
}
function setEffectControls(controls) {
  effectControls = normalizeEffectControls({ ...effectControls, ...controls });
  refreshEffectUI();
  retargetPose(0.35);
}
function setPreviewEffect(name) {
  previewEffect = name && EFFECT_CATALOG[name] ? name : null;
  refreshEffectUI();
  renderEmotionEffects();
}
effectsEnabledInput?.addEventListener('change', event =>
  setEffectControls({ enabled: event.target.checked }));
effectSizeInput?.addEventListener('input', event =>
  setEffectControls({ sizeScale: Number(event.target.value) / 100 }));
effectSpeedInput?.addEventListener('input', event =>
  setEffectControls({ speedScale: Number(event.target.value) }));
effectFadeInput?.addEventListener('input', event =>
  setEffectControls({ fadeMs: Number(event.target.value) * 1000 }));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
camera.position.set(0, 0.02, 4.65);
camera.lookAt(0, -0.19, 0.16);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
// Dolce eyelids: 3D clip plane, upper only (Betty choice A, 24 Dec 2026).
renderer.localClippingEnabled = true;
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
// Optional ?rot=<degrees> initial view rotation for headless checks
// (front/side/back screenshots); touch rotation stays unchanged.
const initialRot = Number(new URLSearchParams(location.search).get('rot'));
if (Number.isFinite(initialRot)) robot.rotation.y = initialRot * Math.PI / 180;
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


// Tapered tube along a flat curve: ends thin out instead of cut-off caps.
// Used for eye arcs, the A smile and the D outline (Betty A+B, 24 Dec 2026).
function taperedTube(points, radius, { closed = false, taper = 0.22, radial = 8 } = {}) {
  const positions = [], normals = [], indices = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n], next = points[(i + 1) % n];
    const tx = next.x - prev.x, ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl;
    const endFade = closed ? 1 : Math.min(1, Math.min(i, n - 1 - i) / 3);
    const r = radius * (taper + (1 - taper) * endFade);
    for (let j = 0; j <= radial; j += 1) {
      const a = (j / radial) * Math.PI * 2;
      const ox = nx * Math.cos(a), oy = ny * Math.cos(a), oz = Math.sin(a);
      positions.push(points[i].x + ox * r, points[i].y + oy * r, points[i].z + oz * r);
      normals.push(ox, oy, oz);
    }
  }
  const rings = closed ? n : n - 1;
  for (let i = 0; i < rings; i += 1) {
    const a = i * (radial + 1), b = ((i + 1) % n) * (radial + 1);
    for (let j = 0; j < radial; j += 1) {
      indices.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}
const arcPoints = (radius, from, to, steps = 24) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = from + (to - from) * (i / steps);
  return new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0);
});

// Small eyelashes (Betty, 24 Dec 2026): short tapered tufts drawn for
// Robottino, anchored at the outer upper lid. Each lash is a unit curve
// along +x; the renderer mirrors, rotates and scales it per eye, so the
// tuft follows blink/wink/heaviness and stays adherent to the lid.
function makeLashes(count, radius, material, name) {
  const group = new THREE.Group();
  group.name = name;
  const points = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.028, 0.010, 0.002),
    new THREE.Vector3(0.058, 0.014, 0.004)
  ];
  const geometry = taperedTube(points, radius, { taper: 0.12, radial: 6 });
  for (let i = 0; i < count; i += 1) {
    const lash = new THREE.Mesh(geometry, material);
    lash.name = `${name}${i + 1}`;
    lash.castShadow = false;
    lash.userData.index = i;
    group.add(lash);
  }
  return group;
}

// Original head frame: rounded shell with a front opening for the inset plate.
const headShape = roundedRect(1.41, 1.01, 0.325);
headShape.holes.push(roundedRectPath(1.38, 0.84, 0.30, 0, -0.07));
const headGeometry = new THREE.ExtrudeGeometry(headShape, {
  depth: 0.1986, bevelEnabled: true, bevelThickness: 0.13,
  bevelSize: 0.11, bevelSegments: 6, curveSegments: 24
});
headGeometry.translate(0, 0, 0.0455);
mesh(head, headGeometry, shellMaterial, 'HeadShell', [0, -0.17, 0.0345]);

// Uniform smoothed back of head (Betty, 25 Dec 2026: fill the nape,
// then "dietro deve essere tutto più smussato e uniforme"). The shell
// is an extruded frame with a front opening, so from behind/side the
// head was hollow. Instead of a separate ellipsoid bump, this volume
// follows the shell silhouette (same rounded-rectangle family, large
// bevel) and overlaps the frame, giving one continuous rounded back
// surface with soft side transitions and no visible oval insert.
const headBackGeometry = new THREE.ExtrudeGeometry(
  roundedRect(1.38, 0.98, 0.31), {
    depth: 0.06, bevelEnabled: true, bevelThickness: 0.15,
    bevelSize: 0.12, bevelSegments: 10, curveSegments: 36
  });
mesh(head, headBackGeometry, shellMaterial,
  'HeadBackFill', [0, -0.17, -0.09]);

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


// Semplice RoboEyes-style eye (Betty, 24 Dec 2026; FluxGarage RoboEyes
// GPL-3.0 concept only, no code/assets copied): a luminous soft
// rounded-rectangle shape whose top/bottom edges are cut by angled
// eyelid lines. Outline is a squircle sampled per frame and clamped
// between the two cut lines, fan-triangulated from the centre.
const ROBO_EYE_POINTS = 56;
function makeRoboEyeGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array((ROBO_EYE_POINTS + 2) * 3);
  const normals = new Float32Array((ROBO_EYE_POINTS + 2) * 3);
  const indices = [];
  for (let i = 0; i < ROBO_EYE_POINTS; i += 1) {
    indices.push(0, 1 + i, 1 + ((i + 1) % ROBO_EYE_POINTS));
  }
  for (let i = 0; i < ROBO_EYE_POINTS + 2; i += 1) normals[i * 3 + 2] = 1;
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}
function updateRoboEye(geometry, params, side) {
  const a = 0.082, b = 0.108;
  const power = 0.30 + params.radius * 0.68;
  const positions = geometry.attributes.position.array;
  const outline = [];
  for (let i = 0; i < ROBO_EYE_POINTS; i += 1) {
    const angle = (i / ROBO_EYE_POINTS) * Math.PI * 2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const x = a * Math.sign(cos) * Math.pow(Math.abs(cos), power);
    let y = b * Math.sign(sin) * Math.pow(Math.abs(sin), power);
    const innerness = -side * (x / a); // +1 at the nose side
    const topLine = b * (1 - params.top * 1.38)
      - params.topTilt * innerness * b * 0.46;
    const bottomLine = -b * (1 - params.bottom * 1.38)
      + params.curve * Math.pow(Math.cos((x / a) * Math.PI / 2), 1.5) * b * 0.62
      + params.bottomTilt * innerness * b * 0.42;
    y = Math.min(Math.max(y, Math.min(bottomLine, topLine)),
      Math.max(bottomLine, topLine));
    outline.push([x, y]);
  }
  positions[0] = 0;
  positions[1] = outline.reduce((sum, pt) => sum + pt[1], 0) / outline.length;
  positions[2] = 0;
  outline.forEach(([x, y], i) => {
    positions[(i + 1) * 3] = x;
    positions[(i + 1) * 3 + 1] = y;
    positions[(i + 1) * 3 + 2] = 0;
  });
  geometry.attributes.position.needsUpdate = true;
  geometry.computeBoundingSphere();
}

// Original face details: arc/dot eyes, brows, nose and three mouth shapes.
const eyes = [];
const arcEyes = [];
const dotEyes = [];
const ringEyes = [];
const roboEyes = [];
const lowerLids = [];
const eyeLashes = [];
const lashMaterial = new THREE.MeshStandardMaterial({
  color: srgb('#b9eaff'), emissive: srgb('#22d3ee'), emissiveIntensity: 0.85,
  transparent: true, opacity: 0, roughness: 0.4
});
const eyeHighlightMat = new THREE.MeshStandardMaterial({
  color: srgb('#ffffff'), emissive: srgb('#ffffff'), emissiveIntensity: 0.85, roughness: 0.25
});
const lowerLidMat = new THREE.MeshStandardMaterial({
  color: srgb('#b9eaff'), emissive: srgb('#397fa8'), emissiveIntensity: 0.22,
  transparent: true, opacity: 0.18, roughness: 0.5
});
[-1, 1].forEach((side, index) => {
  const eye = new THREE.Group();
  eye.name = index === 0 ? 'LeftEye' : 'RightEye';
  eye.position.set(side * 0.30, -0.26, 0.3749);
  // Slightly thinner arc with tapered ends (was torus tube 0.033).
  const arc = mesh(eye, taperedTube(arcPoints(0.14, 0, Math.PI), 0.027),
    glow, 'EyeArc', [0, -0.05, 0]);
  const dot = mesh(eye, new THREE.SphereGeometry(1, 16, 12),
    glow, 'EyeDot', [0, 0.02, 0], [0.068, 0.088, 0.03]);
  dot.visible = false;
  const robo = new THREE.Mesh(makeRoboEyeGeometry(), glow.clone());
  robo.name = 'RoboEyeSemplice';
  robo.position.set(0, 0.02, 0.004);
  robo.castShadow = false;
  robo.visible = false;
  eye.add(robo);
  roboEyes.push(robo);
  // Donut eye for Con viso (Betty, 24 Dec 2026): regular luminous ring
  // with dark centre hole and a small pupil that travels with the gaze.
  // Concept like Orbit, geometry drawn for Robottino; Semplice keeps
  // its small dot eyes unchanged.
  const ring = new THREE.Group();
  ring.name = 'DonutEye';
  ring.position.set(0, 0.02, 0.002);
  const holeMat = new THREE.MeshStandardMaterial({
    color: srgb('#07182e'), roughness: 0.6 });
  const hole = mesh(ring, new THREE.CircleGeometry(0.060, 32), holeMat,
    'DonutHole', [0, 0, -0.004]);
  hole.castShadow = false;
  const ringMesh = mesh(ring, new THREE.TorusGeometry(0.082, 0.026, 14, 44),
    glow, 'DonutRing', [0, 0, 0]);
  ringMesh.castShadow = false;
  const pupilMatRing = glow.clone(); pupilMatRing.transparent = true;
  const ringPupil = mesh(ring, new THREE.SphereGeometry(1, 14, 10),
    pupilMatRing, 'DonutPupil', [0, 0, 0.010], [0.020, 0.020, 0.012]);
  ringPupil.castShadow = false;
  const ringHighlight = mesh(ring, new THREE.SphereGeometry(1, 12, 10),
    eyeHighlightMat, 'DonutHighlight', [-0.052, 0.058, 0.024],
    [0.014, 0.014, 0.008]);
  ringHighlight.castShadow = false;
  ring.userData = { hole, ringMesh, ringPupil, pupilMatRing, ringHighlight };
  ring.visible = false;
  eye.add(ring);
  ringEyes.push(ring);
  const highlight = mesh(eye, new THREE.SphereGeometry(1, 12, 10), eyeHighlightMat,
    'EyeHighlight', [-0.026, 0.052, 0.028], [0.016, 0.016, 0.010]);
  highlight.castShadow = false;
  ring.userData.standaloneHighlight = highlight;
  // Faint lower-lid hint under the eye; opacity follows heaviness/calm.
  const lid = mesh(eye, taperedTube(arcPoints(0.105, Math.PI * 1.18, Math.PI * 1.82, 16), 0.0075),
    lowerLidMat.clone(), 'LowerLid', [0, 0.015, -0.004]);
  lid.castShadow = false;
  const lashes = makeLashes(3, 0.0062, lashMaterial.clone(),
    index === 0 ? 'LeftLashes' : 'RightLashes');
  lashes.position.z = 0.014;
  eye.add(lashes);
  eyeLashes.push(lashes);
  arcEyes.push(arc);
  dotEyes.push(dot);
  lowerLids.push(lid);
  eyes.push(eye);
  head.add(eye);
});
// Natural brows (Betty, 24 Dec 2026): a soft tapered ribbon following
// a curve (inner end, arch, outer end), rebuilt each frame from
// damped browRenderParams so brows accompany lid/eye/emotion movement
// continuously instead of rotating as rigid segments. Ends taper to
// fine points; thickness peaks at the arch. Never a second eye.
const BROW_SEGMENTS = 24;
function makeBrowRibbon(material, name) {
  const count = (BROW_SEGMENTS + 1) * 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',
    new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const index = [];
  for (let i = 0; i < BROW_SEGMENTS; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  const brow = new THREE.Mesh(geometry, material);
  brow.name = name;
  brow.frustumCulled = false;
  return brow;
}
function updateBrowRibbon(brow, side, bp) {
  const pos = brow.geometry.attributes.position;
  const pointAt = t => {
    const x = side * bp.halfLength * (2 * t - 1);
    const y = bp.innerY + (bp.outerY - bp.innerY) * t
      + bp.archY * Math.pow(Math.sin(Math.PI * t), 0.9);
    return [x, y];
  };
  for (let i = 0; i <= BROW_SEGMENTS; i++) {
    const t = i / BROW_SEGMENTS;
    const [x, y] = pointAt(t);
    const [x2, y2] = pointAt(Math.min(1, t + 0.02));
    const [x1, y1] = pointAt(Math.max(0, t - 0.02));
    let dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const taperProfile = bp.taper
      + (1 - bp.taper) * Math.pow(Math.sin(Math.PI * clamp(t, 0.001, 0.999)), 0.55);
    const half = bp.halfThick * taperProfile;
    pos.setXYZ(i * 2, x - dy * half, y + dx * half, 0);
    pos.setXYZ(i * 2 + 1, x + dy * half, y - dx * half, 0);
  }
  pos.needsUpdate = true;
  brow.geometry.computeBoundingSphere();
}
// Damped brow state per brow (Con viso L/R, Dolce L/R), gliding toward
// the target params each frame like the eyelid factors.
const browCurrent = [null, null, null, null];
function dampedBrow(slot, target) {
  if (!browCurrent[slot]) { browCurrent[slot] = { ...target }; return target; }
  const cur = browCurrent[slot];
  for (const key of Object.keys(target)) {
    if (typeof target[key] === 'number') {
      cur[key] += (target[key] - cur[key]) * 0.22;
    }
  }
  return cur;
}
const face = new THREE.Group();
face.name = 'FaceFeatures';
const brows = [];
const browMaterial = new THREE.MeshStandardMaterial({
  color: srgb('#b9eaff'), emissive: srgb('#397fa8'),
  emissiveIntensity: 0.28, metalness: 0, roughness: 0.48,
  side: THREE.DoubleSide
});
[-1, 1].forEach(side => {
  const brow = makeBrowRibbon(browMaterial,
    side < 0 ? 'LeftBrow' : 'RightBrow');
  brow.position.set(side * 0.30, -0.098, 0.3749);
  brow.userData.side = side;
  face.add(brow);
  brows.push(brow);
});
// Small soft triangular nose (Betty, 24 Dec 2026): rounded corners,
// tip pointing down, clearly smaller than the old oval nose.
function triangleNoseGeometry() {
  const n = noseRenderParams({ scale: 1, point: 1 });
  const shape = new THREE.Shape();
  shape.moveTo(-n.halfWidth + n.corner, n.topY);
  shape.lineTo(n.halfWidth - n.corner, n.topY);
  shape.quadraticCurveTo(n.halfWidth, n.topY, n.halfWidth * 0.72, n.topY - n.corner);
  shape.lineTo(n.corner * 0.7, n.tipY + n.corner);
  shape.quadraticCurveTo(0, n.tipY, -n.corner * 0.7, n.tipY + n.corner);
  shape.lineTo(-n.halfWidth * 0.72, n.topY - n.corner);
  shape.quadraticCurveTo(-n.halfWidth, n.topY, -n.halfWidth + n.corner, n.topY);
  return new THREE.ShapeGeometry(shape, 12);
}
const nose = mesh(face, triangleNoseGeometry(), glow, 'Nose',
  [0, NOSE_Y.viso, 0.382]);
const cheekMaterial = new THREE.MeshStandardMaterial({
  color: srgb('#f49ac1'), transparent: true, opacity: 0, roughness: 0.7
});
const cheeks = [-1, 1].map(side => mesh(face, new THREE.SphereGeometry(1, 16, 12),
  cheekMaterial, side < 0 ? 'LeftCheek' : 'RightCheek',
  [side * 0.44, -0.43, 0.372], [0.105, 0.058, 0.014]));
// Mouth A+B (Betty, 24 Dec 2026): A = small thin luminous smile arc,
// subordinate to the eyes; B = soft D with dark interior, thin outline and
// pink tongue, only for strong openings. Cross-fade is continuous via
// mouthRenderParams(); O is a thin outline ring with dark interior.
const mouthGroup = new THREE.Group();
mouthGroup.name = 'MouthAB';
mouthGroup.position.set(0, -0.448, 0.3749);
face.add(mouthGroup);
const mouthArcMat = glow.clone(); mouthArcMat.transparent = true;
const mouthArc = mesh(mouthGroup,
  taperedTube(arcPoints(0.115, Math.PI, Math.PI * 2), 0.016),
  mouthArcMat, 'MouthArcA', [0, 0.012, 0]);
mouthArc.castShadow = false;
const mouthDarkMat = new THREE.MeshStandardMaterial({
  color: srgb('#07182e'), roughness: 0.55, transparent: true, opacity: 0
});
const dShape = new THREE.Shape();
dShape.moveTo(-0.095, 0.008);
dShape.quadraticCurveTo(0, 0.014, 0.095, 0.008);
dShape.bezierCurveTo(0.092, -0.045, 0.050, -0.085, 0, -0.085);
dShape.bezierCurveTo(-0.050, -0.085, -0.092, -0.045, -0.095, 0.008);
const mouthD = mesh(mouthGroup, new THREE.ShapeGeometry(dShape, 24),
  mouthDarkMat, 'MouthDInterior', [0, 0.012, -0.002]);
mouthD.castShadow = false;
const mouthOutlineMat = glow.clone(); mouthOutlineMat.transparent = true; mouthOutlineMat.opacity = 0;
const dOutlinePoints = dShape.getPoints(36).map(pt => new THREE.Vector3(pt.x, pt.y, 0.004));
const mouthDOutline = mesh(mouthGroup,
  taperedTube(dOutlinePoints, 0.0095, { closed: true, taper: 1 }),
  mouthOutlineMat, 'MouthDOutline', [0, 0.012, 0]);
mouthDOutline.castShadow = false;
const tongueMat = new THREE.MeshStandardMaterial({
  color: srgb('#f49ac1'), roughness: 0.55, transparent: true, opacity: 0
});
const mouthTongue = mesh(mouthGroup, new THREE.SphereGeometry(1, 16, 12),
  tongueMat, 'MouthTongue', [0, -0.052, 0.002], [0.042, 0.020, 0.010]);
mouthTongue.castShadow = false;
const mouthOMat = glow.clone(); mouthOMat.transparent = true; mouthOMat.opacity = 0;
const mouthO = mesh(mouthGroup, new THREE.TorusGeometry(0.033, 0.011, 10, 28),
  mouthOMat, 'MouthO', [0, -0.018, 0.002], [1, 1.25, 1]);
mouthO.castShadow = false;
const mouthOInterior = mesh(mouthGroup, new THREE.CircleGeometry(0.030, 24),
  mouthDarkMat, 'MouthOInterior', [0, -0.018, -0.001], [1, 1.25, 1]);
mouthOInterior.castShadow = false;
// Neutral/sad speaking oval: dark interior + thin outline under the
// neutral/frown line, so speech never turns sadness into a smiling D.
const mouthOvalMat = glow.clone(); mouthOvalMat.transparent = true; mouthOvalMat.opacity = 0;
const mouthOval = mesh(mouthGroup, new THREE.TorusGeometry(0.076, 0.012, 10, 36),
  mouthOvalMat, 'MouthSpeakingOvalOutline', [0, -0.020, 0.003], [1, 0.72, 1]);
mouthOval.castShadow = false;
const mouthOvalInterior = mesh(mouthGroup, new THREE.CircleGeometry(0.074, 32),
  mouthDarkMat, 'MouthSpeakingOvalInterior', [0, -0.020, -0.001], [1, 0.72, 1]);
mouthOvalInterior.castShadow = false;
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
const dolceEyeParams = dolceEyeRenderParams();
const dolceEyes = [];
const dolceLashes = [];
const dolceLashMat = new THREE.MeshStandardMaterial({
  color: srgb('#241a16'), transparent: true, opacity: 0, roughness: 0.8
});
const dolceLids = [];
const dolceClipPlanes = [new THREE.Plane(new THREE.Vector3(0,-1,0), 10), new THREE.Plane(new THREE.Vector3(0,-1,0), 10)];
const dolceEyeClipMats = [[], []];
const dolceLidFactors = [0, 0];
const dolceIrisParts = [];
const dolcePupilParts = [];
const dolceHighlightParts = [];
function addSparkle(parent, x, y, z, size, mat = sparkleMat) {
  const star = new THREE.Group();
  star.position.set(x, y, z);
  mesh(star, new THREE.SphereGeometry(1, 12, 10), mat, 'SparkleV', [0, 0, 0], [0.16 * size, 0.55 * size, 0.10 * size]);
  mesh(star, new THREE.SphereGeometry(1, 12, 10), mat, 'SparkleH', [0, 0, 0], [0.55 * size, 0.16 * size, 0.10 * size]);
  parent.add(star);
}
[-1, 1].forEach((side, eyeIndex) => {
  const eye = new THREE.Group();
  eye.position.set(side * dolceEyeParams.center.x, dolceEyeParams.center.y, 0);
  eye.scale.set(DOLCE_EYE_SCALE, DOLCE_EYE_SCALE, 1);
  const sphere = new THREE.SphereGeometry(1, 20, 16);
  // Cloned materials clipped by this eye's upper plane only.
  const clipMat = base => { const m = base.clone(); m.clippingPlanes = [dolceClipPlanes[eyeIndex]]; m.clipShadows = true; dolceEyeClipMats[eyeIndex].push(m); return m; };
  const eyeOutlineMat = clipMat(outlineMat);
  const eyeWhiteMat = clipMat(whiteMat);
  const eyeIrisMat = clipMat(irisMat); eyeIrisMat.userData.isIris = true;
  const eyePupilMat = clipMat(pupilMat);
  mesh(eye, sphere, eyeOutlineMat, 'DolceEyeOutline', [0, 0, 0.082], [0.176, 0.186, 0.026]);
  mesh(eye, sphere, eyeWhiteMat, 'DolceEyeWhite', [0, 0, 0.092], [0.164, 0.174, 0.028]);
  dolceIrisParts.push(mesh(eye, sphere, eyeIrisMat, 'DolceIris', [0, -0.005, 0.110], [0.122, 0.132, 0.030]));
  dolcePupilParts.push(mesh(eye, sphere, eyePupilMat, 'DolcePupil', [0, -0.005, 0.128], [0.060, 0.066, 0.028]));
  const highlight = clipMat(new THREE.MeshStandardMaterial({ color: srgb('#ffffff'), emissive: srgb('#ffffff'), emissiveIntensity: 0.6 }));
  dolceHighlightParts.push(mesh(eye, sphere, highlight, 'DolceEyeHighlight', [-0.040, 0.050, 0.142], [0.034, 0.034, 0.012]));
  dolceHighlightParts.push(mesh(eye, sphere, highlight, 'DolceEyeHighlight2', [0.045, -0.055, 0.140], [0.019, 0.019, 0.010]));
  addSparkle(eye, 0.035, 0.030, 0.148, 0.085, clipMat(sparkleMat));
  addSparkle(eye, -0.055, -0.060, 0.146, 0.055, clipMat(sparkleMat));
  dolceFace.add(eye);
  dolceEyes.push(eye);
  // Dolce upper eyelid only (Betty, 24 Dec 2026, variant B "piega
  // anime sottile"): thin very-pale-pink fold with a light double
  // crease and a curved lash line; no lower lid, no big pink caps.
  // Open it is a delicate crescent; closing, it lowers while the
  // lower eye squashes slightly up to meet it.
  const lidGroup = new THREE.Group();
  lidGroup.name = side < 0 ? 'DolceLeftLid' : 'DolceRightLid';
  lidGroup.position.set(side * dolceEyeParams.center.x, dolceEyeParams.center.y, 0.165);
  lidGroup.scale.set(DOLCE_EYE_SCALE, DOLCE_EYE_SCALE, 1);
  // Monster-style cut: lid surface is mask blue, so it cuts the eye
  // fluidly instead of sitting on it as a pink cap (Betty NO to B).
  const lidMat = new THREE.MeshStandardMaterial({
    color: srgb('#1750d6'), emissive: srgb('#0b276e'),
    emissiveIntensity: 0.9, roughness: 0.4, side: THREE.DoubleSide });
  const lidShape = new THREE.Shape();
  lidShape.moveTo(-0.176, 0);
  lidShape.absellipse(0, 0, 0.176, 0.185, Math.PI, 0, true);
  lidShape.quadraticCurveTo(0, -0.085, -0.176, 0);
  const upperLid = mesh(lidGroup,
    new THREE.ShapeGeometry(lidShape, 24),
    lidMat, 'DolceUpperLid', [0, 0.166, 0], [0.94, 0.35, 1]);
  upperLid.castShadow = false;
  const upperEdge = mesh(lidGroup,
    taperedTube(arcPoints(0.172, Math.PI * 1.04, Math.PI * 1.96, 24), 0.0055),
    outlineMat, 'DolceUpperLidEdge', [0, 0.166, 0.006], [0.94, 0.08, 1]);
  upperEdge.castShadow = false;
  const foldMat = new THREE.MeshStandardMaterial({
    color: srgb('#f2c4d8'), transparent: true, opacity: 0.38, roughness: 0.7 });
  const fold1 = mesh(lidGroup,
    taperedTube(arcPoints(0.155, Math.PI * 1.08, Math.PI * 1.92, 24), 0.0032),
    foldMat, 'DolceLidFold', [0, 0.185, 0.007], [0.96, 0.10, 1]);
  fold1.castShadow = false;
  const fold2 = mesh(lidGroup,
    taperedTube(arcPoints(0.145, Math.PI * 1.10, Math.PI * 1.90, 24), 0.0026),
    foldMat, 'DolceLidFold2', [0, 0.200, 0.007], [0.88, 0.10, 1]);
  fold2.castShadow = false;
  lidGroup.userData = { upperLid, upperEdge, fold1, fold2, foldMat };
  // Legacy lid meshes hidden, kept in graph for instant rollback.
  lidGroup.visible = false;
  dolceFace.add(lidGroup);
  dolceLids.push(lidGroup);
});
[-1, 1].forEach((side, index) => {
  const lashes = makeLashes(4, 0.0075, dolceLashMat.clone(),
    index === 0 ? 'DolceLeftLashes' : 'DolceRightLashes');
  lashes.position.set(side * dolceEyeParams.center.x, dolceEyeParams.center.y, 0.158);
  dolceFace.add(lashes);
  dolceLashes.push(lashes);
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
const dolceBrows = [];
const dolceBrowMat = new THREE.MeshStandardMaterial({
  // Warm brown readable on the blue mask while adherent to the
  // upper eyelid (Betty 22:07), distinct from dark fringe/lashes.
  color: srgb('#9a6535'), roughness: 0.7, side: THREE.DoubleSide });
[-1, 1].forEach(side => {
  // Small thin Dolce brows (Betty, 24 Dec 2026): in front of the fringe
  // so they read clearly, short and thin so they never look like eyes
  // or lashes; natural tapered curve accompanying lid movement.
  const brow = makeBrowRibbon(dolceBrowMat,
    side < 0 ? 'DolceLeftBrow' : 'DolceRightBrow');
  brow.position.set(side * dolceEyeParams.center.x, dolceEyeParams.browBaseY, 0.188);
  brow.userData.side = side;
  dolceFace.add(brow);
  dolceBrows.push(brow);
});
const pinkMat = new THREE.MeshStandardMaterial({ color: srgb('#f49ac1'), roughness: 0.65 });
const dolceNose = mesh(dolceFace, triangleNoseGeometry(), pinkMat, 'DolceNose',
  [0, NOSE_Y.dolce, 0.108], [0.72, 0.72, 1]);
const dolceMouth = new THREE.Group();
dolceMouth.name = 'DolceMouth';
dolceMouth.position.set(0, -0.452, 0);
const dolceSmileGroup = new THREE.Group();
dolceSmileGroup.name = 'DolceMouthSorrisetto';
const dolceSmile = mesh(dolceSmileGroup,
  new THREE.TorusGeometry(0.050, 0.011, 10, 28, Math.PI), outlineMat,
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
  'DolceHeartOutline', [0, -0.005, 0.096], [1.10, 1.10, 1]);
const heartMat = new THREE.MeshStandardMaterial({
  color: srgb('#f472b6'), roughness: 0.45, metalness: 0
});
mesh(heartGroup, new THREE.ShapeGeometry(heartShape, 24), heartMat,
  'DolceHeart', [0, -0.005, 0.102], [0.92, 0.92, 1]);
heartGroup.visible = false;
dolceMouth.add(heartGroup);

const catGroup = new THREE.Group();
catGroup.name = 'DolceMouthGattino';
[-1, 1].forEach(side => {
  const arc = mesh(catGroup,
    new THREE.TorusGeometry(0.034, 0.010, 10, 24, Math.PI), outlineMat,
    side < 0 ? 'DolceCatArcLeft' : 'DolceCatArcRight',
    [side * 0.038, 0.012, 0.100], [1, 0.9, 1]);
  arc.rotation.z = Math.PI;
});
catGroup.visible = false;
dolceMouth.add(catGroup);
// True neutral/frown Dolce line + speaking oval (Betty, 25 Dec 2026).
// The selected Cuoricino/Sorrisetto/Gattino remains a positive-emotion
// accent; neutral is a soft straight line, sadness a frown, and speech
// opens a small oval without leaving a permanent little smile.
const dolceMouthLineMat = new THREE.MeshStandardMaterial({ color: srgb('#2b1a12'), roughness: 0.65 });
dolceMouthLineMat.transparent = true; dolceMouthLineMat.opacity = 0;
const dolceMouthLine = mesh(dolceMouth,
  taperedTube(arcPoints(0.080, Math.PI, Math.PI * 2), 0.014),
  dolceMouthLineMat, 'DolceMouthNeutralFrownLine', [0, 0.012, 0.104], [1, 0.04, 1]);
dolceMouthLine.castShadow = false;
const dolceMouthDarkMat = new THREE.MeshStandardMaterial({
  color: srgb('#3b1d16'), roughness: 0.6, transparent: true, opacity: 0 });
const dolceMouthOval = mesh(dolceMouth, new THREE.CircleGeometry(0.064, 32),
  dolceMouthDarkMat, 'DolceMouthSpeakingOval', [0, -0.018, 0.098], [1, 0.35, 1]);
dolceMouthOval.castShadow = false;
const dolceMouthOvalOutlineMat = outlineMat.clone();
dolceMouthOvalOutlineMat.transparent = true; dolceMouthOvalOutlineMat.opacity = 0;
const dolceMouthOvalOutline = mesh(dolceMouth,
  new THREE.TorusGeometry(0.065, 0.0105, 10, 36),
  dolceMouthOvalOutlineMat, 'DolceMouthSpeakingOvalOutline',
  [0, -0.018, 0.104], [1, 0.35, 1]);
dolceMouthOvalOutline.castShadow = false;
dolceFace.add(dolceMouth);

const dolceBlushMaterial = pinkMat.clone();
dolceBlushMaterial.transparent = true;
const dolceCheeks = [-1, 1].map(side => mesh(dolceFace, new THREE.SphereGeometry(1, 16, 12), dolceBlushMaterial,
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
  dolceLashes.forEach(group => group.children.forEach(lash =>
    lash.material.color.set(srgb(hex))));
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


// Dolce skin palette (Betty, 25 Dec 2026): Medio skin is default.
// A chosen/loaded palette recolours only the Dolce face surface and
// harmonises nose/blush; hair, eyes, mouth and identity stay unchanged.
// A saved choice is kept; with no saved choice, or after reset, Medio applies.
let dolceSkinPalette = DEFAULT_DOLCE_SKIN;
let loadedDolceSkinPalettes = [];
try {
  dolceSkinPalette = parseStoredDolceSkinPalette(
    window.localStorage.getItem(DOLCE_SKIN_STORAGE_KEY));
} catch { dolceSkinPalette = DEFAULT_DOLCE_SKIN; }
function updateMaskSurface() {
  const useSkin = maskType === 'dolce' && dolceSkinPalette.id !== 'default';
  const face = useSkin ? dolceSkinPalette.face : plateColor;
  maskMaterial.color.set(srgb(face));
  maskMaterial.emissive.set(srgb(useSkin
    ? mixHexColors(face, '#000000', 0.78) : face));
  maskMaterial.emissiveIntensity = useSkin ? 0.35 : 1;
  pinkMat.color.set(srgb(dolceSkinPalette.nose));
  dolceBlushMaterial.color.set(srgb(dolceSkinPalette.blush));
}
function renderDolceSkinOptions() {
  const row = document.querySelector('#dolce-skin-options');
  if (!row) return;
  row.replaceChildren();
  [...DOLCE_SKIN_PRESETS, ...loadedDolceSkinPalettes].forEach(palette => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.dolceSkin = palette.id;
    button.classList.toggle('active', palette.id === dolceSkinPalette.id
      && palette.face === dolceSkinPalette.face);
    const swatch = document.createElement('span');
    swatch.className = 'skin-swatch';
    swatch.style.background = palette.face;
    swatch.setAttribute('aria-hidden', 'true');
    button.append(swatch, document.createTextNode(palette.label));
    button.addEventListener('click', () => setDolceSkinPalette(palette));
    row.append(button);
  });
  const picker = document.querySelector('#dolce-skin-color');
  if (picker && dolceSkinPalette.id !== 'default') picker.value = dolceSkinPalette.face;
  const status = document.querySelector('#dolce-skin-status');
  if (status) status.textContent = dolceSkinPalette.isDefault
    ? 'Default pelle media attivo. Una scelta diversa resta salvata su questo dispositivo.'
    : `Palette pelle attiva: ${dolceSkinPalette.label}. Salvata su questo dispositivo.`;
}
function setDolceSkinPalette(palette, { save = true } = {}) {
  const normalized = makeDolceSkinPalette(palette);
  if (!normalized) return;
  dolceSkinPalette = normalized;
  if (save) {
    try {
      if (normalized.isDefault) window.localStorage.removeItem(DOLCE_SKIN_STORAGE_KEY);
      else window.localStorage.setItem(DOLCE_SKIN_STORAGE_KEY,
        serializeDolceSkinPalette(normalized));
    } catch { /* storage unavailable: palette still applies this session */ }
  }
  updateMaskSurface();
  renderDolceSkinOptions();
}
document.querySelector('#dolce-skin-color')?.addEventListener('input', event =>
  setDolceSkinPalette({ id: 'personalizzato', label: 'Personalizzato', face: event.target.value }));
document.querySelector('#dolce-skin-reset')?.addEventListener('click', () =>
  setDolceSkinPalette(DEFAULT_DOLCE_SKIN));
document.querySelector('#dolce-skin-file')?.addEventListener('change', async event => {
  const file = event.target.files?.[0];
  const status = document.querySelector('#dolce-skin-status');
  if (!file) return;
  try {
    const palettes = parseDolceSkinPaletteFile(await file.text());
    if (!palettes.length) {
      if (status) status.textContent = 'Palette non riconosciuta: usa un file JSON, TXT o CSS con colori #rrggbb.';
      return;
    }
    loadedDolceSkinPalettes = palettes;
    setDolceSkinPalette(palettes[0]);
    if (status) status.textContent = `Palette caricata dal dispositivo: ${palettes.length} colori. Attiva ${palettes[0].label}.`;
  } catch {
    if (status) status.textContent = 'Non riesco a leggere quel file palette.';
  } finally {
    event.target.value = '';
  }
});

// Colori personalizzabili del rivestimento esterno e della piastra frontale.
let maskType = 'viso';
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
  updateMaskSurface();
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
renderDolceSkinOptions();
updateMaskSurface();

let eyelashesEnabled = true;
function setEyelashes(enabled) {
  eyelashesEnabled = Boolean(enabled);
  const toggle = document.querySelector('#eyelashes-toggle');
  if (toggle) toggle.checked = eyelashesEnabled;
}
document.querySelector('#eyelashes-toggle')?.addEventListener('change', event =>
  setEyelashes(event.target.checked));
function setMaskType(type) {
  maskType = type;
  eyes.forEach(eye => { eye.visible = type !== 'dolce'; });
  face.visible = type === 'viso';
  dolceFace.visible = type === 'dolce';
  updateMaskSurface();
  const dolceOptions = document.querySelector('#dolce-options');
  if (dolceOptions) dolceOptions.hidden = type !== 'dolce';
  document.querySelectorAll('[data-mask]').forEach(button =>
    button.classList.toggle('active', button.dataset.mask === type));
}
document.querySelectorAll('[data-mask]').forEach(button =>
  button.addEventListener('click', () => setMaskType(button.dataset.mask)));
setMaskType('viso');
// Optional preview parameters for headless checks, e.g.
// ?mask=dolce&skin=medio (session only, does not overwrite saved choice).
const previewParams = new URLSearchParams(location.search);
const previewSkin = previewParams.get('skin');
if (previewSkin) {
  const preset = DOLCE_SKIN_PRESETS.find(item => item.id === previewSkin);
  setDolceSkinPalette(preset || { id: 'anteprima', label: 'Anteprima', face: previewSkin }, { save: false });
}
if (['classica', 'viso', 'dolce'].includes(previewParams.get('mask'))) {
  setMaskType(previewParams.get('mask'));
}

// Expression state: baseline emotion + held action, resolved by the engine
// into a FacePose. The renderer only applies the pose to existing geometry.
const labels = Object.fromEntries(Object.entries(EMOTION_CATALOG).map(([k, v]) => [k, v.label]));
let expression = 'felice';
let displayedPose = structuredClone(NEUTRAL_POSE);
let poseTransition = null;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function retargetPose(durationScale = 1, durationMsOverride = null) {
  resolvedEmotion = aiContractIntent ? resolveAIEmotionContract(aiContractIntent).resolved : resolveMixedIntent(currentIntent());
  const now = performance.now();
  const current = poseTransition ? sampleTransition(poseTransition, now) : displayedPose;
  poseTransition = createTransition(current, resolvedEmotion.pose, {
    now,
    durationMs: reducedMotion ? 0
      : durationMsOverride ?? resolvedEmotion.timing.transitionMs * durationScale,
    easing: resolvedEmotion.timing.easing
  });
  renderEmotionEffects();
}

function setExpression(name) {
  if (!labels[name]) return;
  aiContractIntent = null;
  expression = name;
  previewEffect = null;
  refreshEffectUI();
  if (name === 'ascolta' || name === 'parla') {
    // Held action composes over the current mix; tapping it again releases it.
    heldAction = heldAction === name ? null : name;
  } else {
    baselineEmotion = name;
    heldAction = null;
    if (name === 'neutro') {
      secondaryEmotion = null;
      primaryWeight = 100;
      secondaryWeight = 0;
    }
  }
  refreshMixedUI();
  retargetPose();
  scheduleAutoReturn();
}
buttons.forEach(button => button.addEventListener('click', () => setExpression(button.dataset.expression)));
intensityInput?.addEventListener('input', event => {
  emotionIntensity = Math.max(0, Math.min(1, Number(event.target.value) / 100));
  if (intensityValue) intensityValue.value = `${event.target.value}%`;
  if (intensityValue) intensityValue.textContent = `${event.target.value}%`;
  retargetPose(0.35);
});

// Always-on layers: blink (interval per emotion), gaze lookAt, speaking.
let nextBlinkAt = performance.now() + 1800;
let blinkStartedAt = -1;
let blinkDurationMs = 190;
let winkDurationMs = 320;
let blinkHold = null;
let winkSide = 0;
let winkStartedAt = -1;
let winkHold = null;
const gazeTarget = { x: 0, y: 0 };
const saccade = { x: 0, y: 0, tx: 0, ty: 0, nextAt: 0 };
const gazeCurrent = { x: 0, y: 0 };
function lookAt(x, y) {
  const target = clampGaze(x, y);
  gazeTarget.x = target.x;
  gazeTarget.y = target.y;
}
function wink(side = 1) {
  winkSide = side < 0 ? -1 : 1;
  winkStartedAt = performance.now();
  winkDurationMs = blinkCalibrationParams(displayedPose?.eyelid?.heaviness || 0).winkDurationMs;
}

const clock = new THREE.Clock();
// Damped visual speech blend: opens at speech start, closes at the end.
let speechBlend = 0;
let speechTime = 0;
let lastSpeechFrameAt = performance.now();
let lastSpeech = null;

// Lay out one lash tuft: roots slide down the lid and tips droop as the
// eye closes, so lashes are a hint when open and readable when closed.
function layoutLashes(group, side, params, rootsOpen, rootsClosed, anglesOpen, anglesClosed) {
  group.visible = params.visible;
  if (!params.visible) return;
  const c = params.closure;
  group.children.forEach((lash, i) => {
    const [ox, oy] = rootsOpen[i];
    const [cx, cy] = rootsClosed[i];
    lash.position.set(side * (ox + (cx - ox) * c), oy + (cy - oy) * c, 0);
    const angle = anglesOpen[i] + (anglesClosed[i] - anglesOpen[i]) * c
      + params.tipLift * 0.22;
    lash.rotation.z = side * angle;
    lash.scale.set(side * params.lengthScale,
      params.thicknessScale, 1);
    lash.material.opacity = params.opacity;
  });
}

function applyPose(pose, time) {
  const now = performance.now();
  const wideAmt = clamp(((pose.eyeL.open + pose.eyeR.open) / 2 - 1) / 0.45, 0, 1);
  const blinkCalib = blinkCalibrationParams(pose.eyelid.heaviness, wideAmt);
  if (blinkStartedAt < 0 && now >= nextBlinkAt && !reducedMotion) {
    blinkStartedAt = now;
    blinkDurationMs = blinkCalib.durationMs;
  }
  let blink = 0;
  if (blinkStartedAt >= 0) {
    const phase = (now - blinkStartedAt) / blinkDurationMs;
    if (phase >= 1) {
      blinkStartedAt = -1;
      nextBlinkAt = now + nextBlinkDelay(resolvedEmotion?.timing.blinkIntervalMs);
    } else blink = blinkEnvelope(phase);
  }
  if (blinkHold !== null) blink = blinkHold;
  let winkL = 0, winkR = 0;
  if (winkStartedAt >= 0) {
    const phase = (now - winkStartedAt) / winkDurationMs;
    if (phase >= 1) winkStartedAt = -1;
    else if (winkSide < 0) winkL = blinkEnvelope(phase);
    else winkR = blinkEnvelope(phase);
  }
  if (winkHold !== null) { if (winkHold.side < 0) winkL = winkHold.value; else winkR = winkHold.value; }
  gazeCurrent.x += (gazeTarget.x - gazeCurrent.x) * 0.12;
  gazeCurrent.y += (gazeTarget.y - gazeCurrent.y) * 0.12;
  // Micro-saccades: tiny gaze jumps with a soft return, off if reduced motion.
  if (!reducedMotion && now >= saccade.nextAt) {
    saccade.tx = (Math.random() - 0.5) * 0.16;
    saccade.ty = (Math.random() - 0.5) * 0.10;
    saccade.nextAt = now + 900 + Math.random() * 1600;
  }
  saccade.x += (saccade.tx - saccade.x) * 0.35;
  saccade.y += (saccade.ty - saccade.y) * 0.35;
  saccade.tx *= 0.985; saccade.ty *= 0.985;
  const gazeX = clamp(pose.gaze.x + gazeCurrent.x + saccade.x, -1, 1);
  const gazeY = clamp(pose.gaze.y + gazeCurrent.y + saccade.y, -1, 1);
  const speaking = heldAction === 'parla';
  const speechDt = clamp((now - lastSpeechFrameAt) / 1000, 0, 0.05);
  lastSpeechFrameAt = now;
  const speechTarget = speaking ? 1 : 0;
  const speechRate = speaking ? 7.5 : 5.5;
  speechBlend += (speechTarget - speechBlend)
    * (1 - Math.exp(-speechDt * speechRate));
  if (speechBlend < 0.001 && !speaking) speechBlend = 0;
  if (speaking || speechBlend > 0.001) speechTime += speechDt * Math.max(speechBlend, speaking ? 0.35 : 0);
  const speech = speakingMouthParams(pose.mouth, speechTime,
    reducedMotion ? speechBlend * 0.35 : speechBlend, emotionIntensity);
  lastSpeech = speech;

  const eyePoses = [pose.eyeL, pose.eyeR];
  const heavyClosure = pose.eyelid.heaviness * 0.55
    * (1 - blinkCalib.coverageResist);
  const lidClosure = [
    Math.max(blink, winkL, heavyClosure),
    Math.max(blink, winkR, heavyClosure)
  ];
  eyes.forEach((eyeGroup, index) => {
    const side = index === 0 ? -1 : 1;
    const ep = eyePoses[index];
    const openness = clamp(ep.open * (1 - lidClosure[index] * 0.92), 0.04, 1.5);
    eyeGroup.position.set(side * 0.30 + ep.x * 0.05 + gazeX * 0.018,
      -0.26 + ep.y * 0.05 + gazeY * 0.02, 0.3749);
    const arc = arcEyes[index];
    const dot = dotEyes[index];
    const ring = ringEyes[index];
    const useArc = ep.arc > 0.5;
    // Semplice: RoboEyes-style cut-lid eyes for every emotion (happy
    // crescent included), no brows/mouth/nose/lashes. Con viso keeps
    // arc/donut eyes exactly as before.
    const robo = roboEyes[index];
    robo.visible = maskType === 'classica';
    arc.visible = useArc && maskType !== 'classica';
    dot.visible = false;
    ring.visible = !useArc && maskType === 'viso';
    ring.userData.standaloneHighlight.visible = false;
    if (robo.visible) {
      const sp = simpleEyeRenderParams(ep, pose[index === 0 ? 'browL' : 'browR'],
        pose[index === 0 ? 'simpleEyeL' : 'simpleEyeR'],
        // Blink/wink only: heaviness is added inside the params, so
        // passing lidClosure would count it twice and shut sleepy eyes.
        Math.max(blink, index === 0 ? winkL : winkR),
        pose.eyelid.heaviness);
      updateRoboEye(robo.geometry, sp, side);
      robo.scale.set(sp.scaleX, sp.scaleY, 1);
      robo.rotation.z = ep.tilt * side * 0.35;
      robo.position.set(gazeX * 0.020, 0.02 + gazeY * 0.018, 0.004);
    }
    arc.scale.set(ep.width, ep.height * openness, 1);
    arc.rotation.z = ep.tilt * side + ep.flip * Math.PI;
    dot.scale.set(0.070 * ep.width, 0.090 * ep.height * openness, 0.03);
    dot.rotation.z = ep.tilt * side;
    dot.position.set(gazeX * 0.022, 0.02 + gazeY * 0.02, 0);
    if (ring.visible) {
      const rp = donutEyeRenderParams(ep, lidClosure[index], pose.eyeRing);
      ring.scale.set(rp.scaleX, rp.scaleY, 1);
      ring.rotation.z = ep.tilt * side;
      ring.position.set(gazeX * 0.010, 0.02 + gazeY * 0.012, 0.002);
      const u = ring.userData;
      u.ringMesh.scale.set(1, 1, rp.tubeScale);
      u.hole.scale.set(rp.holeScale, rp.holeScale, 1);
      u.ringPupil.position.set(gazeX * rp.pupilTravel,
        gazeY * rp.pupilTravel * 0.8, 0.010);
      u.pupilMatRing.opacity = rp.pupilOpacity;
      u.ringPupil.visible = rp.pupilOpacity > 0.03;
      u.ringHighlight.visible = rp.closure < 0.6;
    }
    const lid = lowerLids[index];
    lid.material.opacity = 0.05 + pose.eyelid.heaviness * 0.38 + (1 - openness) * 0.10;
    lid.scale.set(ep.width, Math.max(0.35, ep.height * openness), 1);
    lid.visible = maskType !== 'classica';
    // Eyelashes: closure combines blink/wink/heaviness with how closed
    // the eye shape itself is (happy arcs count as closed eyes).
    const lashClosure = clamp(Math.max(lidClosure[index],
      1 - openness / 1.1, ep.arc > 0.5 ? 0.72 : 0), 0, 1);
    const lashParams = eyelashRenderParams(pose.eyelashes, lashClosure,
      maskType, eyelashesEnabled);
    const arcBlend = clamp(ep.arc, 0, 1);
    const dotRoots = maskType === 'viso'
      ? [[0.058, 0.098], [0.086, 0.072], [0.102, 0.032]]
      : [[0.052, 0.084], [0.070, 0.064], [0.080, 0.034]];
    const arcRoots = [[0.082, 0.058], [0.116, 0.022], [0.138, -0.026]];
    const rootsOpen = dotRoots.map(([x, y], i) => [
      (x + (arcRoots[i][0] - x) * arcBlend) * ep.width,
      0.02 + (y + (arcRoots[i][1] - y) * arcBlend - 0.02)
        * clamp(openness, 0.25, 1.25)
    ]);
    const rootsClosed = rootsOpen.map(([x, y]) => [x * 1.04, Math.min(y, 0.030)]);
    layoutLashes(eyeLashes[index], side, lashParams, rootsOpen, rootsClosed,
      [0.70, 0.45, 0.18], [-0.22, -0.48, -0.74]);
  });

  const browPoses = [pose.browL, pose.browR];
  brows.forEach((brow, index) => {
    const side = brow.userData.side;
    const bp = dampedBrow(index, browRenderParams(browPoses[index],
      lidClosure[index], pose.eyelid.heaviness, gazeY, 'viso'));
    brow.position.set(side * 0.30 + gazeX * 0.006,
      -0.098 + bp.yOffset, 0.3749);
    brow.rotation.z = eyePoses[index].tilt * side * 0.15;
    updateBrowRibbon(brow, side, bp);
  });

  nose.scale.set(pose.nose.scale, pose.nose.scale, 1);
  nose.rotation.z = pose.nose.tilt;
  cheekMaterial.opacity = pose.cheek.blush * 0.75;
  cheeks.forEach(cheek => cheek.scale.set(
    0.105 * pose.cheek.size, 0.058 * pose.cheek.size, 0.014));

  const mp = speechBlend > 0.001 ? speech.mouth : pose.mouth;
  const openAmount = clamp(mp.open, 0, 1);
  const mr = mouthRenderParams(mp, openAmount);
  mouthGroup.position.set(mr.asymmetry * 0.016,
    -0.448 + mr.yOffset, 0.3749);
  mouthGroup.rotation.z = mr.asymmetry * 0.14;
  // A: thin smile arc; depth follows |curve|, sign flips smile/frown
  // continuously through a flat line (negative scale mirrors the arc).
  mouthArc.visible = mr.arcAmount > 0.01;
  mouthArcMat.opacity = mr.arcAmount;
  mouthArc.scale.set(mr.width * (1 - mr.oAmount * 0.35),
    (mr.curve < 0 ? -1 : 1) * mr.arcDepth, 1);
  // B: soft D only for strong openings, cross-faded by dAmount.
  const dScaleY = 0.55 + mr.open * 0.60;
  mouthD.visible = mr.dAmount > 0.01 || mr.oAmount > 0.01;
  mouthD.scale.set(mr.width, dScaleY, 1);
  mouthDOutline.visible = mr.dAmount > 0.01;
  mouthDOutline.scale.set(mr.width, dScaleY, 1);
  mouthOutlineMat.opacity = mr.dAmount;
  mouthTongue.visible = mr.tongueAmount > 0.01;
  tongueMat.opacity = mr.tongueAmount;
  mouthTongue.scale.set(0.042 * mr.width, 0.020 * (0.6 + mr.open * 0.6), 0.010);
  mouthTongue.position.y = 0.012 - 0.056 * dScaleY;
  // O: thin outline ring with dark interior, never a full glow blob.
  mouthO.visible = mr.oAmount > 0.01;
  mouthOMat.opacity = mr.oAmount;
  const oScale = 0.75 + mr.open * 0.45;
  mouthO.scale.set(oScale, oScale * 1.25, 1);
  mouthOInterior.visible = mr.oAmount > 0.01;
  mouthOInterior.scale.set(oScale, oScale * 1.25, 1);
  mouthOval.visible = mr.ovalAmount > 0.01;
  mouthOvalMat.opacity = mr.ovalAmount;
  const ovalScaleX = mr.width * (0.82 + mr.open * 0.28);
  const ovalScaleY = 0.30 + mr.open * 0.78;
  mouthOval.scale.set(ovalScaleX, ovalScaleY, 1);
  mouthOval.position.y = -0.006 - mr.open * 0.026;
  mouthOval.rotation.z = mr.curve * 0.10;
  mouthOvalInterior.visible = mr.ovalAmount > 0.01;
  mouthOvalInterior.scale.set(ovalScaleX, ovalScaleY, 1);
  mouthOvalInterior.position.y = mouthOval.position.y;
  mouthOvalInterior.rotation.z = mouthOval.rotation.z;
  mouthDarkMat.opacity = Math.max(mr.dAmount, mr.oAmount, mr.ovalAmount);

  if (maskType === 'dolce') {
    dolceEyes.forEach((eyeGroup, index) => {
      const ep = eyePoses[index];
      const openness = clamp(ep.open * (1 - Math.min(lidClosure[index], 0.78) * 0.9), 0.16, 1.45);
      // Damped coverage factor (Monster concept): the lid glides
      // toward its target instead of snapping with the pose.
      const lidTarget = Math.max(lidClosure[index],
        (1 - openness / 1.15) * 0.55);
      dolceLidFactors[index] = dampFactor(dolceLidFactors[index],
        lidTarget, lidTarget > dolceLidFactors[index]
          ? blinkCalib.closeRate : blinkCalib.openRate);
      const lidParams = dolceLidRenderParams(
        dolceLidFactors[index], pose.eyelid.heaviness, wideAmt);
      // Upper lid only: as it lowers, the lower eye squashes slightly
      // upward to meet it (bottom rises, top stays), no lower lid.
      const squash = lidParams.lowerSquash;
      eyeGroup.position.set((index === 0 ? -1 : 1) * dolceEyeParams.center.x + ep.x * 0.04 * DOLCE_EYE_SCALE,
        dolceEyeParams.center.y + ep.y * 0.04 * DOLCE_EYE_SCALE + squash * 0.11 * DOLCE_EYE_SCALE
          + Math.max(0, 1 - openness) * 0.012 * DOLCE_EYE_SCALE, 0);
      eyeGroup.scale.set(clamp(ep.width, 0.6, 1.35) * DOLCE_EYE_SCALE,
        clamp(ep.height * (1 - squash * 0.55
          - Math.max(0, 1 - openness) * 0.10), 0.30, 1.45) * DOLCE_EYE_SCALE, 1);
      // Clip plane in world space following the eye/head: keep below
      // planeY, interpolated open 0.136 -> closed -0.104 by coverage
      // (0.17 -> -0.13 scaled by the 80% Dolce eye, Betty 25 Dec).
      eyeGroup.updateWorldMatrix(true, false);
      const eyeWorld = new THREE.Vector3();
      eyeGroup.getWorldPosition(eyeWorld);
      const planeLocalY = (dolceEyeParams.clipOpenY
        + (dolceEyeParams.clipClosedY - dolceEyeParams.clipOpenY)
          * clamp((lidParams.upperCoverage - 0.06) / 0.76, 0, 1))
        / DOLCE_EYE_SCALE;
      const planePoint = eyeGroup.localToWorld(new THREE.Vector3(0, planeLocalY, 0));
      const planeNormal = new THREE.Vector3(0, -1, 0).transformDirection(eyeGroup.matrixWorld).negate().negate();
      dolceClipPlanes[index].setFromNormalAndCoplanarPoint(planeNormal, planePoint);
      dolceEyeClipMats[index].forEach(m => { if (m.userData.isIris) m.emissiveIntensity = 0.35 * pose.iris.brightness * lidParams.irisDim; });
      const lidGroup = dolceLids[index];
      lidGroup.position.set((index === 0 ? -1 : 1) * dolceEyeParams.center.x + ep.x * 0.04 * DOLCE_EYE_SCALE,
        dolceEyeParams.center.y + ep.y * 0.04 * DOLCE_EYE_SCALE, 0.165);
      lidGroup.rotation.z = ep.tilt * (index === 0 ? -1 : 1);
      lidGroup.scale.set(clamp(ep.width, 0.6, 1.35) * DOLCE_EYE_SCALE,
        clamp(ep.height, 0.5, 1.4) * DOLCE_EYE_SCALE, 1);
      const lu = lidGroup.userData;
      const lidScaleY = 0.12 + lidParams.upperCoverage * 0.95;
      const upperY = 0.226 - lidParams.upperCoverage * 0.372;
      lu.upperLid.position.y = upperY;
      lu.upperLid.scale.y = lidScaleY;
      lu.upperEdge.position.y = upperY;
      lu.upperEdge.scale.y = 0.24 * lidScaleY;
      lu.fold1.position.y = upperY + 0.040 * lidScaleY + 0.008;
      lu.fold1.scale.y = 0.30 * lidScaleY;
      lu.fold2.position.y = upperY + 0.070 * lidScaleY + 0.014;
      lu.fold2.scale.y = 0.30 * lidScaleY;
      lu.foldMat.opacity = lidParams.foldOpacity;
      eyeGroup.rotation.z = ep.tilt * (index === 0 ? -1 : 1);
      const side = index === 0 ? -1 : 1;
      const lashClosure = clamp(Math.max(lidClosure[index],
        1 - openness / 1.15), 0, 1);
      const lashParams = eyelashRenderParams(pose.eyelashes, lashClosure,
        'dolce', eyelashesEnabled);
      lashParams.lengthScale *= 1.18 * DOLCE_EYE_SCALE;
      lashParams.thicknessScale *= 0.9;
      const lashGroup = dolceLashes[index];
      lashGroup.position.set(eyeGroup.position.x, eyeGroup.position.y, 0.178);
      lashGroup.rotation.z = eyeGroup.rotation.z;
      layoutLashes(lashGroup, side, lashParams,
        dolceEyeParams.lashRootsOpen,
        dolceEyeParams.lashRootsClosed,
        [0.85, 0.58, 0.32, 0.06], [-0.14, -0.40, -0.64, -0.88]);
    });
    dolceIrisParts.forEach(part => part.scale.set(
      0.122 * pose.iris.size, 0.132 * pose.iris.size, 0.030));
    dolcePupilParts.forEach(part => part.scale.set(
      0.060 * pose.pupil.size, 0.066 * pose.pupil.size, 0.028));
    [...dolceIrisParts, ...dolcePupilParts, ...dolceHighlightParts].forEach(part => {
      part.position.x = (part.userData.baseX ??= part.position.x) + gazeX * 0.03;
      part.position.y = (part.userData.baseY ??= part.position.y) + gazeY * 0.026;
    });
    irisMat.emissiveIntensity = 0.35 * pose.iris.brightness;
    dolceBrows.forEach((brow, index) => {
      const side = brow.userData.side;
      // Accompany the clip-plane lid: damped factor drives the brow
      // down a little as the eye closes, up with gaze/surprise.
      const bp = dampedBrow(2 + index, browRenderParams(browPoses[index],
        dolceLidFactors[index], pose.eyelid.heaviness, gazeY, 'dolce'));
      brow.position.set(side * dolceEyeParams.center.x + gazeX * 0.004,
        dolceEyeParams.browBaseY + bp.yOffset, 0.188);
      brow.rotation.z = eyePoses[index].tilt * side * 0.12;
      updateBrowRibbon(brow, side, bp);
    });
    dolceNose.scale.set(0.72 * pose.nose.scale, 0.72 * pose.nose.scale, 1);
    dolceNose.rotation.z = pose.nose.tilt;
    dolceBlushMaterial.opacity = 0.35 + pose.cheek.blush * 0.65;
    dolceCheeks.forEach(cheek => cheek.scale.set(
      0.125 * pose.cheek.size, 0.068 * pose.cheek.size, 0.016));
    // Dolce: selected shape is only a positive accent. Neutral is a
    // soft straight line, sadness a frown, speech a small oval that
    // follows the same envelope as Con viso and closes in pauses/end.
    const dmp = dolceMouthRenderParams(mp, speech);
    const selectedScale = 0.25 + dmp.selectedAmount * 0.75;
    dolceMouth.scale.set(0.92 + dmp.width * 0.28, 1.12, 1);
    dolceMouth.rotation.z = dmp.asymmetry * 0.15;
    dolceSmileGroup.visible = mouthType === 'sorrisetto' && dmp.selectedAmount > 0.03;
    heartGroup.visible = mouthType === 'cuoricino' && dmp.selectedAmount > 0.03;
    catGroup.visible = mouthType === 'gattino' && dmp.selectedAmount > 0.03;
    [dolceSmileGroup, heartGroup, catGroup].forEach(group => {
      group.scale.set(selectedScale,
        Math.max(0.08, dmp.selectedAmount) * (1 - dmp.ovalAmount * 0.35), 1);
      group.position.y = dmp.ovalAmount * 0.018;
    });
    const lineAmount = Math.max(dmp.neutralAmount, dmp.frownAmount);
    dolceMouthLine.visible = lineAmount > 0.03;
    dolceMouthLineMat.opacity = clamp(lineAmount, 0, 1);
    dolceMouthLine.scale.set(0.82 + dmp.width * 0.22,
      (dmp.curve < 0 ? -1 : 1) * dmp.arcDepth, 1);
    dolceMouthLine.position.y = 0.012 + dmp.ovalAmount * 0.020;
    dolceMouthOval.visible = dmp.ovalAmount > 0.02;
    dolceMouthDarkMat.opacity = dmp.ovalAmount;
    const dolceOvalY = 0.28 + dmp.open * 0.95;
    dolceMouthOval.scale.set(0.82 + dmp.width * 0.24, dolceOvalY, 1);
    dolceMouthOval.position.y = -0.004 - dmp.open * 0.030;
    dolceMouthOvalOutline.visible = dmp.ovalAmount > 0.02;
    dolceMouthOvalOutlineMat.opacity = dmp.ovalAmount;
    dolceMouthOvalOutline.scale.copy(dolceMouthOval.scale);
    dolceMouthOvalOutline.position.y = dolceMouthOval.position.y;
  }

  const amp = reducedMotion ? 0 : pose.motionAmp;
  head.rotation.set(
    pose.head.pitch + Math.sin(time * pose.head.bobFreq * Math.PI * 2) * pose.head.bobAmp * amp * 2.2,
    pose.head.yaw + Math.sin(time * pose.head.swayFreq * Math.PI * 2) * pose.head.swayAmp * amp * 2.2,
    pose.head.tilt
  );
  head.position.y = Math.sin(time * pose.head.bobFreq * Math.PI * 2) * pose.head.bobAmp * amp;
}

function updateFace(dt, time) {
  const now = performance.now();
  if (poseTransition) {
    displayedPose = sampleTransition(poseTransition, now);
    if (isTransitionDone(poseTransition, now)) poseTransition = null;
  }
  applyPose(displayedPose, time);
}


// --- Fase F: simulatore contratto IA locale (nessuna rete/chiave/camera) ---
const aiJsonEl=document.querySelector('#ai-contract-json');
const aiResultEl=document.querySelector('#ai-contract-result');
const aiStatusEl=document.querySelector('#ai-contract-status');
const aiPresetsEl=document.querySelector('#ai-contract-presets');
const aiSchemaEl=document.querySelector('#ai-contract-schema');
function aiResultHtml(result, applied=false){
  if(!aiResultEl)return;
  aiResultEl.className=`ai-contract-result ${result.ok?'success':'error'}`;
  const title=result.ok?(applied?'Contratto valido e applicato alla maschera.':'Contratto valido.'):'Contratto rifiutato: correggi gli errori.';
  const list=[...result.errors.map(e=>`Errore: ${e}`),...result.warnings.map(w=>`Nota: ${w}`)];
  aiResultEl.innerHTML='';
  const strong=document.createElement('strong');strong.textContent=title;aiResultEl.append(strong);
  if(result.intent){const p=document.createElement('p');p.textContent=`${result.intent.primary}${result.intent.secondary?` ${result.intent.primaryWeight}% + ${result.intent.secondary} ${result.intent.secondaryWeight}%`:''} · intensità ${Math.round(result.intent.intensity*100)}%${result.intent.held?` · ${result.intent.held}`:''}`;aiResultEl.append(p);}
  if(list.length){const ul=document.createElement('ul');list.forEach(x=>{const li=document.createElement('li');li.textContent=x;ul.append(li);});aiResultEl.append(ul);}
  if(aiStatusEl)aiStatusEl.textContent=result.ok?(applied?'Applicato':'Valido'):'Errore';
}
function applyAIContract(input){
  const result=resolveAIEmotionContract(input);
  aiResultHtml(result,result.ok);
  if(!result.ok)return result;
  const i=result.intent; aiContractIntent=input;
  baselineEmotion=i.primary;secondaryEmotion=i.secondary;primaryWeight=i.primaryWeight;secondaryWeight=i.secondaryWeight;
  emotionIntensity=i.intensity;heldAction=i.held;
  timingControls=normalizeTimingControls({holdMs:i.durationMs,transitionSpeed:i.speed,fadeMs:i.fadeMs,autoReturn:i.autoReturn});
  effectControls=normalizeEffectControls(i.effectControls);previewEffect=null;
  if(intensityInput)intensityInput.value=String(Math.round(emotionIntensity*100));
  if(intensityValue)intensityValue.textContent=`${Math.round(emotionIntensity*100)}%`;
  refreshMixedUI();refreshEffectUI();retargetPose();scheduleAutoReturn();
  return result;
}
for(const preset of AI_CONTRACT_EXAMPLES){
  const b=document.createElement('button');b.type='button';b.textContent=preset.label;b.dataset.aiPreset=preset.id;
  b.addEventListener('click',()=>{if(aiJsonEl)aiJsonEl.value=JSON.stringify(preset.value,null,2);applyAIContract(preset.value);});
  aiPresetsEl?.append(b);
}
if(aiJsonEl&&!aiJsonEl.value)aiJsonEl.value=JSON.stringify(AI_CONTRACT_EXAMPLES[0].value,null,2);
if(aiSchemaEl)aiSchemaEl.textContent=JSON.stringify({schema:AI_CONTRACT_SCHEMA,esempi:AI_CONTRACT_EXAMPLES.map(e=>e.value)},null,2);
document.querySelector('#ai-contract-apply')?.addEventListener('click',()=>applyAIContract(aiJsonEl?.value??''));
document.querySelector('#ai-contract-validate')?.addEventListener('click',()=>aiResultHtml(validateAIEmotionContract(aiJsonEl?.value??''),false));
async function copyAiText(text,label){try{await navigator.clipboard.writeText(text);if(aiStatusEl)aiStatusEl.textContent=`${label} copiato`;}catch{if(aiStatusEl)aiStatusEl.textContent='Copia non riuscita';}}
document.querySelector('#ai-contract-copy-prompt')?.addEventListener('click',()=>copyAiText(AI_CONTRACT_PROMPT,'Prompt'));
document.querySelector('#ai-contract-copy-schema')?.addEventListener('click',()=>copyAiText(JSON.stringify(AI_CONTRACT_SCHEMA,null,2),'Schema'));

// Optional preview params for headless checks, e.g.
// ?primaria=gioia&secondaria=sorpresa&peso=70&intensita=80&azione=parla
// &durata=8&velocita=1.5&dissolvenza=1.2&ritorno=auto
(function applyPreviewEmotionParams() {
  const params = new URLSearchParams(location.search);
  const emotionParam = key => {
    const value = params.get(key);
    return value && EMOTION_CATALOG[value]?.kind === 'emotion' ? value : null;
  };
  const primary = emotionParam('primaria');
  if (primary) baselineEmotion = primary;
  const secondary = emotionParam('secondaria');
  if (secondary) secondaryEmotion = secondary;
  if (params.has('peso')) {
    const primaryPct = Number(params.get('peso'));
    ({ primaryWeight, secondaryWeight } = normalizeMixWeights(primaryPct, 100 - primaryPct));
  } else if (secondaryEmotion) {
    primaryWeight = 70;
    secondaryWeight = 30;
  }
  if (params.has('intensita')) {
    emotionIntensity = clamp(Number(params.get('intensita')) / 100 || 0, 0, 1);
    if (intensityInput) intensityInput.value = String(Math.round(emotionIntensity * 100));
    if (intensityValue) intensityValue.textContent = `${Math.round(emotionIntensity * 100)}%`;
  }
  const action = params.get('azione');
  if (action === 'ascolta' || action === 'parla') heldAction = action;
  effectControls = normalizeEffectControls({
    enabled: params.get('effetti') === 'off' ? false : effectControls.enabled,
    sizeScale: params.has('effetti-dimensione') ? Number(params.get('effetti-dimensione')) : effectControls.sizeScale,
    speedScale: params.has('effetti-velocita') ? Number(params.get('effetti-velocita')) : effectControls.speedScale,
    fadeMs: params.has('effetti-dissolvenza') ? Number(params.get('effetti-dissolvenza')) * 1000 : effectControls.fadeMs
  });
  if (EFFECT_CATALOG[params.get('effetto')]) previewEffect = params.get('effetto');
  const aiPreset=AI_CONTRACT_EXAMPLES.find(e=>e.id===params.get('contratto-ia'));
  if(aiPreset){const r=resolveAIEmotionContract(aiPreset.value);if(r.ok){aiContractIntent=aiPreset.value;baselineEmotion=r.intent.primary;secondaryEmotion=r.intent.secondary;primaryWeight=r.intent.primaryWeight;secondaryWeight=r.intent.secondaryWeight;emotionIntensity=r.intent.intensity;heldAction=r.intent.held;timingControls=normalizeTimingControls({holdMs:r.intent.durationMs,transitionSpeed:r.intent.speed,fadeMs:r.intent.fadeMs,autoReturn:r.intent.autoReturn});effectControls=normalizeEffectControls(r.intent.effectControls);if(aiJsonEl)aiJsonEl.value=JSON.stringify(aiPreset.value,null,2);aiResultHtml(r,true);}}
  timingControls = normalizeTimingControls({
    holdMs: params.has('durata') ? Number(params.get('durata')) * 1000 : timingControls.holdMs,
    transitionSpeed: params.has('velocita') ? Number(params.get('velocita')) : timingControls.transitionSpeed,
    fadeMs: params.has('dissolvenza') ? Number(params.get('dissolvenza')) * 1000 : timingControls.fadeMs,
    autoReturn: params.get('ritorno') === 'auto' ? true : timingControls.autoReturn
  });
})();
refreshMixedUI();
refreshEffectUI();
retargetPose();
scheduleAutoReturn();

// Small public API for future AI/UI adapters and headless checks.
window.__robottinoLab = {
  setExpression,
  setIntensity(value) {
    emotionIntensity = clamp(Number(value) || 0, 0, 1);
    if (intensityInput) intensityInput.value = String(Math.round(emotionIntensity * 100));
    if (intensityValue) intensityValue.textContent = `${Math.round(emotionIntensity * 100)}%`;
    retargetPose(0.35);
  },
  // Validated mixed-emotion API: same catalog-closed rules as the engine.
  setMixedEmotion({ primary, secondary = null, primaryWeight: pw = 100, secondaryWeight: sw = 0, intensity = null, action = null, controls = null } = {}) {
    const intent = createMixedIntent({
      primary: primary ?? baselineEmotion, secondary,
      primaryWeight: pw, secondaryWeight: sw,
      intensity: intensity ?? emotionIntensity, action,
      controls: controls ?? timingControls
    });
    baselineEmotion = intent.primary;
    secondaryEmotion = intent.secondary;
    primaryWeight = intent.primaryWeight;
    secondaryWeight = intent.secondaryWeight;
    emotionIntensity = intent.intensity;
    heldAction = intent.action;
    timingControls = intent.controls;
    if (intensityInput) intensityInput.value = String(Math.round(emotionIntensity * 100));
    if (intensityValue) intensityValue.textContent = `${Math.round(emotionIntensity * 100)}%`;
    refreshMixedUI();
    retargetPose();
    scheduleAutoReturn();
    return resolvedEmotion;
  },
  applyMixedPreset,
  setSecondaryEmotion,
  setMixWeights,
  setTimingControls,
  setEffectControls,
  setPreviewEffect,
  returnToNeutral,
  validateAIContract: validateAIEmotionContract,
  resolveAIContract: resolveAIEmotionContract,
  applyAIContract,
  setMask: setMaskType,
  setDolceSkinPalette,
  setEyelashes,
  lookAt,
  wink,
  blink() { blinkStartedAt = performance.now(); },
  setWinkHold(side, value) {
    winkHold = value === null || value === undefined ? null
      : { side: side < 0 ? -1 : 1, value: clamp(Number(value) || 0, 0, 1) };
  },
  setBlinkHold(value) {
    blinkHold = value === null || value === undefined
      ? null : clamp(Number(value) || 0, 0, 1);
  },
  getState: () => ({
    baselineEmotion, secondaryEmotion, primaryWeight, secondaryWeight,
    heldAction, emotionIntensity, timingControls, effectControls, previewEffect, aiContractIntent,
    autoReturnPending: autoReturnTimer !== null,
    mixSummary: mixSummaryText(),
    maskType, eyelashesEnabled, dolceSkinPalette,
    pose: displayedPose, resolved: resolvedEmotion, speechBlend, speechTime, speech: lastSpeech
  })
};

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
canvas.addEventListener('pointermove', event => {
  const rect = canvas.getBoundingClientRect();
  lookAt(((event.clientX - rect.left) / rect.width) * 2 - 1,
    -(((event.clientY - rect.top) / rect.height) * 2 - 1));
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
