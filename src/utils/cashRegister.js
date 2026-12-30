/**
 * Caisse enregistreuse ancienne : son synthétisé (Web Audio, aucun fichier) + signal d'animation.
 * Le son se mélange à la musique en cours sans l'interrompre (voir shareAudio).
 * Les montants avec `animate` ne défilent que juste après un enregistrement (pas lors d'un changement de période).
 */

let ctx = null;
let lastRing = 0;
const WINDOW_MS = 5000;

let idle = null;

/**
 * Le son ne doit jamais couper la musique (voiture, Bluetooth, autre appli) :
 *  - iOS / Safari 17+ : session audio « ambient », mélangée aux autres sons au lieu de les arrêter ;
 *  - aucun son HTML (<audio>) n'est joué, il prendrait la main sur la musique ;
 *  - le contexte audio est fermé juste après le son, pour rendre la main au système.
 */
function shareAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch {
    /* ignore */
  }
}

/** Ferme le contexte une fois le son terminé (libère la sortie audio). */
function releaseSoon(ms) {
  clearTimeout(idle);
  idle = setTimeout(() => {
    const old = ctx;
    ctx = null;
    old?.close?.().catch(() => {});
  }, ms);
}

/**
 * À appeler pendant le geste utilisateur (avant tout await) pour débloquer l'audio sur mobile.
 * Un contexte qui ne tourne pas est remplacé par un neuf : sur iOS, un contexte mis en veille ou
 * « interrupted » (appel, autre appli, Bluetooth) ne se réveille pas toujours.
 */
export function primeAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    clearTimeout(idle);
    if (ctx && ctx.state !== 'running') {
      ctx.close().catch(() => {});
      ctx = null;
    }
    shareAudio();
    if (!ctx) {
      ctx = new AC();
      // Échantillon muet joué pendant le geste : iOS autorise ensuite le son après l'enregistrement
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start();
    }
    ctx.resume?.().catch(() => {});
    releaseSoon(60000); // enregistrement échoué : ne pas garder la sortie audio
  } catch {
    /* audio indisponible */
  }
}

/** Arme le défilement avant l'enregistrement (la mise à jour locale peut précéder la fin de l'appel). */
export function armCash() {
  lastRing = Date.now();
  primeAudio();
}

/** Vrai si une opération vient d'être encaissée : les montants animés peuvent défiler. */
export const cashPending = () => Date.now() - lastRing < WINDOW_MS;

function noiseBuffer(c, seconds) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Clac mécanique bref (touche, cliquet). */
function clack(c, out, t, { freq = 2600, q = 3, gain = 0.5, dur = 0.035 } = {}) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.01);
}

/**
 * Touche de caisse ancienne : longue course qui finit en butée (choc sourd), clac du levier,
 * puis petit ressort métallique qui vibre au retour.
 */
function keyStroke(c, out, t, pitch = 1) {
  // Butée de la touche : choc grave et bref
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(210 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.07);
  const og = c.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.4, t + 0.004);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.1);
  // Clac du levier, en deux temps (enfoncement puis verrou)
  clack(c, out, t, { freq: 1700 * pitch, q: 2.5, gain: 0.5, dur: 0.045 });
  clack(c, out, t + 0.028, { freq: 3100 * pitch, q: 4, gain: 0.3, dur: 0.025 });
  // Ressort de rappel
  const sp = c.createOscillator();
  sp.type = 'sine';
  sp.frequency.value = 1850 * pitch;
  const sg = c.createGain();
  sg.gain.setValueAtTime(0.0001, t + 0.03);
  sg.gain.exponentialRampToValueAtTime(0.05, t + 0.036);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  sp.connect(sg).connect(out);
  sp.start(t + 0.03);
  sp.stop(t + 0.22);
}

/** Cloche « ding » : partiels inharmoniques à décroissance exponentielle. */
function bell(c, out, t) {
  const base = 2093;
  [
    [1, 0.32, 1.6],
    [2.76, 0.12, 0.9],
    [5.4, 0.06, 0.45],
    [0.5, 0.05, 0.8],
  ].forEach(([ratio, amp, decay]) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = base * ratio;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  });
}

/** Tiroir-caisse qui s'ouvre : glissement grave + butée. */
function drawer(c, out, t) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.32);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.linearRampToValueAtTime(350, t + 0.3);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.35, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  src.connect(lp).connect(g).connect(out);
  src.start(t);
  src.stop(t + 0.33);
  // Butée métallique
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(140, t + 0.3);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.42);
  const og = c.createGain();
  og.gain.setValueAtTime(0.4, t + 0.3);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  o.connect(og).connect(out);
  o.start(t + 0.3);
  o.stop(t + 0.47);
  clack(c, out, t + 0.3, { freq: 1200, q: 1.5, gain: 0.35, dur: 0.05 });
}

/** Joue la séquence complète et déclenche le défilement des montants. */
export async function ringRegister() {
  lastRing = Date.now();
  // Contexte débloqué par armCash pendant le geste : on le garde, un neuf serait muet sur iOS
  if (!ctx) primeAudio();
  const c = ctx;
  if (!c) return;
  try {
    // Le son n'est programmé qu'une fois l'audio réellement en marche
    if (c.state !== 'running') await c.resume();
    // Chaîne de sortie : entrée -> compresseur (resserre les pics) -> gain de rattrapage.
    // Le son paraît nettement plus fort sans saturer.
    const out = c.createGain();
    out.gain.value = 1;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 6;
    comp.ratio.value = 12;
    comp.attack.value = 0.002;
    comp.release.value = 0.15;
    const makeup = c.createGain();
    makeup.gain.value = 7;
    out.connect(comp).connect(makeup).connect(c.destination);
    // Deux frappes de touches de caisse ancienne, puis la caisse d'origine
    const k0 = c.currentTime + 0.02;
    keyStroke(c, out, k0, 1);
    keyStroke(c, out, k0 + 0.24, 0.92);
    const t0 = k0 + 0.5;
    // Frappe des touches
    [0, 0.09, 0.17].forEach((dt, i) => clack(c, out, t0 + dt, { freq: 2300 + i * 250, gain: 0.55 }));
    // Manivelle à cliquet
    for (let i = 0; i < 7; i++) clack(c, out, t0 + 0.3 + i * 0.045, { freq: 3400, q: 6, gain: 0.28, dur: 0.02 });
    // Ding + tiroir
    bell(c, out, t0 + 0.64);
    drawer(c, out, t0 + 0.68);
    // Fin du son (ding de 1,6 s) : sortie audio rendue au système
    releaseSoon(3200);
  } catch {
    /* audio indisponible */
  }
}
