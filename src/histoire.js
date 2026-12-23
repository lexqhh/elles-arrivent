import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as son from './son.js';

const $ = id => document.getElementById(id), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const params = new URLSearchParams(location.search);
const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = THREE.MathUtils.lerp, doux = t => t * t * (3 - 2 * t);
let graine = 7; const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647, entre = (a, b) => a + hasard() * (b - a);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- monde : une chaussure mesure 1 unité, l'avant du chemin est vers -Z ----------
const PAS = 1.12, NB = 62, FIN = NB * PAS;
const cheminX = s => { const k = 1 - doux(borne((s - 48) / 18)); return (Math.sin(s * .105) * 3.4 + Math.sin(s * .041 + 1) * 2 - 1.68) * k; };
const P = s => V3(cheminX(s), 0, -s);
const cap = s => { const a = P(s - .1), b = P(s + .1); return Math.atan2(-(b.x - a.x), -(b.z - a.z)); }; // rotation Y

const rendu = new THREE.WebGLRenderer({ canvas: $('monde'), antialias: true, powerPreference: 'high-performance' });
rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.0;
rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x37477f, 14, 78);
const camera = new THREE.PerspectiveCamera(58, 1, .1, 260);
const env = new THREE.PMREMGenerator(rendu).fromScene(new RoomEnvironment(), .04).texture;

const toile = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const lueur = toile(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const halo = (coul, t, o = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lueur, color: coul, blending: THREE.AdditiveBlending, transparent: true, opacity: o, depthWrite: false, fog: false })); s.scale.setScalar(t); return s; };

// ciel : l'heure bleue
const ciel = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){float y=max(d.y,0.);vec3 c=mix(vec3(.62,.36,.42),vec3(.17,.22,.46),smoothstep(0.,.14,y));c=mix(c,vec3(.06,.095,.26),smoothstep(.1,.42,y));c=mix(c,vec3(.02,.035,.12),smoothstep(.35,.95,y));
  vec2 q=vec2(atan(d.x,d.z)*60.,d.y*90.);vec2 i=floor(q);float r=h(i);vec2 f=fract(q)-.5-.3*(vec2(h(i+3.),h(i+7.))-.5);float e=smoothstep(.13,.0,length(f))*step(.965,r)*smoothstep(.12,.4,y);c+=e*vec3(.9,.93,1.)*(.4+.6*h(i+1.));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` }));
scene.add(ciel);
const lune = halo(0xfff2d8, 46, .5); lune.position.set(-52, 78, -150); scene.add(lune);
const disque = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40), new THREE.MeshBasicMaterial({ color: 0xfff6e2, fog: false })); disque.position.copy(lune.position); disque.lookAt(0, 0, 0); scene.add(disque);

scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x3f4a86, 1.0));
const clair = new THREE.DirectionalLight(0xc9d6ff, 1.35); clair.castShadow = true; clair.shadow.mapSize.set(2048, 2048); clair.shadow.bias = -.0006; clair.shadow.normalBias = .03;
Object.assign(clair.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 }); scene.add(clair, clair.target);

// neige au sol
const bosse = (x, z) => { const d = Math.abs(x - cheminX(-z)), k = doux(borne((d - 2.4) / 7)); return k * (1.1 + Math.sin(x * .31 + z * .12) * .9 + Math.sin(z * .23 - x * .17) * .7 + Math.sin(x * .9 + z * .7) * .12) ; };
{
  const g = new THREE.PlaneGeometry(130, 150, 220, 250); g.rotateX(-Math.PI / 2); g.translate(0, 0, -52);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, bosse(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const grain = toile(512, 512, (x, w, h) => { const im = x.createImageData(w, h); for (let i = 0; i < im.data.length; i += 4) { const v = 118 + Math.random() * 60 + (Math.random() > .985 ? 70 : 0); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); });
  grain.colorSpace = THREE.NoColorSpace; grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(44, 50);
  const sol = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xdbe5fb, roughness: .92, bumpMap: grain, bumpScale: 1.3 })); sol.receiveShadow = true; scene.add(sol);
}

// ---------- décor ----------
const bois = new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: .9 }), blanc = new THREE.MeshStandardMaterial({ color: 0xeaf0ff, roughness: .9 });
const peint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
{ // sapins enneigés
  const e = [peint(new THREE.CylinderGeometry(.16, .22, 1, 7).translate(0, .5, 0), 0x4a3226)];
  [[1.75, 2.1, 1.7], [1.35, 1.9, 2.9], [.9, 1.7, 4.05]].forEach(([r, h, y]) => { e.push(peint(new THREE.ConeGeometry(r, h, 9).translate(0, y, 0), 0x21463f)); e.push(peint(new THREE.ConeGeometry(r * .82, h * .72, 9).translate(0, y + h * .19, 0), 0xe6eeff)); });
  const g = mergeGeometries(e); g.computeVertexNormals();
  const places = []; for (let i = 0; i < 900 && places.length < 150; i++) { const s = entre(-6, 100), x = entre(-40, 40), d = Math.abs(x - cheminX(s)); if (d < 5.2 || (s > 52 && d < 13) || (Math.abs(x) > 12 && hasard() < .25)) continue; if (places.some(q => Math.hypot(q[0] - x, q[1] - s) < 2.4)) continue; places.push([x, s]); }
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }), places.length), o = new THREE.Object3D();
  places.forEach(([x, s], i) => { const k = entre(.75, 1.75); o.position.set(x, bosse(x, -s) - .1, -s); o.scale.set(k, k * entre(.95, 1.25), k); o.rotation.y = entre(0, 6); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true; scene.add(m);
}
const fenetre = toile(64, 80, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffcf7a'); g.addColorStop(1, '#ff9d42'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#5b3a22'; x.fillRect(29, 0, 6, h); x.fillRect(0, 34, w, 6); x.lineWidth = 7; x.strokeStyle = '#5b3a22'; x.strokeRect(0, 0, w, h); });
const vitre = new THREE.MeshBasicMaterial({ map: fenetre });
function maison(x, s, ry, couleur, l = 5, h = 3.4, p = 4.6, porte = false) {
  const g = new THREE.Group(), mur = new THREE.MeshStandardMaterial({ color: couleur, roughness: .9 });
  const corps = new THREE.Mesh(new THREE.BoxGeometry(l, h, p).translate(0, h / 2, 0), mur);
  const f = new THREE.Shape([new THREE.Vector2(-l / 2, 0), new THREE.Vector2(l / 2, 0), new THREE.Vector2(0, l * .52)]);
  const pignon = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: p, bevelEnabled: false }).translate(0, h, -p / 2), mur);
  const pente = Math.atan2(l * .52, l / 2), lg = Math.hypot(l / 2, l * .52) + .55;
  for (const c of [-1, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(lg, .34, p + .9), blanc); t.position.set(c * (l / 4 + .13), h + l * .26 + .06, 0); t.rotation.z = -c * pente; t.castShadow = true; g.add(t);
    const b = new THREE.Mesh(new THREE.BoxGeometry(lg, .12, p + .8), bois); b.position.copy(t.position).add(V3(-c * .12, -.2, 0)); b.rotation.z = t.rotation.z; g.add(b); }
  const chem = new THREE.Mesh(new THREE.BoxGeometry(.6, 1.7, .6), new THREE.MeshStandardMaterial({ color: 0x8a4b3c })); chem.position.set(l * .27, h + l * .42, -p * .2); const cn = new THREE.Mesh(new THREE.BoxGeometry(.74, .22, .74), blanc); cn.position.copy(chem.position).add(V3(0, .93, 0)); g.add(chem, cn);
  corps.castShadow = pignon.castShadow = corps.receiveShadow = true; g.add(corps, pignon);
  const vf = (a, b, t = 1) => { const v = new THREE.Mesh(new THREE.PlaneGeometry(.85 * t, 1.1 * t), vitre); v.position.set(a, b, p / 2 + .02); g.add(v); const n = new THREE.Mesh(new THREE.BoxGeometry(1.05 * t, .1, .2), blanc); n.position.set(a, b - .6 * t, p / 2 + .08); g.add(n); };
  vf(0, h + l * .17, .9); if (porte) { vf(-l * .33, h * .52, 1.15); vf(l * .33, h * .52, 1.15); } else { vf(-l * .24, h * .5); vf(l * .24, h * .5); }
  const lu = halo(0xff9a45, l * 1.9, porte ? .1 : .26); lu.position.set(0, h * .55, p / 2 + .5); g.add(lu);
  g.position.set(x, bosse(x, -s) - .25, -s); g.rotation.y = ry; scene.add(g); return g;
}
const M = 0xb98a6a;
[[-11, 27, .75, 0xc79a72], [12, 33, -.7, 0xa9605a], [-13, 43, .6, 0xd9c4a0], [14, 50, -.75, 0x8b91b5], [-15, 59, .7, 0xa9605a], [16, 66, -.6, 0xc79a72], [-19, 76, .5, 0x8b91b5], [22, 82, -.4, 0xd9c4a0], [-30, 58, .8, M], [31, 47, -.8, M]].forEach(a => maison(...a));
// la maison de Maman, au bout du chemin
const HZ = FIN + 7.2, chez = maison(0, HZ, 0, 0xd8bf96, 8, 4.4, 6, true); chez.position.y = 0;
{
  const d = new THREE.Group(); d.position.set(0, 0, -(HZ - 3)); scene.add(d);
  const porte = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3, .16), new THREE.MeshStandardMaterial({ color: 0x9c2f35, roughness: .55 })); porte.position.set(0, 1.62, .08);
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.3, .1), blanc); cadre.position.set(0, 1.7, .03);
  const poignee = new THREE.Mesh(new THREE.SphereGeometry(.08, 12, 8), new THREE.MeshStandardMaterial({ color: 0xe8c266, metalness: .8, roughness: .3 })); poignee.position.set(.62, 1.5, .22);
  const cour = new THREE.Group(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, b = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 0), new THREE.MeshStandardMaterial({ color: i % 5 ? 0x2f6a46 : 0xd83a3f, flatShading: true })); b.position.set(Math.cos(a) * .42, Math.sin(a) * .42, 0); cour.add(b); } cour.position.set(0, 2.3, .24);
  const seuil = new THREE.Mesh(new THREE.BoxGeometry(2.8, .24, 1.1), blanc); seuil.position.set(0, .1, .6); seuil.receiveShadow = true;
  d.add(cadre, porte, poignee, cour, seuil);
  for (const c of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.3, .46, .3), new THREE.MeshBasicMaterial({ color: 0xffc56e })); l.position.set(c * 1.55, 2.6, .25); const h = halo(0xffa94f, 2.2, .5); h.position.copy(l.position); d.add(l, h); }
}
const foyer = new THREE.PointLight(0xffa552, 20, 24, 1.5); foyer.position.set(0, 3.4, -(HZ - 6.4)); scene.add(foyer);
const guirlande = (a, b, n, creux) => { const col = [0xff5b4d, 0xffd45e, 0x5fd38a, 0x6db7ff, 0xff9ad0]; const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * creux; pts.push(p); if (i && i < n) { const m = new THREE.Mesh(new THREE.SphereGeometry(.085, 8, 6), new THREE.MeshBasicMaterial({ color: col[i % 5] })); m.position.copy(p); const h = halo(col[i % 5], .75, .6); h.position.copy(p); h.userData.clin = i; clins.push(h); scene.add(m, h); } } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x1a2340 }))); };
const clins = [];
{ // poteaux et guirlandes dans la dernière ligne droite
  const h = 4.3, pos = [54, 60, 66]; const hauts = pos.map(s => [-1, 1].map(c => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, h + 1, 8), bois); m.position.set(c * 4.2 + cheminX(s), h / 2 - .1, -s); m.castShadow = true; scene.add(m); return V3(m.position.x, h, -s); }));
  hauts.forEach(([a, b], i) => { guirlande(a, b, 15, 1); if (hauts[i + 1]) { guirlande(a, hauts[i + 1][0], 11, .7); guirlande(b, hauts[i + 1][1], 11, .7); } });
}
{ // sapin décoré
  const g = new THREE.Group(); [[1.9, 2.2, 1.7], [1.5, 2, 3], [1, 1.8, 4.2]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), new THREE.MeshStandardMaterial({ color: 0x23543f, flatShading: true, roughness: .9 })); c.position.y = y; c.castShadow = true; g.add(c); });
  for (let i = 0; i < 46; i++) { const t = i / 46, a = i * 2.4, r = mix(1.75, .2, t), col = [0xff5b4d, 0xffd45e, 0xf7f1df, 0x6db7ff][i % 4]; const m = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), new THREE.MeshBasicMaterial({ color: col })); m.position.set(Math.cos(a) * r, mix(.9, 4.9, t), Math.sin(a) * r); const h = halo(col, .7, .5); h.position.copy(m.position); h.userData.clin = i; clins.push(h); g.add(m, h); }
  const et = halo(0xffe08a, 2.6, 1); et.position.y = 5.3; g.add(et); g.position.set(-5.6, 0, -(FIN + 2.6)); scene.add(g);
}
// bornes kilométriques et panneau de village
function borneKm(s, cote, texte) {
  const l = 1.05, h = 1.5, f = new THREE.Shape(); f.moveTo(-l / 2, 0); f.lineTo(l / 2, 0); f.lineTo(l / 2, h - l / 2); f.absarc(0, h - l / 2, l / 2, 0, Math.PI); f.lineTo(-l / 2, 0);
  const g = new THREE.ExtrudeGeometry(f, { depth: .5, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 24 });
  const t = toile(420, 624, (x, w, H) => { x.fillStyle = '#f6f3ea'; x.fillRect(0, 0, w, H); x.fillStyle = '#c9262c'; x.fillRect(0, 0, w, 208); x.textAlign = 'center'; x.fillStyle = '#17181c'; x.font = '700 92px "Bricolage Grotesque"'; x.fillText('Maman', w / 2, 340); x.font = '700 120px "Bricolage Grotesque"'; x.fillText(texte, w / 2, 490); });
  t.repeat.set(1 / (l + .06), 1 / (h + .06)); t.offset.set(.5, .02);
  const m = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ map: t, roughness: .8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .42 }), new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: .9 })]);
  const p = P(s), x = p.x + cote * 2.15; m.position.set(x, bosse(x, -s) - .08, -s); m.rotation.y = -cote * .38 ; m.castShadow = true; scene.add(m);
  const n = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 8, 0, 6.3, 0, 1.2), blanc); n.scale.set(1.02, .42, .62); n.position.set(0, h - .13, .25); m.add(n);
}
function panneau(s, cote) {
  const g = new THREE.Group(), t = toile(900, 300, (x, w, h) => { x.fillStyle = '#c9262c'; x.fillRect(0, 0, w, h); x.fillStyle = '#fdfcf7'; x.fillRect(22, 22, w - 44, h - 44); x.fillStyle = '#17181c'; x.textAlign = 'center'; x.font = '700 142px "Bricolage Grotesque"'; x.fillText('Chez Maman', w / 2, 200); });
  const p = new THREE.Mesh(new THREE.BoxGeometry(3, 1, .08), new THREE.MeshStandardMaterial({ map: t, roughness: .5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .42 })); p.position.y = 2.35; p.castShadow = true;
  const n = new THREE.Mesh(new THREE.BoxGeometry(3.06, .16, .22), blanc); n.position.y = 2.92; g.add(p, n);
  for (const c of [-1.1, 1.1]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0x8d94a5, metalness: .5, roughness: .5 })); q.position.set(c, 1.2, -.06); g.add(q); }
  const x = P(s).x + cote * 3.1; g.position.set(x, bosse(x, -s) - .05, -s); g.rotation.y = -cote * .32; scene.add(g);
}

// neige qui tombe : une boîte de flocons qui suit la caméra
const NF = 1500, flocons = (() => {
  const g = new THREE.BufferGeometry(), p = new Float32Array(NF * 3), r = new Float32Array(NF); for (let i = 0; i < NF; i++) { p[i * 3] = Math.random() * 30; p[i * 3 + 1] = Math.random() * 16; p[i * 3 + 2] = Math.random() * 30; r[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: V3(0, 0, 0) }, e: { value: 1 }, map: { value: lueur } },
    vertexShader: `attribute float r;uniform float t,e;uniform vec3 c;varying float a;void main(){vec3 p=position;p.y-=t*(.7+r*.8);p.x+=sin(t*.5+r*40.)*.7+t*.25;p.z+=cos(t*.4+r*60.)*.5;vec3 b=vec3(30.,16.,30.);p=mod(p-c+b*.5,b)-b*.5+c;vec4 v=modelViewMatrix*vec4(p,1.);float d=-v.z;a=smoothstep(.5,2.,d)*smoothstep(16.,9.,d);gl_PointSize=e*min((9.+r*13.)/max(d,.6),7.);gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'uniform sampler2D map;varying float a;void main(){float k=texture2D(map,gl_PointCoord).r;gl_FragColor=vec4(vec3(.95,.97,1.),smoothstep(.02,.9,k)*a*.9);}' }));
  m.frustumCulled = false; scene.add(m); return m;
})();

// éclats de neige soulevés par les pas
const NE = 260, eclats = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NE * 3).fill(-99), 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: lueur, size: .11, transparent: true, depthWrite: false, color: 0xffffff })); m.frustumCulled = false; scene.add(m); return { m, l: Array.from({ length: NE }, () => ({ v: V3(0, 0, 0), t: 0 })), i: 0 }; })();
function souffler(p, n, f, haut = 0) { const a = eclats.m.geometry.attributes.position; for (let k = 0; k < n; k++) { const i = eclats.i = (eclats.i + 1) % NE, e = eclats.l[i], b = Math.random() * 6.283, r = .15 + Math.random() * .25; a.setXYZ(i, p.x + Math.cos(b) * r, p.y + .05 + Math.random() * haut, p.z + Math.sin(b) * r * 1.6); e.v.set(Math.cos(b) * f * Math.random(), f * (.5 + Math.random()), Math.sin(b) * f * Math.random()); e.t = .5 + Math.random() * .6; } }

// ---------- traces : le vrai motif de la semelle ----------
const contour = CONTOUR;
const semelle = toile(256, 600, (x, w, h) => {
  const px = (a, b) => [w / 2 + a * 560, h / 2 + b * 560], voie = () => { x.beginPath(); contour.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](...px(a, b))); x.closePath(); };
  x.save(); voie(); x.clip(); x.fillStyle = 'rgba(92,108,166,.62)'; x.fillRect(0, 0, w, h);
  x.lineCap = x.lineJoin = 'round';
  const vagues = (y0, y1, x0, x1) => { for (let y = y0; y < y1; y += 21) for (const [c, l, o] of [['rgba(52,64,120,.5)', 7, 3], ['rgba(206,217,245,.7)', 6, 0]]) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); for (let a = x0; a <= x1; a += 4) { const b = y + o + Math.asin(Math.sin(a / 9)) * 5; x[a === x0 ? 'moveTo' : 'lineTo'](a, b); } x.stroke(); } };
  const tri = (y0, y1, x0, x1) => { let k = 0; for (let y = y0; y < y1; y += 17, k++) for (let a = x0 + (k % 2) * 9; a < x1; a += 19) { const s = (k + Math.round(a / 19)) % 2 ? 1 : -1; for (const [c, o] of [['rgba(52,64,120,.5)', 2.5], ['rgba(206,217,245,.7)', 0]]) { x.fillStyle = c; x.beginPath(); x.moveTo(a - 7, y + 5 * s + o); x.lineTo(a + 7, y + 5 * s + o); x.lineTo(a, y - 6 * s + o); x.fill(); } } };
  vagues(28, 150, 0, w); tri(166, 300, 0, w); vagues(316, 400, 0, 150); tri(316, 400, 160, w); tri(410, 486, 0, w); vagues(500, 590, 0, w);
  x.restore();
  x.save(); voie(); x.clip(); x.lineWidth = 22; x.strokeStyle = 'rgba(44,56,112,.6)'; x.filter = 'none'; x.translate(5, 7); voie(); x.stroke(); x.restore(); // ombre du bord
  x.save(); x.lineWidth = 7; x.strokeStyle = 'rgba(240,245,255,.6)'; x.translate(-2, -3); voie(); x.stroke(); x.restore(); // bourrelet de neige
});
const cote = i => (i % 2 ? -1 : 1);
const empreinte = i => { const s = i * PAS, a = cap(s), p = P(s); p.x += Math.cos(a) * cote(i) * .34; p.z -= Math.sin(a) * cote(i) * .34; return { p, a: a - cote(i) * .07 }; };
const traces = []; { const g = new THREE.PlaneGeometry(256 / 560, 600 / 560).rotateX(-Math.PI / 2), gg = g.clone(); gg.setAttribute('uv', new THREE.BufferAttribute(g.attributes.uv.array.map((v, i) => i % 2 ? v : 1 - v), 2));
  for (let i = -6; i <= NB; i++) { const { p, a } = empreinte(i), m = new THREE.Mesh(i % 2 ? gg : g, new THREE.MeshStandardMaterial({ map: semelle, roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: i < 1 ? 1 : 0 })); m.position.copy(p).setY(.012); m.rotation.y = a; m.renderOrder = 2; m.userData.i = i; m.visible = i < 1; m.scale.setScalar(1.02); scene.add(m); traces.push(m); } }

// ---------- chaussures ----------
const paire = new THREE.Group(); scene.add(paire); const pieds = []; const mats = [];
// La chaussure gauche est un miroir de la droite : on remet les logos dans le bon sens.
const nomme = (o, n) => { for (let q = o; q; q = q.parent) if (q.name === n) return true; return false; };
function alEndroit(objet, flanc) { objet.traverse(o => { if (!o.isMesh) return;
  if (nomme(o, 'talon')) { o.geometry = o.geometry.clone(); const v = o.geometry.attributes.uv; for (let i = 0; i < v.count; i++) v.setX(i, 1 - v.getX(i)); }
  if (nomme(o, 'lateral')) { o.material = o.material.clone(); o.material.map = flanc; mats.push(o.material); } }); }
async function chausser() {
  const flanc = await new THREE.TextureLoader().loadAsync('modeles/flanc-gauche.jpg'); flanc.flipY = false; flanc.colorSpace = THREE.SRGBColorSpace;
  const g = (await new GLTFLoader().loadAsync('modeles/chaussure.glb')).scene;
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.envMap = env; o.material.envMapIntensity = .5; o.material.transparent = false; mats.push(o.material); } });
  for (const c of [1, -1]) { const k = new THREE.Group(), i = g.clone(); i.scale.x = c; if (c < 0) alEndroit(i, flanc); k.add(i); k.visible = false; paire.add(k); pieds.push(k); }
}
const spot = new THREE.SpotLight(0xfff1dc, 0, 16, .5, .7, 1.2); spot.position.set(1.6, 6.5, -(FIN - 4.2)); spot.target.position.set(0, .2, -FIN); scene.add(spot, spot.target);
const contre = new THREE.PointLight(0x9fc0ff, 0, 9, 1.4); contre.position.set(-2.4, 1.6, -(FIN + 1.4)); scene.add(contre);

function poserPied(f, u) { // f : 0 droite, 1 gauche ; u : nombre de pas faits
  const v = (u - f) / 2, n = Math.floor(v), fr = v - n, b = 2 * n + f, k = pieds[f];
  const B = empreinte(Math.min(b, NB - (f !== NB % 2 ? 1 : 0)));
  if (fr < .5 && b <= NB) { const t = fr / .5, e = doux(t), A = empreinte(b - 2); k.position.lerpVectors(A.p, B.p, e); k.position.y = Math.sin(t * Math.PI) * .42; k.rotation.set(Math.sin(t * Math.PI * 2) * -.42 - Math.sin(t * Math.PI) * .12, mix(A.a, B.a, e), 0, 'YXZ'); }
  else { k.position.copy(B.p); k.rotation.set(0, B.a, 0, 'YXZ'); }
}

// ---------- déroulé ----------
let etape = 'accueil', avance = 0, vitesse = 0, appui = false, u = 0, tEtape = 0, dernierPas = 0, tourne = -.55, elan = 0, finMarche = null;
const APPARITION = 34, AVANCE = 5.4, tete = { x: 0, y: 0, bx: 0, by: 0 }, oeil = V3(0, 0, 0), vise = V3(0, 0, 0);
const aller = e => { etape = e; tEtape = 0; };
let minuteur = 0; const consigne = (t, delai = 0) => { clearTimeout(minuteur); if (!t) { $('consigne').classList.remove('la'); return; } minuteur = setTimeout(() => { $('consigne').textContent = t; $('consigne').classList.add('la'); }, delai); };

function boucle(dt, t) {
  tEtape += dt;
  if (etape === 'marche') {
    vitesse += ((appui ? 4.3 : 0) - vitesse) * Math.min(1, dt * 3.2); avance += vitesse * dt; u = (avance + AVANCE) / PAS;
    if (avance > 3) consigne('');
    if (!appui && vitesse < .1 && tEtape > 4 && avance > 3) consigne(avance < 30 ? 'Garde le doigt appuyé pour suivre les traces' : 'Continue, elles sont tout près');
    if (u >= NB + 1) { u = NB + 1; aller('arrivee'); consigne(''); }
  }
  if (etape === 'arrivee') { avance = mix(avance, FIN - 5, Math.min(1, dt * 1.6)); if (tEtape > .7) { aller('retourne'); finMarche = pieds.map(k => ({ p: k.position.clone(), r: k.rotation.y })); } }

  // empreintes
  for (const m of traces) { const i = m.userData.i; if (i < 1) continue; const la = u >= i + 1 && i <= NB; if (la && !m.visible) { m.visible = true; m.material.opacity = 0; if (i > dernierPas) { dernierPas = i; if (etape !== 'accueil') { son.pas(.5 + borne((avance) / 60) * .5); souffler(m.position, 9, 1.1); } } } if (m.visible && m.material.opacity < 1) m.material.opacity = Math.min(1, m.material.opacity + dt * 7); }

  // chaussures
  if (pieds.length) {
    const vis = borne((u * PAS - APPARITION) / 9);
    if (etape === 'marche' || etape === 'arrivee') { pieds.forEach((k, f) => { k.visible = vis > 0; poserPied(f, u); }); mats.forEach(m => { const h = vis < 1; if (m.alphaHash !== h) { m.alphaHash = h; m.needsUpdate = true; } m.opacity = h ? vis : 1; }); if (vis > 0 && vis < 1 && vitesse > .5 && Math.random() < .5) souffler(pieds[Math.random() < .5 ? 0 : 1].position, 2, .7, .5); }
    if (etape === 'retourne') { // un petit saut à pieds joints pour faire demi-tour
      const k = borne(tEtape / .75), e = doux(k); pieds.forEach((q, f) => { const a = finMarche[f], c = f ? 1 : -1; q.position.set(mix(a.p.x, c * .3, e), Math.sin(k * Math.PI) * .75, mix(a.p.z, -FIN, e)); q.rotation.set(0, a.r + (Math.PI + c * -.1) * e, 0); });
      if (k >= 1 && !finMarche.pose) { finMarche.pose = true; son.pas(1); souffler(V3(0, 0, -FIN), 30, 1.8); }
      if (tEtape > 1.1) { pieds.forEach(q => { q.position.z += FIN; }); paire.position.set(0, 0, -FIN); paire.rotation.y = 0; aller('attend'); consigne('Touche-les', 500); }
    }
    if (etape === 'attend') { const b = Math.max(0, Math.sin(tEtape * 2.6)) ** 6; pieds[0].rotation.x = b * .22; pieds[0].position.y = b * .05; if (b > .9 && !boucle.tap) { boucle.tap = true; son.pas(.35); } if (b < .1) boucle.tap = false; }
    if (etape === 'saute') {
      const k = borne(tEtape / 1.15), y = 4 * k * (1 - k) * 1.75; paire.position.y = y; paire.rotation.y = mix(0, Math.PI * 2 + tourne, doux(k)); pieds.forEach((q, f) => { q.position.y = 0; q.rotation.x = Math.sin(k * Math.PI) * .35 * (f ? 1 : -1); q.rotation.z = Math.sin(tEtape * 34) * .2 * Math.sin(k * Math.PI); });
      if (Math.random() < .8 && k < .8) souffler(V3(0, y, -FIN), 5, 1.6, .5);
      if (k >= 1) { paire.position.y = 0; pieds.forEach(q => { q.rotation.x = q.rotation.z = 0; }); son.pas(1); souffler(V3(0, 0, -FIN), 46, 2.4); aller('pose'); consigne('Tourne-les avec le doigt', 900); setTimeout(() => consigne(''), 4600); setTimeout(() => { $('lire').hidden = false; }, 5200); }
    }
    if (etape === 'pose' || etape === 'lettre') { if (!appui) { tourne += (elan + (Math.abs(elan) < .3 ? .28 : 0)) * dt; elan *= Math.exp(-dt * 2.2); } paire.rotation.y = tourne; }
    const s = (etape === 'saute' || etape === 'pose' || etape === 'lettre') ? 1 : 0; spot.intensity += (s * 22 - spot.intensity) * Math.min(1, dt * 2.5); contre.intensity += (s * 7 - contre.intensity) * Math.min(1, dt * 2.5);
  }

  // caméra
  tete.x += (tete.bx - tete.x) * Math.min(1, dt * 5); tete.y += (tete.by - tete.y) * Math.min(1, dt * 5);
  const pc = P(avance), pv = P(avance + 6.5), pas = calme ? 0 : Math.sin(avance * 2.8) * .035 * borne(vitesse / 3);
  let o = V3(pc.x, 2.45 + pas, pc.z + 1.2), c = V3(pv.x, .75, pv.z);
  if (etape === 'accueil') { o.y = 3.1; c.y = 1.9; }
  if (etape === 'retourne' || etape === 'attend') { o = V3(0, 1.75, -(FIN - 4.7)); c = V3(0, .75, -FIN); }
  if (etape === 'saute') { o = V3(0, 1.5, -(FIN - 4.4)); c = V3(0, .95, -FIN); }
  if (etape === 'pose' || etape === 'lettre') { o = V3(0, 1.45, -(FIN - 3.25)); c = V3(0, .42, -FIN); }
  o.x += tete.x * 1.1; o.y += tete.y * .5; c.x += tete.x * -.5;
  const v = boucle.pret ? 1 - Math.exp(-dt * (etape === 'marche' ? 7 : 2.3)) : 1; boucle.pret = true; oeil.lerp(o, v); vise.lerp(c, v); camera.position.copy(oeil); camera.lookAt(vise);
  const L = P(avance + 6); clair.target.position.copy(L); clair.position.set(L.x - 13, 21, L.z - 13); ciel.position.set(oeil.x, 0, oeil.z); lune.position.set(-52 + oeil.x, 74, -150 + oeil.z); disque.position.copy(lune.position);
  flocons.material.uniforms.t.value = t; flocons.material.uniforms.c.value.copy(oeil);
  clins.forEach(h => { h.material.opacity = .42 + .4 * Math.sin(t * 2.1 + h.userData.clin * 1.9) ** 2; });
  const a = eclats.m.geometry.attributes.position; eclats.l.forEach((e, i) => { if (e.t <= 0) return; e.t -= dt; e.v.y -= 4.6 * dt; a.setXYZ(i, a.getX(i) + e.v.x * dt, e.t <= 0 ? -99 : Math.max(.01, a.getY(i) + e.v.y * dt), a.getZ(i) + e.v.z * dt); }); a.needsUpdate = true;
  rendu.render(scene, camera);
}

// ---------- gestes ----------
const el = $('monde'); let px = 0, visee = new THREE.Raycaster();
el.addEventListener('pointerdown', e => { appui = true; px = e.clientX; elan = 0; if (etape === 'attend') { son.carillon(); consigne(''); aller('saute'); } });
addEventListener('pointermove', e => { if (appui && (etape === 'pose')) { const d = (e.clientX - px) * .011; tourne += d; elan = mix(elan, d * 60, .4); } px = e.clientX; if (e.pointerType === 'mouse' && !gyro) { tete.bx = (e.clientX / innerWidth - .5) * 1.2; tete.by = (.5 - e.clientY / innerHeight) * .8; } });
['pointerup', 'pointercancel', 'blur'].forEach(n => addEventListener(n, () => { appui = false; }));
el.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (e.code === 'Space' && !e.target.closest('button')) { if (etape === 'attend' && !e.repeat) { son.carillon(); consigne(''); aller('saute'); } appui = true; } }); addEventListener('keyup', () => { appui = false; });
let gyro = false, zero = null;
function incliner(e) { if (e.gamma == null) return; gyro = true; const b = borne(e.beta, -80, 80), g = borne(e.gamma, -60, 60); if (!zero) zero = { b, g }; zero.b += (b - zero.b) * .004; zero.g += (g - zero.g) * .004; tete.bx = borne((g - zero.g) / 22, -1.3, 1.3); tete.by = borne((b - zero.b) / 26, -1, 1); }

$('partir').onclick = async () => {
  son.ouvrirSon(); son.musiqueDouce(); $('accueil').classList.add('parti'); aller('marche'); consigne('Garde le doigt appuyé pour suivre les traces', 900);
  try { if (typeof DeviceOrientationEvent !== 'undefined') { if (DeviceOrientationEvent.requestPermission) { if (await DeviceOrientationEvent.requestPermission() !== 'granted') return; } addEventListener('deviceorientation', incliner); } } catch (e) { /* sans inclinaison, l'histoire continue */ }
};

// ---------- lettre ----------
const deB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function lireMessage() {
  try {
    const cle = new URLSearchParams(location.hash.slice(1)).get('k'), r = await fetch('message.json'); if (!r.ok) throw 0; const m = await r.json(); if (m.clair) return m.clair; if (!cle) throw 0;
    const k = await crypto.subtle.importKey('raw', deB64(cle), 'AES-GCM', false, ['decrypt']); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(m.iv) }, k, deB64(m.texte)));
  } catch (e) { return 'Joyeux Noël, Maman.'; }
}
const message = lireMessage();
$('lire').onclick = async () => {
  aller('lettre'); $('lire').hidden = true; $('lettre').hidden = false; const T = $('texte'), txt = await message; await document.fonts.load('1rem "Playwrite FR Moderne"').catch(() => {});
  const large = T.clientWidth, jauge = document.createElement('span'); jauge.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'; T.append(jauge); const lignes = [];
  for (const par of txt.split('\n')) { let l = ''; for (const mot of par.split(' ')) { jauge.textContent = l ? l + ' ' + mot : mot; if (jauge.offsetWidth > large && l) { lignes.push(l); l = mot; } else l = jauge.textContent; } lignes.push(l); }
  T.textContent = ''; const E = lignes.map(l => { const d = document.createElement('div'); d.className = 'ligne'; d.textContent = l; T.append(d); return d; });
  await new Promise(r => setTimeout(r, 800)); let vite = calme; $('feuille').addEventListener('click', () => { vite = true; });
  for (const [i, d] of E.entries()) { const n = lignes[i].length; if (!n) { d.classList.add('ecrite'); await new Promise(r => setTimeout(r, vite ? 0 : 250)); continue; } const ms = vite ? 60 : n * 46; d.style.transitionDuration = ms + 'ms'; void d.offsetWidth; d.classList.add('ecrite'); d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); const f = performance.now() + ms; while (performance.now() < f && !(vite && ms > 60)) { son.plume(); await new Promise(r => setTimeout(r, 170)); } if (vite) d.style.transitionDuration = '60ms'; }
  await new Promise(r => setTimeout(r, 500)); $('essayer').hidden = false;
};
$('essayer').onclick = () => { $('voile').classList.add('la'); setTimeout(() => { location.href = 'essayage.html' + location.search; }, 650); };
addEventListener('pageshow', e => { if (e.persisted) $('voile').classList.remove('la'); });

// ---------- lancement ----------
const dimension = () => { rendu.setPixelRatio(Math.min(devicePixelRatio, 2)); rendu.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 58 : 44; camera.updateProjectionMatrix(); flocons.material.uniforms.e.value = innerHeight / 90 * Math.min(devicePixelRatio, 2) * .5; };
addEventListener('resize', dimension); dimension();
u = AVANCE / PAS; let avant = 0;
rendu.setAnimationLoop(ms => { const t = ms / 1000, dt = Math.min(.05, t - avant || .016); avant = t; boucle(dt, t); });
(async () => {
  await document.fonts.load('700 90px "Bricolage Grotesque"').catch(() => {});
  borneKm(11, 1, '3 km'); borneKm(25, -1, '500 m'); borneKm(41, 1, '10 m'); panneau(51, -1);
  try { await chausser(); pieds.forEach(k => { k.visible = true; }); rendu.compile(scene, camera); pieds.forEach(k => { k.visible = false; }); } catch (e) { console.log('chaussure', e); }
  $('partir').textContent = 'Partir à sa rencontre'; $('partir').disabled = false;
  for (const f of ['vendor/webarrocks/NN_FOOT_31.json', 'modeles/occluder.glb', 'vendor/webarrocks/WebARRocksHand.js']) fetch(f, { priority: 'low' }).catch(() => {}); // prépare l'essayage
})();
window.__h = { aller: (e, a) => { etape = e; tEtape = 0; if (a != null) { avance = a; u = (a + AVANCE) / PAS; } }, appuyer: v => { appui = v; }, get etape() { return etape; }, get avance() { return avance; } };
