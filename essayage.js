/* Essayage : suit les deux pieds et y pose les chaussures.
   Les images de la caméra ne quittent jamais le téléphone. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const RESEAU = 'vendor/webarrocks/NN_FOOT_31.json';

  // Repère du suivi : X = côté, Y = vers les orteils, Z = vers le haut.
  const MODELES = {
    vraie: { url: 'modeles/chaussure.glb', echelle: 1.4, position: [0.02, 0.045, -0.43], tourne: true, bas: -0.43 }
  };
  const PATIENCE = +(params.get('patience') || 900);
  const TROP_GRAND = 1.25; // taille de la zone d'un pied : de .35 à 1.1 en vrai, au-delà ce sont deux pieds confondus
  const modele = MODELES[params.get('modele')] || MODELES.vraie;

  let three = null, enMarche = false, manuel = null, prendre = false, photo = null;
  let ajuste = 1; // taille réglée en écartant deux doigts
  let vus = 0, dernierVu = 0, debut = 0;

  const montrer = id => ['depart', 'attente', 'souci'].forEach(e => { $(e).hidden = e !== id; });
  const aide = txt => { if ($('aide').textContent !== txt) $('aide').textContent = txt; $('aide').hidden = !txt; };
  const taille = () => { const d = Math.min(window.devicePixelRatio || 1, 2); return [Math.round(innerWidth * d), Math.round(innerHeight * d)]; };

  // ---------- chargement ----------
  let reseau = null;
  function chargerReseau() {
    if (!reseau) reseau = (async () => {
      const r = await fetch(RESEAU);
      if (!r.ok) throw new Error('reseau');
      if (!r.body) return r.json();
      const total = 19597238, lecteur = r.body.getReader(), morceaux = [];
      let lu = 0;
      for (;;) {
        const { done, value } = await lecteur.read();
        if (done) break;
        morceaux.push(value); lu += value.length;
        $('jauge').style.width = Math.min(96, lu / total * 96) + '%';
      }
      return JSON.parse(await new Blob(morceaux).text());
    })().catch(e => { reseau = null; throw e; });
    return reseau;
  }
  const charger = url => new Promise((ok, non) => new THREE.GLTFLoader().load(url, g => ok(g.scene), undefined, non));

  function ombre() { // ombre douce sous la semelle : ancre la chaussure au sol
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const x = c.getContext('2d'); x.filter = 'none';
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(.55, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.translate(64, 128); x.scale(62, 126); x.fillStyle = g; x.fillRect(-1, -1, 2, 2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.92, 1.75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(0, .06, modele.bas - .005); m.renderOrder = -1e6;
    return m;
  }

  // Masque de la jambe : un fourreau lisse qui sort de la chaussure et s'évase. Il est assez large pour un
  // pantalon, une grosse chaussette ou une tige de bottine : la chaussure passe toujours derrière.
  function jambe() {
    //            hauteur, milieu en longueur, demi-largeur, demi-longueur
    const anneaux = [[-.12, -.43, .13, .18], [.02, -.44, .165, .205], [.12, -.48, .2, .235], [.26, -.53, .235, .275], [.6, -.57, .28, .35], [1.6, -.62, .34, .42]];
    const N = 32, p = [], f = [];
    for (const [z, y, l, L] of anneaux) for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI; p.push(.02 + l * Math.cos(a), y + L * Math.sin(a), z); }
    for (let k = 0; k < anneaux.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * N + i, b = k * N + (i + 1) % N; f.push(a, b, a + N, b, b + N, a + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(f); g.computeVertexNormals();
    return new THREE.Mesh(g);
  }

  function lumieres(scene) { // une pièce simple, floutée, sert de reflets
    const piece = new THREE.Scene(), mur = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: 0x8d8780, side: THREE.BackSide })); piece.add(mur);
    const lampe = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); piece.add(m); };
    lampe(0xfff1dc, 7, 0, 4.6, 1, 4, 3); lampe(0xe6efff, 4, -4.6, 1.5, 0, 3, 4); lampe(0xffffff, 1.6, 4.6, 0, 2, 2, 4);
    const g = new THREE.PMREMGenerator(three.renderer); scene.environment = g.fromScene(piece, .04).texture; g.dispose();
    const a = new THREE.DirectionalLight(0xfff4e4, .7); a.position.set(-1.5, 5, 3); scene.add(a);
  }

  // ---------- démarrage ----------
  async function demarrer() {
    montrer('attente'); $('attente-texte').textContent = 'Les chaussures lacent leurs lacets…';
    if (!window.isSecureContext || !navigator.mediaDevices) return souci('camera');
    let video = null;
    try {
      if (params.get('video')) { // tests sur ordinateur
        video = document.createElement('video'); video.src = params.get('video'); video.loop = video.muted = video.playsInline = true;
        await video.play();
      } else { // demande l'accès tout de suite, pendant le geste
        const flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } });
        video = document.createElement('video'); video.setAttribute('playsinline', ''); video.muted = true; video.srcObject = flux;
        await video.play();
      }
    } catch (e) { console.log('camera', e && e.name); return souci('camera'); }
    try {
      const [nn, chaussure] = await Promise.all([chargerReseau(), charger(modele.url)]);
      const [w, h] = taille();
      for (const id of ['camera', 'chaussures']) { $(id).width = w; $(id).height = h; }
      three = await HandTrackerThreeHelper.init({
        poseLandmarksLabels: ['ankleBack', 'ankleOut', 'ankleIn', 'ankleFront', 'heelBackOut', 'heelBackIn', 'pinkyToeBaseTop', 'middleToeBaseTop', 'bigToeBaseTop'],
        enableFlipObject: true, cameraZoom: 1, freeZRot: false, threshold: +(params.get('seuil') || .7),
        scanSettings: {
          multiDetectionSearchSlotsRate: .5, multiDetectionMaxOverlap: +(params.get('chevauche') || .65), multiDetectionOverlapScaleXY: [.5, 1], multiDetectionEqualizeSearchSlotScale: true,
          multiDetectionForceSearchOnOtherSide: true, multiDetectionForceChirality: 1, disableIsRightHandNNEval: true,
          overlapFactors: [1.7, 1.7, 1], translationScalingFactors: [.3, .3, 1], nScaleLevels: 2, scale0Factor: .5
        },
        VTOCanvas: $('chaussures'), handTrackerCanvas: $('camera'), NNs: [nn], maxHandsDetected: 2,
        videoSettings: { videoElement: video },
        stabilizationSettings: { NNSwitchMask: { isRightHand: false, isFlipped: false } },
        hideTrackerIfDetectionLost: false, // on garde la pose un court instant, voir suivi()
        landmarksStabilizerSpec: { minCutOff: .001, beta: 5 },
        callbackTrack: suivi
      });
      $('camera').style.zIndex = 3; // corrige un défaut d'affichage de Safari
      three.renderer.toneMapping = THREE.ACESFilmicToneMapping; three.renderer.outputEncoding = THREE.sRGBEncoding;
      lumieres(three.scene);

      const groupe = new THREE.Group(); groupe.name = 'chaussure';
      if (modele.tourne) chaussure.rotation.x = Math.PI / 2; // modèle : haut = Y, avant = -Z
      chaussure.scale.multiplyScalar(modele.echelle); chaussure.position.add(new THREE.Vector3().fromArray(modele.position));
      groupe.add(chaussure, ombre());
      groupe.updateMatrixWorld(true);
      HandTrackerThreeHelper.add_threeObject(groupe);
      // chaussure gauche : mêmes formes en miroir, logos remis dans le bon sens
      const image = (u, srgb) => new Promise(ok => new THREE.TextureLoader().load(u, t => { t.flipY = false; if (srgb) t.encoding = THREE.sRGBEncoding; ok(t); }, undefined, () => ok(null)));
      const [couleurG, reliefG] = await Promise.all([image('modeles/gauche-couleur.jpg', true), image('modeles/gauche-relief.jpg')]), fin = three.renderer.capabilities.getMaxAnisotropy();
      const regle = (o, g) => { if (!o.isMesh || !o.material.map || !o.material.isMeshStandardMaterial) return; if (g && couleurG && reliefG) { o.material = o.material.clone(); o.material.map = couleurG; o.material.normalMap = reliefG; } o.material.envMapIntensity = .58; [o.material.map, o.material.normalMap].forEach(t => { t.anisotropy = fin; t.needsUpdate = true; }); };
      groupe.traverse(o => regle(o, false)); three.trackersRight.forEach(tr => tr.traverse(o => regle(o, false))); three.trackersLeft.forEach(tr => tr.traverse(o => regle(o, true)));
      HandTrackerThreeHelper.add_threeOccluder(jambe());
      groupeManuel(groupe);
      unParUn();

      $('jauge').style.width = '100%';
      debut = performance.now(); enMarche = true;
      montrer(null); $('barre').hidden = $('manuel').hidden = false; aide('Écarte un peu les pieds et place-les dans les deux formes');
    } catch (e) { console.log('essayage', e); souci('charge'); }
  }

  function souci(type) {
    const t = {
      camera: ['La caméra est bloquée', 'Touche « Réessayer » puis « Autoriser ». Si rien ne s’affiche, va dans Réglages, Apps, Safari, Appareil photo, et choisis « Autoriser ».'],
      charge: ['Les chaussures se sont perdues', 'La connexion a coupé pendant le chargement. Vérifie le Wi-Fi, puis réessaie.']
    }[type];
    $('souci-titre').textContent = t[0]; $('souci-texte').textContent = t[1]; $('souci').dataset.type = type; montrer('souci');
  }

  // ---------- trouver les deux pieds ----------
  // Le réseau prend parfois les deux pieds pour un seul, énorme, ou s'arrête au premier.
  // On lâche alors sa prise pour qu'il cherche ailleurs, et rien ne s'affiche avant d'être sûr.
  const aLacher = [false, false];
  const lacher = e => { e.isDetected = false; e.detected = 0; aLacher[derniers.indexOf(e)] = true; };
  window.lacherPied = i => { const l = aLacher[i]; aLacher[i] = false; return l; }; // appelé par WebARRocksHand.js
  // Où chercher (appelé par WebARRocksHand.js, ligne ajoutée) : à côté du pied déjà trouvé, sinon dans les
  // deux formes dessinées à l'écran. Un essai sur trois reste au balayage normal de toute l'image.
  const ECARTS = []; // [écart de côté, écart en longueur], en tailles de pied
  for (const c of [.6, .85, .45, 1.15, 1.5]) for (const l of [0, .22, -.22]) ECARTS.push([c, l]);
  const FORMES = []; for (const y of [.5, .36]) FORMES.push([.3, y, .7], [.7, y, .7]);
  // « Pied » énorme : les deux vrais sont dedans, de part et d'autre du milieu.
  const DEDANS = []; for (const [c, t] of [[.22, .5], [.27, .55], [.18, .42], [.3, .65]]) for (const l of [0, .12, -.12]) DEDANS.push([c, l, t], [-c, l, t]);
  let enorme = null;
  const place = (o, cote, long, t) => { // déplacement dans l'axe du pied o, en coordonnées de l'image (0 à 1)
    const a = o.rz, x = (o.x + 1) / 2 + cote * Math.cos(a) - long * Math.sin(a), y = (o.y + 1) / 2 + (cote * Math.sin(a) + long * Math.cos(a)) * innerWidth / innerHeight;
    return x < .02 || x > .98 || y < .02 || y > .98 ? null : [x, y, t];
  };
  const tour = [0, 0]; let derniers = [];
  window.indicePied = i => {
    if (derniers.length < 2 || derniers[i].isDetected) return null;
    const k = Math.floor(tour[i]++ / 2), autre = derniers[1 - i];
    if (autre.isDetected && autre.s < TROP_GRAND) {
      if (k % 3 === 2) return null;
      const [c, l] = ECARTS[(k - Math.floor(k / 3)) % ECARTS.length], t = autre.s;
      return place(autre, (autre.isRightHand ? -1 : 1) * c * t, l * t, t);
    }
    if (enorme && performance.now() - enorme.quand < 1500) {
      if (k % 4 === 3) return null;
      const [c, l, t] = DEDANS[(k - Math.floor(k / 4) + i) % DEDANS.length];
      return place(enorme, c * enorme.s, l * enorme.s, t * enorme.s);
    }
    return k % 4 ? null : FORMES[(k / 4 + i) % FORMES.length];
  };
  // Une prise n'est lâchée que si elle est sûrement fausse : un pied géant, ou deux fois le même pied.
  let depuisGeant = 0, depuisDouble = 0;
  function trier(etats, mtn) {
    derniers = etats;
    const la = etats.filter(e => e.isDetected), geant = la.find(e => e.s > TROP_GRAND && (la.length === 1 || la.some(x => x.s < e.s / 1.75)));
    if (!geant) { depuisGeant = 0; return; }
    enorme = { x: geant.x, y: geant.y, s: geant.s, rz: geant.rz, quand: mtn }; geant.ecarte = mtn;
    depuisGeant = depuisGeant || mtn;
    if (mtn - depuisGeant > PATIENCE) { lacher(geant); depuisGeant = 0; }
  }

  // Les pieds se dessinent l'un après l'autre : la jambe de l'un ne coupe jamais la chaussure de l'autre.
  function unParUn() {
    const rendu = three.renderer, dessiner = rendu.render.bind(rendu), [a, b] = three.trackersParent;
    rendu.render = (scene, camera) => {
      if (!a.visible || !b.visible || scene !== three.scene) return dessiner(scene, camera);
      const [loin, pres] = a.matrix.elements[14] < b.matrix.elements[14] ? [a, b] : [b, a];
      pres.visible = false; dessiner(scene, camera);
      pres.visible = true; loin.visible = false; rendu.autoClear = false; rendu.clearDepth(); dessiner(scene, camera);
      loin.visible = rendu.autoClear = true;
    };
  }

  // ---------- mémoire de chaque pied ----------
  // Le réseau se trompe par instants. Chaque pied garde donc sa dernière bonne position : un saut isolé est ignoré,
  // une perte courte ne se voit pas, et les tremblements sont lissés sans retarder les vrais mouvements.
  const LONGUEUR = 1.2, GARDE = 600;
  const pistes = [0, 1].map(() => ({ on: false, u: 0, v: 0, lz: 0, q: null, cote: 0, vu: 0, ne: 0, n: 0, douteux: 0, t: 0, egal: 1 }));
  let centre = null;
  const ecart = (a, b) => Math.hypot(a.u - b.u, a.v - b.v) / (LONGUEUR * Math.exp(-(a.lz + b.lz) / 2));
  function lire(etats, mtn) {
    const vues = [];
    etats.forEach((e, i) => {
      if (!e.isDetected || e.ecarte === mtn) return;
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), droit = three.trackersRight[i].visible, tr = (droit ? three.trackersRight : three.trackersLeft)[i].position;
      three.trackersParent[i].matrix.decompose(p, q, new THREE.Vector3());
      if (!(p.z < -.1)) return;
      centre = [tr.x * (droit ? 1 : -1), tr.y, tr.z];
      vues.push({ e, u: p.x / -p.z, v: p.y / -p.z, lz: Math.log(-p.z), q, droit });
    });
    return vues;
  }
  function naitre(p, d, mtn) { Object.assign(p, { on: true, u: d.u, v: d.v, lz: d.lz, q: d.q.clone(), cote: d.droit ? .6 : -.6, vu: mtn, ne: mtn, n: 1, douteux: 0, t: 0, egal: 1 }); }
  function suivre(etats, mtn, dt) {
    let vues = lire(etats, mtn);
    const actives = () => pistes.filter(p => p.on);
    if (vues.length === 2 && ecart(vues[0], vues[1]) < .4) { // deux fois le même pied : on garde celui qu'on suivait
      const note = d => Math.min(9, ...actives().map(p => ecart(p, d))) - d.e.detected * .01, [bon, faux] = note(vues[0]) <= note(vues[1]) ? vues : [vues[1], vues[0]];
      depuisDouble = depuisDouble || mtn; if (mtn - depuisDouble > 250) { lacher(faux.e); depuisDouble = 0; }
      vues = [bon];
    } else depuisDouble = 0;
    // chaque vue va au pied le plus proche
    const paires = []; for (const p of actives()) for (const d of vues) paires.push([ecart(p, d), p, d]);
    paires.sort((a, b) => a[0] - b[0]); const pris = new Set();
    for (const [e, p, d] of paires) {
      if (pris.has(p) || pris.has(d) || e > .7) continue; pris.add(p); pris.add(d);
      if (e > .3 && mtn - p.vu < 200) { p.douteux = p.douteux || mtn; if (mtn - p.douteux < 130) continue; } // saut isolé
      p.douteux = 0; p.vu = mtn; p.n++;
      const vite = Math.min(1, e / .05), a = 1 - Math.exp(-dt / (.07 - .058 * vite)), z = 1 - Math.exp(-dt / .16);
      p.u += (d.u - p.u) * a; p.v += (d.v - p.v) * a; p.lz += (d.lz - p.lz) * z;
      p.q.slerp(d.q, 1 - Math.exp(-dt / (p.q.angleTo(d.q) > .5 ? .04 : .09)));
      p.cote += ((d.droit ? 1 : -1) - p.cote) * Math.min(1, dt * 4);
    }
    for (const d of vues) if (!pris.has(d)) {
      const libre = pistes.find(p => !p.on) || pistes.find(p => !pris.has(p) && mtn - p.vu > 250);
      if (libre && !actives().some(p => p !== libre && ecart(p, d) < .4)) naitre(libre, d, mtn);
    }
    for (const p of actives()) if (mtn - p.vu > (p.n < 5 ? 120 : GARDE)) p.on = false;
    // gauche ou droite : la place des pieds l'un par rapport à l'autre est plus sûre que l'avis du réseau
    const [a, b] = actives(), y = new THREE.Vector3();
    if (b) {
      let dx = 0, dy = 0; for (const p of [a, b]) { y.set(0, 1, 0).applyQuaternion(p.q); dx += y.x; dy += y.y; }
      const cote = ((a.u - b.u) * dy - (a.v - b.v) * dx) / Math.hypot(dx, dy) / (LONGUEUR * Math.exp(-(a.lz + b.lz) / 2));
      if (Math.abs(cote) > .2) { a.cote = Math.sign(cote); b.cote = -a.cote; }
      else if (a.cote * b.cote > 0) (Math.abs(a.cote) < Math.abs(b.cote) ? a : b).cote *= -1;
    }
    // deux pieds ont la même taille : celui qui paraît trop petit, souvent coupé par le bord, est agrandi
    pistes.forEach((p, i) => { const o = pistes[1 - i], but = p.on && o.on ? Math.min(1.35, Math.max(1, Math.exp((p.lz - o.lz) * .85))) : 1; p.egal += (but - p.egal) * Math.min(1, dt * 5); });
    let n = 0;
    pistes.forEach((p, i) => {
      const la = p.on && p.n >= 4 && mtn - p.ne > 90, par = three.trackersParent[i]; par.visible = la; if (!la) return; n++;
      const z = -Math.exp(p.lz), droit = p.cote > 0;
      par.matrix.compose(new THREE.Vector3(p.u * -z, p.v * -z, z), p.q, new THREE.Vector3(1, 1, 1));
      three.trackersRight[i].visible = droit; three.trackersLeft[i].visible = !droit;
      three.trackersRight[i].position.set(...centre); three.trackersLeft[i].position.set(-centre[0], centre[1], centre[2]);
      p.t = Math.min(1.2, p.t + dt / .9); // la chaussure tombe sur le pied et rebondit un peu
      const k = rebond(p.t), T = ajuste * p.egal;
      [three.trackersRight[i], three.trackersLeft[i]].forEach(tr => tr.children.forEach(c => {
        if (c.userData.isOccluder) return c.scale.setScalar(T);
        c.position.z = (1 - k) * .9; c.scale.setScalar((.55 + .45 * k) * T);
      }));
    });
    return n;
  }

  // ---------- à chaque image ----------
  const rebond = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 11);
  let avant = performance.now();
  function suivi(etats) {
    const mtn = performance.now(), dt = Math.min(.05, (mtn - avant) / 1000); avant = mtn;
    if (!enMarche) return;
    trier(etats, mtn);
    const n = suivre(etats, mtn, dt), main = manuel && manuel.actif;
    if (main) three.trackersParent.forEach(p => { p.visible = false; });
    if (n) { vus += dt; dernierVu = mtn; }
    $('formes').classList.toggle('la', !n && mtn - dernierVu > 700 && !(manuel && manuel.actif));
    if (!(manuel && manuel.actif)) {
      if (n) { aide(vus < 4 ? 'Bouge les pieds, elles te suivent' : vus > 5 && vus < 9 && ajuste === 1 ? 'Trop petites ? Écarte deux doigts sur l’écran' : ''); }
      else {
        const attente = mtn - Math.max(debut, dernierVu);
        if (attente > 1200 && attente < 9000) aide('Écarte un peu les pieds et place-les dans les deux formes');
        if (attente > 9000) aide('Je ne vois pas tes pieds. Montre-les en entier, chevilles comprises, avec plus de lumière.');
      }
    } else three.renderer.render(three.scene, three.camera);
    if (prendre) { prendre = false; requestAnimationFrame(() => {}); composer(); }
  }

  // ---------- photo ----------
  function composer() {
    three.renderer.render(three.scene, three.camera);
    const c = document.createElement('canvas'), a = $('camera'); c.width = a.width; c.height = a.height;
    const x = c.getContext('2d'); x.drawImage(a, 0, 0); x.drawImage($('chaussures'), 0, 0);
    c.toBlob(b => {
      photo = b; $('image').src = URL.createObjectURL(b); $('apercu').hidden = false;
      WEBARROCKSHAND.toggle_pause(true);
    }, 'image/jpeg', .92);
  }
  $('photo').onclick = () => { if (!enMarche) return; prendre = true; $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on'); };
  $('refaire').onclick = () => { $('apercu').hidden = true; URL.revokeObjectURL($('image').src); WEBARROCKSHAND.toggle_pause(false); };
  $('garder').onclick = async () => {
    const f = new File([photo], 'mes-chaussures.jpg', { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { /* partage annulé */ } }
    else { const l = document.createElement('a'); l.href = $('image').src; l.download = f.name; l.click(); }
  };

  // ---------- placement au doigt ----------
  function groupeManuel(source) {
    const g = new THREE.Group();
    const paire = new THREE.Group();
    const droite = source.clone(), gauche = three.trackersLeft[0].children.find(c => !c.userData.isOccluder).clone();
    droite.position.set(.52, 0, 0); gauche.position.set(-.52, 0, 0); droite.scale.set(1, 1, 1); gauche.scale.set(1, 1, 1);
    paire.add(droite, gauche); g.add(paire); g.visible = false; three.scene.add(g);
    // vue de quelqu'un qui regarde ses propres pieds : orteils vers le haut de l'écran
    paire.rotation.x = -.62;
    g.position.set(0, -.9, -7.2);
    manuel = { g, paire, actif: false };
    const doigts = new Map(); let d0 = null;
    const el = $('chaussures');
    const etat = () => { const [a, b] = [...doigts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), r: Math.atan2(b.y - a.y, b.x - a.x) }; };
    el.addEventListener('pointerdown', e => { doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); d0 = doigts.size === 2 ? etat() : null; });
    el.addEventListener('pointermove', e => {
      const p = doigts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (!manuel.actif) { // suivi : deux doigts règlent la taille, pour couvrir une grosse chaussure
        if (doigts.size === 2 && d0) { const d1 = etat(); ajuste = Math.min(1.35, Math.max(.8, ajuste * d1.d / d0.d)); d0 = d1; }
        return;
      }
      const u = 2 * -g.position.z * Math.tan(three.camera.fov * Math.PI / 360) / innerHeight / doigts.size;
      g.position.x += dx * u; g.position.y -= dy * u;
      if (doigts.size === 2 && d0) { const d1 = etat(); g.scale.multiplyScalar(Math.min(1.2, Math.max(.8, d1.d / d0.d))); g.rotation.z -= d1.r - d0.r; d0 = d1; }
    });
    ['pointerup', 'pointercancel'].forEach(n => el.addEventListener(n, e => { doigts.delete(e.pointerId); d0 = null; }));
  }
  $('manuel').onclick = () => {
    manuel.actif = manuel.g.visible = !manuel.actif; $('manuel').textContent = manuel.actif ? 'Suivi auto' : 'Placer au doigt';
    if (manuel.actif) { aide('Glisse-les sur tes pieds. Écarte deux doigts pour les agrandir.'); setTimeout(() => { if (manuel.actif) aide(''); }, 6000); }
  };

  // ---------- divers ----------
  let r = 0;
  addEventListener('resize', () => { clearTimeout(r); r = setTimeout(() => { if (enMarche) HandTrackerThreeHelper.resize(...taille()); }, 250); });
  $('ouvrir').onclick = demarrer;
  $('reessayer').onclick = () => $('souci').dataset.type === 'camera' ? location.reload() : demarrer();
  chargerReseau().catch(() => {}); // prend de l'avance
  window.__essai = { get vus() { return vus; }, get three() { return three; }, get manuel() { return manuel; }, pistes, recommencer() { pistes.forEach(p => { p.on = false; }); enorme = null; } };
})();
