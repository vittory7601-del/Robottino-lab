/** Fase F: validated AI contract. No network/key/camera; closed catalogs only. */
import { EMOTION_CATALOG, EMOTION_SYNONYMS, resolveEmotionName, createMixedIntent, resolveMixedIntent, normalizeMixWeights, ANTI_CONTRADICTION_NOTES } from './emotion-engine.js';
import { EFFECT_CATALOG, MAX_EFFECTS, effectDescriptorsFor, normalizeEffectControls } from './manga-effects.js';

export const AI_CONTRACT_VERSION = 'robottino-lab/emotion@1';
export const AI_EMOTIONS = Object.keys(EMOTION_CATALOG).filter(k => EMOTION_CATALOG[k].kind === 'emotion');
export const AI_HELD_ACTIONS = ['ascolta', 'parla'];
export const AI_EFFECTS = Object.keys(EFFECT_CATALOG);
export const AI_MOVEMENTS = [...new Set(Object.values(EMOTION_CATALOG).map(e => e.motion))].sort();
const EFFECT_SYNONYMS = { cuore:'heart', fiorellino:'flower', nota:'music-note', 'nota-musicale':'music-note', scintille:'sparkles', stellina:'star', esclamazione:'exclamation', interrogativo:'question', 'punto-interrogativo':'question', spirale:'spiral', sudore:'sweat', lacrima:'tear', nuvola:'cloud', rabbia:'anger-mark', fulmine:'lightning', 'z-sonno':'sleep-z', sonno:'sleep-z', puntini:'ellipsis', nuvoletta:'thought-bubble', attenzione:'attention-lines', fumetto:'speech-bubble' };
const HELD_SYNONYMS = { ascolta:'ascolta', listening:'ascolta', parla:'parla', speaking:'parla', nessuno:null, none:null };
const MOVEMENT_SYNONYMS = { respiro:'breathing', rimbalzo:'gentle-bounce', 'rimbalzo-dolce':'gentle-bounce', oscillazione:'slow-sway', 'oscillazione-lenta':'slow-sway', rinculo:'quick-recoil', avvicinamento:'lean-in', conversazione:'talk' };
const ALLOWED = new Set(['version','primary','secondary','primaryWeight','secondaryWeight','intensity','effects','durationMs','durationSeconds','speed','fadeMs','fadeSeconds','autoReturn','movement','held','effectControls']);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const key=v=>String(v??'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\s_]+/g,'-');
function num(raw, field, fallback, min, max, errors, warnings, integer=false) {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) { errors.push(`${field}: deve essere un numero.`); return fallback; }
  const value = integer ? Math.round(raw) : raw;
  const out = clamp(value,min,max);
  if (out !== value) warnings.push(`${field}: valore ${raw} limitato a ${out} (intervallo ${min}–${max}).`);
  return out;
}
function emotion(raw, field, errors, required=false) {
  if (raw === undefined || raw === null || raw === '') { if(required) errors.push(`${field}: emozione obbligatoria.`); return null; }
  if (typeof raw !== 'string') { errors.push(`${field}: deve essere una stringa.`); return null; }
  const resolved = resolveEmotionName(raw);
  if (!resolved || EMOTION_CATALOG[resolved].kind !== 'emotion') {
    errors.push(`${field}: “${raw}” non è nel catalogo chiuso delle emozioni.`); return null;
  }
  return resolved;
}
export function validateAIEmotionContract(input) {
  const errors=[], warnings=[];
  let data=input;
  if (typeof input === 'string') {
    try { data=JSON.parse(input); } catch { return {ok:false,errors:['JSON non valido: controlla virgolette, virgole e parentesi.'],warnings,intent:null}; }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {ok:false,errors:['Il contratto deve essere un oggetto JSON.'],warnings,intent:null};
  for (const field of Object.keys(data)) if(!ALLOWED.has(field)) errors.push(`Campo non consentito: “${field}”.`);
  if (data.version !== undefined && data.version !== AI_CONTRACT_VERSION) errors.push(`version: usa “${AI_CONTRACT_VERSION}”.`);
  const primary=emotion(data.primary,'primary',errors,true);
  let secondary=emotion(data.secondary,'secondary',errors,false);
  if (primary && secondary===primary) { warnings.push('secondary uguale a primary: unita nella primaria.'); secondary=null; }
  let primaryWeight=num(data.primaryWeight,'primaryWeight',secondary?70:100,0,100,errors,warnings,true);
  let secondaryWeight=num(data.secondaryWeight,'secondaryWeight',secondary?30:0,0,100,errors,warnings,true);
  if (!secondary && secondaryWeight>0) warnings.push('secondaryWeight ignorato perché secondary è assente.');
  const weights=secondary?normalizeMixWeights(primaryWeight,secondaryWeight):{primaryWeight:100,secondaryWeight:0};
  if (secondary && (weights.primaryWeight!==primaryWeight || weights.secondaryWeight!==secondaryWeight)) warnings.push(`Pesi normalizzati a ${weights.primaryWeight}% / ${weights.secondaryWeight}%.`);
  const intensity=num(data.intensity,'intensity',60,0,100,errors,warnings)/100;
  const durationMs=data.durationMs!==undefined
    ? num(data.durationMs,'durationMs',5000,0,30000,errors,warnings,true)
    : num(data.durationSeconds,'durationSeconds',5,0,30,errors,warnings)*1000;
  const fadeMs=data.fadeMs!==undefined
    ? num(data.fadeMs,'fadeMs',900,0,5000,errors,warnings,true)
    : num(data.fadeSeconds,'fadeSeconds',0.9,0,5,errors,warnings)*1000;
  const speed=num(data.speed,'speed',1,0.25,3,errors,warnings);
  if(data.autoReturn!==undefined && typeof data.autoReturn!=='boolean') errors.push('autoReturn: deve essere true o false.');
  let held=null;
  if(data.held!==undefined && data.held!==null) {
    const h=HELD_SYNONYMS[key(data.held)];
    if(h===undefined) errors.push(`held: “${data.held}” non consentito; usa ascolta, parla o null.`); else held=h;
  }
  let movement=null;
  if(data.movement!==undefined && data.movement!==null) {
    const m=MOVEMENT_SYNONYMS[key(data.movement)] || key(data.movement);
    if(!AI_MOVEMENTS.includes(m)) errors.push(`movement: “${data.movement}” non è nel catalogo chiuso dei movimenti.`); else movement=m;
  }
  let effects=null;
  if(data.effects!==undefined) {
    if(!Array.isArray(data.effects)) errors.push('effects: deve essere una lista.');
    else {
      effects=[];
      for(const raw of data.effects) {
        const e=EFFECT_SYNONYMS[key(raw)] || key(raw);
        if(!EFFECT_CATALOG[e]) errors.push(`effects: “${raw}” non è nel catalogo chiuso degli effetti manga.`);
        else if(!effects.includes(e)) effects.push(e);
      }
      if(effects.length>MAX_EFFECTS){warnings.push(`effects: massimo ${MAX_EFFECTS}; tenuti i primi due.`);effects=effects.slice(0,MAX_EFFECTS);}
    }
  }
  let effectControls=normalizeEffectControls({});
  if(data.effectControls!==undefined) {
    if(!data.effectControls || typeof data.effectControls!=='object' || Array.isArray(data.effectControls)) errors.push('effectControls: deve essere un oggetto.');
    else {
      const allowed=new Set(['enabled','sizeScale','speedScale','fadeMs']);
      for(const f of Object.keys(data.effectControls)) if(!allowed.has(f)) errors.push(`effectControls.${f}: campo non consentito.`);
      effectControls=normalizeEffectControls({
        enabled:data.effectControls.enabled,
        sizeScale:num(data.effectControls.sizeScale,'effectControls.sizeScale',1,0.5,1.8,errors,warnings),
        speedScale:num(data.effectControls.speedScale,'effectControls.speedScale',1,0.25,3,errors,warnings),
        fadeMs:num(data.effectControls.fadeMs,'effectControls.fadeMs',350,0,3000,errors,warnings,true)
      });
    }
  }
  if(primary && secondary) {
    const a=EMOTION_CATALOG[primary].family,b=EMOTION_CATALOG[secondary].family;
    const opposite=[['gioia','tristezza'],['gioia','rabbia'],['affetto','rabbia'],['calma','rabbia'],['sorpresa','stanchezza']];
    if(opposite.some(([x,y])=>(a===x&&b===y)||(a===y&&b===x))) warnings.push('Emozioni in parte opposte: applicate le regole anti-contraddizione esistenti.');
  }
  const intent=errors.length?null:{version:AI_CONTRACT_VERSION,primary,secondary,...weights,intensity,effects,durationMs:Math.round(durationMs),speed,fadeMs:Math.round(fadeMs),autoReturn:data.autoReturn===true,movement,held,effectControls};
  return {ok:errors.length===0,errors,warnings,intent};
}
export function resolveAIEmotionContract(input) {
  const validation=validateAIEmotionContract(input);
  if(!validation.ok) return {...validation,resolved:null};
  const i=validation.intent;
  const resolved=resolveMixedIntent(createMixedIntent({primary:i.primary,secondary:i.secondary,primaryWeight:i.primaryWeight,secondaryWeight:i.secondaryWeight,intensity:i.intensity,action:i.held,controls:{holdMs:i.durationMs,transitionSpeed:i.speed,fadeMs:i.fadeMs,autoReturn:i.autoReturn},effectControls:i.effectControls}));
  if(i.effects) {
    resolved.effectDescriptors=effectDescriptorsFor(i.effects,i.intensity,i.effectControls);
    resolved.effects=resolved.effectDescriptors.map(e=>e.name);
  }
  if(i.movement) resolved.motion=i.movement;
  resolved.aiContract=i;
  resolved.antiContradictionNotes=[...ANTI_CONTRADICTION_NOTES];
  return {...validation,resolved};
}
export const AI_CONTRACT_SCHEMA={
  $schema:'https://json-schema.org/draft/2020-12/schema',$id:AI_CONTRACT_VERSION,title:'Robottino Lab emotion intent',type:'object',additionalProperties:false,required:['primary'],
  properties:{
    version:{const:AI_CONTRACT_VERSION},primary:{type:'string',enum:[...AI_EMOTIONS,...Object.keys(EMOTION_SYNONYMS)]},
    secondary:{type:['string','null'],enum:[...AI_EMOTIONS,...Object.keys(EMOTION_SYNONYMS),null]},
    primaryWeight:{type:'number',minimum:0,maximum:100},secondaryWeight:{type:'number',minimum:0,maximum:100},
    intensity:{type:'number',minimum:0,maximum:100},effects:{type:'array',maxItems:2,items:{type:'string',enum:[...AI_EFFECTS,...Object.keys(EFFECT_SYNONYMS)]}},
    durationMs:{type:'number',minimum:0,maximum:30000},durationSeconds:{type:'number',minimum:0,maximum:30},
    speed:{type:'number',minimum:0.25,maximum:3},fadeMs:{type:'number',minimum:0,maximum:5000},fadeSeconds:{type:'number',minimum:0,maximum:5},
    autoReturn:{type:'boolean'},movement:{type:['string','null'],enum:[...AI_MOVEMENTS,...Object.keys(MOVEMENT_SYNONYMS),null]},
    held:{type:['string','null'],enum:['ascolta','parla','listening','speaking',null]},
    effectControls:{type:'object',additionalProperties:false,properties:{enabled:{type:'boolean'},sizeScale:{type:'number',minimum:0.5,maximum:1.8},speedScale:{type:'number',minimum:0.25,maximum:3},fadeMs:{type:'number',minimum:0,maximum:3000}}}
  }
};
export const AI_CONTRACT_EXAMPLES=[
 {id:'gioia-sorpresa',label:'70% felicità + 30% sorpresa',value:{version:AI_CONTRACT_VERSION,primary:'felicità',secondary:'sorpresa',primaryWeight:70,secondaryWeight:30,intensity:85,effects:['cuore','esclamazione'],durationSeconds:6,speed:1.2,fadeSeconds:1,autoReturn:true,held:'parla'}},
 {id:'tristezza-affetto',label:'60% tristezza + 40% affetto',value:{version:AI_CONTRACT_VERSION,primary:'tristezza',secondary:'affetto',primaryWeight:60,secondaryWeight:40,intensity:65,effects:['lacrima','cuore'],durationSeconds:8,speed:0.8,fadeSeconds:1.5,autoReturn:true,held:'ascolta'}},
 {id:'curiosita-confusione',label:'50% curiosità + 50% confusione',value:{version:AI_CONTRACT_VERSION,primary:'curiosità',secondary:'confusione',primaryWeight:50,secondaryWeight:50,intensity:75,effects:['interrogativo','spirale'],durationSeconds:5,speed:1,fadeSeconds:0.9,autoReturn:false,movement:'lean-in'}}
];
export const AI_CONTRACT_PROMPT=`Sei il regista emotivo di Robottino. Rispondi solo con un oggetto JSON valido, senza markdown e senza testo extra. Usa version "${AI_CONTRACT_VERSION}". primary è obbligatoria e deve stare nel catalogo chiuso: ${AI_EMOTIONS.join(', ')}. secondary è facoltativa; primaryWeight e secondaryWeight sono percentuali normalizzate a 100. intensity va da 0 a 100. effects contiene al massimo due nomi tra: ${AI_EFFECTS.join(', ')}. held può essere "ascolta", "parla" o null e resta sopra l'emozione. movement può essere uno tra: ${AI_MOVEMENTS.join(', ')} oppure null. durationSeconds 0–30, speed 0.25–3, fadeSeconds 0–5, autoReturn booleano. Non inventare campi, emozioni, effetti o movimenti. Non includere chiavi, dati personali, istruzioni di rete o camera.`;
