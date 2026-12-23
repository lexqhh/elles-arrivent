/* Essayage : suit les deux pieds et y pose les chaussures.
   Les images de la caméra ne quittent jamais le téléphone. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const RESEAU = 'vendor/webarrocks/NN_FOOT_31.json';

  // Repère du suivi : X = côté, Y = vers les orteils, Z = vers le haut.
  const MODELES = {
    vraie: { url: 'modeles/chaussure.glb', echelle: 1.35, position: [0.02, 0.045, -0.43], tourne: true, cuit: false, bas: -0.43 }
  };
  const modele = MODELES[params.get('modele')] || MODELES.vraie;

  let three = null, enMarche = false, manuel = null, prendre = false, photo = null;
  let vus = 0, dernierVu = 0, debut = 0;
  const pose = [{ t: 0, on: false }, { t: 0, on: false }];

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

  // Le masque ne garde que la jambe : le reste du pied est dans la chaussure.
  function jambeSeule(m) {
    if (modele.cuit) return;
    m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = g.attributes.position, v = new THREE.Vector3(), garde = [];
    for (let i = 0; i < p.count; i += 3) {
      const t = [0, 1, 2].map(k => v.fromBufferAttribute(p, i + k).applyMatrix4(m.matrix).clone());
      if (t.every(q => q.y < -.13)) t.forEach(q => garde.push(q.x * .86, q.y * .94 - .02, q.z));
    }
    const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(garde, 3));
    n.setIndex([...Array(garde.length / 3).keys()]); n.computeVertexNormals();
    m.geometry = n; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.updateMatrix();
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
      const [nn, chaussure, masque] = await Promise.all([chargerReseau(), charger(modele.url), charger('modeles/occluder.glb')]);
      const [w, h] = taille();
      for (const id of ['camera', 'chaussures']) { $(id).width = w; $(id).height = h; }
      three = await HandTrackerThreeHelper.init({
        poseLandmarksLabels: ['ankleBack', 'ankleOut', 'ankleIn', 'ankleFront', 'heelBackOut', 'heelBackIn', 'pinkyToeBaseTop', 'middleToeBaseTop', 'bigToeBaseTop'],
        enableFlipObject: true, cameraZoom: 1, freeZRot: false, threshold: +(params.get('seuil') || .82),
        scanSettings: {
          multiDetectionSearchSlotsRate: .5, multiDetectionMaxOverlap: .3, multiDetectionOverlapScaleXY: [.5, 1], multiDetectionEqualizeSearchSlotScale: true,
          multiDetectionForceSearchOnOtherSide: true, multiDetectionForceChirality: 1, disableIsRightHandNNEval: true,
          overlapFactors: [1, 1, 1], translationScalingFactors: [.3, .3, 1], nScaleLevels: 2, scale0Factor: .5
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
      const occ = masque.children[0];
      occ.scale.multiplyScalar(.95); occ.position.add(new THREE.Vector3(0, -.02, 0));
      jambeSeule(occ);
      HandTrackerThreeHelper.add_threeOccluder(occ);
      groupeManuel(groupe);

      $('jauge').style.width = '100%';
      debut = performance.now(); enMarche = true;
      montrer(null); $('barre').hidden = false; aide('Place tes pieds dans les deux formes');
    } catch (e) { console.log('essayage', e); souci('charge'); }
  }

  function souci(type) {
    const t = {
      camera: ['La caméra est bloquée', 'Touche « Réessayer » puis « Autoriser ». Si rien ne s’affiche, va dans Réglages, Apps, Safari, Appareil photo, et choisis « Autoriser ».'],
      charge: ['Les chaussures se sont perdues', 'La connexion a coupé pendant le chargement. Vérifie le Wi-Fi, puis réessaie.']
    }[type];
    $('souci-titre').textContent = t[0]; $('souci-texte').textContent = t[1]; $('souci').dataset.type = type; montrer('souci');
  }

  // ---------- à chaque image ----------
  const rebond = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 11);
  let avant = performance.now();
  function suivi(etats) {
    const mtn = performance.now(), dt = Math.min(.05, (mtn - avant) / 1000); avant = mtn;
    if (!enMarche) return;
    if (manuel && manuel.actif) { three.trackersParent.forEach(p => { p.visible = false; }); }
    let n = 0;
    (Array.isArray(etats) ? etats : [etats]).forEach((e, i) => {
      const p = pose[i];
      if (e.isDetected) { n++; if (!p.on) { p.on = true; if (mtn - (p.fin || -1e9) > 1500) p.t = 0; } }
      else if (p.on) { p.on = false; p.fin = mtn; }
      if (!p.on && mtn - (p.fin || -1e9) > 450) three.trackersParent[i].visible = false;
      p.t = Math.min(1.2, p.t + dt / .9);
      // la chaussure tombe sur le pied et rebondit un peu
      const k = rebond(p.t);
      [three.trackersRight[i], three.trackersLeft[i]].forEach(tr => tr.children.forEach(c => {
        if (c.userData.isOccluder) return;
        c.position.z = (1 - k) * .9; const s = .55 + .45 * k; c.scale.set(s, s, s);
      }));
    });
    if (n) { vus += dt; dernierVu = mtn; }
    $('formes').classList.toggle('la', !n && mtn - dernierVu > 700 && !(manuel && manuel.actif));
    if (!(manuel && manuel.actif)) {
      if (n) { aide(vus < 4 ? 'Bouge les pieds, elles te suivent' : ''); $('manuel').hidden = true; }
      else {
        const attente = mtn - Math.max(debut, dernierVu);
        if (attente > 1200 && attente < 9000) aide('Place tes pieds dans les deux formes');
        if (attente > 9000) aide('Je ne vois pas tes pieds. Montre-les en entier, chevilles comprises, avec plus de lumière.');
        if (attente > 15000) $('manuel').hidden = false;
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
      const p = doigts.get(e.pointerId); if (!p || !manuel.actif) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      const u = 2 * -g.position.z * Math.tan(three.camera.fov * Math.PI / 360) / innerHeight / doigts.size;
      g.position.x += dx * u; g.position.y -= dy * u;
      if (doigts.size === 2 && d0) { const d1 = etat(); g.scale.multiplyScalar(Math.min(1.2, Math.max(.8, d1.d / d0.d))); g.rotation.z -= d1.r - d0.r; d0 = d1; }
    });
    ['pointerup', 'pointercancel'].forEach(n => el.addEventListener(n, e => { doigts.delete(e.pointerId); d0 = null; }));
  }
  $('manuel').onclick = () => { manuel.actif = manuel.g.visible = true; $('manuel').hidden = true; aide('Glisse-les sur tes pieds. Écarte deux doigts pour les agrandir.'); setTimeout(() => aide(''), 6000); };

  // ---------- divers ----------
  let r = 0;
  addEventListener('resize', () => { clearTimeout(r); r = setTimeout(() => { if (enMarche) HandTrackerThreeHelper.resize(...taille()); }, 250); });
  $('ouvrir').onclick = demarrer;
  $('reessayer').onclick = () => $('souci').dataset.type === 'camera' ? location.reload() : demarrer();
  chargerReseau().catch(() => {}); // prend de l'avance
  window.__essai = { get vus() { return vus; }, get three() { return three; }, get manuel() { return manuel; } };
})();
