/**
 * Robottino Lab — emotion engine (prima evoluzione, Fase A).
 *
 * Catalog, intensity, blending and layer precedence live here as data and
 * pure functions. Rendering (Three.js + DOM effects) and UI stay outside.
 *
 * Layers, from bottom to top (priority documented in decisions/):
 *   1. baseline emotion (neutro/felice/calmo/sorpreso/triste), persistent;
 *   2. held action (ascolta/parla) composed over the baseline;
 *   3. always-on layers: blink, gaze lookAt, speaking overlay, micro-motion;
 *   4. manga effects, beside the face, maximum two at once.
 * Intensity 0..1 interpolates neutral -> pose on every channel, scales
 * effect size/quantity and movement amplitude.
 */
import {
  NEUTRAL_POSE, makePose, applyIntensity, blendPoses, clamp, clampGaze
} from './face-pose.js';

export { NEUTRAL_POSE };

const bothEyes = eye => ({ eyeL: { ...eye }, eyeR: { ...eye } });
const bothBrows = brow => ({ browL: { ...brow }, browR: { ...brow } });
const bothSimple = eye => ({ simpleEyeL: { ...eye }, simpleEyeR: { ...eye } });
const emo = (label, family, pose, effects, motion, transitionMs, easing, blinkIntervalMs) => ({
  label, family, kind: 'emotion', pose, effects, motion,
  timing: { transitionMs, easing, blinkIntervalMs }, durationMs: 2000
});

export const EMOTION_CATALOG = {
  neutro: {
    label: 'Neutro', family: 'neutro', kind: 'emotion',
    pose: {},
    effects: [], motion: 'breathing',
    timing: { transitionMs: 500, easing: 'gentle', blinkIntervalMs: [2600, 4800] },
    durationMs: 0
  },
  felice: {
    label: 'Felice', family: 'gioia', kind: 'emotion',
    pose: {
      ...bothEyes({ open: 0.88, width: 1.02, height: 0.92, arc: 1 }),
      ...bothSimple({ top: 0.38, bottom: 0.18, curve: 0.95 }),
      eyelashes: { amount: 1, length: 1.08, curl: 0.55 },
      ...bothBrows({ lift: 0.32, innerTilt: 0.1, outerTilt: -0.05, curve: 0.55 }),
      mouth: { curve: 0.9, open: 0.08, width: 1.12, y: 0.05 },
      cheek: { blush: 0.55, size: 1.05 },
      iris: { size: 1.05, brightness: 1.15 },
      head: { tilt: 0.05, bobAmp: 0.012, bobFreq: 0.9, swayAmp: 0.006, swayFreq: 0.5 },
      motionAmp: 1.1
    },
    effects: ['heart', 'sparkles'], motion: 'gentle-bounce',
    timing: { transitionMs: 420, easing: 'smooth', blinkIntervalMs: [2200, 4200] },
    durationMs: 1800
  },
  calmo: {
    label: 'Calmo', family: 'calma', kind: 'emotion',
    pose: {
      ...bothEyes({ open: 0.66, width: 0.98, height: 0.78 }),
      ...bothSimple({ top: 0, bottom: 0, curve: 0.28 }),
      eyelid: { heaviness: 0.32 }, eyelashes: { amount: 0.92, length: 1.04, curl: 0.4 },
      ...bothBrows({ lift: 0.05, curve: 0.3 }),
      mouth: { curve: 0.16, width: 0.82 },
      cheek: { blush: 0.18 },
      head: { pitch: 0.04, bobAmp: 0.006, bobFreq: 0.28, swayAmp: 0.004, swayFreq: 0.18 },
      motionAmp: 0.55
    },
    effects: [], motion: 'breathing',
    timing: { transitionMs: 700, easing: 'gentle', blinkIntervalMs: [1800, 3400] },
    durationMs: 2400
  },
  sorpreso: {
    label: 'Sorpreso', family: 'sorpresa', kind: 'emotion',
    pose: {
      ...bothEyes({ open: 1.38, width: 1.28, height: 1.42, y: 0.08 }),
      ...bothSimple({ radius: 0.92 }),
      pupil: { size: 0.78 },
      iris: { size: 0.92, brightness: 1.2 },
      ...bothBrows({ lift: 1.0, innerTilt: 0.15, outerTilt: 0.1, curve: 0.7, gap: 1.35 }),
      mouth: { curve: 0, open: 0.9, width: 0.55, oShape: 1, y: -0.08 },
      head: { pitch: -0.1, bobAmp: 0.004, bobFreq: 1.4 },
      motionAmp: 1.25
    },
    effects: ['exclamation', 'question'], motion: 'quick-recoil',
    timing: { transitionMs: 180, easing: 'snap', blinkIntervalMs: [5200, 9000] },
    durationMs: 1200
  },
  triste: {
    label: 'Triste', family: 'tristezza', kind: 'emotion',
    pose: {
      ...bothEyes({ open: 0.78, width: 0.96, height: 0.84, arc: 1, flip: 1, y: -0.06 }),
      ...bothSimple({ top: 0.10, topTilt: -0.82, bottom: 0.08 }),
      eyelid: { heaviness: 0.42 },
      ...bothBrows({ lift: 0.42, innerTilt: 0.85, outerTilt: -0.45, curve: -0.25 }),
      mouth: { curve: -0.82, width: 0.88, y: -0.22 },
      cheek: { blush: 0.08 },
      iris: { brightness: 0.8 },
      gaze: { x: 0, y: -0.35 },
      head: { tilt: 0.1, pitch: 0.2, bobAmp: 0.003, bobFreq: 0.22, swayAmp: 0.008, swayFreq: 0.16 },
      motionAmp: 0.45
    },
    effects: ['sweat', 'tear'], motion: 'slow-sway',
    timing: { transitionMs: 650, easing: 'gentle', blinkIntervalMs: [1600, 3200] },
    durationMs: 2600
  },
  // --- Fase B: catalogo emozioni completo (pose distinte, non solo colore) ---
  gioia: emo('Gioia', 'gioia', {
    ...bothEyes({ open: 0.82, width: 1.05, height: 0.9, arc: 1 }),
    ...bothSimple({ top: 0.42, bottom: 0.22, curve: 1 }),
    eyelashes: { amount: 1.02, length: 1.1, curl: 0.58 },
    ...bothBrows({ lift: 0.45, curve: 0.65 }),
    mouth: { curve: 1, open: 0.52, width: 1.22, y: 0.08 },
    cheek: { blush: 0.8, size: 1.12 }, iris: { brightness: 1.25 },
    head: { tilt: -0.06, bobAmp: 0.018, bobFreq: 1.2, swayAmp: 0.01, swayFreq: 0.7 }, motionAmp: 1.3
  }, ['heart', 'sparkles'], 'gentle-bounce', 380, 'smooth', [2000, 4000]),
  entusiasmo: emo('Entusiasmo', 'gioia', {
    ...bothEyes({ open: 1.28, width: 1.18, height: 1.3 }),
    pupil: { size: 1.15 }, iris: { size: 1.1, brightness: 1.35 },
    ...bothBrows({ lift: 0.85, curve: 0.7, gap: 1.2 }),
    mouth: { curve: 0.95, open: 0.68, width: 1.18, y: 0.04 },
    cheek: { blush: 0.7 },
    head: { pitch: -0.08, bobAmp: 0.024, bobFreq: 1.8, swayAmp: 0.012, swayFreq: 1 }, motionAmp: 1.5
  }, ['star', 'exclamation'], 'gentle-bounce', 260, 'snap', [3600, 7000]),
  tenerezza: emo('Tenerezza', 'affetto', {
    ...bothEyes({ open: 0.72, width: 1, height: 0.85, arc: 1, y: -0.03 }),
    eyelid: { heaviness: 0.25 }, eyelashes: { amount: 1, length: 1.08, curl: 0.52 },
    ...bothBrows({ lift: 0.3, innerTilt: 0.35, curve: 0.5 }),
    mouth: { curve: 0.55, width: 0.85 },
    cheek: { blush: 0.9, size: 1.1 }, gaze: { x: 0, y: -0.15 },
    head: { tilt: 0.16, pitch: 0.08, bobAmp: 0.006, bobFreq: 0.4, swayAmp: 0.008, swayFreq: 0.3 }, motionAmp: 0.6
  }, ['heart'], 'breathing', 650, 'gentle', [2000, 3800]),
  affetto: emo('Affetto', 'affetto', {
    ...bothEyes({ open: 0.62, width: 1.02, height: 0.8, arc: 1 }),
    eyelashes: { amount: 1.04, length: 1.12, curl: 0.55 },
    ...bothBrows({ lift: 0.38, innerTilt: 0.3, curve: 0.6 }),
    mouth: { curve: 0.75, width: 1 },
    cheek: { blush: 1, size: 1.15 }, iris: { brightness: 1.2 },
    head: { tilt: -0.14, bobAmp: 0.008, bobFreq: 0.6, swayAmp: 0.01, swayFreq: 0.4 }, motionAmp: 0.8
  }, ['heart', 'sparkles'], 'slow-sway', 550, 'gentle', [2200, 4200]),
  tristezza: emo('Tristezza', 'tristezza', {
    ...bothEyes({ open: 0.7, width: 0.94, height: 0.8, arc: 1, flip: 1, y: -0.1 }),
    ...bothSimple({ top: 0.14, topTilt: -0.92, bottom: 0.10 }),
    eyelid: { heaviness: 0.55 },
    ...bothBrows({ lift: 0.55, innerTilt: 0.95, outerTilt: -0.55, curve: -0.35 }),
    mouth: { curve: -0.95, width: 0.85, y: -0.28 },
    gaze: { x: 0, y: -0.5 }, iris: { brightness: 0.72 },
    head: { tilt: 0.12, pitch: 0.28, bobAmp: 0.002, bobFreq: 0.18, swayAmp: 0.006, swayFreq: 0.14 }, motionAmp: 0.35
  }, ['tear'], 'slow-sway', 750, 'gentle', [1500, 3000]),
  delusione: emo('Delusione', 'tristezza', {
    ...bothEyes({ open: 0.8, width: 0.97, height: 0.86, y: -0.06 }),
    eyelid: { heaviness: 0.4 },
    ...bothBrows({ lift: 0.35, innerTilt: 0.7, outerTilt: -0.3, curve: -0.15 }),
    mouth: { curve: -0.55, width: 0.9, asymmetry: 0.35, y: -0.18 },
    gaze: { x: 0.25, y: -0.4 },
    head: { pitch: 0.18, yaw: 0.1, bobAmp: 0.003, bobFreq: 0.25 }, motionAmp: 0.45
  }, ['sweat'], 'slow-sway', 600, 'gentle', [1800, 3400]),
  rabbia: emo('Rabbia', 'rabbia', {
    eyeL: { open: 0.72, width: 1.05, height: 0.78, tilt: -0.45 },
    eyeR: { open: 0.72, width: 1.05, height: 0.78, tilt: 0.45 },
    ...bothSimple({ top: 0.24, topTilt: 0.88, bottom: 0.06 }),
    pupil: { size: 0.8 },
    ...bothBrows({ lift: -0.32, innerTilt: -1, outerTilt: 0.55, curve: -0.6, gap: 0.75 }),
    mouth: { curve: -0.45, width: 0.82, asymmetry: 0.2, y: -0.1 },
    cheek: { blush: 0.35 },
    head: { pitch: 0.14, bobAmp: 0.006, bobFreq: 2.2, swayAmp: 0.004, swayFreq: 1.8 }, motionAmp: 1.2
  }, ['anger-mark', 'exclamation'], 'quick-recoil', 240, 'snap', [4000, 8000]),
  frustrazione: emo('Frustrazione', 'rabbia', {
    eyeL: { open: 0.78, width: 1, height: 0.82, tilt: -0.3 },
    eyeR: { open: 0.85, width: 1, height: 0.88, tilt: 0.18 },
    browL: { lift: -0.15, innerTilt: -0.75, outerTilt: 0.4, curve: -0.4, gap: 0.85 },
    browR: { lift: 0.15, innerTilt: -0.35, outerTilt: 0.1, curve: -0.1 },
    mouth: { curve: -0.35, width: 0.88, asymmetry: 0.75, y: -0.08 },
    gaze: { x: -0.3, y: -0.2 },
    head: { tilt: -0.1, pitch: 0.1, bobAmp: 0.008, bobFreq: 1.4, swayAmp: 0.01, swayFreq: 0.9 }, motionAmp: 1
  }, ['sweat', 'anger-mark'], 'quick-recoil', 320, 'snap', [2600, 5200]),
  paura: emo('Paura', 'paura', {
    ...bothEyes({ open: 1.45, width: 1.22, height: 1.5, y: 0.06 }),
    pupil: { size: 0.62 }, iris: { size: 0.88, brightness: 1.1 },
    ...bothBrows({ lift: 0.95, innerTilt: 0.8, outerTilt: -0.2, curve: -0.2, gap: 1.3 }),
    mouth: { curve: -0.25, open: 0.75, width: 0.6, oShape: 1, y: -0.14 },
    head: { pitch: -0.16, bobAmp: 0.01, bobFreq: 2.6, swayAmp: 0.012, swayFreq: 2.2 }, motionAmp: 1.35
  }, ['sweat', 'exclamation'], 'quick-recoil', 200, 'snap', [6000, 10000]),
  preoccupazione: emo('Preoccupazione', 'paura', {
    ...bothEyes({ open: 1.05, width: 1.02, height: 1.08 }),
    ...bothBrows({ lift: 0.55, innerTilt: 0.85, outerTilt: -0.35, curve: -0.3, gap: 1.1 }),
    mouth: { curve: -0.4, width: 0.85, asymmetry: 0.35, y: -0.12 },
    gaze: { x: 0.45, y: -0.15 },
    head: { tilt: 0.08, yaw: 0.14, bobAmp: 0.005, bobFreq: 0.9, swayAmp: 0.006, swayFreq: 0.7 }, motionAmp: 0.75
  }, ['sweat', 'question'], 'slow-sway', 450, 'smooth', [2000, 4000]),
  sorpresa: emo('Sorpresa', 'sorpresa', {
    ...bothEyes({ open: 1.5, width: 1.34, height: 1.55, y: 0.1 }),
    ...bothSimple({ radius: 0.98 }),
    pupil: { size: 0.72 },
    ...bothBrows({ lift: 1.15, curve: 0.8, gap: 1.5 }),
    mouth: { curve: 0, open: 1, width: 0.5, oShape: 1, y: -0.1 },
    head: { pitch: -0.14, bobAmp: 0.014, bobFreq: 1.8 }, motionAmp: 1.45
  }, ['exclamation', 'star'], 'quick-recoil', 160, 'snap', [6000, 10000]),
  meraviglia: emo('Meraviglia', 'sorpresa', {
    ...bothEyes({ open: 1.32, width: 1.2, height: 1.4, y: 0.07 }),
    pupil: { size: 1.2 }, iris: { size: 1.12, brightness: 1.45 },
    ...bothBrows({ lift: 0.8, curve: 0.75, gap: 1.25 }),
    mouth: { curve: 0.35, open: 0.55, width: 0.62, oShape: 1 },
    cheek: { blush: 0.5 }, gaze: { x: 0, y: 0.3 },
    head: { pitch: -0.1, tilt: 0.07, bobAmp: 0.008, bobFreq: 0.8, swayAmp: 0.006, swayFreq: 0.5 }, motionAmp: 1
  }, ['star', 'heart'], 'gentle-bounce', 420, 'smooth', [4200, 8000]),
  curiosita: emo('Curiosità', 'curiosita', {
    ...bothEyes({ open: 1.18, width: 1.08, height: 1.2 }),
    simpleEyeL: { top: 0.02, radius: 0.72 },
    simpleEyeR: { top: 0.30, topTilt: 0.22, bottom: 0.08, radius: 0.60 },
    browL: { lift: 0.85, curve: 0.6, gap: 1.2 },
    browR: { lift: 0.25, curve: 0.35 },
    mouth: { curve: 0.12, open: 0.14, width: 0.78, asymmetry: 0.42 },
    gaze: { x: 0.55, y: 0.15 },
    head: { tilt: 0.3, yaw: 0.22, bobAmp: 0.006, bobFreq: 0.7, swayAmp: 0.008, swayFreq: 0.5 }, motionAmp: 0.9
  }, ['question'], 'lean-in', 380, 'smooth', [3200, 6000]),
  interesse: emo('Interesse', 'curiosita', {
    ...bothEyes({ open: 1.12, width: 1.05, height: 1.12 }),
    ...bothBrows({ lift: 0.45, curve: 0.45, gap: 1.05 }),
    mouth: { curve: 0.18, width: 0.85 },
    gaze: { x: 0.2, y: 0.1 },
    head: { tilt: 0.12, yaw: 0.12, pitch: -0.04, bobAmp: 0.004, bobFreq: 0.5 }, motionAmp: 0.65
  }, ['sparkles', 'question'], 'lean-in', 420, 'smooth', [3000, 5800]),
  confusione: emo('Confusione', 'confusione', {
    eyeL: { open: 1.05, width: 1.02, height: 1.08, tilt: -0.2 },
    eyeR: { open: 0.82, width: 0.98, height: 0.88, tilt: 0.25 },
    browL: { lift: 0.7, innerTilt: 0.4, curve: 0.3, gap: 1.15 },
    browR: { lift: -0.1, innerTilt: -0.45, curve: -0.3, gap: 0.9 },
    mouth: { curve: -0.1, width: 0.85, asymmetry: 0.85 },
    gaze: { x: -0.4, y: 0.25 },
    head: { tilt: -0.22, yaw: -0.14, bobAmp: 0.005, bobFreq: 0.6, swayAmp: 0.01, swayFreq: 0.45 }, motionAmp: 0.8
  }, ['question', 'attention-lines'], 'slow-sway', 400, 'smooth', [2400, 4800]),
  dubbio: emo('Dubbio', 'confusione', {
    ...bothEyes({ open: 0.95, width: 1, height: 1 }),
    browL: { lift: 0.75, curve: 0.5, gap: 1.18 },
    browR: { lift: 0.05, innerTilt: -0.25, curve: 0.1 },
    mouth: { curve: -0.12, width: 0.82, asymmetry: 0.65, y: -0.05 },
    gaze: { x: 0.5, y: -0.25 },
    head: { tilt: 0.18, yaw: 0.18, bobAmp: 0.004, bobFreq: 0.45 }, motionAmp: 0.6
  }, ['question'], 'lean-in', 460, 'smooth', [2800, 5400]),
  concentrazione: emo('Concentrazione', 'pensiero', {
    ...bothEyes({ open: 0.72, width: 1.02, height: 0.8 }),
    ...bothBrows({ lift: -0.22, innerTilt: -0.5, outerTilt: 0.25, curve: -0.35, gap: 0.82 }),
    mouth: { curve: 0, width: 0.72, y: -0.06 },
    gaze: { x: 0, y: -0.1 },
    head: { pitch: 0.1, bobAmp: 0.002, bobFreq: 0.3, swayAmp: 0.002, swayFreq: 0.2 }, motionAmp: 0.3
  }, [], 'breathing', 520, 'gentle', [3800, 7000]),
  pensiero: emo('Pensiero', 'pensiero', {
    ...bothEyes({ open: 0.92, width: 1, height: 0.96 }),
    browL: { lift: 0.55, curve: 0.45, gap: 1.1 },
    browR: { lift: 0.1, innerTilt: -0.2, curve: 0.15 },
    mouth: { curve: 0.02, width: 0.78, asymmetry: 0.55 },
    gaze: { x: 0.55, y: 0.5 },
    head: { tilt: 0.2, yaw: 0.16, pitch: -0.05, bobAmp: 0.004, bobFreq: 0.4, swayAmp: 0.005, swayFreq: 0.3 }, motionAmp: 0.5
  }, ['ellipsis', 'question'], 'slow-sway', 560, 'gentle', [3000, 6000]),
  noia: emo('Noia', 'stanchezza', {
    ...bothEyes({ open: 0.58, width: 0.98, height: 0.68 }),
    eyelid: { heaviness: 0.72 },
    ...bothBrows({ lift: -0.08, curve: 0.05, gap: 0.92 }),
    mouth: { curve: -0.14, width: 0.85, asymmetry: 0.4, y: -0.1 },
    gaze: { x: -0.55, y: -0.1 },
    head: { tilt: -0.12, pitch: 0.12, bobAmp: 0.004, bobFreq: 0.25, swayAmp: 0.008, swayFreq: 0.2 }, motionAmp: 0.35
  }, ['ellipsis'], 'slow-sway', 700, 'gentle', [1400, 2800]),
  sonnolenza: emo('Sonnolenza', 'stanchezza', {
    ...bothEyes({ open: 0.34, width: 0.96, height: 0.52, arc: 1, flip: 1 }),
    ...bothSimple({ top: 0.10, bottom: 0.06, curve: -0.15 }),
    eyelid: { heaviness: 1 }, eyelashes: { amount: 1.05, length: 1.12, curl: 0.25 },
    ...bothBrows({ lift: -0.05, curve: 0.15 }),
    mouth: { curve: 0, open: 0.28, width: 0.6, oShape: 0.72, y: -0.08 },
    gaze: { x: 0, y: -0.4 },
    head: { pitch: 0.3, bobAmp: 0.016, bobFreq: 0.32, swayAmp: 0.01, swayFreq: 0.22 }, motionAmp: 0.5
  }, ['sleep-z'], 'breathing', 850, 'gentle', [1100, 2400]),
  orgoglio: emo('Orgoglio', 'orgoglio', {
    ...bothEyes({ open: 0.8, width: 1.02, height: 0.86, arc: 1 }),
    ...bothBrows({ lift: 0.4, curve: 0.45 }),
    mouth: { curve: 0.58, width: 1, asymmetry: 0.35, y: 0.04 },
    cheek: { blush: 0.3 }, gaze: { x: 0, y: 0.18 },
    head: { pitch: -0.18, tilt: -0.05, bobAmp: 0.005, bobFreq: 0.55 }, motionAmp: 0.7
  }, ['sparkles', 'star'], 'breathing', 500, 'smooth', [3000, 5800]),
  soddisfazione: emo('Soddisfazione', 'orgoglio', {
    ...bothEyes({ open: 0.74, width: 1.01, height: 0.84, arc: 1 }),
    eyelid: { heaviness: 0.18 },
    ...bothBrows({ lift: 0.28, curve: 0.5 }),
    mouth: { curve: 0.72, width: 1.02, y: 0.05 },
    cheek: { blush: 0.6 },
    head: { tilt: 0.08, bobAmp: 0.006, bobFreq: 0.45, swayAmp: 0.006, swayFreq: 0.32 }, motionAmp: 0.55
  }, ['sparkles', 'heart'], 'breathing', 600, 'gentle', [2200, 4400]),
  imbarazzo: emo('Imbarazzo', 'imbarazzo', {
    ...bothEyes({ open: 0.88, width: 1, height: 0.94, y: -0.04 }),
    ...bothBrows({ lift: 0.6, innerTilt: 0.75, outerTilt: -0.3, curve: -0.15, gap: 1.12 }),
    mouth: { curve: 0.08, width: 0.68, asymmetry: 0.5, y: -0.08 },
    cheek: { blush: 1, size: 1.2 }, gaze: { x: 0.45, y: -0.45 },
    head: { tilt: 0.14, pitch: 0.16, yaw: 0.2, bobAmp: 0.005, bobFreq: 0.8, swayAmp: 0.008, swayFreq: 0.6 }, motionAmp: 0.7
  }, ['sweat', 'heart'], 'slow-sway', 420, 'smooth', [1800, 3600]),
  timidezza: emo('Timidezza', 'imbarazzo', {
    ...bothEyes({ open: 0.82, width: 0.99, height: 0.9, y: -0.05 }),
    eyelid: { heaviness: 0.3 }, eyelashes: { amount: 0.95, length: 1.05, curl: 0.45 },
    ...bothBrows({ lift: 0.45, innerTilt: 0.6, outerTilt: -0.25, curve: -0.05, gap: 1.08 }),
    mouth: { curve: 0.22, width: 0.72, asymmetry: 0.25 },
    cheek: { blush: 0.88, size: 1.12 }, gaze: { x: -0.35, y: -0.5 },
    head: { tilt: -0.16, pitch: 0.2, yaw: -0.18, bobAmp: 0.004, bobFreq: 0.5, swayAmp: 0.006, swayFreq: 0.38 }, motionAmp: 0.5
  }, ['heart'], 'slow-sway', 600, 'gentle', [1700, 3400]),

  ascolta: {
    label: 'Ascolta', family: 'attenzione', kind: 'action',
    pose: {
      ...bothEyes({ open: 1.14, width: 1.08, height: 1.16 }),
      ...bothBrows({ lift: 0.48, curve: 0.45, gap: 1.1 }),
      mouth: { curve: 0.02, width: 0.72 },
      head: { tilt: 0.24, yaw: 0.16, pitch: -0.03, bobAmp: 0.004, bobFreq: 0.5 },
      motionAmp: 0.7
    },
    effects: ['question', 'attention-lines'], motion: 'lean-in',
    timing: { transitionMs: 380, easing: 'smooth', blinkIntervalMs: [3000, 5600] },
    durationMs: 1600
  },
  parla: {
    label: 'Parla', family: 'comunicazione', kind: 'action',
    pose: {
      ...bothEyes({ open: 1.06, width: 1.03, height: 1.06 }),
      ...bothBrows({ lift: 0.28, curve: 0.4 }),
      mouth: { curve: 0, open: 0, width: 0.88 },
      cheek: { blush: 0.25 },
      head: { bobAmp: 0.01, bobFreq: 1.6, swayAmp: 0.005, swayFreq: 0.8 },
      motionAmp: 1
    },
    effects: ['speech-bubble'], motion: 'talk',
    timing: { transitionMs: 320, easing: 'smooth', blinkIntervalMs: [2400, 4600] },
    durationMs: 0
  }
};

/**
 * Parametric manga effects. anchor is a stage-relative position beside the
 * face (never over it); size/rotation/speed/duration/intensity are tuned by
 * the resolved emotional intensity. Pilot effects (heart, question, sweat,
 * tear) carry original SVG artwork drawn for Robottino — no system emoji,
 * no copied artwork. Legacy glyph effects remain as text marks for now.
 */
export const EFFECT_CATALOG = {
  heart: {
    label: 'Cuore', family: 'affetto', pilot: true,
    anchor: { x: 0.8, y: 0.2 }, size: 1, rotation: -8, speed: 1, durationMs: 1600,
    svg: '<path d="M50 84 C20 60 8 42 8 27 C8 13 19 4 31 4 C41 4 48 10 50 18 C52 10 59 4 69 4 C81 4 92 13 92 27 C92 42 80 60 50 84 Z"/>'
  },
  question: {
    label: 'Punto interrogativo', family: 'confusione', pilot: true,
    anchor: { x: 0.82, y: 0.16 }, size: 1, rotation: 7, speed: 1, durationMs: 1500,
    svg: '<path d="M50 6 C68 6 82 18 82 34 C82 52 58 56 55 70 L54 78 L42 78 L43 66 C45 52 66 48 66 35 C66 26 59 20 50 20 C41 20 35 26 34 34 L19 31 C21 16 34 6 50 6 Z"/><circle cx="48" cy="92" r="7"/>'
  },
  sweat: {
    label: 'Goccia di sudore', family: 'imbarazzo', pilot: true,
    anchor: { x: 0.84, y: 0.3 }, size: 0.85, rotation: 12, speed: 1.15, durationMs: 1300,
    svg: '<path d="M50 4 C50 4 16 46 16 66 C16 84 31 96 50 96 C69 96 84 84 84 66 C84 46 50 4 50 4 Z"/><path class="fx-shine" d="M34 62 C34 52 40 44 46 38 C40 48 38 55 38 64 Z"/>'
  },
  tear: {
    label: 'Lacrima', family: 'tristezza', pilot: true,
    anchor: { x: 0.17, y: 0.42 }, size: 0.7, rotation: -6, speed: 0.8, durationMs: 1800,
    svg: '<path d="M50 4 C50 4 16 46 16 66 C16 84 31 96 50 96 C69 96 84 84 84 66 C84 46 50 4 50 4 Z"/>'
  },
  sparkles: { label: 'Scintille', glyph: '✦', family: 'gioia', anchor: { x: 0.16, y: 0.18 }, size: 0.9, rotation: 0, speed: 1.1, durationMs: 1400 },
  exclamation: { label: 'Esclamazione', glyph: '!', family: 'sorpresa', anchor: { x: 0.18, y: 0.15 }, size: 1.05, rotation: -5, speed: 1.2, durationMs: 1200 },
  star: {
    label: 'Stellina', family: 'meraviglia', pilot: true,
    anchor: { x: 0.17, y: 0.17 }, size: 0.95, rotation: 10, speed: 1.1, durationMs: 1400,
    svg: '<path d="M50 3 L61 37 L97 37 L68 58 L79 93 L50 71 L21 93 L32 58 L3 37 L39 37 Z"/>'
  },
  'anger-mark': {
    label: 'Segno di rabbia', family: 'rabbia', pilot: true,
    anchor: { x: 0.83, y: 0.17 }, size: 0.95, rotation: 0, speed: 1.25, durationMs: 1200,
    svg: '<path d="M46 4 L54 4 L54 34 L84 14 L90 22 L62 44 L96 46 L96 56 L62 56 L88 80 L81 88 L54 66 L54 96 L46 96 L46 66 L19 88 L12 80 L38 56 L4 56 L4 46 L38 44 L10 22 L16 14 L46 34 Z"/>'
  },
  'sleep-z': {
    label: 'Z del sonno', family: 'stanchezza', pilot: true,
    anchor: { x: 0.81, y: 0.16 }, size: 0.95, rotation: 6, speed: 0.7, durationMs: 2100,
    svg: '<path d="M18 14 L84 14 L84 28 L42 72 L84 72 L84 86 L16 86 L16 72 L58 28 L18 28 Z"/>'
  },
  ellipsis: {
    label: 'Puntini di pensiero', family: 'pensiero', pilot: true,
    anchor: { x: 0.82, y: 0.22 }, size: 0.9, rotation: 0, speed: 0.85, durationMs: 1700,
    svg: '<circle cx="20" cy="58" r="11"/><circle cx="50" cy="46" r="13"/><circle cx="80" cy="34" r="15"/>'
  },
  anger: { label: 'Rabbia', glyph: '💢', family: 'rabbia', anchor: { x: 0.82, y: 0.18 }, size: 1, rotation: 0, speed: 1.2, durationMs: 1300 },
  sleep: { label: 'Sonno', glyph: 'Z', family: 'stanchezza', anchor: { x: 0.8, y: 0.16 }, size: 1, rotation: 6, speed: 0.7, durationMs: 2000 },
  attention: { label: 'Attenzione', glyph: '⁉', family: 'attenzione', anchor: { x: 0.82, y: 0.16 }, size: 1, rotation: 0, speed: 1.1, durationMs: 1300 },
  'attention-lines': { label: 'Linee di attenzione', glyph: '〰', family: 'attenzione', anchor: { x: 0.16, y: 0.3 }, size: 0.9, rotation: 0, speed: 1, durationMs: 1400 },
  'speech-bubble': { label: 'Fumetto', glyph: '…', family: 'comunicazione', anchor: { x: 0.82, y: 0.24 }, size: 0.95, rotation: 0, speed: 0.9, durationMs: 1600 }
};

export const MAX_EFFECTS = 2;

/** Declared synonyms for the future AI vocabulary; UI shows canonical names. */
export const EMOTION_SYNONYMS = {
  felicita: 'gioia', allegria: 'gioia', contento: 'felice', sereno: 'calmo',
  stupore: 'sorpresa', stupito: 'sorpreso', meravigliato: 'meraviglia',
  triste: 'triste', malinconia: 'tristezza', arrabbiato: 'rabbia',
  impaurito: 'paura', ansia: 'preoccupazione', curioso: 'curiosita',
  perplesso: 'confusione', indeciso: 'dubbio', concentrato: 'concentrazione',
  pensieroso: 'pensiero', annoiato: 'noia', assonnato: 'sonnolenza',
  fiero: 'orgoglio', soddisfatto: 'soddisfazione', imbarazzato: 'imbarazzo',
  timido: 'timidezza', affettuoso: 'affetto', tenero: 'tenerezza',
  deluso: 'delusione', frustrato: 'frustrazione', entusiasta: 'entusiasmo',
  interessato: 'interesse', neutrale: 'neutro'
};

export function resolveEmotionName(name) {
  const key = String(name ?? '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
  if (EMOTION_CATALOG[key]) return key;
  return EMOTION_SYNONYMS[key] ?? null;
}

function catalogEntry(name) {
  const resolved = resolveEmotionName(name);
  const entry = resolved ? EMOTION_CATALOG[resolved] : null;
  if (!entry) throw new Error(`Unknown emotion: ${name}`);
  return entry;
}

/**
 * Compose a normalized emotional intent without mutating catalog data.
 * `primary` may be an emotion or a held action (ascolta/parla); when it is
 * an action, `baseline` keeps the emotion underneath it.
 */
export function createEmotionalIntent(primary, intensity = 0.6, secondary = null, secondaryIntensity = 0, baseline = 'neutro') {
  catalogEntry(primary);
  if (secondary) catalogEntry(secondary);
  catalogEntry(baseline);
  return {
    primary: resolveEmotionName(primary),
    intensity: clamp(Number(intensity) || 0, 0, 1),
    secondary: secondary ? resolveEmotionName(secondary) : null,
    secondaryIntensity: secondary ? clamp(Number(secondaryIntensity) || 0, 0, 1) : 0,
    baseline: resolveEmotionName(baseline)
  };
}

function effectDescriptors(names, intensity) {
  // Quantity follows intensity: nothing at 0, one mark when delicate,
  // up to MAX_EFFECTS when the emotion is clearly present.
  const count = intensity <= 0.02 ? 0 : intensity < 0.35 ? 1 : MAX_EFFECTS;
  return [...new Set(names)].slice(0, count).map(name => {
    const effect = EFFECT_CATALOG[name];
    return {
      name,
      label: effect.label,
      glyph: effect.glyph ?? null,
      svg: effect.svg ?? null,
      anchor: { ...effect.anchor },
      size: effect.size * (0.55 + intensity * 0.75),
      rotation: effect.rotation,
      speed: effect.speed * (0.8 + intensity * 0.5),
      durationMs: effect.durationMs,
      intensity
    };
  });
}

/**
 * Held-action mouth composition (Betty, 25 Dec 2026). Ascolta and Parla
 * must not overwrite the baseline emotion with a fixed little smile:
 * listening softens the emotional mouth toward attentive neutral, and
 * speaking keeps the baseline curvature/asymmetry while the renderer
 * drives the synchronised opening envelope. Sad speech therefore opens
 * under a frown/neutral line, never under a smile.
 */
function composeActionMouth(baselineMouth, actionName, intensity) {
  const mouth = { ...baselineMouth };
  if (actionName === 'ascolta') {
    mouth.curve *= 0.55;
    mouth.open = Math.min(mouth.open, 0.08);
    mouth.oShape *= 0.35;
    mouth.asymmetry *= 0.7;
  } else if (actionName === 'parla') {
    // Static pose value is only the speaking readiness; the frame-by-frame
    // envelope in the renderer closes/opens it with pauses.
    mouth.open = Math.max(mouth.open * 0.35, 0.22 + intensity * 0.28);
    mouth.oShape *= 0.65;
  }
  return mouth;
}

/**
 * Resolve an intent into a stable render description: interpolated pose,
 * parametric effects, timing. Held actions compose over the baseline with
 * weight from intensity; Parla takes precedence over Ascolta when both are
 * requested (action in `primary`, the other as `secondary`).
 */
export function resolveEmotionalIntent(intent) {
  const primary = catalogEntry(intent.primary);
  const intensity = clamp(intent.intensity, 0, 1);
  const secondary = intent.secondary ? catalogEntry(intent.secondary) : null;
  const secondaryIntensity = clamp(intent.secondaryIntensity || 0, 0, 1);

  let baselineName = intent.primary;
  let actionName = null;
  let pose;
  if (primary.kind === 'action') {
    baselineName = EMOTION_CATALOG[intent.baseline]?.kind === 'emotion' ? intent.baseline : 'neutro';
    actionName = intent.primary;
    const baselinePose = applyIntensity(makePose(EMOTION_CATALOG[baselineName].pose), intensity);
    const actionPose = makePose(primary.pose);
    // The action leads the face; the baseline emotion stays readable under it.
    pose = blendPoses(baselinePose, 0.45, actionPose, 0.55 + intensity * 0.45);
    pose.mouth = composeActionMouth(baselinePose.mouth, actionName, intensity);
  } else {
    pose = applyIntensity(makePose(primary.pose), intensity);
    if (secondary && secondaryIntensity >= 0.25 && secondary.kind === 'emotion') {
      const secondaryPose = applyIntensity(makePose(secondary.pose), secondaryIntensity);
      pose = blendPoses(pose, 1 - secondaryIntensity * 0.6, secondaryPose, secondaryIntensity * 0.6);
    }
    if (secondary && secondary.kind === 'action' && secondaryIntensity >= 0.25) {
      actionName = intent.secondary;
      const actionPose = makePose(secondary.pose);
      const baselineMouth = { ...pose.mouth };
      pose = blendPoses(pose, 0.5, actionPose, 0.5);
      pose.mouth = composeActionMouth(baselineMouth, actionName, intensity);
    }
  }

  const effectNames = [...primary.effects];
  if (secondary && secondaryIntensity >= 0.25) effectNames.push(...secondary.effects);
  const timingSource = actionName ? EMOTION_CATALOG[actionName] : primary;

  return {
    primary: intent.primary,
    baseline: baselineName,
    action: actionName,
    label: primary.label,
    intensity,
    secondary: intent.secondary,
    secondaryIntensity,
    pose,
    // Legacy face summary kept for older adapters; pose is the source of truth.
    face: {
      eyeScaleX: pose.eyeL.width, eyeScaleY: pose.eyeL.height * pose.eyeL.open,
      browLift: pose.browL.lift * 0.04, browTilt: pose.browL.innerTilt * -0.3,
      mouthScale: pose.mouth.width,
      mouth: pose.mouth.oShape > 0.5 ? 'o' : pose.mouth.open > 0.35 ? 'open' : pose.mouth.curve <= -0.18 ? 'frown' : pose.mouth.curve >= 0.18 ? 'smile' : 'neutral'
    },
    effects: effectDescriptors(effectNames, intensity).map(effect => effect.name),
    effectDescriptors: effectDescriptors(effectNames, intensity),
    motion: primary.motion,
    motionAmp: pose.motionAmp * (0.35 + intensity * 0.65),
    timing: { ...timingSource.timing },
    durationMs: primary.durationMs
  };
}

/**
 * Mixed emotions + timing controls (Betty, 25 Dec 2026: "Continua emozioni
 * miste e controlli"). Primary + optional secondary with percentage weights
 * always normalized to 100, one global intensity 0..1, held Ascolta/Parla
 * composed over the mix, and honest timing controls: hold duration,
 * appearance speed, fade back to neutral, automatic or manual return.
 * Anti-contradiction rules live in blendPoses() and are surfaced in the UI
 * through ANTI_CONTRADICTION_NOTES so the behaviour is never hidden.
 */
export const MIXED_PRESETS = [
  { id: 'felicita-sorpresa', label: '70% Felicità + 30% Sorpresa',
    primary: 'gioia', secondary: 'sorpresa', primaryWeight: 70, secondaryWeight: 30 },
  { id: 'tristezza-affetto', label: '60% Tristezza + 40% Affetto',
    primary: 'tristezza', secondary: 'affetto', primaryWeight: 60, secondaryWeight: 40 },
  { id: 'curiosita-confusione', label: '50% Curiosità + 50% Confusione',
    primary: 'curiosita', secondary: 'confusione', primaryWeight: 50, secondaryWeight: 50 }
];

export const ANTI_CONTRADICTION_NOTES = [
  'Se bocca o sopracciglia delle due emozioni vanno in direzioni opposte, vince l’emozione con peso maggiore (in proporzione alla differenza), senza appiattirsi in una linea senza significato.',
  'La pesantezza delle palpebre prende il valore più alto: la stanchezza non si cancella mescolandola.',
  'Tutti gli altri canali (occhi, guance, testa, sguardo) sono una media pesata, sempre entro i limiti della maschera.',
  'Gli effetti manga restano al massimo due: prima uno per emozione, accanto al volto.'
];

export const TIMING_CONTROL_LIMITS = {
  holdMs: { min: 0, max: 30000, fallback: 5000 },
  transitionSpeed: { min: 0.25, max: 3, fallback: 1 },
  fadeMs: { min: 0, max: 5000, fallback: 900 }
};

export const DEFAULT_TIMING_CONTROLS = {
  holdMs: 5000, transitionSpeed: 1, fadeMs: 900, autoReturn: false
};

function clampControl(value, { min, max, fallback }) {
  const number = Number(value);
  return Number.isFinite(number) ? clamp(number, min, max) : fallback;
}

/** Validate timing controls; unknown/invalid values fall back, never throw. */
export function normalizeTimingControls(controls = {}) {
  const source = controls && typeof controls === 'object' ? controls : {};
  return {
    holdMs: Math.round(clampControl(source.holdMs ?? DEFAULT_TIMING_CONTROLS.holdMs, TIMING_CONTROL_LIMITS.holdMs)),
    transitionSpeed: clampControl(source.transitionSpeed ?? DEFAULT_TIMING_CONTROLS.transitionSpeed, TIMING_CONTROL_LIMITS.transitionSpeed),
    fadeMs: Math.round(clampControl(source.fadeMs ?? DEFAULT_TIMING_CONTROLS.fadeMs, TIMING_CONTROL_LIMITS.fadeMs)),
    autoReturn: source.autoReturn === true
  };
}

/**
 * Normalize percentage weights so they always sum to 100. Both zero (or
 * invalid) means primary only, 100/0; the returned pair is what the UI
 * shows, so normalization is never silent.
 */
export function normalizeMixWeights(primaryWeight = 100, secondaryWeight = 0) {
  const p = Math.max(0, Number(primaryWeight) || 0);
  const s = Math.max(0, Number(secondaryWeight) || 0);
  const total = p + s;
  if (total === 0) return { primaryWeight: 100, secondaryWeight: 0 };
  const primary = Math.round((p / total) * 100);
  return { primaryWeight: primary, secondaryWeight: 100 - primary };
}

function emotionEntry(name, role) {
  const entry = catalogEntry(name);
  if (entry.kind !== 'emotion') throw new Error(`${role} must be an emotion, not an action: ${name}`);
  return entry;
}

/**
 * Validated mixed-emotion intent. Primary (and secondary when present) must
 * be emotions; Ascolta/Parla go in `action` and stay held over the mix.
 */
export function createMixedIntent({
  primary = 'neutro', secondary = null,
  primaryWeight = 100, secondaryWeight = 0,
  intensity = 0.6, action = null, controls = null
} = {}) {
  emotionEntry(primary, 'primary');
  if (secondary) emotionEntry(secondary, 'secondary');
  if (action) {
    const entry = catalogEntry(action);
    if (entry.kind !== 'action') throw new Error(`action must be ascolta/parla: ${action}`);
  }
  const weights = secondary
    ? normalizeMixWeights(primaryWeight, secondaryWeight)
    : { primaryWeight: 100, secondaryWeight: 0 };
  return {
    primary: resolveEmotionName(primary),
    secondary: secondary ? resolveEmotionName(secondary) : null,
    ...weights,
    intensity: clamp(Number(intensity) || 0, 0, 1),
    action: action ? resolveEmotionName(action) : null,
    controls: normalizeTimingControls(controls ?? {})
  };
}

function interleavedEffects(primaryEffects, secondaryEffects) {
  // One mark per emotion first, so a mix reads as a mix within MAX_EFFECTS.
  const names = [];
  const longest = Math.max(primaryEffects.length, secondaryEffects.length);
  for (let i = 0; i < longest; i += 1) {
    if (primaryEffects[i]) names.push(primaryEffects[i]);
    if (secondaryEffects[i]) names.push(secondaryEffects[i]);
  }
  return names;
}

/** Resolve a mixed intent: weighted pose, global intensity, held action. */
export function resolveMixedIntent(intent) {
  const primary = emotionEntry(intent.primary, 'primary');
  const secondary = intent.secondary ? emotionEntry(intent.secondary, 'secondary') : null;
  const intensity = clamp(intent.intensity, 0, 1);
  const weights = secondary
    ? normalizeMixWeights(intent.primaryWeight, intent.secondaryWeight)
    : { primaryWeight: 100, secondaryWeight: 0 };
  const controls = normalizeTimingControls(intent.controls ?? {});
  const actionName = intent.action && EMOTION_CATALOG[intent.action]?.kind === 'action'
    ? intent.action : null;

  const mixedPose = secondary && weights.secondaryWeight > 0
    ? blendPoses(makePose(primary.pose), weights.primaryWeight,
        makePose(secondary.pose), weights.secondaryWeight)
    : makePose(primary.pose);
  let pose = applyIntensity(mixedPose, intensity);
  if (actionName) {
    const actionPose = makePose(EMOTION_CATALOG[actionName].pose);
    const baselineMouth = { ...pose.mouth };
    pose = blendPoses(pose, 0.45, actionPose, 0.55 + intensity * 0.45);
    pose.mouth = composeActionMouth(baselineMouth, actionName, intensity);
  }

  const effectNames = secondary && weights.secondaryWeight > 0
    ? interleavedEffects(primary.effects, secondary.effects)
    : [...primary.effects];
  if (actionName) {
    // Held action mark takes the second slot; still MAX_EFFECTS overall.
    effectNames.splice(1, 0, ...EMOTION_CATALOG[actionName].effects);
  }
  const timingSource = actionName ? EMOTION_CATALOG[actionName] : primary;
  const descriptors = effectDescriptors(effectNames, intensity);
  const mixLabel = secondary && weights.secondaryWeight > 0
    ? `${primary.label} ${weights.primaryWeight}% + ${secondary.label} ${weights.secondaryWeight}%`
    : primary.label;

  return {
    primary: intent.primary,
    baseline: intent.primary,
    secondary: intent.secondary,
    ...weights,
    action: actionName,
    label: mixLabel,
    intensity,
    controls,
    pose,
    face: {
      eyeScaleX: pose.eyeL.width, eyeScaleY: pose.eyeL.height * pose.eyeL.open,
      browLift: pose.browL.lift * 0.04, browTilt: pose.browL.innerTilt * -0.3,
      mouthScale: pose.mouth.width,
      mouth: pose.mouth.oShape > 0.5 ? 'o' : pose.mouth.open > 0.35 ? 'open' : pose.mouth.curve <= -0.18 ? 'frown' : pose.mouth.curve >= 0.18 ? 'smile' : 'neutral'
    },
    effects: descriptors.map(effect => effect.name),
    effectDescriptors: descriptors,
    motion: primary.motion,
    motionAmp: pose.motionAmp * (0.35 + intensity * 0.65),
    timing: {
      ...timingSource.timing,
      transitionMs: Math.round(timingSource.timing.transitionMs / controls.transitionSpeed),
      holdMs: controls.holdMs,
      fadeMs: controls.fadeMs,
      autoReturn: controls.autoReturn
    },
    durationMs: controls.autoReturn ? controls.holdMs : primary.durationMs
  };
}

/** Convenience state API for a future AI link: validated, catalog-closed. */
export function resolveEmotionalState({ emotion = 'neutro', action = null, intensity = 0.6, secondary = null, secondaryIntensity = 0, gaze = null, primaryWeight = null, secondaryWeight = null, controls = null } = {}) {
  const weighted = primaryWeight !== null || secondaryWeight !== null || controls !== null;
  const resolved = weighted
    ? resolveMixedIntent(createMixedIntent({
        primary: emotion, secondary,
        primaryWeight: primaryWeight ?? 100, secondaryWeight: secondaryWeight ?? 0,
        intensity, action, controls
      }))
    : action
      ? resolveEmotionalIntent(createEmotionalIntent(action, intensity, secondary, secondaryIntensity, emotion))
      : resolveEmotionalIntent(createEmotionalIntent(emotion, intensity, secondary, secondaryIntensity));
  if (gaze) resolved.pose.gaze = clampGaze(gaze.x, gaze.y);
  return resolved;
}
