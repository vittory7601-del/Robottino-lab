/**
 * Robottino Lab — emotion engine (data-first foundation).
 * Keeps emotional intent separate from Three.js rendering and UI.
 * Values are normalized; intensity is applied by the renderer.
 */
export const EMOTION_CATALOG = {
  felice: {
    label: 'Felice', family: 'gioia',
    face: { eyeScaleX: 1.0, eyeScaleY: 1.0, browLift: 0.012, browTilt: -0.12, mouthScale: 1.0, mouth: 'smile' },
    effects: ['sparkles'], motion: 'gentle-bounce',
    durationMs: 1800
  },
  calmo: {
    label: 'Calmo', family: 'calma',
    face: { eyeScaleX: 1.0, eyeScaleY: 0.72, browLift: 0, browTilt: -0.05, mouthScale: 0.68, mouth: 'smile' },
    effects: [], motion: 'breathing',
    durationMs: 2400
  },
  sorpreso: {
    label: 'Sorpreso', family: 'sorpresa',
    face: { eyeScaleX: 1.35, eyeScaleY: 1.45, browLift: 0.055, browTilt: -0.02, mouthScale: 1, mouth: 'o' },
    effects: ['exclamation'], motion: 'quick-recoil',
    durationMs: 1200
  },
  triste: {
    label: 'Triste', family: 'tristezza',
    face: { eyeScaleX: 0.95, eyeScaleY: 0.8, browLift: 0.02, browTilt: -0.38, mouthScale: 0.85, mouth: 'frown' },
    effects: ['tear'], motion: 'slow-sway',
    durationMs: 2600
  },
  ascolta: {
    label: 'Ascolta', family: 'attenzione',
    face: { eyeScaleX: 1.12, eyeScaleY: 1.18, browLift: 0.03, browTilt: -0.08, mouthScale: 0.5, mouth: 'smile' },
    effects: ['attention-lines'], motion: 'lean-in',
    durationMs: 1600
  },
  parla: {
    label: 'Parla', family: 'comunicazione',
    face: { eyeScaleX: 1.05, eyeScaleY: 1.05, browLift: 0.018, browTilt: -0.10, mouthScale: 1, mouth: 'open' },
    effects: ['speech-bubble'], motion: 'talk',
    durationMs: 0
  }
};

export const EFFECT_CATALOG = {
  heart: { label: 'Cuore', glyph: '♥', family: 'affetto' },
  sparkles: { label: 'Scintille', glyph: '✦', family: 'gioia' },
  exclamation: { label: 'Esclamazione', glyph: '!', family: 'sorpresa' },
  question: { label: 'Dubbio', glyph: '?', family: 'confusione' },
  tear: { label: 'Lacrima', glyph: '💧', family: 'tristezza' },
  sweat: { label: 'Goccia di sudore', glyph: '💦', family: 'imbarazzo' },
  anger: { label: 'Rabbia', glyph: '💢', family: 'rabbia' },
  sleep: { label: 'Sonno', glyph: 'Z', family: 'stanchezza' },
  attention: { label: 'Attenzione', glyph: '⁉', family: 'attenzione' },
  'attention-lines': { label: 'Linee di attenzione', glyph: '〰', family: 'attenzione' },
  'speech-bubble': { label: 'Fumetto', glyph: '…', family: 'comunicazione' }
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Compose a normalized emotional intent without mutating catalog data. */
export function createEmotionalIntent(primary, intensity = 0.6, secondary = null, secondaryIntensity = 0) {
  if (!EMOTION_CATALOG[primary]) throw new Error(`Unknown primary emotion: ${primary}`);
  if (secondary && !EMOTION_CATALOG[secondary]) throw new Error(`Unknown secondary emotion: ${secondary}`);
  return {
    primary,
    intensity: clamp(Number(intensity) || 0, 0, 1),
    secondary,
    secondaryIntensity: secondary ? clamp(Number(secondaryIntensity) || 0, 0, 1) : 0
  };
}

/** Return a stable render description for UI/renderer adapters. */
export function resolveEmotionalIntent(intent) {
  const main = EMOTION_CATALOG[intent.primary];
  const secondary = intent.secondary ? EMOTION_CATALOG[intent.secondary] : null;
  const effects = [...main.effects];
  if (secondary && intent.secondaryIntensity >= 0.25) effects.push(...secondary.effects);
  return {
    primary: intent.primary,
    label: main.label,
    intensity: clamp(intent.intensity, 0, 1),
    secondary: intent.secondary,
    secondaryIntensity: clamp(intent.secondaryIntensity || 0, 0, 1),
    face: { ...main.face },
    effects: [...new Set(effects)],
    motion: main.motion,
    durationMs: main.durationMs
  };
}
