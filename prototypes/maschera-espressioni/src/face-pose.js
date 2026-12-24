/**
 * Robottino Lab — FacePose schema (Fase A, prima evoluzione).
 *
 * A pose is plain normalized data, fully separated from Three.js rendering
 * and from the UI. Every channel can vary independently; channels a mask
 * mode does not show (e.g. mouth in Semplice/Classica, iris outside Dolce)
 * simply stay inert in the renderer while the catalog stays unique.
 *
 * Ranges are enforced by clampPose(). Eyebrows have extra anti-confusion
 * clamps so they can never read as a second pair of eyes: they stay thin
 * tapered arcs (thickness is a fraction of eye height, capped), their
 * length is capped, and a minimum gap above the eye is guaranteed.
 */

const eye = () => ({ open: 1, width: 1, height: 1, tilt: 0, x: 0, y: 0, arc: 0, flip: 0 });
const brow = () => ({
  lift: 0, innerTilt: 0, outerTilt: 0, curve: 0.2,
  length: 1, thickness: 0.18, gap: 1
});

export const NEUTRAL_POSE = Object.freeze({
  eyeL: eye(),
  eyeR: eye(),
  gaze: { x: 0, y: 0 },
  pupil: { size: 1 },
  iris: { size: 1, brightness: 1 },
  eyelid: { blink: 0, winkL: 0, winkR: 0, heaviness: 0 },
  browL: brow(),
  browR: brow(),
  mouth: { curve: 0.15, open: 0, width: 1, asymmetry: 0, y: 0, oShape: 0 },
  cheek: { blush: 0, size: 1 },
  nose: { scale: 1, tilt: 0 },
  head: { tilt: 0, pitch: 0, yaw: 0, bobAmp: 0.004, bobFreq: 0.35, swayAmp: 0.003, swayFreq: 0.22 },
  motionAmp: 1
});

/** Allowed range per channel path. Values outside are clamped, never trusted. */
export const POSE_RANGES = {
  'eyeL.open': [0.05, 1.5], 'eyeR.open': [0.05, 1.5],
  'eyeL.width': [0.55, 1.5], 'eyeR.width': [0.55, 1.5],
  'eyeL.height': [0.4, 1.6], 'eyeR.height': [0.4, 1.6],
  'eyeL.tilt': [-0.7, 0.7], 'eyeR.tilt': [-0.7, 0.7],
  'eyeL.x': [-0.6, 0.6], 'eyeR.x': [-0.6, 0.6],
  'eyeL.y': [-0.6, 0.6], 'eyeR.y': [-0.6, 0.6],
  'eyeL.arc': [0, 1], 'eyeR.arc': [0, 1],
  'eyeL.flip': [0, 1], 'eyeR.flip': [0, 1],
  'gaze.x': [-1, 1], 'gaze.y': [-1, 1],
  'pupil.size': [0.5, 1.6],
  'iris.size': [0.6, 1.4], 'iris.brightness': [0.4, 1.8],
  'eyelid.blink': [0, 1], 'eyelid.winkL': [0, 1],
  'eyelid.winkR': [0, 1], 'eyelid.heaviness': [0, 1],
  'browL.lift': [-0.5, 1.2], 'browR.lift': [-0.5, 1.2],
  'browL.innerTilt': [-1, 1], 'browR.innerTilt': [-1, 1],
  'browL.outerTilt': [-1, 1], 'browR.outerTilt': [-1, 1],
  'browL.curve': [-1, 1], 'browR.curve': [-1, 1],
  // Anti-confusion clamps: a brow is a thin tapered arc, never an eye.
  'browL.length': [0.5, 1.15], 'browR.length': [0.5, 1.15],
  'browL.thickness': [0.06, 0.35], 'browR.thickness': [0.06, 0.35],
  'browL.gap': [0.7, 1.8], 'browR.gap': [0.7, 1.8],
  'mouth.curve': [-1, 1], 'mouth.open': [0, 1],
  'mouth.width': [0.4, 1.5], 'mouth.asymmetry': [-1, 1],
  'mouth.y': [-0.6, 0.6], 'mouth.oShape': [0, 1],
  'cheek.blush': [0, 1], 'cheek.size': [0.5, 1.6],
  'nose.scale': [0.6, 1.5], 'nose.tilt': [-0.6, 0.6],
  'head.tilt': [-0.5, 0.5], 'head.pitch': [-0.5, 0.5], 'head.yaw': [-0.6, 0.6],
  'head.bobAmp': [0, 0.05], 'head.bobFreq': [0, 3],
  'head.swayAmp': [0, 0.05], 'head.swayFreq': [0, 3],
  motionAmp: [0, 1.6]
};

export const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Deep-merge partial overrides onto a base pose, returning a new pose. */
export function mergePose(base, overrides = {}) {
  const out = {};
  for (const key of Object.keys(base)) {
    if (isPlainObject(base[key])) out[key] = mergePose(base[key], isPlainObject(overrides[key]) ? overrides[key] : {});
    else out[key] = typeof overrides[key] === 'number' ? overrides[key] : base[key];
  }
  return out;
}

/** Build a full pose from partial catalog overrides on top of neutral. */
export function makePose(overrides = {}) {
  return clampPose(mergePose(structuredClone(NEUTRAL_POSE), overrides));
}

/** Clamp every channel to its range; unknown/non-numeric values fall back. */
export function clampPose(pose) {
  const out = mergePose(structuredClone(NEUTRAL_POSE), isPlainObject(pose) ? pose : {});
  for (const [path, [min, max]] of Object.entries(POSE_RANGES)) {
    const parts = path.split('.');
    let node = out;
    for (let i = 0; i < parts.length - 1; i += 1) node = node[parts[i]];
    const leaf = parts[parts.length - 1];
    let fallback = NEUTRAL_POSE;
    for (let i = 0; i < parts.length - 1; i += 1) fallback = fallback[parts[i]];
    node[leaf] = Number.isFinite(node[leaf])
      ? clamp(node[leaf], min, max) : fallback[leaf];
  }
  return out;
}

function walk(a, b, fn) {
  const out = {};
  for (const key of Object.keys(a)) {
    out[key] = isPlainObject(a[key]) ? walk(a[key], b[key], fn) : fn(a[key], b[key], key);
  }
  return out;
}

/** Linear interpolation between two poses; t is clamped to 0..1. */
export function interpolatePose(a, b, t) {
  const k = clamp(t, 0, 1);
  if (k === 0) return clampPose(a);
  if (k === 1) return clampPose(b);
  return clampPose(walk(clampPose(a), clampPose(b), (va, vb) => va + (vb - va) * k));
}

/** Intensity 0..1 interpolates neutral -> pose on every channel. */
export function applyIntensity(pose, intensity) {
  return interpolatePose(NEUTRAL_POSE, pose, intensity);
}

/**
 * Blend two poses with normalized weights.
 * Anti-contradiction rules (documented in decisions/):
 * - mouth curve and brow inner tilt: if the two poses disagree in sign,
 *   the dominant emotion wins, scaled by the weight difference, instead of
 *   averaging into a meaningless flat line;
 * - eyelid heaviness takes the maximum (tiredness does not cancel out);
 * - every other channel is a plain weighted average, then clamped.
 */
export function blendPoses(poseA, weightA, poseB, weightB) {
  const wa = Math.max(0, Number(weightA) || 0);
  const wb = Math.max(0, Number(weightB) || 0);
  const total = wa + wb;
  if (total === 0) return makePose();
  const na = wa / total;
  const nb = wb / total;
  const a = clampPose(poseA);
  const b = clampPose(poseB);
  const blended = walk(a, b, (va, vb) => va * na + vb * nb);
  const dominant = (va, vb) => {
    if (va === 0 || vb === 0 || Math.sign(va) === Math.sign(vb)) return va * na + vb * nb;
    return na >= nb ? va * (na - nb) : vb * (nb - na);
  };
  blended.mouth.curve = dominant(a.mouth.curve, b.mouth.curve);
  blended.browL.innerTilt = dominant(a.browL.innerTilt, b.browL.innerTilt);
  blended.browR.innerTilt = dominant(a.browR.innerTilt, b.browR.innerTilt);
  blended.eyelid.heaviness = Math.max(a.eyelid.heaviness, b.eyelid.heaviness);
  return clampPose(blended);
}

export const EASINGS = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  gentle: t => 1 - Math.pow(1 - t, 3),
  snap: t => 1 - Math.pow(1 - t, 5)
};

/** A pose-to-pose transition with duration and easing; sampled by the renderer. */
export function createTransition(fromPose, toPose, { now = 0, durationMs = 450, easing = 'smooth' } = {}) {
  return {
    from: clampPose(fromPose),
    to: clampPose(toPose),
    start: now,
    durationMs: Math.max(0, durationMs),
    easing: EASINGS[easing] ? easing : 'smooth'
  };
}

export function sampleTransition(transition, now) {
  if (!transition || transition.durationMs === 0) return clampPose(transition?.to ?? NEUTRAL_POSE);
  const t = clamp((now - transition.start) / transition.durationMs, 0, 1);
  return interpolatePose(transition.from, transition.to, EASINGS[transition.easing](t));
}

export function isTransitionDone(transition, now) {
  return !transition || now - transition.start >= transition.durationMs;
}

/** Blink closure envelope for a phase 0..1 (0 = open, 1 = fully closed). */
export function blinkEnvelope(phase) {
  const p = clamp(phase, 0, 1);
  return Math.sin(p * Math.PI);
}

/** Next blink delay in ms, uniform inside the emotion's interval. */
export function nextBlinkDelay(intervalMs = [2400, 4600], random = Math.random) {
  const [min, max] = intervalMs;
  return min + random() * Math.max(0, max - min);
}

/** Clamp a lookAt target to the comfortable gaze range. */
export function clampGaze(x, y) {
  return { x: clamp(Number(x) || 0, -1, 1), y: clamp(Number(y) || 0, -1, 1) };
}
