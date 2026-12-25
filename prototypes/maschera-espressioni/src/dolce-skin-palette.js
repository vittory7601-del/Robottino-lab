// Dolce skin palette (Betty, 25 Dec 2026): selectable/loadable skin
// tones for the Dolce face surface. Betty chose the Medio skin tone as
// the default on 25 Dec 2026; a chosen palette only recolours the face plate surface and
// harmonises nose/blush. Hair, eyes, mouth shapes and identity stay.
export const DOLCE_SKIN_STORAGE_KEY = 'robottino-lab-dolce-skin-v1';

export const DOLCE_SKIN_PRESETS = Object.freeze([
  Object.freeze({ id: 'default', label: 'Blu originale', face: '#1447c8', blush: '#f49ac1', nose: '#f49ac1' }),
  Object.freeze({ id: 'porcellana', label: 'Porcellana', face: '#ffe0bd', blush: '#f6a6b2', nose: '#e88ca0' }),
  Object.freeze({ id: 'chiaro', label: 'Chiaro', face: '#f1c27d', blush: '#e58e8e', nose: '#d9777f' }),
  Object.freeze({ id: 'medio-chiaro', label: 'Medio chiaro', face: '#e0ac69', blush: '#d9776f', nose: '#c65f63' }),
  Object.freeze({ id: 'medio', label: 'Medio', face: '#c68642', blush: '#b85c58', nose: '#a84f52', isDefault: true }),
  Object.freeze({ id: 'dorato', label: 'Dorato', face: '#a9744f', blush: '#9c554e', nose: '#8f484c' }),
  Object.freeze({ id: 'scuro', label: 'Scuro', face: '#8d5524', blush: '#7e463f', nose: '#713c3d' }),
  Object.freeze({ id: 'ebano', label: 'Ebano', face: '#5c3836', blush: '#6e403f', nose: '#5f3438' })
]);

export const DEFAULT_DOLCE_SKIN = DOLCE_SKIN_PRESETS.find(preset => preset.id === 'medio');

export function normalizeHexColor(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  const short = text.match(/^#([0-9a-f]{3})$/);
  if (short) return `#${[...short[1]].map(ch => ch + ch).join('')}`;
  return /^#[0-9a-f]{6}$/.test(text) ? text : null;
}

function channels(hex) {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return [1, 3, 5].map(index => parseInt(normalized.slice(index, index + 2), 16));
}

export function mixHexColors(first, second, amount = 0.5) {
  const a = channels(first), b = channels(second);
  if (!a || !b) return null;
  const t = Math.max(0, Math.min(1, Number(amount) || 0));
  return `#${a.map((value, index) => Math.round(value + (b[index] - value) * t)
    .toString(16).padStart(2, '0')).join('')}`;
}

export function makeDolceSkinPalette({ id = 'personalizzato', label = 'Personalizzato', face, blush, nose } = {}) {
  const faceColor = normalizeHexColor(face);
  if (!faceColor) return null;
  return Object.freeze({
    id: String(id || 'personalizzato').slice(0, 48),
    label: String(label || 'Personalizzato').slice(0, 48),
    face: faceColor,
    blush: normalizeHexColor(blush) || mixHexColors(faceColor, '#f472b6', 0.42),
    nose: normalizeHexColor(nose) || mixHexColors(faceColor, '#e11d48', 0.34),
    isDefault: id === 'medio' && faceColor === '#c68642'
  });
}

export function dolceSkinPreset(id) {
  return DOLCE_SKIN_PRESETS.find(preset => preset.id === id) || DEFAULT_DOLCE_SKIN;
}

// Accepts a small local palette file: JSON array/object, CSS variables,
// or plain text containing hex colours. Files stay on the device; only
// validated #rgb/#rrggbb values are turned into selectable swatches.
export function parseDolceSkinPaletteFile(text, max = 12) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const palettes = [];
  const seen = new Set();
  const add = candidate => {
    const palette = makeDolceSkinPalette(candidate);
    if (!palette || seen.has(palette.face) || palettes.length >= max) return;
    seen.add(palette.face);
    palettes.push(palette);
  };
  try {
    const parsed = JSON.parse(text);
    const entries = Array.isArray(parsed) ? parsed
      : Array.isArray(parsed?.palette) ? parsed.palette
      : Array.isArray(parsed?.colors) ? parsed.colors : [parsed];
    entries.forEach((entry, index) => {
      if (typeof entry === 'string') {
        add({ id: `caricata-${index + 1}`, label: `Caricata ${index + 1}`, face: entry });
      } else if (entry && typeof entry === 'object') {
        add({
          id: entry.id || `caricata-${index + 1}`,
          label: entry.label || entry.name || `Caricata ${index + 1}`,
          face: entry.face || entry.skin || entry.color || entry.hex,
          blush: entry.blush || entry.cheek,
          nose: entry.nose
        });
      }
    });
    if (palettes.length) return palettes;
  } catch { /* fall through to hex extraction */ }
  const hexes = text.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || [];
  hexes.forEach((face, index) => add({
    id: `caricata-${index + 1}`, label: `Caricata ${index + 1}`, face
  }));
  return palettes;
}

export function serializeDolceSkinPalette(palette) {
  const normalized = makeDolceSkinPalette(palette);
  return normalized ? JSON.stringify(normalized) : null;
}

export function parseStoredDolceSkinPalette(text) {
  if (!text) return DEFAULT_DOLCE_SKIN;
  try {
    const parsed = JSON.parse(text);
    if (parsed?.id && DOLCE_SKIN_PRESETS.some(preset => preset.id === parsed.id)) {
      return dolceSkinPreset(parsed.id);
    }
    return makeDolceSkinPalette(parsed) || DEFAULT_DOLCE_SKIN;
  } catch {
    return DEFAULT_DOLCE_SKIN;
  }
}
