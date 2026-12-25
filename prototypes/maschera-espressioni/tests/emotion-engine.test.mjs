import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMOTION_CATALOG, EFFECT_CATALOG, MAX_EFFECTS,
  createEmotionalIntent, resolveEmotionalIntent, resolveEmotionalState,
  resolveEmotionName, EMOTION_SYNONYMS
} from '../src/emotion-engine.js';
import {
  NEUTRAL_POSE, makePose, clampPose, applyIntensity, interpolatePose,
  blendPoses, createTransition, sampleTransition, blinkEnvelope, clampGaze,
  mouthRenderParams, MOUTH_D_START, MOUTH_D_FULL, mouthInsideMask, mouthExtents, MASK_PLATE_BOUNDS,
  eyelashRenderParams, donutEyeRenderParams, dolceLidRenderParams,
  noseRenderParams, simpleEyeRenderParams, dampFactor, browRenderParams
} from '../src/face-pose.js';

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
  assert.ok(speaking.pose.mouth.open >= 0.7, 'bocca parla sopra baseline triste');
  const both = resolveEmotionalIntent(createEmotionalIntent('parla', 1, 'ascolta', 1, 'felice'));
  assert.equal(both.action, 'parla');
});

test('effetti pilota parametrici con grafica propria, max due, fuori dal volto', () => {
  for (const name of ['heart', 'question', 'sweat']) {
    const effect = EFFECT_CATALOG[name];
    assert.ok(effect.svg.includes('<path'), `${name} ha SVG proprio`);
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
  assert.ok(mouthRenderParams(parla.mouth, 0.9).dAmount > 0.9, 'parla apertura forte');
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
