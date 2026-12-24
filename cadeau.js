// Le déballage : des images calculées dans Blender, parcourues au doigt.
import * as son from './src/son.js';
const $ = i => document.getElementById(i), borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), attendre = ms => new Promise(r => setTimeout(r, ms));
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const IL = 900, IH = 1962;
const PARTIES = { a: [0, 55], b: [4, 73], c: [0, 95], d: [0, 239] }; const TOUR = 240, ZONE = [.24, .80]; // ruban, papier, boîte, rotation
const nom = (p, i) => `images/${p}${String(i).padStart(3, '0')}.webp`;

// ---------- chargement et décodage ----------
const blobs = new Map(), pret = new Map(), encours = new Set(); let rates = 0;
async function charger(liste, suivi) {
  let i = 0, faits = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < liste.length) {
      const n = liste[i++];
      for (let essai = 0; !blobs.has(n) && essai < 4; essai++) { try { const r = await fetch(n); if (!r.ok) throw 0; blobs.set(n, await r.blob()); } catch (e) { rates++; await attendre(500 * (essai + 1)); } }
      suivi?.(++faits / liste.length);
    }
  }));
}
const suite = p => { const [a, b] = PARTIES[p]; return Array.from({ length: b - a + 1 }, (_, i) => nom(p, a + i)); };
const grossier = () => { const vu = new Set(), l = []; for (const p of [8, 4, 2, 1]) for (let i = 0; i < TOUR; i += p) if (!vu.has(i)) { vu.add(i); l.push(nom('d', i)); } return l; };
const complet = p => { const l = p === 'd' ? grossier().slice(0, 60) : suite(p); return l.every(n => blobs.has(n)) && (p !== 'd' || petites.size >= 40); };
const petites = new Map(); let socle = null; // vues réduites, toujours prêtes pour les gestes rapides
function decoder(n) {
  if (pret.has(n) || encours.has(n) || !blobs.has(n) || encours.size > 5) return;
  encours.add(n); createImageBitmap(blobs.get(n)).then(b => pret.set(n, b)).catch(() => {}).finally(() => encours.delete(n));
}
let partie = 'a', image = 0, sens = 1, montree = null; // image : position (décimale) dans la partie
const tour = (p, i) => { const [a, b] = PARTIES[p], n = b - a + 1; return p === 'd' ? ((i % n) + n) % n : borne(i, a, b); };
const loin = (a, b) => { const d = Math.abs(a - b); return Math.min(d, TOUR - d); };
let allure = 0, dernierRot = 0; // vues par seconde
function choisir(dt) {
  if (partie === 'd') { allure += ((image - dernierRot) / dt - allure) * .35; dernierRot = image; } else dernierRot = image;
  const i = tour(partie, Math.round(image)), d = partie === 'd', pas = d ? borne(Math.round(Math.abs(allure) / 60), 1, 12) : 1, dir = d ? (allure < -2 ? -1 : 1) : sens;
  const existe = k => { if (!d) return nom(partie, tour(partie, k)); for (let e = 0; e < 8; e++) { for (const q of [tour('d', k + e), tour('d', k - e)]) if (blobs.has(nom('d', q))) return nom('d', q); } return nom('d', tour('d', k)); };
  const veut = [existe(i)]; for (let k = 1; k < 9; k++) veut.push(existe(i + k * pas * dir)); for (let k = 1; k < 4; k++) veut.push(existe(i - k * dir));
  const apres = { a: 'b', b: 'c', c: 'd' }[partie]; if (apres && i > PARTIES[partie][1] - 6) for (let k = 0; k < 4; k++) veut.push(nom(apres, PARTIES[apres][0] + k));
  if (partie === 'c' && i > 80) veut.push(nom('c', 95));
  veut.forEach(decoder); const garde = new Set(veut); let mieux = null, ecart = d ? Math.max(4, pas) + 1 : 5;
  for (const [n, b] of pret) if (n[7] === partie) { const e = d ? loin(+n.slice(8, 11), i) : Math.abs(+n.slice(8, 11) - i); if (e < ecart) { ecart = e; mieux = b; } }
  if (!mieux && d && petites.size) { const q = tour('d', Math.round(i / 5) * 5); mieux = petites.get(q) || null; }
  if (mieux) { montree = mieux; surSocle = d; }
  if (!socle && pret.has(nom('c', 95))) socle = pret.get(nom('c', 95));
  for (const [n, b] of pret) if (!garde.has(n) && b !== montree && b !== socle) { pret.delete(n); b.close(); }
}
let surSocle = false;

// ---------- dessin ----------
const toile = $('scene'), x = toile.getContext('2d', { alpha: true }); let L = 0, H = 0, dpr = 1, cadre = { x: 0, y: 0, w: 0, h: 0 };
function dimension() {
  dpr = Math.min(devicePixelRatio || 1, 2.5); L = innerWidth; H = innerHeight; toile.width = L * dpr; toile.height = H * dpr;
  const large = L / H > .72, w = large ? H * .62 : Math.max(L, H * IL / IH), h = w * IH / IL; // écran large : colonne centrée
  cadre = { w, h, x: (L - w) / 2, y: h <= H ? (H - h) / 2 : -(h - H) * .52, large };
}
addEventListener('resize', dimension); dimension();
const point = (u, v) => [cadre.x + u * cadre.w, cadre.y + v * cadre.h];
const grain = (r, c) => { const t = document.createElement('canvas'); t.width = t.height = 64; const g = t.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, `rgba(${c},1)`); d.addColorStop(r, `rgba(${c},.75)`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(0, 0, 64, 64); return t; };
const NET = grain(.45, '255,255,255'), FLOU = grain(.72, '214,228,255'), OR = grain(.12, '255,206,130');
const halo = (() => { const t = document.createElement('canvas'); t.width = t.height = 256; const g = t.getContext('2d'), d = g.createRadialGradient(128, 128, 0, 128, 128, 128); d.addColorStop(0, 'rgba(255,214,150,.85)'); d.addColorStop(.35, 'rgba(255,180,100,.32)'); d.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = d; g.fillRect(0, 0, 256, 256); return t; })();
const alea = (a, b) => a + Math.random() * (b - a);
const flocons = Array.from({ length: 110 }, () => { const p = Math.random() ** 2.2; return { x: Math.random(), y: Math.random(), p, r: 1.1 + p * 7.5, v: .035 + p * .11, d: alea(0, 6.3), o: p > .55 ? alea(.10, .24) : alea(.45, .95) }; });
const poussiere = []; let eclat = 0, tremble = 0, zoom = 0, incl = { x: 0, y: 0, bx: 0, by: 0 };
function dessiner(dt, t) {
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, L, H); x.save();
  if (cadre.large) { x.beginPath(); x.roundRect(cadre.x, Math.max(0, cadre.y), cadre.w, Math.min(H, cadre.h), 18); x.clip(); }
  if (montree) { x.imageSmoothingQuality = 'high'; const z = 1.035 + zoom * .03, w = cadre.w * z, h = cadre.h * z; const gx = cadre.x - (w - cadre.w) / 2 - incl.x * cadre.w * .013 + tremble * Math.sin(t * 61), gy = cadre.y - (h - cadre.h) * .62 - incl.y * cadre.h * .006; if (surSocle) { if (socle) x.drawImage(socle, gx, gy, w, h); x.drawImage(montree, gx, gy + h * ZONE[0], w, h * (ZONE[1] - ZONE[0])); } else x.drawImage(montree, gx, gy, w, h); }
  if (eclat > .01) { // la lumière sort de la boîte
    const [bx, by] = point(.49, .665), r = cadre.w * (.75 + .06 * Math.sin(t * 1.7)); x.globalCompositeOperation = 'screen'; x.globalAlpha = eclat * .55; x.drawImage(halo, bx - r, by - r * 1.15, r * 2, r * 1.8);
    if (Math.random() < eclat * dt * 34) poussiere.push({ x: bx + alea(-.3, .3) * cadre.w, y: by + alea(-.02, .03) * cadre.h, vx: alea(-9, 9), vy: -alea(24, 88), v: 0, d: alea(1.8, 3.8), r: alea(1.6, 4.4), f: alea(0, 6) });
    for (const p of poussiere) { p.v += dt; p.x += (p.vx + 9 * Math.sin(t * 1.6 + p.f)) * dt; p.y += p.vy * dt; const a = Math.sin(Math.PI * borne(p.v / p.d)) * (.65 + .35 * Math.sin(t * 9 + p.f)); x.globalAlpha = a * .9; const q = p.r * 2.6; x.drawImage(OR, p.x - q, p.y - q, q * 2, q * 2); }
    for (let i = poussiere.length - 1; i >= 0; i--) if (poussiere[i].v > poussiere[i].d) poussiere.splice(i, 1);
    x.globalCompositeOperation = 'source-over';
  }
  for (const f of flocons) {
    f.y += f.v * dt * (calme ? .4 : 1); f.x += (Math.sin(t * .6 + f.d) * .010 + .006) * dt * (1 + f.p * 2); if (f.y > 1.04) { f.y = -.04; f.x = Math.random(); } if (f.x > 1.04) f.x = -.04;
    const px = cadre.x + f.x * cadre.w - incl.x * (4 + f.p * 34), py = f.y * H - incl.y * (2 + f.p * 14); x.globalAlpha = f.o; x.drawImage(f.p > .55 ? FLOU : NET, px - f.r, py - f.r, f.r * 2, f.r * 2);
  }
  x.restore(); x.globalAlpha = 1;
}

// ---------- déroulé ----------
let etape = 'accueil', p = 0, vise = 0, fini = false, auto = 0, tC = 0, rot = 0, elan = 0, appui = null, bruitT = 0, tournee = 0, dit = false;
const DUREE_C = 96 / 30;
function consigne(t) { const c = $('consigne'); if (t) c.textContent = t; c.classList.toggle('la', !!t); }
function geste(u0, v0, u1, v1) { const d = $('doigt'); if (u0 == null) { d.hidden = true; return; } const [a, b] = point(u0, v0), [c, e] = point(u1, v1); [['--x0', a], ['--y0', b], ['--x1', c], ['--y1', e]].forEach(([k, v]) => d.style.setProperty(k, v + 'px')); d.hidden = false; }
let veutOuvrir = false; const patiente = () => { if (!$('consigne').classList.contains('la')) consigne('Encore une seconde…'); };
let relance = 0; const montrer = (etp, t, g, delai) => { clearTimeout(relance); relance = setTimeout(() => { if (etape === etp && !appui && !fini && !veutOuvrir) { consigne(t); geste(...g); } }, delai); };
const INVITES = { ruban: ['Tire le ruban', [.49, .64, .47, .83]], papier: ['Déchire le papier', [.42, .66, .86, .62]], boite: ['Soulève le couvercle', [.48, .68, .48, .42]] };
const inviter = (delai = 0) => { const i = INVITES[etape]; if (i) montrer(etape, i[0], i[1], delai); };
function aller(e) {
  etape = e; p = vise = 0; fini = false; auto = 0; appui = null; geste(); consigne('');
  if (e === 'ruban') { partie = 'a'; image = 0; inviter(700); }
  if (e === 'papier') { partie = 'b'; image = 4; inviter(350); }
  if (e === 'boite') { partie = 'c'; image = 0; inviter(350); }
  if (e === 'ouvre') { partie = 'c'; tC = .22; son.couvercle(); setTimeout(son.carillon, 900); }
  if (e === 'tourne') { partie = 'd'; image = rot = 0; elan = 0; tournee = 0; setTimeout(() => { if (etape === 'tourne') consigne('Elles sont à toi !\nFais-les tourner'); }, 500); setTimeout(() => { if (etape === 'tourne') $('lire').hidden = false; }, 4200); }
}
function boucle(dt, t) {
  if (etape === 'ruban' || etape === 'papier') {
    if (fini) { auto = Math.min(auto + dt * 2.2, etape === 'ruban' ? .95 : 1.05); vise = Math.min(1, vise + auto * dt); } else if (!appui && vise > 0) vise = Math.max(0, vise - dt * (etape === 'ruban' ? .5 : .25));
    const avant = p; p += (vise - p) * Math.min(1, dt * 16); if (Math.abs(vise - p) < .0015) p = vise; sens = p >= avant ? 1 : -1;
    const [a, b] = PARTIES[partie]; image = a + p * (b - a);
    const vit = Math.abs(p - avant) / dt; bruitT -= dt; if (vit > .05 && bruitT < 0 && p < .8) { etape === 'ruban' ? son.satin(borne(vit * 1.4, .25, 1)) : son.dechire(borne(vit * 1.1, .2, 1)); bruitT = etape === 'ruban' ? .07 : .075; }
    if (p >= .999) { const q = etape === 'ruban' ? 'b' : 'c'; if (complet(q)) aller(etape === 'ruban' ? 'papier' : 'boite'); else patiente(); }
  } else if (etape === 'boite') { tremble = appui || veutOuvrir ? 2 : 0; if (veutOuvrir) { if (complet('d')) { veutOuvrir = false; aller('ouvre'); } else patiente(); } }
  else if (etape === 'ouvre') { tremble = 0; const suivante = nom('c', Math.min(95, Math.ceil(tC * 30))); if (pret.has(suivante) || tC === .22) tC += dt; sens = 1; image = Math.min(95, tC * 30); eclat += (borne((tC - .45) / .7) - eclat) * Math.min(1, dt * 5); if (tC >= DUREE_C) aller('tourne'); }
  else if (etape === 'tourne' || etape === 'lettre') {
    if (!appui) { rot += (elan + (Math.abs(elan) < 14 && !calme ? 20 : 0)) * dt; elan *= Math.exp(-dt * 2.2); } sens = elan < -4 ? -1 : 1; image = rot; eclat += (.62 - eclat) * Math.min(1, dt);
  }
  zoom += ((etape === 'accueil' ? 0 : 1) - zoom) * Math.min(1, dt * 1.6); incl.x += (incl.bx - incl.x) * Math.min(1, dt * 6); incl.y += (incl.by - incl.y) * Math.min(1, dt * 6);
  choisir(dt); dessiner(dt, t);
}

// ---------- doigt, clavier, inclinaison ----------
toile.addEventListener('pointerdown', e => { if (!e.isPrimary) return; son.ouvrirSon(); appui = { x: e.clientX, y: e.clientY, p: vise, l: e.clientX, t: performance.now() }; try { toile.setPointerCapture(e.pointerId); } catch (_) { /* rien */ } if (INVITES[etape]) { geste(); consigne(''); } });
toile.addEventListener('pointermove', e => {
  if (!appui) { if (e.pointerType === 'mouse' && !gyro) { incl.bx = (e.clientX / L - .5) * 1.6; incl.by = (e.clientY / H - .5) * 1.4; } return; }
  const dx = e.clientX - appui.x, dy = e.clientY - appui.y;
  if (etape === 'ruban' && !fini) { vise = borne(appui.p + Math.max(0, dy) / (H * .42)); if (vise > .56) fini = true; }
  if (etape === 'papier' && !fini) { vise = borne(appui.p + Math.hypot(dx, dy) / (L * 1.05)); if (vise > .5) fini = true; }
  if (etape === 'boite' && (dy < -H * .07)) veutOuvrir = true;
  if (etape === 'tourne') { const n = performance.now(), d = (e.clientX - appui.l) / cadre.w * 150; rot += d; tournee += Math.abs(d); elan = elan * .6 + .4 * d / Math.max(.008, (n - appui.t) / 1000); appui.t = n; appui.l = e.clientX; if (tournee > 66 && !dit) { dit = true; consigne('Les vraies arrivent bientôt'); setTimeout(() => { if (etape === 'tourne') consigne(''); }, 4200); } if (tournee > 110) $('lire').hidden = false; }
});
['pointerup', 'pointercancel'].forEach(n => toile.addEventListener(n, () => { if (appui && etape === 'boite' && n === 'pointerup') { veutOuvrir = true; appui = null; return; } if (appui && etape === 'tourne') { elan = performance.now() - appui.t > 90 ? 0 : borne(elan, -520, 520); } appui = null; if (!fini) inviter(1500); }));
toile.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (e.target.closest('button')) return; if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { geste(); consigne(''); if (etape === 'ruban' || etape === 'papier') fini = true; else if (etape === 'boite') veutOuvrir = true; } if (etape === 'tourne') { if (e.code === 'ArrowRight') elan = 130; if (e.code === 'ArrowLeft') elan = -130; } });
let gyro = false, zero = null;
function incliner(e) { if (e.gamma == null) return; gyro = true; const b = borne(e.beta, -80, 80), g = borne(e.gamma, -60, 60); if (!zero) zero = { b, g }; zero.b += (b - zero.b) * .005; zero.g += (g - zero.g) * .005; incl.bx = borne((g - zero.g) / 20, -1.2, 1.2); incl.by = borne((b - zero.b) / 24, -1, 1); }
$('partir').onclick = async () => {
  son.ouvrirSon(); son.musiqueDouce(); $('accueil').classList.add('parti'); aller('ruban');
  try { if (typeof DeviceOrientationEvent !== 'undefined') { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return; addEventListener('deviceorientation', incliner); } } catch (e) { /* sans inclinaison, tout marche quand même */ }
};

// ---------- ticket de caisse ----------
const deB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function lireMessage() {
  try {
    const cle = new URLSearchParams(location.hash.slice(1)).get('k'), r = await fetch('message.json'); if (!r.ok) throw 0; const m = await r.json(); if (m.clair) return m.clair; if (!cle) throw 0;
    const k = await crypto.subtle.importKey('raw', deB64(cle), 'AES-GCM', false, ['decrypt']); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(m.iv) }, k, deB64(m.texte)));
  } catch (e) { return 'Joyeux Noël Maman.'; }
}
const message = lireMessage();
{ // trois bandes surpiquées, puis un sapin en code-barres
  let g = ''; for (let i = 0; i < 3; i++) { const u = 18 + i * 84; g += `<path d="M${u} 92l62-92h52l-62 92z" fill="#e0cfb4"/>`; for (let k = 1; k < 5; k++) g += `<path d="M${u + k * 10.4} 92l62-92" stroke="#4f4234" stroke-width="1.5" stroke-dasharray="4.5 3.5"/>`; } $('bandes').innerHTML = g;
  let b = '', x0 = 14, n = 7; const suivant = () => (n = (n * 73 + 41) % 101) / 101; while (x0 < 186) { const w = 1.4 + suivant() * 4.2, c = Math.abs(x0 + w / 2 - 100) / 86, noir = (y0, y1) => { if (y1 - y0 > 1) b += `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${w.toFixed(1)}" height="${(y1 - y0).toFixed(1)}" fill="#1b1719"/>`; }; let sol = 12; for (let q = 0; q < 3; q++) { const large = .40 + q * .29, base = 50 + q * 39, h = 38 + q * 14; if (c < large) noir(Math.max(sol, base - (1 - c / large) * h), base); sol = base + 4; } if (c < .11) noir(132, 148); x0 += w + 1.3 + suivant() * 2.6; } b += '<path d="M100 1l2.600 5.700 6.200.700-4.600 4.200 1.300 6.100-5.500-3.100-5.500 3.100 1.300-6.100-4.600-4.200 6.200-.700z" fill="#c08a2e"/>'; $('sapin').innerHTML = b;
}
let vite = calme; $('caisse').addEventListener('click', () => { vite = true; });
$('lire').onclick = async () => {
  etape = 'lettre'; appui = null; consigne(''); $('lire').hidden = true; const C = $('caisse'), R = $('rouleau'), K = $('ticket'), T = $('texte'); C.hidden = false; if (T.childElementCount) return;
  C.classList.add('imprime'); K.style.visibility = 'hidden'; const mot = (await message).trim().split('\n'), paye = /^Payé par : (.+)$/.exec(mot[0]); if (paye) { $('payeur').textContent = paye[1]; mot.shift(); } const txt = mot.join('\n').trim(); await document.fonts.load('1rem "Playwrite FR Moderne"').catch(() => {});
  const large = T.clientWidth, jauge = document.createElement('span'); jauge.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'; T.append(jauge); const lignes = [];
  for (const par of txt.split('\n')) { let l = ''; for (const mot of par.split(' ')) { jauge.textContent = l ? l + ' ' + mot : mot; if (jauge.offsetWidth > large && l) { lignes.push(l); l = mot; } else l = jauge.textContent; } lignes.push(l); }
  T.textContent = ''; const E = lignes.map(l => { const d = document.createElement('div'); d.className = 'ligne'; d.textContent = l; T.append(d); return d; });
  // le papier sort de la fente, ligne par ligne
  const haut = K.offsetTop, vue = R.clientHeight, total = K.offsetHeight; let sorti = 0; const place = () => { K.style.transform = `translateY(${vue - haut - sorti}px)`; }; place(); K.style.visibility = ''; await attendre(vite ? 0 : 450);
  let prec = performance.now(), prochain = 0; await new Promise(fin => requestAnimationFrame(function sortir(t) { const dt = Math.min(.05, (t - prec) / 1000); prec = t; if (t > prochain) { son.imprime(); prochain = t + 95; } const rythme = Math.sin(t / 47) > -.35 ? 1.35 : .12; sorti = Math.min(total, sorti + dt * (vite ? 2600 : 190 * rythme)); place(); sorti < total ? requestAnimationFrame(sortir) : fin(); }));
  son.arrache(); K.style.transition = 'transform .16s'; K.style.transform = `translateY(${vue - haut - total - 14}px) rotate(-1.6deg)`; await attendre(190);
  C.classList.remove('imprime'); const cale = R.clientHeight - vue; void cale; K.style.transition = 'transform .85s cubic-bezier(.25,.9,.3,1)'; K.style.transform = 'none'; await attendre(calme ? 0 : 950); R.classList.add('libre');
  // puis le mot s'écrit à la main
  const cible = Math.max(0, T.offsetTop + K.offsetTop - R.clientHeight * .42); await attendre(vite ? 0 : 1300); if (cible > R.scrollTop) R.scrollTo({ top: cible, behavior: calme ? 'auto' : 'smooth' }); await attendre(vite ? 100 : 700);
  for (const [i, d] of E.entries()) { const n = lignes[i].length; if (!n) { d.classList.add('ecrite'); await attendre(vite ? 0 : 220); continue; } const ms = vite ? 60 : n * 46; d.style.transitionDuration = ms + 'ms'; void d.offsetWidth; d.classList.add('ecrite'); const f = performance.now() + ms; while (performance.now() < f && !(vite && ms > 60)) { son.plume(); await attendre(170); } if (vite) d.style.transitionDuration = '60ms'; }
  await attendre(900); $('suite').hidden = false; $('rouleau').scrollTo({ top: 9999, behavior: 'smooth' });
};
$('revoir').onclick = () => { $('caisse').hidden = true; etape = 'tourne'; $('lire').hidden = false; };
$('essayer').onclick = () => { $('voile').classList.add('la'); setTimeout(() => { location.href = 'essayage.html' + location.search; }, 650); };
addEventListener('pageshow', e => { if (e.persisted) $('voile').classList.remove('la'); });

// ---------- lancement ----------
let avant = 0; requestAnimationFrame(function image_(ms) { const t = ms / 1000, dt = borne(t - avant, .001, .05); avant = t; boucle(dt, t); requestAnimationFrame(image_); });
(async () => {
  await charger(suite('a'), v => { $('partir').textContent = `Une seconde… ${Math.round(v * 100)} %`; });
  $('partir').textContent = 'M\u2019approcher'; $('partir').disabled = false;
  for (const q of ['b', 'c']) await charger(suite(q));
  const reduites = Array.from({ length: TOUR / 5 }, (_, i) => i * 5); await charger([...reduites.map(i => nom('e', i)), ...grossier().slice(0, 60)]);
  for (const i of reduites) { const n = nom('e', i); if (blobs.has(n)) try { petites.set(i, await createImageBitmap(blobs.get(n))); } catch (e) { /* vue ignorée */ } }
  await charger(grossier().slice(60));
})();
window.__c = { aller, get etape() { return etape; }, get image() { return partie + Math.round(image); }, get charge() { return blobs.size; }, get allure() { return Math.round(allure); }, get reduite() { return [...petites.values()].includes(montree); }, get pret() { return complet('d'); }, get rates() { return rates; }, poser(q, i) { etape = 'fixe'; partie = q; image = i; }, get prete() { return pret.has(nom(partie, tour(partie, Math.round(image)))); } };
