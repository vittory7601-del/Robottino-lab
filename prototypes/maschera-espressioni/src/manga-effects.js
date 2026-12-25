/**
 * Robottino Lab — Fase C: modular manga effect library (Betty, 25 Dec 2026).
 *
 * Original parametric SVG artwork drawn for Robottino: no system emoji, no
 * copied artwork, no text glyphs. Every effect is catalog data (label,
 * family, colour, anchor beside the face, size, rotation, speed, duration,
 * animation) plus an SVG builder that receives a quantity derived from the
 * emotional intensity, so stronger emotions show more/larger sub-marks.
 *
 * Rules enforced here, not left to callers:
 *  - closed catalog: unknown effect names throw;
 *  - anchors always beside the face, never over mask or mouth;
 *  - size/rotation/speed/duration/animation validated and clamped;
 *  - at most MAX_EFFECTS marks at once (mix/held included).
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const MAX_EFFECTS = 2;
export const EFFECT_ANIMATIONS = ['float', 'pop', 'pulse', 'shake', 'drift', 'spin', 'bounce'];

// --- Parametric SVG builders (viewBox 0 0 100 100, fill = currentColor) ---
const sparkleAt = (cx, cy, r) =>
  `<path d="M${cx} ${cy - r} C${cx + r * 0.16} ${cy - r * 0.28} ${cx + r * 0.28} ${cy - r * 0.16} ${cx + r} ${cy} C${cx + r * 0.28} ${cy + r * 0.16} ${cx + r * 0.16} ${cy + r * 0.28} ${cx} ${cy + r} C${cx - r * 0.16} ${cy + r * 0.28} ${cx - r * 0.28} ${cy + r * 0.16} ${cx - r} ${cy} C${cx - r * 0.28} ${cy - r * 0.16} ${cx - r * 0.16} ${cy - r * 0.28} ${cx} ${cy - r} Z"/>`;
const heartAt = (cx, cy, s) =>
  `<path transform="translate(${cx - 50 * s} ${cy - 46 * s}) scale(${s})" d="M50 84 C20 60 8 42 8 27 C8 13 19 4 31 4 C41 4 48 10 50 18 C52 10 59 4 69 4 C81 4 92 13 92 27 C92 42 80 60 50 84 Z"/>`;
const drop = shine =>
  `<path d="M50 4 C50 4 16 46 16 66 C16 84 31 96 50 96 C69 96 84 84 84 66 C84 46 50 4 50 4 Z"/>`
  + (shine ? '<path class="fx-shine" d="M34 62 C34 52 40 44 46 38 C40 48 38 55 38 64 Z"/>' : '');
const zAt = (x, y, s) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M18 14 L84 14 L84 28 L42 72 L84 72 L84 86 L16 86 L16 72 L58 28 L18 28 Z"/>`;

export const EFFECT_CATALOG = {
  heart: {
    label: 'Cuore', family: 'affetto', color: '#ff7eb6',
    anchor: { x: 0.84, y: 0.2 }, size: 1, rotation: -8, speed: 1, durationMs: 1600,
    animation: 'pulse', multi: true,
    svg: q => heartAt(46, 54, 0.92) + (q >= 2 ? heartAt(80, 22, 0.42) : '') + (q >= 3 ? heartAt(16, 18, 0.3) : '')
  },
  flower: {
    label: 'Fiorellino', family: 'affetto', color: '#f9a8d4',
    anchor: { x: 0.15, y: 0.22 }, size: 0.95, rotation: 6, speed: 0.85, durationMs: 1800,
    animation: 'spin', multi: false,
    svg: () => '<g>' + [0, 72, 144, 216, 288].map(a =>
      `<ellipse cx="50" cy="26" rx="15" ry="24" transform="rotate(${a} 50 50)"/>`).join('')
      + '<circle class="fx-core" cx="50" cy="50" r="13"/></g>'
  },
  'music-note': {
    label: 'Nota musicale', family: 'gioia', color: '#7ce4f7',
    anchor: { x: 0.85, y: 0.18 }, size: 0.95, rotation: 8, speed: 1.05, durationMs: 1500,
    animation: 'bounce', multi: true,
    svg: q => '<path d="M62 8 L62 62 C56 56 46 54 38 58 C27 64 24 78 32 86 C40 94 56 92 62 82 L62 30 L86 22 L86 54 C81 49 73 48 67 51 L67 62 C73 58 82 60 87 66 C92 73 89 84 81 88 C73 92 63 88 62 80 L62 8 Z"/>'
      + (q >= 3 ? sparkleAt(16, 20, 13) : '')
  },
  sparkles: {
    label: 'Scintille', family: 'gioia', color: '#ffe28a',
    anchor: { x: 0.15, y: 0.18 }, size: 1, rotation: 0, speed: 1.1, durationMs: 1400,
    animation: 'pulse', multi: true,
    svg: q => sparkleAt(50, 52, 40) + (q >= 2 ? sparkleAt(84, 18, 17) : '') + (q >= 3 ? sparkleAt(14, 84, 14) : '')
  },
  star: {
    label: 'Stellina', family: 'meraviglia', color: '#ffd93d',
    anchor: { x: 0.15, y: 0.17 }, size: 0.95, rotation: 10, speed: 1.1, durationMs: 1400,
    animation: 'spin', multi: true,
    svg: q => '<path d="M50 3 L61 37 L97 37 L68 58 L79 93 L50 71 L21 93 L32 58 L3 37 L39 37 Z"/>'
      + (q >= 3 ? sparkleAt(88, 84, 12) : '')
  },
  exclamation: {
    label: 'Esclamazione', family: 'sorpresa', color: '#ffe28a',
    anchor: { x: 0.15, y: 0.16 }, size: 1.05, rotation: -5, speed: 1.2, durationMs: 1200,
    animation: 'pop', multi: true,
    svg: q => '<path d="M42 6 L58 6 L55 62 L45 62 Z"/><circle cx="50" cy="84" r="9"/>'
      + (q >= 3 ? '<path d="M14 22 L22 20 L26 52 L19 53 Z"/><circle cx="22" cy="66" r="5"/>' : '')
  },
  question: {
    label: 'Punto interrogativo', family: 'confusione', color: '#ffe28a',
    anchor: { x: 0.85, y: 0.16 }, size: 1, rotation: 7, speed: 1, durationMs: 1500,
    animation: 'float', multi: true,
    svg: q => '<path d="M50 6 C68 6 82 18 82 34 C82 52 58 56 55 70 L54 78 L42 78 L43 66 C45 52 66 48 66 35 C66 26 59 20 50 20 C41 20 35 26 34 34 L19 31 C21 16 34 6 50 6 Z"/><circle cx="48" cy="92" r="7"/>'
      + (q >= 3 ? sparkleAt(12, 84, 11) : '')
  },
  spiral: {
    label: 'Spirale di confusione', family: 'confusione', color: '#c4b5fd',
    anchor: { x: 0.15, y: 0.2 }, size: 0.95, rotation: 0, speed: 0.9, durationMs: 1700,
    animation: 'spin', multi: false,
    svg: () => '<path class="fx-line" d="M50 50 m-6 0 a6 6 0 1 1 6 6 a13 13 0 1 1 -13 -13 a22 22 0 1 1 22 22 a33 33 0 1 1 -33 -33 a44 44 0 1 1 44 44"/>'
  },
  sweat: {
    label: 'Goccia di sudore', family: 'imbarazzo', color: '#7dd3fc',
    anchor: { x: 0.86, y: 0.3 }, size: 0.85, rotation: 12, speed: 1.15, durationMs: 1300,
    animation: 'drift', multi: true,
    svg: q => drop(true) + (q >= 3 ? '<path transform="translate(58 -6) scale(0.42)" d="M50 4 C50 4 16 46 16 66 C16 84 31 96 50 96 C69 96 84 84 84 66 C84 46 50 4 50 4 Z"/>' : '')
  },
  tear: {
    label: 'Lacrima', family: 'tristezza', color: '#93c5fd',
    anchor: { x: 0.15, y: 0.42 }, size: 0.7, rotation: -6, speed: 0.8, durationMs: 1800,
    animation: 'drift', multi: true,
    svg: q => drop(true) + (q >= 3 ? '<path transform="translate(-34 18) scale(0.45)" d="M50 4 C50 4 16 46 16 66 C16 84 31 96 50 96 C69 96 84 84 84 66 C84 46 50 4 50 4 Z"/>' : '')
  },
  cloud: {
    label: 'Nuvola', family: 'tristezza', color: '#a9c5e5',
    anchor: { x: 0.84, y: 0.18 }, size: 1, rotation: 0, speed: 0.65, durationMs: 2100,
    animation: 'drift', multi: false,
    svg: () => '<path d="M28 78 C14 78 6 68 6 57 C6 46 14 38 24 36 C27 22 39 12 53 12 C68 12 79 22 82 34 C91 37 96 45 96 55 C96 68 87 78 74 78 Z"/>'
  },
  'anger-mark': {
    label: 'Segno di rabbia', family: 'rabbia', color: '#ff6b6b',
    anchor: { x: 0.85, y: 0.17 }, size: 0.95, rotation: 0, speed: 1.25, durationMs: 1200,
    animation: 'shake', multi: false,
    svg: () => '<path d="M46 4 L54 4 L54 34 L84 14 L90 22 L62 44 L96 46 L96 56 L62 56 L88 80 L81 88 L54 66 L54 96 L46 96 L46 66 L19 88 L12 80 L38 56 L4 56 L4 46 L38 44 L10 22 L16 14 L46 34 Z"/>'
  },
  lightning: {
    label: 'Fulmine', family: 'rabbia', color: '#ffd93d',
    anchor: { x: 0.14, y: 0.2 }, size: 0.95, rotation: 6, speed: 1.3, durationMs: 1100,
    animation: 'shake', multi: true,
    svg: q => '<path d="M58 2 L20 56 L44 56 L36 98 L80 40 L54 40 Z"/>'
      + (q >= 3 ? '<path transform="translate(52 30) scale(0.45)" d="M58 2 L20 56 L44 56 L36 98 L80 40 L54 40 Z"/>' : '')
  },
  'sleep-z': {
    label: 'Z del sonno', family: 'stanchezza', color: '#a5b4fc',
    anchor: { x: 0.84, y: 0.16 }, size: 0.95, rotation: 6, speed: 0.7, durationMs: 2100,
    animation: 'float', multi: true,
    svg: q => zAt(-6, 34, 0.62) + (q >= 2 ? zAt(38, 6, 0.5) : '') + (q >= 3 ? zAt(66, -14, 0.36) : '')
  },
  ellipsis: {
    label: 'Puntini di pensiero', family: 'pensiero', color: '#c4b5fd',
    anchor: { x: 0.84, y: 0.22 }, size: 0.9, rotation: 0, speed: 0.85, durationMs: 1700,
    animation: 'pulse', multi: true,
    svg: q => '<circle cx="20" cy="58" r="11"/><circle cx="50" cy="46" r="13"/>'
      + (q >= 2 ? '<circle cx="80" cy="34" r="15"/>' : '')
  },
  'thought-bubble': {
    label: 'Nuvoletta di pensiero', family: 'pensiero', color: '#dcecff',
    anchor: { x: 0.84, y: 0.2 }, size: 1.05, rotation: 0, speed: 0.8, durationMs: 1900,
    animation: 'float', multi: false,
    svg: () => '<path d="M34 66 C20 66 10 56 10 44 C10 34 17 26 26 24 C29 12 41 5 54 7 C65 5 76 12 80 22 C89 25 94 33 93 43 C92 56 82 66 68 66 Z"/><circle cx="30" cy="80" r="7"/><circle cx="18" cy="93" r="4.5"/><circle class="fx-core" cx="38" cy="38" r="5"/><circle class="fx-core" cx="54" cy="38" r="5"/><circle class="fx-core" cx="70" cy="38" r="5"/>'
  },
  'attention-lines': {
    label: 'Linee di attenzione', family: 'attenzione', color: '#7ce4f7',
    anchor: { x: 0.14, y: 0.3 }, size: 0.95, rotation: 0, speed: 1.1, durationMs: 1300,
    animation: 'pop', multi: true,
    svg: q => '<path d="M84 50 L98 44 L96 56 Z"/><path d="M78 24 L94 12 L98 22 L84 34 Z"/><path d="M78 76 L94 88 L98 78 L84 66 Z"/>'
      + (q >= 3 ? '<path d="M62 8 L72 -2 L78 6 L68 17 Z"/><path d="M62 92 L72 102 L78 94 L68 83 Z"/>' : '')
  },
  'speech-bubble': {
    label: 'Fumetto', family: 'comunicazione', color: '#dcecff',
    anchor: { x: 0.84, y: 0.24 }, size: 1.05, rotation: 0, speed: 0.9, durationMs: 1600,
    animation: 'bounce', multi: false,
    svg: () => '<path d="M14 10 L86 10 C93 10 97 15 97 22 L97 58 C97 65 93 70 86 70 L46 70 L24 94 L28 70 L14 70 C7 70 3 65 3 58 L3 22 C3 15 7 10 14 10 Z"/><circle class="fx-core" cx="30" cy="40" r="6"/><circle class="fx-core" cx="50" cy="40" r="6"/><circle class="fx-core" cx="70" cy="40" r="6"/>'
  }
};

/** UI preview groups (Italian labels, catalog order). */
export const EFFECT_GROUPS = [
  ['Affetto e gioia', ['heart', 'flower', 'music-note', 'sparkles', 'star']],
  ['Sorpresa e confusione', ['exclamation', 'question', 'spiral']],
  ['Tristezza e imbarazzo', ['tear', 'cloud', 'sweat']],
  ['Rabbia e stanchezza', ['anger-mark', 'lightning', 'sleep-z']],
  ['Pensiero e comunicazione', ['ellipsis', 'thought-bubble', 'attention-lines', 'speech-bubble']]
];

export const DEFAULT_EFFECT_CONTROLS = {
  enabled: true, sizeScale: 1, speedScale: 1, fadeMs: 350
};

export const EFFECT_CONTROL_LIMITS = {
  sizeScale: { min: 0.5, max: 1.8, fallback: 1 },
  speedScale: { min: 0.25, max: 3, fallback: 1 },
  fadeMs: { min: 0, max: 3000, fallback: 350 }
};

function clampControl(value, { min, max, fallback }) {
  const number = Number(value);
  return Number.isFinite(number) ? clamp(number, min, max) : fallback;
}

/** Validate global effect controls; invalid values fall back, never throw. */
export function normalizeEffectControls(controls = {}) {
  const source = controls && typeof controls === 'object' ? controls : {};
  return {
    enabled: source.enabled !== false,
    sizeScale: clampControl(source.sizeScale ?? DEFAULT_EFFECT_CONTROLS.sizeScale, EFFECT_CONTROL_LIMITS.sizeScale),
    speedScale: clampControl(source.speedScale ?? DEFAULT_EFFECT_CONTROLS.speedScale, EFFECT_CONTROL_LIMITS.speedScale),
    fadeMs: Math.round(clampControl(source.fadeMs ?? DEFAULT_EFFECT_CONTROLS.fadeMs, EFFECT_CONTROL_LIMITS.fadeMs))
  };
}

export function resolveEffectName(name) {
  const key = String(name ?? '').trim().toLowerCase();
  return EFFECT_CATALOG[key] ? key : null;
}

/** Quantity of sub-marks: delicate 1, clear 2, intense 3 (multi effects). */
export function effectQuantity(intensity, multi = true) {
  if (!multi) return 1;
  return intensity < 0.35 ? 1 : intensity < 0.75 ? 2 : 3;
}

function clampAnchor(anchor, fallback) {
  const x = Number(anchor?.x);
  const y = Number(anchor?.y);
  const safeX = Number.isFinite(x) ? x : fallback.x;
  // Beside the face, never over mask/mouth: force into the side bands.
  const sideX = safeX < 0.5 ? clamp(safeX, 0.08, 0.2) : clamp(safeX, 0.8, 0.92);
  return {
    x: sideX,
    y: clamp(Number.isFinite(y) ? y : fallback.y, 0.08, 0.55)
  };
}

/**
 * Resolve one catalog effect into a render descriptor. Overrides are
 * validated/clamped (position beside face, size, rotation, speed, duration,
 * animation from the closed set); unknown names throw.
 */
export function resolveEffectDescriptor(name, { intensity = 0.6, controls = null, overrides = null } = {}) {
  const key = resolveEffectName(name);
  if (!key) throw new Error(`Unknown manga effect: ${name}`);
  const effect = EFFECT_CATALOG[key];
  const level = clamp(Number(intensity) || 0, 0, 1);
  const global = normalizeEffectControls(controls ?? {});
  const own = overrides && typeof overrides === 'object' ? overrides : {};
  const quantity = effectQuantity(level, effect.multi);
  const size = clamp(
    (Number.isFinite(Number(own.size)) ? Number(own.size) : effect.size * (0.55 + level * 0.75))
      * global.sizeScale,
    0.3, 2.2
  );
  const speed = clamp(
    (Number.isFinite(Number(own.speed)) ? Number(own.speed) : effect.speed * (0.8 + level * 0.5))
      * global.speedScale,
    0.1, 4
  );
  return {
    name: key,
    label: effect.label,
    family: effect.family,
    color: effect.color,
    svg: effect.svg(quantity),
    quantity,
    anchor: clampAnchor(own.anchor, effect.anchor),
    size,
    rotation: clamp(Number.isFinite(Number(own.rotation)) ? Number(own.rotation) : effect.rotation, -45, 45),
    speed,
    durationMs: Math.round(clamp(
      Number.isFinite(Number(own.durationMs)) ? Number(own.durationMs) : effect.durationMs,
      300, 6000
    )),
    fadeMs: global.fadeMs,
    animation: EFFECT_ANIMATIONS.includes(own.animation) ? own.animation : effect.animation,
    intensity: level
  };
}

/**
 * Descriptors for an emotion/mix/held combination: quantity follows
 * intensity (0 = none, delicate = one mark, clear = up to MAX_EFFECTS),
 * duplicates removed, order preserved (one per emotion first upstream).
 */
export function effectDescriptorsFor(names, intensity, controls = null, overridesByName = null) {
  const global = normalizeEffectControls(controls ?? {});
  if (!global.enabled) return [];
  const level = clamp(Number(intensity) || 0, 0, 1);
  const count = level <= 0.02 ? 0 : level < 0.35 ? 1 : MAX_EFFECTS;
  return [...new Set(names)].slice(0, count).map(name =>
    resolveEffectDescriptor(name, {
      intensity: level,
      controls: global,
      overrides: overridesByName?.[name] ?? null
    }));
}
