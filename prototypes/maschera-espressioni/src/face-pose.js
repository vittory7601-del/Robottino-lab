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
const simpleEye = () => ({
  top: 0, bottom: 0, topTilt: 0, bottomTilt: 0, curve: 0, radius: 0.55
});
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
  // Small eyelashes (Betty, 24 Dec 2026): discreet when open, clearer
  // when the eyelid closes. Amount/length/curl are clamped below so the
  // lashes can never read as brows or as a second pair of eyes.
  eyelashes: { amount: 0.78, length: 1, curl: 0.48 },
  // Donut eyes for Con viso (Betty, 24 Dec 2026): two luminous rings
  // with a dark centre hole, conceptually like Orbit, drawn for
  // Robottino. Thickness/hole are clamped so the ring stays a ring:
  // never a filled dot, never a thin circle lost on the mask.
  eyeRing: { thickness: 1, hole: 1 },
  // Semplice eyes (Betty, 24 Dec 2026): luminous rounded-rectangle eyes
  // with eyelids as cuts on the eye shape, conceptually inspired by
  // FluxGarage RoboEyes (GPL-3.0: concept only, no code/assets copied,
  // geometry drawn for Robottino). top/bottom are lid cut amounts,
  // tilts angle the cut (positive topTilt = inner edge lower, angry;
  // negative = inner edge higher, sad), curve bows the lower cut
  // (happy crescent), radius rounds the corners (surprise rounder).
  simpleEyeL: simpleEye(),
  simpleEyeR: simpleEye(),
  browL: brow(),
  browR: brow(),
  mouth: { curve: 0.15, open: 0, width: 1, asymmetry: 0, y: 0, oShape: 0 },
  cheek: { blush: 0, size: 1 },
  // Small triangular nose (Betty, 24 Dec 2026): point 1 = soft
  // rounded triangle, 0 = rounder; scale stays small by clamp.
  nose: { scale: 1, tilt: 0, point: 1 },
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
  'eyelashes.amount': [0, 1.15], 'eyelashes.length': [0.45, 1.25],
  'eyelashes.curl': [-1, 1],
  'eyeRing.thickness': [0.55, 1.45], 'eyeRing.hole': [0.55, 1.3],
  'simpleEyeL.top': [0, 0.92], 'simpleEyeR.top': [0, 0.92],
  'simpleEyeL.bottom': [0, 0.92], 'simpleEyeR.bottom': [0, 0.92],
  'simpleEyeL.topTilt': [-1, 1], 'simpleEyeR.topTilt': [-1, 1],
  'simpleEyeL.bottomTilt': [-1, 1], 'simpleEyeR.bottomTilt': [-1, 1],
  'simpleEyeL.curve': [-1, 1], 'simpleEyeR.curve': [-1, 1],
  'simpleEyeL.radius': [0.3, 1], 'simpleEyeR.radius': [0.3, 1],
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
  'nose.scale': [0.45, 1.15], 'nose.tilt': [-0.6, 0.6], 'nose.point': [0, 1],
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

/**
 * Eyelash rendering parameters (Betty, 24 Dec 2026): small tapered
 * tufts at the outer upper lid, discreet with open eyes and clearly
 * readable when the eyes close (blink, wink, heaviness, happy arcs).
 * Semplice/Classica has no lashes: its small close-set luminous eyes
 * would get confused. Dolce is slightly more evident than Con viso.
 * Closure is the effective eyelid closure 0..1 for one eye; the
 * renderer supplies it per eye so wink/blink move the lashes too.
 */
export function eyelashRenderParams(eyelashes = {}, closure = 0, mode = 'viso', enabled = true) {
  const amount = clamp(Number(eyelashes.amount) || 0, 0, 1.15);
  const length = clamp(Number(eyelashes.length) || 1, 0.45, 1.25);
  const curl = clamp(Number(eyelashes.curl) || 0, -1, 1);
  const closed = clamp(Number(closure) || 0, 0, 1);
  const modeFactor = mode === 'dolce' ? 1.08 : mode === 'viso' ? 0.82 : 0;
  const strength = enabled ? amount * modeFactor : 0;
  return {
    visible: strength > 0.02,
    closure: closed,
    // Open: faint hint. Closed: the tuft becomes the readable detail.
    opacity: clamp(strength * (0.30 + 0.70 * closed), 0, 0.95),
    // Lashes unfold a little as the lid closes, never beyond the clamp.
    lengthScale: clamp(length * (0.80 + 0.32 * closed), 0.35, 1.35),
    // Curl lifts the tips when open and lets them droop when closed.
    tipLift: clamp(curl * (0.75 - 0.95 * closed), -1, 1),
    thicknessScale: clamp(0.8 + 0.35 * closed, 0.8, 1.15)
  };
}

/** Clamp a lookAt target to the comfortable gaze range. */
export function clampGaze(x, y) {
  return { x: clamp(Number(x) || 0, -1, 1), y: clamp(Number(y) || 0, -1, 1) };
}

/**
 * Mouth rendering parameters — Betty's A+B choice (24 Dec 2026).
 * A (base): small thin luminous smile arc, subordinate to the eyes.
 * B (strong openings only): soft D mouth with dark interior, thin
 * outline and pink tongue. The A->B passage is continuous, driven by
 * the effective opening: D fades in between open 0.38 and 0.62
 * (smoothstep), and is suppressed for frowns (curve < -0.25) and for
 * the O shape, which stays a thin outline ring with dark interior.
 * Returns amounts in 0..1 the renderer cross-fades; no shape snapping.
 */
export const MOUTH_D_START = 0.38;
export const MOUTH_D_FULL = 0.62;

const smoothstep = (value, start, end) => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};

export function mouthRenderParams(mouth = {}, openAmount = null) {
  const curve = clamp(Number(mouth.curve) || 0, -1, 1);
  const open = clamp(openAmount === null ? (Number(mouth.open) || 0) : openAmount, 0, 1);
  const oAmount = clamp(Number(mouth.oShape) || 0, 0, 1) * smoothstep(open, 0.15, 0.5);
  const dAmount = curve < -0.25 || oAmount > 0.5
    ? 0
    : smoothstep(open, MOUTH_D_START, MOUTH_D_FULL);
  const arcAmount = clamp(1 - dAmount - oAmount, 0, 1);
  return {
    curve,
    open,
    width: clamp(Number(mouth.width) || 1, 0.4, 1.5),
    asymmetry: clamp(Number(mouth.asymmetry) || 0, -1, 1),
    arcAmount,
    dAmount,
    oAmount,
    tongueAmount: dAmount * smoothstep(open, 0.55, 0.85),
    arcDepth: 0.25 + Math.abs(curve) * 0.75,
    // Mouth stays inside the mask plate (Betty, 24 Dec 2026): vertical
    // offset is clamped so even a full D keeps an inner margin.
    yOffset: clamp((Number(mouth.y) || 0) * 0.03, -0.012, 0.018)
  };
}


/** Face plate bounds in head space; the mouth must stay inside them. */
export const MASK_PLATE_BOUNDS = Object.freeze({
  left: -0.62, right: 0.62, bottom: -0.59, top: 0.11, margin: 0.03
});
export const MOUTH_GROUP_Y = -0.448;

/** Worst-case mouth extents in head space for the A arc, B D and O ring. */
export function mouthExtents(mouth = {}, openAmount = null) {
  const mr = mouthRenderParams(mouth, openAmount);
  const cy = MOUTH_GROUP_Y + mr.yOffset;
  const dScaleY = 0.55 + mr.open * 0.60;
  const halfWidth = Math.max(
    0.080 * mr.width + 0.013,
    0.095 * mr.width + 0.0095,
    0.033 * (0.75 + mr.open * 0.45) + 0.011
  ) + Math.abs(mr.asymmetry) * 0.016;
  const bottom = Math.min(
    cy + 0.012 - 0.080 * mr.arcDepth - 0.013,
    cy + 0.012 - 0.085 * dScaleY - 0.0095,
    cy - 0.018 - 0.033 * 1.25 * (0.75 + mr.open * 0.45) - 0.011
  );
  const top = Math.max(
    cy + 0.012 + 0.013,
    cy + 0.012 + 0.014 * dScaleY + 0.0095,
    cy - 0.018 + 0.033 * 1.25 * (0.75 + mr.open * 0.45) + 0.011
  );
  return { left: -halfWidth, right: halfWidth, bottom, top };
}

export function mouthInsideMask(mouth = {}, openAmount = null) {
  const e = mouthExtents(mouth, openAmount);
  const b = MASK_PLATE_BOUNDS;
  return e.left >= b.left + b.margin && e.right <= b.right - b.margin
    && e.bottom >= b.bottom + b.margin && e.top <= b.top - b.margin;
}

/**
 * Donut-eye rendering parameters for Con viso (Betty, 24 Dec 2026):
 * a regular luminous ring with a dark centre hole and a small pupil
 * that follows the gaze inside the hole. Blink/wink/heaviness squash
 * the ring vertically into a closed arc line; happy arc poses keep
 * using the arc geometry. Surprise grows the ring via eye height/open.
 */
export function donutEyeRenderParams(eye = {}, closure = 0, ring = {}) {
  const closed = clamp(Number(closure) || 0, 0, 1);
  const open = clamp(Number(eye.open) || 1, 0.05, 1.5);
  const height = clamp(Number(eye.height) || 1, 0.4, 1.6);
  const width = clamp(Number(eye.width) || 1, 0.55, 1.5);
  const thickness = clamp(Number(ring.thickness) || 1, 0.55, 1.45);
  const hole = clamp(Number(ring.hole) || 1, 0.55, 1.3);
  const squash = clamp(open * height * (1 - closed * 0.94), 0.05, 1.7);
  return {
    closure: closed,
    scaleX: clamp(width * (0.92 + open * 0.10), 0.5, 1.65),
    scaleY: squash,
    // Ring tube stays readable but never fills the hole.
    tubeScale: clamp(thickness * (1 - closed * 0.25), 0.45, 1.45),
    holeScale: clamp(hole * (1 - closed * 0.55), 0.3, 1.3),
    // Pupil travels inside the hole and fades as the lid closes.
    pupilTravel: clamp(0.030 * hole, 0.012, 0.042),
    pupilOpacity: clamp(1 - closed * 1.6, 0, 1),
    closedLine: closed > 0.82
  };
}

/**
 * Dolce eyelid rendering parameters (Betty, 24 Dec 2026): concept
 * inspired by Adafruit Monster Eyes (MIT: concept only, no assets
 * copied) — eyelids as damped 0..1 coverage factors that cut the eye
 * fluidly. Visually only a delicate upper lid: its surface is mask
 * blue, so it reads as a cut on the eye, never a pink cap; a thin
 * pale anime fold and the curved lash line stay as the delicate
 * detail. The lower factor exists only internally as the light
 * squash of the lower eye toward the upper lid (Betty: "quando si
 * chiudono si schiaccia occhio basso leggermente"), never a lower
 * cap. The renderer damps the factors frame by frame (dampFactor)
 * so blink/wink/heaviness move smoothly without snapping.
 */
export function dampFactor(current, target, rate = 0.22) {
  const c = clamp(Number(current) || 0, 0, 1);
  const t = clamp(Number(target) || 0, 0, 1);
  return clamp(c + (t - c) * clamp(rate, 0.01, 1), 0, 1);
}

export function dolceLidRenderParams(closure = 0, heaviness = 0) {
  const closed = clamp(Math.max(Number(closure) || 0,
    (Number(heaviness) || 0) * 0.72), 0, 1);
  return {
    closure: closed,
    // Monster-style coverage factors 0..1, damped by the renderer.
    upperFactor: closed,
    // Internal only: invisible lower deformation, never a cap.
    lowerFactor: clamp(closed * 0.35, 0, 0.35),
    // Fraction of eye height cut from the top: barely a fold when
    // open, clean closure when shut, never the whole eye.
    upperCoverage: clamp(0.06 + closed * 0.76, 0.04, 0.84),
    // No visible lower lid in Dolce (Betty: "palpebre solo sopra").
    lowerCoverage: 0,
    // Light squash of the lower eye toward the upper lid, 0..0.16.
    lowerSquash: clamp(closed * 0.16, 0, 0.16),
    // Thin pale anime fold: clearest open, softer as the lid lowers.
    foldOpacity: clamp(0.38 - closed * 0.16, 0.16, 0.42),
    // Iris/highlights dim under the lid instead of shining through.
    irisDim: clamp(1 - closed * 0.85, 0.12, 1)
  };
}

/**
 * Natural eyebrow rendering parameters (Betty, 24 Dec 2026): "devono
 * essere piu naturali e accompagnare i movimenti" — the same fluid
 * principle as the approved Dolce clip-plane eyelids. A brow is a
 * soft tapered curve (inner / arch / outer heights), never a rigid
 * rotated segment, and it follows the eye: it lowers a little as the
 * lid closes or grows heavy, lifts with an upward gaze, and deforms
 * continuously with emotion (inner end down in anger, inner end up
 * in sadness, whole arch up in surprise, asymmetry in curiosity).
 * The renderer damps these values frame by frame like the eyelid
 * factors. Anti-confusion clamps keep it thin, short and clear of
 * the eye, so it never reads as a second pair of eyes or as lashes.
 * Betty corrected the position twice (24 Dec 21:58/22:05), finally
 * clarifying "Non devi alzarle devi spostarle che toccano le
 * palpebre": the curve is NOT raised toward the head; it sits
 * adherent to the upper eyelid (Dolce just above the clip-plane
 * lid line, Con viso just above the donut ring) and travels down
 * with closure/heaviness so it keeps touching the lid as it moves,
 * without covering the eye or reading as lashes/second eyes.
 * Semplice has no brows at all; this is used by Con viso and Dolce.
 */
export function browRenderParams(brow = {}, closure = 0, heaviness = 0,
  gazeY = 0, mode = 'viso') {
  const lift = clamp(Number(brow.lift) || 0, -0.5, 1.2);
  const innerTilt = clamp(Number(brow.innerTilt) || 0, -1, 1);
  const outerTilt = clamp(Number(brow.outerTilt) || 0, -1, 1);
  const curve = clamp(brow.curve === undefined ? 0.2 : Number(brow.curve), -1, 1);
  const length = clamp(Number(brow.length) || 1, 0.5, 1.15);
  const thickness = clamp(Number(brow.thickness) || 0.18, 0.06, 0.35);
  const gap = clamp(Number(brow.gap) || 1, 0.7, 1.8);
  const closed = clamp(Number(closure) || 0, 0, 1);
  const heavy = clamp(Number(heaviness) || 0, 0, 1);
  const gaze = clamp(Number(gazeY) || 0, -1, 1);
  const dolce = mode === 'dolce';
  // Touching the eyelids (Betty 22:07): resting offset places the
  // arch right on the upper lid -- Dolce arch on the eye outline /
  // clip-plane lid line, Con viso arch on top of the donut ring.
  // No raise toward the head.
  const headOffset = dolce ? -0.035 : -0.038;
  // Accompany the lid as it moves: closure/heaviness carry the brow
  // down with the upper lid so contact is kept (Dolce follows the
  // clip plane farther), upward gaze lifts it a touch.
  const follow = clamp(-closed * (dolce ? 0.085 : 0.055)
    - heavy * (dolce ? 0.045 : 0.030) + gaze * 0.008, -0.120, 0.016);
  // Curve shape in brow-local units: inner end, arch peak, outer end.
  // Positive innerTilt raises the inner end (sadness); negative drops
  // it toward the nose (anger). The arch flattens as the lid closes.
  const arch = clamp(0.016 + curve * 0.030 - closed * 0.010 - heavy * 0.006,
    -0.030, 0.055) * (dolce ? 0.85 : 1);
  return {
    lift, innerTilt, outerTilt, curve, closed, heavy,
    follow, headOffset,
    yOffset: clamp(headOffset + lift * (dolce ? 0.038 : 0.045)
      + (gap - 1) * 0.030 + follow, -0.145, 0.075),
    innerY: clamp(innerTilt * 0.034 - closed * 0.006, -0.05, 0.05),
    archY: arch,
    outerY: clamp(outerTilt * 0.026 - Math.max(0, -curve) * 0.012
      - closed * 0.004, -0.045, 0.045),
    // Perceived length: stretches a touch when raised, shortens when
    // pressed down in anger/concentration.
    halfLength: clamp((dolce ? 0.088 : 0.104) * length
      * (1 + Math.max(0, lift) * 0.05 + Math.min(0, lift) * 0.10),
      0.045, 0.125),
    // Tapered ribbon half-thickness at the arch; ends taper to fine.
    halfThick: clamp((dolce ? 0.0085 : 0.0105) * (thickness / 0.18),
      0.0035, 0.017),
    taper: 0.22
  };
}

/**
 * Small triangular nose parameters (Betty, 24 Dec 2026): a soft
 * rounded triangle, clearly smaller than the old oval nose, always
 * well inside the mask plate between eyes and mouth.
 */
export function noseRenderParams(nose = {}) {
  const scale = clamp(Number(nose.scale) || 1, 0.45, 1.15);
  const point = clamp(nose.point === undefined ? 1 : Number(nose.point), 0, 1);
  return {
    scale,
    point,
    halfWidth: 0.030 * scale * (1 - point * 0.12),
    topY: 0.021 * scale,
    tipY: -(0.020 + point * 0.015) * scale,
    corner: 0.010 * scale
  };
}

/**
 * Semplice eye rendering parameters (Betty, 24 Dec 2026): luminous
 * soft rounded-rectangle/vertical-oval eyes, small and close-set,
 * with eyelids as angled cuts on the eye shape — conceptually
 * inspired by FluxGarage RoboEyes (GPL-3.0, concept only; geometry
 * and mapping are Robottino's own). Explicit simpleEye channel values
 * combine with a mapping from the existing pose so every catalog
 * emotion reads without brows/mouth/nose/lashes:
 * - happy arcs -> lower cut rises with a bowed curve (crescent);
 * - angry brow/eye tilt -> upper cut angles down toward the nose;
 * - sad inner-brow lift -> upper cut angles up toward the nose;
 * - heaviness -> horizontal upper cut (sleepy/calm);
 * - wide-open eyes -> larger and rounder (surprise);
 * - blink/wink closure -> both cuts meet and the eye flattens to a line.
 */
export function simpleEyeRenderParams(eye = {}, brow = {}, simple = {}, closure = 0, heaviness = 0) {
  const closed = clamp(Number(closure) || 0, 0, 1);
  const heavy = clamp(Number(heaviness) || 0, 0, 1);
  const open = clamp(Number(eye.open) || 1, 0.05, 1.5);
  const arc = clamp(Number(eye.arc) || 0, 0, 1);
  const flip = clamp(Number(eye.flip) || 0, 0, 1);
  const happyArc = arc * (1 - flip);
  const sadArc = arc * flip;
  const innerTilt = clamp(Number(brow.innerTilt) || 0, -1, 1);
  const lift = clamp(Number(brow.lift) || 0, -0.5, 1.2);
  const top = clamp((Number(simple.top) || 0) + heavy * 0.20
    + Math.max(0, -lift) * 0.22 + closed * 0.58, 0, 0.96);
  const bottom = clamp((Number(simple.bottom) || 0) + happyArc * 0.16
    + sadArc * 0.10 + closed * 0.40, 0, 0.96);
  const topTilt = clamp((Number(simple.topTilt) || 0)
    - innerTilt * 0.55, -1, 1);
  const bottomTilt = clamp(Number(simple.bottomTilt) || 0, -1, 1);
  const curve = clamp((Number(simple.curve) || 0) + happyArc * 0.75
    - sadArc * 0.45, -1, 1);
  const radius = clamp((simple.radius === undefined ? 0.55 : Number(simple.radius))
    + Math.max(0, open - 1.15) * 0.55, 0.3, 1);
  return {
    closure: closed,
    top, bottom, topTilt, bottomTilt, curve, radius,
    scaleX: clamp((Number(eye.width) || 1) * (0.94 + open * 0.08), 0.55, 1.6),
    scaleY: clamp((Number(eye.height) || 1) * (0.85 + open * 0.22)
      * (1 + happyArc * 0.22 + heavy * 0.35) * (1 - closed * 0.84), 0.06, 1.75),
    closedLine: closed > 0.82 || top + bottom > 1.28
  };
}
