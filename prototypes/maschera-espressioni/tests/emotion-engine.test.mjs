import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMOTION_CATALOG, EFFECT_CATALOG, MAX_EFFECTS,
  createEmotionalIntent, resolveEmotionalIntent, resolveEmotionalState,
  resolveEmotionName, EMOTION_SYNONYMS,
  MIXED_PRESETS, ANTI_CONTRADICTION_NOTES,
  normalizeMixWeights, normalizeTimingControls,
  createMixedIntent, resolveMixedIntent
} from '../src/emotion-engine.js';
import {
  NEUTRAL_POSE, makePose, clampPose, applyIntensity, interpolatePose,
  blendPoses, createTransition, sampleTransition, blinkEnvelope, clampGaze,
  mouthRenderParams, MOUTH_D_START, MOUTH_D_FULL, mouthInsideMask, mouthExtents, MASK_PLATE_BOUNDS,
  eyelashRenderParams, donutEyeRenderParams, dolceLidRenderParams,
  DOLCE_EYE_SCALE, DOLCE_EYE_BASE, dolceEyeRenderParams,
  noseRenderParams, NOSE_Y, MOUTH_Y, blinkCalibrationParams, simpleEyeRenderParams, dampFactor, browRenderParams,
  speakingMouthParams, dolceMouthRenderParams
} from '../src/face-pose.js';
import {
  EFFECT_GROUPS, EFFECT_ANIMATIONS, normalizeEffectControls,
  resolveEffectDescriptor, effectDescriptorsFor, effectQuantity
} from '../src/manga-effects.js';
import { AI_CONTRACT_VERSION, AI_CONTRACT_SCHEMA, AI_CONTRACT_EXAMPLES, AI_CONTRACT_PROMPT, validateAIEmotionContract, resolveAIEmotionContract } from '../src/ai-contract.js';

const FASE_B = ['gioia', 'entusiasmo', 'tenerezza', 'affetto', 'tristezza',
  'delusione', 'rabbia', 'frustrazione', 'paura', 'preoccupazione', 'sorpresa',
  'meraviglia', 'curiosita', 'interesse', 'confusione', 'dubbio',
  'concentrazione', 'pensiero', 'noia', 'sonnolenza', 'orgoglio',
  'soddisfazione', 'imbarazzo', 'timidezza'];

test('catalogo completo: neutro + 6 esistenti + 24 emozioni Fase B con tempi', () => {
  assert.equal(Object.keys(EMOTION_CATALOG).length, 31);
  for (const name of ['neutro', 'felice', 'calmo', 'sorpreso', 'triste',
    'ascolta', 'parla', ...FASE_B]) assert.ok(EMOTION_CATALOG[name], name);
  for (const entry of Object.values(EMOTION_CATALOG)) {
    assert.ok(entry.timing.transitionMs > 0);
    assert.ok(entry.timing.blinkIntervalMs[0] < entry.timing.blinkIntervalMs[1]);
    assert.ok(entry.pose && typeof entry.pose === 'object');
  }
  assert.equal(EMOTION_CATALOG.ascolta.kind, 'action');
  assert.equal(EMOTION_CATALOG.parla.kind, 'action');
});

test('intensità 0/50/100 interpola neutro -> posa su tutti i canali', () => {
  const full = makePose(EMOTION_CATALOG.felice.pose);
  assert.deepEqual(applyIntensity(full, 0), clampPose(NEUTRAL_POSE));
  const half = applyIntensity(full, 0.5);
  assert.ok(Math.abs(half.mouth.curve - (NEUTRAL_POSE.mouth.curve + full.mouth.curve) / 2) < 1e-9);
  assert.ok(half.cheek.blush > 0 && half.cheek.blush < full.cheek.blush);
  assert.deepEqual(applyIntensity(full, 1), full);
  const resolved0 = resolveEmotionalIntent(createEmotionalIntent('felice', 0));
  assert.equal(resolved0.effectDescriptors.length, 0);
  const resolved100 = resolveEmotionalIntent(createEmotionalIntent('felice', 1));
  assert.equal(resolved100.effectDescriptors.length, MAX_EFFECTS);
  assert.ok(resolved100.effectDescriptors[0].size > resolveEmotionalIntent(createEmotionalIntent('felice', 0.4)).effectDescriptors[0].size);
});

test('clamp: valori fuori range e sopracciglia anti-confusione', () => {
  const pose = clampPose(makePose({
    eyeL: { open: 99, width: -3 },
    browL: { thickness: 2, length: 5, gap: 0 },
    mouth: { curve: 7 }, gaze: { x: 9, y: -9 }
  }));
  assert.equal(pose.eyeL.open, 1.5);
  assert.equal(pose.eyeL.width, 0.55);
  assert.ok(pose.browL.thickness <= 0.35, 'sopracciglio mai spesso come un occhio');
  assert.ok(pose.browL.length <= 1.15);
  assert.ok(pose.browL.gap >= 0.7, 'distanza minima dall occhio');
  assert.equal(pose.mouth.curve, 1);
  assert.deepEqual(clampGaze(9, -9), { x: 1, y: -1 });
  assert.equal(clampPose({ eyeL: { open: Number.NaN } }).eyeL.open, 1.5 - 0.5);
});

test('miscela due pose: pesi normalizzati e anti-contraddizione', () => {
  const happy = makePose(EMOTION_CATALOG.felice.pose);
  const sad = makePose(EMOTION_CATALOG.triste.pose);
  const mixed = blendPoses(happy, 70, sad, 30);
  assert.ok(mixed.mouth.curve > 0, 'bocca segue emozione dominante, non si appiattisce');
  assert.ok(mixed.cheek.blush > sad.cheek.blush && mixed.cheek.blush < happy.cheek.blush);
  assert.equal(mixed.eyelid.heaviness, sad.eyelid.heaviness);
  const reversed = blendPoses(happy, 30, sad, 70);
  assert.ok(reversed.mouth.curve < 0);
  assert.deepEqual(blendPoses(happy, 0, sad, 0), makePose());
  const viaIntent = resolveEmotionalIntent(createEmotionalIntent('felice', 1, 'triste', 0.5));
  assert.ok(viaIntent.pose.mouth.curve > 0);
});

test('precedenza Parla/Ascolta: azioni held sopra la baseline', () => {
  const listening = resolveEmotionalState({ emotion: 'felice', action: 'ascolta', intensity: 1 });
  assert.equal(listening.action, 'ascolta');
  assert.equal(listening.baseline, 'felice');
  assert.ok(listening.pose.cheek.blush > 0, 'baseline felice resta leggibile');
  const speaking = resolveEmotionalState({ emotion: 'triste', action: 'parla', intensity: 1 });
  assert.equal(speaking.action, 'parla');
  assert.ok(speaking.pose.mouth.open >= 0.45, 'prontezza parla sopra baseline triste');
  assert.ok(speaking.pose.mouth.curve < -0.6,
    'Parla conserva curvatura triste, niente sorrisetto imposto');
  const both = resolveEmotionalIntent(createEmotionalIntent('parla', 1, 'ascolta', 1, 'felice'));
  assert.equal(both.action, 'parla');
});

test('effetti pilota parametrici con grafica propria, max due, fuori dal volto', () => {
  for (const name of ['heart', 'question', 'sweat']) {
    const effect = EFFECT_CATALOG[name];
    assert.ok(effect.svg(1).includes('<path'), `${name} ha SVG proprio`);
    assert.ok(!effect.glyph, `${name} non usa emoji/glyph di sistema`);
    assert.ok(effect.anchor.x < 0.25 || effect.anchor.x > 0.75, `${name} accanto al volto`);
    for (const key of ['size', 'rotation', 'speed', 'durationMs']) assert.ok(key in effect);
  }
  const resolved = resolveEmotionalIntent(createEmotionalIntent('sorpreso', 1));
  assert.ok(resolved.effectDescriptors.length <= MAX_EFFECTS);
});

test('transizioni posa->posa con durata/easing e ritorno al neutro', () => {
  const from = makePose(EMOTION_CATALOG.sorpreso.pose);
  const transition = createTransition(from, NEUTRAL_POSE,
    { now: 1000, durationMs: 400, easing: 'snap' });
  assert.deepEqual(sampleTransition(transition, 1000), from);
  const mid = sampleTransition(transition, 1200);
  assert.ok(mid.eyeL.open < from.eyeL.open && mid.eyeL.open > NEUTRAL_POSE.eyeL.open);
  assert.deepEqual(sampleTransition(transition, 5000), clampPose(NEUTRAL_POSE));
  assert.equal(blinkEnvelope(0), 0);
  assert.ok(Math.abs(blinkEnvelope(0.5) - 1) < 1e-9);
  assert.deepEqual(interpolatePose(from, NEUTRAL_POSE, 2), clampPose(NEUTRAL_POSE));
});

test('intenti non validi rifiutati, intensità clampata', () => {
  assert.throws(() => createEmotionalIntent('inesistente'));
  assert.equal(createEmotionalIntent('felice', 5).intensity, 1);
  assert.equal(createEmotionalIntent('felice', -2).intensity, 0);
});

test('ogni emozione Fase B: posa riconoscibile, clamp e sopracciglia sicure', () => {
  const signatures = new Set();
  for (const name of [...FASE_B, 'felice', 'calmo', 'sorpreso', 'triste']) {
    const resolved = resolveEmotionalIntent(createEmotionalIntent(name, 1));
    const pose = resolved.pose;
    assert.ok(pose.browL.thickness <= 0.35 && pose.browR.thickness <= 0.35, name);
    assert.ok(pose.browL.gap >= 0.7 && pose.browR.gap >= 0.7, name);
    assert.ok(resolved.effectDescriptors.length <= MAX_EFFECTS, name);
    for (const effect of resolved.effectDescriptors) {
      assert.ok(effect.anchor.x < 0.3 || effect.anchor.x > 0.7, `${name}/${effect.name} accanto al volto`);
    }
    // Distinct facial signature, not only colour/brightness.
    const signature = [pose.eyeL.open, pose.eyeL.arc, pose.browL.innerTilt,
      pose.mouth.curve, pose.mouth.open, pose.cheek.blush, pose.head.tilt,
      pose.head.pitch, pose.gaze.x, pose.gaze.y]
      .map(v => v.toFixed(2)).join('|');
    assert.ok(!signatures.has(signature), `posa duplicata: ${name}`);
    signatures.add(signature);
    const half = resolveEmotionalIntent(createEmotionalIntent(name, 0.5));
    assert.ok(Math.abs(half.pose.mouth.curve) <= Math.abs(pose.mouth.curve) + 0.2, name);
  }
});

test('sinonimi dichiarati e nomi con accenti risolti al canonico', () => {
  assert.equal(resolveEmotionName('Curiosità'), 'curiosita');
  assert.equal(resolveEmotionName('felicità'), 'gioia');
  assert.equal(resolveEmotionName('stupore'), 'sorpresa');
  assert.equal(resolveEmotionName('malinconia'), 'tristezza');
  assert.equal(resolveEmotionName('inesistente'), null);
  for (const target of Object.values(EMOTION_SYNONYMS)) assert.ok(EMOTION_CATALOG[target]);
  const intent = createEmotionalIntent('felicità', 1);
  assert.equal(intent.primary, 'gioia');
  assert.equal(resolveEmotionalIntent(intent).label, 'Gioia');
});

test('miscela e intensità funzionano anche per le nuove emozioni', () => {
  const mixed = resolveEmotionalIntent(createEmotionalIntent('gioia', 0.7, 'sorpresa', 0.6));
  assert.ok(mixed.pose.mouth.curve > 0);
  assert.ok(mixed.effectDescriptors.length <= MAX_EFFECTS);
  const calm = resolveEmotionalIntent(createEmotionalIntent('rabbia', 0));
  assert.deepEqual(calm.pose, clampPose(NEUTRAL_POSE));
});


test('bocca A+B: arco base, D solo aperture forti, passaggio continuo', () => {
  // A base: closed/small openings stay on the thin arc.
  const rest = mouthRenderParams({ curve: 0.9, open: 0.08, width: 1.1 });
  assert.equal(rest.dAmount, 0);
  assert.ok(rest.arcAmount > 0.99);
  assert.equal(mouthRenderParams({ curve: 0.9, open: MOUTH_D_START }).dAmount, 0);
  // B: strong openings cross-fade to the D, full at MOUTH_D_FULL.
  const mid = mouthRenderParams({ curve: 0.95, open: 0.6 });
  assert.ok(mid.dAmount > 0 && mid.dAmount < 1, 'passaggio continuo, niente scatto');
  assert.ok(Math.abs(mid.arcAmount + mid.dAmount - 1) < 1e-9);
  const full = mouthRenderParams({ curve: 1, open: MOUTH_D_FULL });
  assert.equal(full.dAmount, 1);
  assert.equal(full.arcAmount, 0);
  assert.ok(full.tongueAmount > 0, 'linguetta solo con D aperta');
  // Catalog strong openings reach the D at full intensity.
  for (const name of ['gioia', 'entusiasmo']) {
    const pose = makePose(EMOTION_CATALOG[name].pose);
    assert.ok(mouthRenderParams(pose.mouth).dAmount > 0, name);
  }
  const parla = makePose(EMOTION_CATALOG.parla.pose);
  assert.equal(parla.mouth.curve, 0, 'azione Parla neutra: curvatura dalla baseline');
  assert.ok(mouthRenderParams({ curve: 0.7, open: 0.9 }).dAmount > 0.9,
    'apertura forte positiva diventa D');
  // Frown and O never become a D; O is its own outline amount.
  assert.equal(mouthRenderParams({ curve: -0.8, open: 0.9 }).dAmount, 0);
  const o = mouthRenderParams({ curve: 0, open: 0.9, oShape: 1 });
  assert.equal(o.dAmount, 0);
  assert.ok(o.oAmount > 0.9 && o.arcAmount < 0.1);
  // Out-of-range values are clamped, never trusted.
  const clamped = mouthRenderParams({ curve: 9, open: 9, width: 9 });
  assert.equal(clamped.curve, 1);
  assert.equal(clamped.open, 1);
  assert.equal(clamped.width, 1.5);
});


test('bocca sempre dentro la maschera, anche D piena e Parla', () => {
  for (const [name, entry] of Object.entries(EMOTION_CATALOG)) {
    const pose = makePose(entry.pose);
    assert.ok(mouthInsideMask(pose.mouth), `${name} intensità 100`);
    assert.ok(mouthInsideMask(pose.mouth, 1), `${name} apertura massima`);
  }
  // Extreme parameters are clamped inside the plate with margin.
  const extreme = { curve: 1, open: 1, width: 1.5, asymmetry: 1, y: -0.6, oShape: 0 };
  assert.ok(mouthInsideMask(extreme, 1));
  const e = mouthExtents(extreme, 1);
  assert.ok(e.bottom >= MASK_PLATE_BOUNDS.bottom + MASK_PLATE_BOUNDS.margin);
  assert.ok(e.right <= MASK_PLATE_BOUNDS.right - MASK_PLATE_BOUNDS.margin);
});

test('ciglia piccole: discrete a occhi aperti, leggibili a occhi chiusi', () => {
  const pose = makePose(EMOTION_CATALOG.felice.pose);
  assert.ok(pose.eyelashes.amount > NEUTRAL_POSE.eyelashes.amount);
  const open = eyelashRenderParams(pose.eyelashes, 0, 'viso', true);
  const closed = eyelashRenderParams(pose.eyelashes, 1, 'viso', true);
  assert.ok(open.visible && closed.visible);
  assert.ok(open.opacity < 0.25, 'a occhi aperti solo un accenno');
  assert.ok(closed.opacity > open.opacity * 2.5, 'a occhi chiusi leggibili');
  assert.ok(closed.lengthScale > open.lengthScale, 'si dispiegano chiudendo');
  assert.ok(closed.tipLift < open.tipLift, 'punte calano a occhio chiuso');
  // Dolce slightly more evident than Con viso; Semplice has none.
  assert.ok(eyelashRenderParams(pose.eyelashes, 1, 'dolce', true).opacity
    > closed.opacity);
  assert.equal(eyelashRenderParams(pose.eyelashes, 1, 'classica', true).visible, false);
  // Toggle off hides them in every mode.
  assert.equal(eyelashRenderParams(pose.eyelashes, 1, 'dolce', false).visible, false);
  // Clamps: extreme parameters never become brows or second eyes.
  const extreme = clampPose({ eyelashes: { amount: 9, length: 9, curl: 9 } });
  assert.equal(extreme.eyelashes.amount, 1.15);
  assert.equal(extreme.eyelashes.length, 1.25);
  assert.equal(extreme.eyelashes.curl, 1);
  const params = eyelashRenderParams(extreme.eyelashes, 9, 'dolce', true);
  assert.ok(params.opacity <= 0.95 && params.lengthScale <= 1.35);
  assert.ok(params.thicknessScale <= 1.15);
  // Closed-eye emotions carry stronger lashes than neutral.
  for (const name of ['calmo', 'sonnolenza', 'tenerezza', 'affetto']) {
    assert.ok(makePose(EMOTION_CATALOG[name].pose).eyelashes.amount
      > NEUTRAL_POSE.eyelashes.amount, name);
  }
  // Blend/intensity keep the channel finite and clamped.
  const mixed = blendPoses(pose, 60, makePose(EMOTION_CATALOG.sonnolenza.pose), 40);
  assert.ok(mixed.eyelashes.amount >= 0 && mixed.eyelashes.amount <= 1.15);
});

test('occhi ciambella Con viso: anello con foro, blink chiude, sorpresa ingrandisce', () => {
  const open = donutEyeRenderParams({ open: 1, width: 1, height: 1 }, 0, { thickness: 1, hole: 1 });
  assert.ok(open.scaleY > 0.9 && open.holeScale > 0.8, 'anello aperto con foro scuro');
  assert.ok(open.pupilOpacity > 0.9 && open.pupilTravel > 0.01, 'pupilla nel foro segue sguardo');
  const blink = donutEyeRenderParams({ open: 1, width: 1, height: 1 }, 1, { thickness: 1, hole: 1 });
  assert.ok(blink.scaleY < 0.12 && blink.closedLine, 'blink schiaccia in linea chiusa');
  assert.equal(blink.pupilOpacity, 0);
  const surprise = donutEyeRenderParams({ open: 1.3, width: 1.1, height: 1.35 }, 0, {});
  assert.ok(surprise.scaleY > open.scaleY * 1.4, 'sorpresa ciambelle più grandi');
  // Clamps: ring never fills its hole nor disappears.
  const extreme = clampPose({ eyeRing: { thickness: 9, hole: 9 } });
  assert.equal(extreme.eyeRing.thickness, 1.45);
  assert.equal(extreme.eyeRing.hole, 1.3);
  const params = donutEyeRenderParams({ open: 9, width: 9, height: 9 }, 9, extreme.eyeRing);
  assert.ok(params.scaleX <= 1.65 && params.tubeScale <= 1.45 && params.holeScale <= 1.3);
});

test('palpebra Dolce Monster: fattori smorzati, solo sopra delicata, basso schiaccia leggermente', () => {
  const open = dolceLidRenderParams(0, 0);
  assert.ok(open.upperCoverage >= 0.04 && open.upperCoverage <= 0.14,
    'aperte: piega delicata, non calotta');
  assert.equal(open.lowerCoverage, 0, 'niente palpebra inferiore');
  assert.equal(open.lowerSquash, 0, 'aperte: basso occhio non schiacciato');
  assert.ok(open.foldOpacity > 0.25 && open.foldOpacity <= 0.42, 'piega anime sottile delicata da aperte');
  const blink = dolceLidRenderParams(1, 0);
  assert.ok(blink.upperCoverage > 0.65 && blink.upperCoverage <= 0.84,
    'blink: palpebra superiore chiude pulita, mai ovale rosa pieno');
  assert.equal(blink.lowerCoverage, 0, 'blink: niente calotta sotto');
  assert.ok(blink.lowerSquash > 0.1 && blink.lowerSquash <= 0.16,
    'chiudendo il basso occhio schiaccia leggermente, clampato');
  assert.ok(blink.irisDim < open.irisDim);
  const sleepy = dolceLidRenderParams(0, 1);
  assert.ok(sleepy.upperCoverage > 0.5, 'pesantezza Sonnolenza abbassa la palpebra');
  assert.ok(sleepy.lowerSquash > 0 && sleepy.lowerSquash < blink.lowerSquash);
  const half = dolceLidRenderParams(0.5, 0);
  assert.ok(half.upperCoverage > open.upperCoverage
    && half.upperCoverage < blink.upperCoverage, 'passaggio continuo');
  assert.ok(half.lowerSquash > open.lowerSquash
    && half.lowerSquash < blink.lowerSquash, 'schiacciamento proporzionale');
  const extreme = dolceLidRenderParams(9, 9);
  assert.ok(extreme.upperCoverage <= 0.84 && extreme.lowerSquash <= 0.16
    && extreme.lowerCoverage === 0, 'clamp estremi');
  // Dolce brows use the shared brow channels, clamped thin and short.
  const angry = makePose(EMOTION_CATALOG.rabbia.pose);
  assert.ok(angry.browL.thickness <= 0.35 && angry.browL.length <= 1.15);
  assert.ok(angry.browL.innerTilt !== NEUTRAL_POSE.browL.innerTilt,
    'sopracciglia Dolce si animano con le emozioni');
  // Monster-style damped coverage factors (Betty, Adafruit spunto).
  assert.equal(open.upperFactor, 0);
  assert.equal(blink.upperFactor, 1);
  assert.ok(blink.lowerFactor > 0 && blink.lowerFactor <= 0.35,
    'fattore sotto solo interno, mai calotta');
  assert.equal(blink.lowerCoverage, 0, 'nessuna copertura visibile sotto');
  let factor = 0;
  for (let i = 0; i < 30; i += 1) factor = dampFactor(factor, 1, 0.30);
  assert.ok(factor > 0.99 && factor <= 1, 'smorzamento converge fluido');
  assert.ok(dampFactor(0, 1, 0.30) < 0.5, 'niente scatto immediato');
  assert.equal(dampFactor(9, -9), dampFactor(1, 0));
});

test('naso piccolo triangolare: più piccolo del vecchio ovale, dentro la maschera', () => {
  const nose = noseRenderParams({ scale: 1, point: 1 });
  assert.ok(nose.halfWidth < 0.042, 'più stretto del vecchio naso ovale');
  assert.ok(nose.topY - nose.tipY < 0.07, 'più basso del vecchio naso ovale');
  assert.ok(nose.tipY < 0 && nose.topY > 0, 'triangolo con punta in basso');
  const round = noseRenderParams({ scale: 1, point: 0 });
  assert.ok(round.tipY > nose.tipY, 'point 0 più rotondo, point 1 più triangolare');
  const extreme = clampPose({ nose: { scale: 9, point: 9 } });
  assert.equal(extreme.nose.scale, 1.15);
  assert.equal(extreme.nose.point, 1);
  const big = noseRenderParams(extreme.nose);
  assert.ok(big.halfWidth < 0.04 && big.topY - big.tipY < 0.08,
    'anche al massimo resta piccolo e dentro la maschera');
});

test('occhi Semplice RoboEyes: tagli palpebra, emozioni, blink, clamp', () => {
  const params = (name, closure = 0, side = 'L') => {
    const pose = makePose(EMOTION_CATALOG[name].pose);
    return simpleEyeRenderParams(pose[`eye${side}`], pose[`brow${side}`],
      pose[`simpleEye${side}`], closure, pose.eyelid.heaviness);
  };
  const neutro = params('neutro');
  assert.ok(neutro.top < 0.1 && neutro.bottom < 0.1, 'neutro: occhi aperti puliti');
  assert.ok(neutro.radius >= 0.3 && neutro.radius < 0.8, 'neutro: rettangolo arrotondato');
  const felice = params('felice');
  assert.ok(felice.bottom > neutro.bottom + 0.25 && felice.curve > 0.7,
    'felice: taglio basso curvo, mezzaluna');
  const rabbia = params('rabbia');
  assert.ok(rabbia.topTilt > 0.7 && rabbia.top > neutro.top,
    'rabbia: taglio superiore diagonale, interno basso');
  const triste = params('triste');
  assert.ok(triste.topTilt < -0.7, 'triste: diagonale opposta, interno alto');
  const sonno = params('sonnolenza');
  assert.ok(sonno.top > 0.28 && Math.abs(sonno.topTilt) < 0.45,
    'sonnolenza: taglio orizzontale pesante');
  const sorpresa = params('sorpresa');
  assert.ok(sorpresa.radius > 0.9 && sorpresa.scaleY > neutro.scaleY,
    'sorpresa: più grandi e rotondi');
  const curiositaL = params('curiosita', 0, 'L');
  const curiositaR = params('curiosita', 0, 'R');
  assert.ok(curiositaR.top > curiositaL.top + 0.15, 'curiosità: asimmetria leggera');
  const blink = params('neutro', 1);
  assert.ok(blink.closedLine && blink.scaleY < neutro.scaleY * 0.25,
    'blink: tagli si incontrano, linea chiusa');
  const winkL = params('neutro', 1, 'L');
  const winkR = params('neutro', 0, 'R');
  assert.ok(winkL.closedLine && !winkR.closedLine, 'wink: un occhio solo');
  const extreme = clampPose({ simpleEyeL: { top: 9, topTilt: 9, radius: 9 } });
  assert.equal(extreme.simpleEyeL.top, 0.92);
  assert.equal(extreme.simpleEyeL.topTilt, 1);
  assert.equal(extreme.simpleEyeL.radius, 1);
  const extremeParams = simpleEyeRenderParams({ open: 9, width: 9, height: 9 },
    { innerTilt: -9, lift: -9 }, extreme.simpleEyeL, 9, 9);
  assert.ok(extremeParams.top <= 0.96 && extremeParams.bottom <= 0.96
    && extremeParams.scaleY <= 1.75, 'clamp estremi render');
  // Intensity/blend keep working on the new channel.
  const half = applyIntensity(makePose(EMOTION_CATALOG.rabbia.pose), 0.5);
  assert.ok(half.simpleEyeL.topTilt > 0 && half.simpleEyeL.topTilt < 0.88);
});

test('sopracciglia naturali: curva rastremata che accompagna palpebre ed emozioni', () => {
  const bp = name => browRenderParams(
    makePose(EMOTION_CATALOG[name].pose).browL, 0, 0, 0, 'viso');
  const neutro = bp('neutro');
  assert.ok(neutro.archY > 0 && neutro.halfThick <= 0.017
    && neutro.halfLength <= 0.125 && neutro.taper < 0.5,
    'neutro: arco morbido sottile rastremato, mai secondo occhio');
  // Betty 22:07: brows touch the eyelids, not raised to the head.
  assert.ok(neutro.headOffset < 0 && neutro.yOffset > -0.05 && neutro.yOffset < -0.02,
    'Con viso: arco a contatto con anello occhio/palpebra');
  const neutroDolce = browRenderParams({}, 0, 0, 0, 'dolce');
  assert.ok(neutroDolce.headOffset < 0 && neutroDolce.yOffset > -0.05
    && neutroDolce.yOffset < -0.02,
    'Dolce: arco a contatto con palpebra clip plane');
  const rabbia = bp('rabbia');
  assert.ok(rabbia.innerY < neutro.innerY - 0.02 && rabbia.yOffset < neutro.yOffset,
    'rabbia: interno scende verso il naso, sopracciglio premuto');
  const triste = bp('tristezza');
  assert.ok(triste.innerY > neutro.innerY + 0.02,
    'tristezza: interno sale, diagonale opposta');
  const sorpresa = bp('sorpresa');
  assert.ok(sorpresa.yOffset > neutro.yOffset + 0.03 && sorpresa.archY > neutro.archY,
    'sorpresa: arco intero sollevato e più curvo');
  const curiosita = makePose(EMOTION_CATALOG.curiosita.pose);
  const curL = browRenderParams(curiosita.browL, 0, 0, 0, 'viso');
  const curR = browRenderParams(curiosita.browR, 0, 0, 0, 'viso');
  assert.ok(Math.abs(curL.yOffset - curR.yOffset) > 0.01,
    'curiosità: asimmetria naturale tra le due sopracciglia');
  // Accompany the lid: closure/heaviness lower, upward gaze lifts.
  const open = browRenderParams({}, 0, 0, 0, 'dolce');
  const blink = browRenderParams({}, 1, 0, 0, 'dolce');
  const sleepy = browRenderParams({}, 0, 1, 0, 'dolce');
  const gazeUp = browRenderParams({}, 0, 0, 1, 'dolce');
  assert.ok(blink.yOffset < open.yOffset && blink.archY < open.archY,
    'blink: sopracciglio scende e si appiattisce con la palpebra');
  assert.ok(open.yOffset - blink.yOffset >= 0.06,
    'blink: scende con la palpebra restando aderente');
  assert.ok(open.yOffset - sleepy.yOffset >= 0.03,
    'sonnolenza: accompagna la palpebra pesante');
  assert.ok(gazeUp.yOffset > open.yOffset, 'sguardo in alto: sopracciglio sale');
  // Wink asymmetry: closed side follows, open side stays.
  const winkClosed = browRenderParams({}, 1, 0, 0, 'viso');
  const winkOpen = browRenderParams({}, 0, 0, 0, 'viso');
  assert.ok(winkClosed.follow < winkOpen.follow, 'wink: solo lato chiuso accompagna');
  const extreme = browRenderParams(
    { lift: 9, innerTilt: 9, outerTilt: -9, curve: 9, length: 9, thickness: 9, gap: 9 },
    9, 9, 9, 'viso');
  assert.ok(extreme.halfThick <= 0.017 && extreme.halfLength <= 0.125
    && extreme.yOffset <= 0.075 && extreme.innerY <= 0.05,
    'clamp estremi: mai spessa/lunga come un occhio');
  const pressed = browRenderParams({ lift: -9, gap: 0 }, 1, 1, -1, 'viso');
  assert.ok(pressed.yOffset >= -0.145,
    'clamp basso: segue palpebra senza coprire tutto occhio');
});


test('bocca neutra vera: niente sorrisetto a riposo, emozioni modificano curvatura', () => {
  assert.equal(NEUTRAL_POSE.mouth.curve, 0);
  const neutral = mouthRenderParams(NEUTRAL_POSE.mouth);
  assert.equal(neutral.neutralAmount, 1);
  assert.equal(neutral.smileAmount, 0);
  assert.equal(neutral.frownAmount, 0);
  assert.ok(neutral.arcDepth < 0.06, 'neutro quasi linea dritta morbida');
  const at = (name, intensity = 1) =>
    resolveEmotionalIntent(createEmotionalIntent(name, intensity)).pose.mouth;
  assert.equal(at('neutro').curve, 0);
  assert.ok(at('felice').curve > 0.7, 'felice sorride');
  assert.ok(at('triste').curve < -0.65, 'triste frown, non sorrisetto');
  assert.ok(at('tristezza').curve < -0.8);
  assert.ok(at('rabbia').curve < -0.3);
  assert.ok(at('preoccupazione').curve < -0.3);
  assert.ok(at('sorpresa').oShape > 0.9 && at('sorpresa').open > 0.9, 'sorpresa O');
  assert.ok(at('paura').oShape > 0.9 && at('paura').curve < 0, 'paura O triste');
  assert.ok(Math.abs(at('concentrazione').curve) < 0.03, 'concentrazione piatta');
  assert.ok(Math.abs(at('sonnolenza').curve) < 0.03 && at('sonnolenza').oShape > 0.5,
    'sonnolenza neutra/sbadiglio, non sorriso');
  assert.ok(Math.abs(at('dubbio').asymmetry) > 0.5, 'dubbio asimmetrico');
  assert.ok(Math.abs(at('confusione').asymmetry) > 0.7, 'confusione asimmetrica');
  // Intensity starts exactly neutral and grows toward the emotion.
  assert.equal(at('triste', 0).curve, 0);
  assert.ok(at('triste', 0.5).curve < 0 && at('triste', 0.5).curve > at('triste').curve);
  assert.equal(at('felice', 0).curve, 0);
  // Transition back to neutral passes continuously through flat.
  const transition = createTransition(makePose(EMOTION_CATALOG.triste.pose),
    NEUTRAL_POSE, { now: 0, durationMs: 600, easing: 'smooth' });
  const mid = sampleTransition(transition, 300).mouth.curve;
  assert.ok(mid < 0 && mid > -0.82);
  assert.equal(sampleTransition(transition, 600).mouth.curve, 0);
  // Legacy summary distinguishes neutral from smile/frown.
  assert.equal(resolveEmotionalIntent(createEmotionalIntent('neutro', 1)).face.mouth, 'neutral');
  assert.equal(resolveEmotionalIntent(createEmotionalIntent('triste', 1)).face.mouth, 'frown');
});

test('sincronizzazione Parla: envelope vario, pause, chiusura, triste resta triste', () => {
  const sad = resolveEmotionalState({ emotion: 'triste', action: 'parla', intensity: 1 }).pose.mouth;
  const samples = Array.from({ length: 161 }, (_, i) =>
    speakingMouthParams(sad, i * 0.05, 1, 1));
  const opens = samples.map(sample => sample.mouth.open);
  assert.ok(Math.max(...opens) > 0.55, 'aperture forti durante parlato');
  assert.ok(Math.min(...opens) < 0.08, 'pause brevi con bocca quasi chiusa');
  assert.ok(new Set(opens.map(v => v.toFixed(2))).size > 25,
    'ampiezza varia, non pulsante uniforme');
  assert.ok(samples.some(sample => sample.pause), 'pausa di frase presente');
  assert.ok(samples.every(sample => sample.mouth.curve < -0.55),
    'triste+Parla mai sorrisetto');
  assert.ok(samples.some(sample => mouthRenderParams(sample.mouth).ovalAmount > 0.5),
    'triste+Parla apre ovale sotto frown');
  assert.ok(samples.every(sample => mouthRenderParams(sample.mouth).dAmount === 0),
    'triste+Parla non diventa D sorridente');
  assert.ok(samples.every(sample => mouthRenderParams(sample.mouth).tongueAmount === 0));
  // Start/end blend closes the mouth instead of leaving D/smile fixed.
  const closedStart = speakingMouthParams(sad, 0.4, 0, 1).mouth;
  assert.equal(closedStart.open, sad.open);
  const fading = speakingMouthParams(sad, 0.4, 0.25, 1).mouth.open;
  const full = speakingMouthParams(sad, 0.4, 1, 1).mouth.open;
  assert.ok(fading !== full, 'blend inizio/fine modula apertura');
  // Neutral speech opens oval; positive speech can reach D, then pause closes.
  const neutralSamples = Array.from({ length: 121 }, (_, i) =>
    speakingMouthParams(NEUTRAL_POSE.mouth, i * 0.05, 1, 0.8));
  assert.ok(neutralSamples.some(sample =>
    mouthRenderParams(sample.mouth).ovalAmount > 0.5));
  assert.ok(neutralSamples.every(sample => Math.abs(sample.mouth.curve) < 0.03));
  const happy = makePose(EMOTION_CATALOG.felice.pose).mouth;
  const happySamples = Array.from({ length: 121 }, (_, i) =>
    speakingMouthParams(happy, i * 0.05, 1, 1));
  assert.ok(happySamples.some(sample => mouthRenderParams(sample.mouth).dAmount > 0.35),
    'felice+Parla può aprire in D');
  assert.ok(happySamples.some(sample => sample.mouth.open < 0.12),
    'felice+Parla si chiude nelle pause');
  // Width/roundness articulate too, not only vertical opening.
  assert.ok(new Set(samples.map(sample => sample.mouth.width.toFixed(3))).size > 10);
  assert.ok(new Set(samples.map(sample => sample.mouth.oShape.toFixed(3))).size > 5);
});

test('bocca Dolce: personalizzazione solo positiva, neutra/triste/parla coerenti', () => {
  const neutral = dolceMouthRenderParams(NEUTRAL_POSE.mouth);
  assert.equal(neutral.selectedAmount, 0, 'neutro: niente sorrisetto/cuoricino permanente');
  assert.equal(neutral.neutralAmount, 1);
  assert.ok(neutral.arcDepth < 0.06, 'neutro linea morbida quasi dritta');
  const sadMouth = makePose(EMOTION_CATALOG.triste.pose).mouth;
  const sad = dolceMouthRenderParams(sadMouth);
  assert.equal(sad.selectedAmount, 0, 'triste: forma scelta non resta sorrisetto');
  assert.ok(sad.frownAmount > 0.8, 'triste: frown Dolce');
  const happy = dolceMouthRenderParams(makePose(EMOTION_CATALOG.felice.pose).mouth);
  assert.ok(happy.selectedAmount > 0.8, 'felice: Cuoricino/Sorrisetto/Gattino visibile');
  const speech = Array.from({ length: 81 }, (_, i) =>
    speakingMouthParams(sadMouth, i * 0.05, 1, 1))
    .sort((a, b) => b.envelope - a.envelope)[0];
  const sadSpeaking = dolceMouthRenderParams(speech.mouth, speech);
  assert.ok(sadSpeaking.ovalAmount > 0.35, 'Dolce triste+Parla apre ovale');
  assert.equal(sadSpeaking.selectedAmount, 0);
  assert.ok(sadSpeaking.frownAmount > 0.6, 'frown resta leggibile parlando');
  const pause = speakingMouthParams(sadMouth, 2.9, 1, 1);
  assert.ok(pause.pause && pause.mouth.open < 0.08, 'pausa Dolce chiude');
});

test('naso più in alto rispetto alla bocca (Betty 25 dic) e blink Livello 0 ARKit riferimento', () => {
  for (const mode of ['viso', 'dolce']) {
    const nose = noseRenderParams({ scale: 1, point: 1 }, mode);
    assert.equal(nose.y, NOSE_Y[mode]);
    assert.ok(nose.mouthGap >= 0.09, mode + ' distanza naso-bocca chiara');
    assert.ok(nose.y + nose.tipY > MOUTH_Y[mode] + 0.05, mode + ' punta lontana dalla bocca');
    assert.ok(nose.y + nose.topY < -0.28, mode + ' non tocca gli occhi');
  }
  const light = blinkCalibrationParams(0, 0);
  const heavy = blinkCalibrationParams(1, 0);
  const wide = blinkCalibrationParams(0.4, 1);
  assert.ok(light.durationMs < 220, 'blink leggero rapido');
  assert.ok(heavy.durationMs > 400, 'blink pesante/sonnolenza lento');
  assert.ok(wide.coverageResist > 0.2, 'eyeWide resiste alla copertura');
  assert.ok(blinkCalibrationParams(0.5, 0).squint > light.squint, 'eyeSquint a pesantezza media');
  assert.ok(heavy.closeRate > heavy.openRate, 'chiude più veloce di come riapre');
  assert.ok(blinkEnvelope(0.25) > 0.7, 'chiusura rapida');
  assert.equal(blinkEnvelope(0.45), 1, 'breve hold chiuso');
  assert.ok(blinkEnvelope(0.75) < 0.6 && blinkEnvelope(0.75) > 0, 'riapertura più lenta');
  const sleepy = dolceLidRenderParams(0, 1, 0);
  const surprised = dolceLidRenderParams(0, 0.4, 1);
  assert.ok(sleepy.upperCoverage > 0.55, 'sonnolenza chiusura parziale prolungata');
  assert.ok(surprised.upperCoverage < dolceLidRenderParams(0, 0.4, 0).upperCoverage,
    'sorpresa wide riduce coverage');
  assert.ok(sleepy.squint >= 0 && sleepy.lowerSquash <= 0.16);
});

import {
  DOLCE_SKIN_PRESETS, DEFAULT_DOLCE_SKIN, makeDolceSkinPalette,
  parseDolceSkinPaletteFile, parseStoredDolceSkinPalette,
  serializeDolceSkinPalette
} from '../src/dolce-skin-palette.js';

test('palette pelle Dolce: default pelle media, preset naturali, file e salvataggio', () => {
  assert.equal(DEFAULT_DOLCE_SKIN.id, 'medio');
  assert.equal(DEFAULT_DOLCE_SKIN.face, '#c68642', 'default pelle media scelto da Betty');
  assert.equal(DEFAULT_DOLCE_SKIN.isDefault, true);
  assert.ok(DOLCE_SKIN_PRESETS.length >= 7);
  assert.ok(DOLCE_SKIN_PRESETS.every(p => /^#[0-9a-f]{6}$/.test(p.face)
    && /^#[0-9a-f]{6}$/.test(p.blush) && /^#[0-9a-f]{6}$/.test(p.nose)));
  const custom = makeDolceSkinPalette({ face: '#abc' });
  assert.equal(custom.face, '#aabbcc');
  assert.ok(custom.blush && custom.nose, 'guance/naso armonizzati');
  assert.equal(makeDolceSkinPalette({ face: 'blu' }), null);
  const loaded = parseDolceSkinPaletteFile(JSON.stringify([
    { name: 'Mia pelle', face: '#e0ac69', blush: '#d9776f' }, '#8d5524', '#8d5524'
  ]));
  assert.equal(loaded.length, 2, 'duplicati rimossi');
  assert.equal(loaded[0].label, 'Mia pelle');
  assert.equal(parseDolceSkinPaletteFile(':root{--pelle:#f1c27d;--altra:#abc}').length, 2);
  assert.deepEqual(parseDolceSkinPaletteFile('nessun colore'), []);
  assert.equal(parseStoredDolceSkinPalette(serializeDolceSkinPalette(loaded[0])).face, '#e0ac69');
  assert.equal(parseStoredDolceSkinPalette('rotto').id, 'medio');
  assert.equal(parseStoredDolceSkinPalette(null).id, 'medio', 'senza scelta salvata parte Medio');
  assert.equal(parseStoredDolceSkinPalette(JSON.stringify({ id: 'scuro' })).id, 'scuro', 'scelta salvata conservata');
  assert.equal(parseStoredDolceSkinPalette(JSON.stringify({ id: 'default' })).id, 'default', 'vecchia scelta blu conservata');
});


test('occhi Dolce rimpiccioliti del 20% (Betty 25 dic): scala coerente', () => {
  const eye = dolceEyeRenderParams();
  assert.equal(DOLCE_EYE_SCALE, 0.80);
  assert.equal(eye.scale, 0.80);
  for (const part of ['outline', 'white', 'iris', 'pupil']) {
    eye[part].forEach((value, i) => assert.ok(
      Math.abs(value - DOLCE_EYE_BASE[part][i] * 0.80) < 1e-12,
      part + ' scalato 0.80'));
  }
  assert.ok(Math.abs(eye.clipOpenY - 0.136) < 1e-12, 'clip plane aperto 0.17*0.80');
  assert.ok(Math.abs(eye.clipClosedY + 0.104) < 1e-12, 'clip plane chiuso -0.13*0.80');
  assert.deepEqual(eye.center, { x: 0.30, y: -0.26 }, 'centri invariati');
  assert.ok(eye.browBaseY < DOLCE_EYE_BASE.browBaseY,
    'sopracciglia scendono sul nuovo bordo palpebra');
  assert.ok(Math.abs((eye.center.y + eye.outline[1])
    - (eye.browBaseY - 0.028)) < 0.02,
    'sopracciglio resta a contatto con la palpebra piu piccola');
  assert.ok(eye.lashRootsOpen.every(([x, y]) =>
    Math.abs(x) <= eye.outline[0] && y <= eye.outline[1]),
    'radici ciglia sul contorno ridotto');
  const brow = browRenderParams({}, 0, 0, 0, 'dolce');
  const browClosed = browRenderParams({}, 1, 0, 0, 'dolce');
  assert.ok(brow.halfLength < 0.08 && brow.halfThick < 0.008,
    'sopracciglia proporzionate agli occhi 80%');
  assert.ok(browClosed.yOffset < brow.yOffset,
    'sopracciglia accompagnano ancora la chiusura');
});

test('emozioni miste: preset Betty, pesi normalizzati a 100', () => {
  assert.deepEqual(MIXED_PRESETS.map(p => [p.primary, p.secondary, p.primaryWeight, p.secondaryWeight]), [
    ['gioia', 'sorpresa', 70, 30],
    ['tristezza', 'affetto', 60, 40],
    ['curiosita', 'confusione', 50, 50]
  ]);
  assert.deepEqual(normalizeMixWeights(70, 30), { primaryWeight: 70, secondaryWeight: 30 });
  assert.deepEqual(normalizeMixWeights(70, 70), { primaryWeight: 50, secondaryWeight: 50 });
  assert.deepEqual(normalizeMixWeights(2, 1), { primaryWeight: 67, secondaryWeight: 33 });
  assert.deepEqual(normalizeMixWeights(0, 0), { primaryWeight: 100, secondaryWeight: 0 });
  assert.deepEqual(normalizeMixWeights(-5, Number.NaN), { primaryWeight: 100, secondaryWeight: 0 });
  for (const preset of MIXED_PRESETS) {
    const resolved = resolveMixedIntent(createMixedIntent({ ...preset, intensity: 1 }));
    assert.equal(resolved.primaryWeight + resolved.secondaryWeight, 100, preset.id);
    assert.ok(resolved.label.includes(`${preset.primaryWeight}%`), resolved.label);
    assert.ok(resolved.effectDescriptors.length <= MAX_EFFECTS, preset.id);
  }
});

test('miscela: posa tra le due emozioni, anti-contraddizione dominante', () => {
  const gioiaSorpresa = resolveMixedIntent(createMixedIntent({
    primary: 'gioia', secondary: 'sorpresa', primaryWeight: 70, secondaryWeight: 30, intensity: 1
  }));
  assert.ok(gioiaSorpresa.pose.mouth.curve > 0.4, 'sorriso gioia resta dominante');
  assert.ok(gioiaSorpresa.pose.eyeL.open > 1, 'occhi sorpresa allargano lo sguardo');
  assert.deepEqual(gioiaSorpresa.effects, ['heart', 'exclamation'],
    'un effetto per emozione, max due');
  const tristeAffetto = resolveMixedIntent(createMixedIntent({
    primary: 'tristezza', secondary: 'affetto', primaryWeight: 60, secondaryWeight: 40, intensity: 1
  }));
  assert.ok(tristeAffetto.pose.mouth.curve < 0,
    'bocca segue tristezza dominante, non si appiattisce né sorride');
  assert.ok(tristeAffetto.pose.cheek.blush > 0.3, 'affetto resta leggibile nelle guance');
  assert.deepEqual(tristeAffetto.effects, ['tear', 'heart']);
  const curiosaConfusa = resolveMixedIntent(createMixedIntent({
    primary: 'curiosita', secondary: 'confusione', primaryWeight: 50, secondaryWeight: 50, intensity: 1
  }));
  assert.ok(Math.abs(curiosaConfusa.pose.mouth.asymmetry) > 0.3, 'asimmetria curiosità/confusione');
  assert.ok(curiosaConfusa.effectDescriptors.length <= MAX_EFFECTS);
  // Intensità globale 0: anche la miscela è neutra vera.
  const zero = resolveMixedIntent(createMixedIntent({
    primary: 'gioia', secondary: 'sorpresa', primaryWeight: 70, secondaryWeight: 30, intensity: 0
  }));
  assert.deepEqual(zero.pose, clampPose(NEUTRAL_POSE));
  assert.equal(zero.effectDescriptors.length, 0);
  // Senza secondaria: identica alla singola emozione.
  const single = resolveMixedIntent(createMixedIntent({ primary: 'felice', intensity: 1 }));
  assert.equal(single.secondaryWeight, 0);
  assert.equal(single.label, 'Felice');
  assert.ok(ANTI_CONTRADICTION_NOTES.length >= 3);
});

test('Ascolta/Parla held sopra la miscela, bocca emotiva conservata', () => {
  const speaking = resolveMixedIntent(createMixedIntent({
    primary: 'tristezza', secondary: 'affetto', primaryWeight: 60, secondaryWeight: 40,
    intensity: 1, action: 'parla'
  }));
  assert.equal(speaking.action, 'parla');
  assert.ok(speaking.pose.mouth.curve < 0, 'triste+affetto che parla: niente sorrisetto imposto');
  assert.ok(speaking.pose.mouth.open >= 0.4, 'prontezza parla sopra la miscela');
  assert.ok(speaking.effectDescriptors.length <= MAX_EFFECTS);
  const listening = resolveMixedIntent(createMixedIntent({
    primary: 'gioia', secondary: 'sorpresa', primaryWeight: 70, secondaryWeight: 30,
    intensity: 0.8, action: 'ascolta'
  }));
  assert.equal(listening.action, 'ascolta');
  assert.ok(listening.pose.cheek.blush > 0, 'miscela resta leggibile sotto Ascolta');
});

test('controlli tempi: validati, velocità comparsa, durata/dissolvenza/ritorno', () => {
  assert.deepEqual(normalizeTimingControls({}), {
    holdMs: 5000, transitionSpeed: 1, fadeMs: 900, autoReturn: false
  });
  assert.deepEqual(normalizeTimingControls({
    holdMs: 999999, transitionSpeed: 99, fadeMs: -50, autoReturn: 'si'
  }), { holdMs: 30000, transitionSpeed: 3, fadeMs: 0, autoReturn: false });
  assert.equal(normalizeTimingControls({ autoReturn: true }).autoReturn, true);
  const base = resolveMixedIntent(createMixedIntent({ primary: 'sorpresa', intensity: 1 }));
  const fast = resolveMixedIntent(createMixedIntent({
    primary: 'sorpresa', intensity: 1,
    controls: { transitionSpeed: 2, holdMs: 8000, fadeMs: 1500, autoReturn: true }
  }));
  assert.equal(fast.timing.transitionMs, Math.round(base.timing.transitionMs / 2));
  assert.equal(fast.timing.holdMs, 8000);
  assert.equal(fast.timing.fadeMs, 1500);
  assert.equal(fast.timing.autoReturn, true);
  assert.equal(fast.durationMs, 8000);
  const slow = resolveMixedIntent(createMixedIntent({
    primary: 'sorpresa', intensity: 1, controls: { transitionSpeed: 0.5 }
  }));
  assert.equal(slow.timing.transitionMs, base.timing.transitionMs * 2);
});

test('API stato validata: miscela e controlli, nomi non validi rifiutati', () => {
  const resolved = resolveEmotionalState({
    emotion: 'felicità', secondary: 'sorpresa',
    primaryWeight: 70, secondaryWeight: 30, intensity: 0.9,
    action: 'parla', controls: { autoReturn: true, holdMs: 4000 }
  });
  assert.equal(resolved.primary, 'gioia');
  assert.equal(resolved.action, 'parla');
  assert.equal(resolved.primaryWeight, 70);
  assert.equal(resolved.timing.autoReturn, true);
  assert.throws(() => createMixedIntent({ primary: 'parla' }));
  assert.throws(() => createMixedIntent({ primary: 'gioia', secondary: 'ascolta' }));
  assert.throws(() => createMixedIntent({ primary: 'gioia', action: 'felice' }));
  assert.throws(() => createMixedIntent({ primary: 'inesistente' }));
});

test('Fase C: catalogo manga completo, SVG proprio, niente glyph legacy', () => {
  const expected = ['heart', 'question', 'sweat', 'tear', 'star', 'sparkles',
    'anger-mark', 'sleep-z', 'ellipsis', 'exclamation', 'attention-lines',
    'speech-bubble', 'thought-bubble', 'music-note', 'flower', 'cloud',
    'lightning', 'spiral'];
  assert.deepEqual(Object.keys(EFFECT_CATALOG).sort(), [...expected].sort());
  for (const [name, effect] of Object.entries(EFFECT_CATALOG)) {
    assert.ok(!('glyph' in effect), `${name} senza glyph/emoji`);
    assert.ok(effect.svg(3).includes('<'), `${name} SVG parametrico`);
    assert.ok(effect.anchor.x <= 0.2 || effect.anchor.x >= 0.8, `${name} accanto al volto`);
    assert.ok(effect.anchor.y >= 0.08 && effect.anchor.y <= 0.55, `${name} altezza sicura`);
    assert.ok(EFFECT_ANIMATIONS.includes(effect.animation), `${name} animazione valida`);
    for (const key of ['label', 'family', 'color', 'size', 'rotation', 'speed', 'durationMs']) {
      assert.ok(key in effect, `${name}.${key}`);
    }
  }
  const grouped = EFFECT_GROUPS.flatMap(([, names]) => names);
  assert.deepEqual([...grouped].sort(), [...expected].sort(), 'anteprima copre tutto il catalogo');
  // Every emotion/action references only catalog effects.
  for (const entry of Object.values(EMOTION_CATALOG)) {
    for (const name of entry.effects) assert.ok(EFFECT_CATALOG[name], name);
  }
});

test('Fase C: descrittori configurabili e clampati, catalogo chiuso', () => {
  const wild = resolveEffectDescriptor('heart', {
    intensity: 1,
    overrides: { anchor: { x: 0.5, y: 0.95 }, size: 99, rotation: 200, speed: 99, durationMs: 99999, animation: 'bogus' }
  });
  assert.ok(wild.anchor.x <= 0.2 || wild.anchor.x >= 0.8, 'mai sopra maschera/bocca');
  assert.ok(wild.anchor.y <= 0.55);
  assert.ok(wild.size <= 2.2 && wild.rotation <= 45 && wild.speed <= 4 && wild.durationMs <= 6000);
  assert.equal(wild.animation, EFFECT_CATALOG.heart.animation, 'animazione non valida -> default');
  assert.throws(() => resolveEffectDescriptor('emoji-inesistente'));
  assert.throws(() => effectDescriptorsFor(['inesistente'], 1));
  const tuned = resolveEffectDescriptor('sparkles', {
    intensity: 0.5, controls: { sizeScale: 1.5, speedScale: 2, fadeMs: 800 },
    overrides: { rotation: -20, durationMs: 2000, animation: 'spin' }
  });
  assert.equal(tuned.rotation, -20);
  assert.equal(tuned.durationMs, 2000);
  assert.equal(tuned.animation, 'spin');
  assert.equal(tuned.fadeMs, 800);
});

test('Fase C: intensità scala quantità/dimensione, max due in miscela e held', () => {
  assert.equal(effectDescriptorsFor(['heart', 'star'], 0).length, 0);
  assert.equal(effectDescriptorsFor(['heart', 'star'], 0.2).length, 1);
  assert.equal(effectDescriptorsFor(['heart', 'star', 'flower'], 1).length, MAX_EFFECTS);
  assert.equal(effectQuantity(0.2), 1);
  assert.equal(effectQuantity(0.5), 2);
  assert.equal(effectQuantity(1), 3);
  const delicate = resolveEffectDescriptor('sparkles', { intensity: 0.2 });
  const intense = resolveEffectDescriptor('sparkles', { intensity: 1 });
  assert.ok(intense.size > delicate.size && intense.quantity > delicate.quantity);
  assert.ok(intense.svg.length > delicate.svg.length, 'più sotto-segni a intensità alta');
  const mix = resolveMixedIntent(createMixedIntent({
    primary: 'gioia', secondary: 'sorpresa', primaryWeight: 70, secondaryWeight: 30,
    intensity: 1, action: 'parla'
  }));
  assert.ok(mix.effectDescriptors.length <= MAX_EFFECTS);
  assert.ok(mix.effects.includes('speech-bubble'), 'held prende uno slot, max due');
  const off = resolveEmotionalState({ emotion: 'gioia', intensity: 1, effectControls: { enabled: false } });
  assert.equal(off.effectDescriptors.length, 0, 'effetti disattivabili');
  assert.deepEqual(normalizeEffectControls({ sizeScale: 99, speedScale: 'x', fadeMs: -5 }),
    { enabled: true, sizeScale: 1.8, speedScale: 1, fadeMs: 0 });
});


test('Fase F contratto IA: sinonimi, miste, held, effetti e tempi', () => {
  const r=resolveAIEmotionContract(JSON.stringify(AI_CONTRACT_EXAMPLES[0].value));
  assert.equal(r.ok,true); assert.equal(r.intent.primary,'gioia'); assert.equal(r.intent.secondary,'sorpresa');
  assert.equal(r.intent.primaryWeight,70); assert.equal(r.resolved.action,'parla');
  assert.deepEqual(r.resolved.effects,['heart','exclamation']);
  assert.equal(r.resolved.timing.holdMs,6000); assert.equal(r.resolved.timing.autoReturn,true);
  for(const ex of AI_CONTRACT_EXAMPLES) assert.equal(validateAIEmotionContract(ex.value).ok,true,ex.id);
});
test('Fase F contratto IA: clamp dichiarati e anti-contraddizione', () => {
  const r=resolveAIEmotionContract({primary:'gioia',secondary:'tristezza',primaryWeight:70,secondaryWeight:70,intensity:150,effects:['cuore','stellina','fumetto'],durationSeconds:99,speed:99,fadeSeconds:-1,movement:'rimbalzo'});
  assert.equal(r.ok,true); assert.equal(r.intent.primaryWeight,50); assert.equal(r.intent.intensity,1);
  assert.equal(r.intent.durationMs,30000); assert.equal(r.intent.speed,3); assert.equal(r.intent.fadeMs,0);
  assert.equal(r.resolved.effects.length,2); assert.equal(r.resolved.motion,'gentle-bounce');
  assert.ok(r.warnings.some(w=>w.includes('normalizzati'))); assert.ok(r.warnings.some(w=>w.includes('anti-contraddizione')));
});
test('Fase F contratto IA: rifiuti chiari catalogo chiuso e tipi', () => {
  const bad=validateAIEmotionContract({primary:'euforia-inventata',secondary:'parla',held:'vola',movement:'salta',effects:['emoji'],intensity:'forte',apiKey:'x'});
  assert.equal(bad.ok,false); assert.ok(bad.errors.length>=6); assert.ok(bad.errors.join(' ').includes('catalogo chiuso'));
  assert.equal(validateAIEmotionContract('{no').ok,false);
  assert.equal(validateAIEmotionContract([]).ok,false);
  assert.equal(validateAIEmotionContract({version:'vecchia',primary:'gioia'}).ok,false);
});
test('Fase F schema prompt esempi coerenti senza rete o chiavi', () => {
  assert.equal(AI_CONTRACT_SCHEMA.$id,AI_CONTRACT_VERSION);
  assert.equal(AI_CONTRACT_SCHEMA.additionalProperties,false);
  assert.ok(AI_CONTRACT_PROMPT.includes('solo con un oggetto JSON'));
  assert.ok(!/api[_ -]?key|https?:\/\//i.test(AI_CONTRACT_PROMPT.replace('Non includere chiavi','')));
});
