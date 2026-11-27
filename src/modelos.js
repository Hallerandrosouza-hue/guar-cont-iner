// Modelos 3D dos contêineres, feitos em código (sem arquivos .glb para baixar).
// Cada modelo é montado com peças nomeadas (piso, estrutura, paredes, portas, forro, isolamento, cobertura),
// que se afastam na vista explodida do processo e voltam ao lugar na montagem.
// Tudo usa MeshLambertMaterial (o material com luz mais barato do Three.js) e geometria em cache.
import * as THREE from 'three';

const cacheGeo = new Map();
const BRANCO = new THREE.Color('#f1eee8');

// Chapa ondulada de contêiner: perfil trapezoidal ao longo de x, altura em y, profundidade em z.
function corrugado(len, alt, passo = 0.3, prof = 0.04) {
  const key = `c${len.toFixed(3)}_${alt.toFixed(3)}_${passo}_${prof}`;
  if (cacheGeo.has(key)) return cacheGeo.get(key);
  const n = Math.max(1, Math.round(len / passo));
  const p = len / n;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const x0 = -len / 2 + i * p;
    pts.push([x0, 0], [x0 + p * 0.15, prof], [x0 + p * 0.5, prof], [x0 + p * 0.65, 0]);
  }
  pts.push([len / 2, 0]);
  const pos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [xa, za] = pts[i];
    const [xb, zb] = pts[i + 1];
    pos.push(xa, 0, za, xb, 0, zb, xb, alt, zb, xa, 0, za, xb, alt, zb, xa, alt, za);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  cacheGeo.set(key, g);
  return g;
}

function geoCaixa(w, h, d) {
  const key = `b${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
  if (!cacheGeo.has(key)) cacheGeo.set(key, new THREE.BoxGeometry(w, h, d));
  return cacheGeo.get(key);
}

function geoPlano(w, h) {
  const key = `p${w.toFixed(3)}_${h.toFixed(3)}`;
  if (!cacheGeo.has(key)) cacheGeo.set(key, new THREE.PlaneGeometry(w, h));
  return cacheGeo.get(key);
}

function caixa(pai, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(geoCaixa(w, h, d), mat);
  m.position.set(x, y, z);
  pai.add(m);
  return m;
}

// Conjunto de materiais de um modelo. Guardamos a cor original para o modo "maquete branca".
function kit(cor, corEstrutura = '#1d1d1f') {
  const mk = (c, extra = {}) => {
    const m = new THREE.MeshLambertMaterial({ color: c, ...extra });
    m.userData.orig = new THREE.Color(c);
    return m;
  };
  return {
    corpo: mk(cor, { side: THREE.DoubleSide }),
    estrutura: mk(corEstrutura),
    piso: mk('#6b5a48'),
    vidro: mk('#24323d'),
    caixilho: mk('#141416'),
    forro: mk('#e9e6df'),
    eps: mk('#d9a441'),
    madeira: mk('#a0784f'),
    concreto: mk('#9a958c'),
    interior: mk('#3a3430', { side: THREE.DoubleSide }),
    escuro: mk('#2a2a2c'),
  };
}

// Parede ondulada com vãos (janelas, portas, vidros, balcão). Plano local: x ao longo, y para cima, z para fora.
function parede(len, alt, vaos, mats) {
  const g = new THREE.Group();
  const seg = (x0, x1, y0, y1) => {
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return;
    const m = new THREE.Mesh(corrugado(x1 - x0, y1 - y0), mats.corpo);
    m.position.set((x0 + x1) / 2, y0, 0);
    g.add(m);
  };
  const lista = [...vaos].sort((a, b) => a.x - b.x);
  let cursor = -len / 2;
  for (const v of lista) {
    const x0 = v.x - v.w / 2;
    const x1 = v.x + v.w / 2;
    seg(cursor, x0, 0, alt);
    seg(x0, x1, 0, v.y);
    seg(x0, x1, v.y + v.h, alt);
    cursor = x1;
    const cx = v.x;
    const cy = v.y + v.h / 2;
    const t = 0.06;
    if (v.tipo !== 'balcao') {
      const vidro = new THREE.Mesh(geoPlano(v.w, v.h), mats.vidro);
      vidro.position.set(cx, cy, 0.01);
      g.add(vidro);
      const divs = Math.max(0, Math.round(v.w / 1.3) - 1);
      for (let i = 1; i <= divs; i++) caixa(g, 0.05, v.h, 0.06, mats.caixilho, x0 + (v.w * i) / (divs + 1), cy, 0.03);
      if (v.tipo === 'porta') caixa(g, 0.04, 0.3, 0.06, mats.forro, x1 - 0.12, 1.0, 0.06);
    } else {
      // interior escuro visto pelo balcão
      const fundo = new THREE.Mesh(geoPlano(v.w, v.h), mats.interior);
      fundo.position.set(cx, cy, -1.6);
      g.add(fundo);
    }
    caixa(g, v.w + t * 2, t, 0.08, mats.caixilho, cx, v.y + v.h + t / 2, 0.03);
    if (v.y > 0.01) caixa(g, v.w + t * 2, t, 0.1, mats.caixilho, cx, v.y - t / 2, 0.04);
    caixa(g, t, v.h, 0.08, mats.caixilho, x0 - t / 2, cy, 0.03);
    caixa(g, t, v.h, 0.08, mats.caixilho, x1 + t / 2, cy, 0.03);
  }
  seg(cursor, len / 2, 0, alt);
  return g;
}

// Um contêiner completo. Origem no chão, no centro.
// op: { L, W, H, frente: [vaos], tras: [vaos], fundo: [vaos], portas: true|false|'vidro' }
function conteiner(mats, op = {}) {
  const L = op.L ?? 6.06;
  const W = op.W ?? 2.44;
  const H = op.H ?? 2.59;
  const raiz = new THREE.Group();
  const partes = [];
  const parte = (nome, dir) => {
    const g = new THREE.Group();
    g.name = nome;
    g.userData.dir = new THREE.Vector3(...dir);
    raiz.add(g);
    partes.push(g);
    return g;
  };
  const r = 0.14; // perfil das colunas e vigas
  const hp = H - 0.3; // altura útil das paredes
  const y0 = 0.16;

  // estrutura: colunas, vigas inferiores e superiores, cantoneiras
  const est = parte('estrutura', [0, 0, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    caixa(est, r, H, r, mats.estrutura, sx * (L / 2 - r / 2), H / 2, sz * (W / 2 - r / 2));
    caixa(est, 0.18, 0.12, 0.18, mats.escuro, sx * (L / 2 - 0.09), 0.06, sz * (W / 2 - 0.09));
    caixa(est, 0.18, 0.12, 0.18, mats.escuro, sx * (L / 2 - 0.09), H - 0.06, sz * (W / 2 - 0.09));
  }
  for (const sz of [-1, 1]) {
    caixa(est, L - 0.2, 0.16, r, mats.estrutura, 0, 0.08, sz * (W / 2 - r / 2));
    caixa(est, L - 0.2, 0.12, r, mats.estrutura, 0, H - 0.06, sz * (W / 2 - r / 2));
  }
  for (const sx of [-1, 1]) {
    caixa(est, r, 0.16, W - 0.2, mats.estrutura, sx * (L / 2 - r / 2), 0.08, 0);
    caixa(est, r, 0.2, W - 0.2, mats.estrutura, sx * (L / 2 - r / 2), H - 0.1, 0);
  }

  // piso: placa e terças inferiores
  const piso = parte('piso', [0, -1.2, 0]);
  caixa(piso, L - 0.28, 0.05, W - 0.28, mats.piso, 0, y0 - 0.02, 0);
  const nT = Math.round(L / 0.9);
  for (let i = 1; i < nT; i++) caixa(piso, 0.08, 0.1, W - 0.3, mats.escuro, -L / 2 + (L * i) / nT, 0.07, 0);

  // paredes laterais
  const frente = parte('frente', [0, 0, 1.1]);
  const pf = parede(L - 0.28, hp, op.frente ?? [], mats);
  pf.position.set(0, y0, W / 2 - 0.06);
  frente.add(pf);

  const tras = parte('tras', [0, 0, -1.1]);
  const pt = parede(L - 0.28, hp, op.tras ?? [], mats);
  pt.position.set(0, y0, -(W / 2 - 0.06));
  pt.rotation.y = Math.PI;
  tras.add(pt);

  // fundo (x+)
  const fundo = parte('fundo', [1.2, 0, 0]);
  const pfu = parede(W - 0.28, hp, op.fundo ?? [], mats);
  pfu.position.set(L / 2 - 0.06, y0, 0);
  pfu.rotation.y = Math.PI / 2;
  fundo.add(pfu);

  // portas (x-): as duas folhas com as barras de trava, ou um pano de vidro
  const portas = parte('portas', [-1.2, 0, 0]);
  const pp = new THREE.Group();
  pp.position.set(-(L / 2 - 0.06), y0, 0);
  pp.rotation.y = -Math.PI / 2;
  portas.add(pp);
  const lw = (W - 0.28) / 2;
  if (op.portas === 'vidro') {
    pp.add(parede(W - 0.28, hp, [{ x: 0, w: W - 0.5, y: 0.05, h: hp - 0.25, tipo: 'vidro' }], mats));
  } else {
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(corrugado(lw - 0.02, hp, 0.24, 0.03), mats.corpo);
      f.position.set((s * lw) / 2, 0, 0);
      pp.add(f);
      for (const k of [0.28, 0.72]) caixa(pp, 0.035, hp - 0.1, 0.035, mats.escuro, s * lw * k, hp / 2, 0.07);
      caixa(pp, 0.06, 0.24, 0.05, mats.escuro, s * lw * 0.28 + s * 0.06, hp * 0.45, 0.1);
    }
  }

  // cobertura em camadas, como no painel sanduíche: forro, isolamento (EPS) e telha
  const forro = parte('forro', [0, 0.9, 0]);
  caixa(forro, L - 0.32, 0.03, W - 0.32, mats.forro, 0, H - 0.2, 0);
  const eps = parte('isolamento', [0, 1.7, 0]);
  caixa(eps, L - 0.32, 0.06, W - 0.32, mats.eps, 0, H - 0.14, 0);
  const teto = parte('cobertura', [0, 2.5, 0]);
  const tt = new THREE.Mesh(corrugado(L - 0.12, W - 0.12, 0.3, 0.03), mats.corpo);
  tt.rotation.x = -Math.PI / 2;
  tt.position.set(0, H - 0.1, (W - 0.12) / 2);
  teto.add(tt);

  // calços de concreto (como na obra de verdade)
  const base = parte('base', [0, -0.6, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caixa(base, 0.4, 0.3, 0.4, mats.concreto, sx * (L / 2 - 0.25), -0.15, sz * (W / 2 - 0.2));

  return { grupo: raiz, partes, L, W, H };
}

function deck(pai, mats, x0, x1, z0, prof) {
  const g = new THREE.Group();
  const n = Math.round(prof / 0.16);
  for (let i = 0; i < n; i++) caixa(g, x1 - x0, 0.05, 0.13, mats.madeira, (x0 + x1) / 2, 0.14, z0 + 0.08 + i * 0.16);
  caixa(g, x1 - x0, 0.12, prof, mats.escuro, (x0 + x1) / 2, 0.05, z0 + prof / 2);
  pai.add(g);
  return g;
}

// ---------- Os modelos ----------

const MODELOS = {
  escritorio(m) {
    const c = conteiner(m, {
      frente: [
        { x: -1.75, w: 0.9, y: 0, h: 2.05, tipo: 'porta' },
        { x: 0.7, w: 2.6, y: 0.85, h: 1.1, tipo: 'janela' },
      ],
      tras: [{ x: 0, w: 1.6, y: 1.0, h: 0.8, tipo: 'janela' }],
    });
    // ar-condicionado no fundo
    const ac = c.partes.find((p) => p.name === 'fundo');
    caixa(ac, 0.3, 0.55, 0.8, m.forro, c.L / 2 + 0.12, 1.7, 0.3);
    return c;
  },
  casa(m) {
    const c = conteiner(m, {
      L: 12.19,
      frente: [
        { x: -3.4, w: 2.8, y: 0, h: 2.1, tipo: 'vidro' },
        { x: 0.3, w: 3.4, y: 0, h: 2.1, tipo: 'vidro' },
        { x: 3.9, w: 1.4, y: 0.95, h: 1.0, tipo: 'janela' },
      ],
      tras: [
        { x: -2.5, w: 1.2, y: 1.0, h: 0.9, tipo: 'janela' },
        { x: 2.8, w: 0.6, y: 1.5, h: 0.5, tipo: 'janela' },
      ],
      portas: 'vidro',
    });
    const d = new THREE.Group();
    d.name = 'deck';
    d.userData.dir = new THREE.Vector3(0, -0.8, 1.6);
    deck(d, m, -5.4, 2.3, c.W / 2 + 0.02, 1.9);
    c.grupo.add(d);
    c.partes.push(d);
    return c;
  },
  loja(m) {
    const c = conteiner(m, {
      frente: [{ x: 0.2, w: 3.8, y: 0.95, h: 1.25, tipo: 'balcao' }],
    });
    const f = c.partes.find((p) => p.name === 'frente');
    // aba do balcão aberta para cima, servindo de toldo
    const aba = new THREE.Group();
    aba.position.set(0.2, 0.16 + 0.95 + 1.25, c.W / 2 - 0.02);
    aba.rotation.x = -1.95;
    const chapa = new THREE.Mesh(corrugado(3.8, 1.25, 0.3, 0.03), m.corpo);
    chapa.rotation.x = Math.PI;
    aba.add(chapa);
    f.add(aba);
    // balcão e banquetas
    caixa(f, 3.9, 0.05, 0.4, m.madeira, 0.2, 1.1, c.W / 2 + 0.16);
    for (const x of [-1.2, 0.2, 1.6]) {
      caixa(f, 0.06, 0.7, 0.06, m.escuro, x, 0.5, c.W / 2 + 0.75);
      caixa(f, 0.34, 0.05, 0.34, m.madeira, x, 0.86, c.W / 2 + 0.75);
    }
    // letreiro sobre o teto
    const t = c.partes.find((p) => p.name === 'cobertura');
    caixa(t, 2.4, 0.5, 0.08, m.forro, 0.2, c.H + 0.35, c.W / 2 - 0.3);
    return c;
  },
  duplex(m, m2) {
    const baixo = conteiner(m, {
      frente: [
        { x: 0.4, w: 3.6, y: 0, h: 2.1, tipo: 'vidro' },
      ],
      portas: 'vidro',
    });
    const cima = conteiner(m2, {
      frente: [{ x: 0.2, w: 4.2, y: 0.4, h: 1.6, tipo: 'vidro' }],
      tras: [{ x: 0, w: 1.4, y: 1.0, h: 0.8, tipo: 'janela' }],
    });
    cima.grupo.position.set(1.8, 2.59, 0);
    // tira os calços do contêiner de cima
    const base = cima.partes.find((p) => p.name === 'base');
    base.visible = false;
    // escada externa e guarda-corpo
    const esc = new THREE.Group();
    esc.name = 'escada';
    esc.userData.dir = new THREE.Vector3(0, 0, 1.6);
    const n = 13;
    for (let i = 0; i < n; i++) caixa(esc, 0.9, 0.05, 0.28, m.madeira, -2.6 + i * 0.26, 0.2 + i * 0.2, baixo.W / 2 + 0.55);
    caixa(esc, 3.6, 0.05, 0.05, m.escuro, -1.0, 2.5, baixo.W / 2 + 1.0);
    for (let i = 0; i < 5; i++) caixa(esc, 0.04, 1.0, 0.04, m.escuro, -2.6 + i * 0.85, 0.7 + i * 0.85, baixo.W / 2 + 1.0);
    caixa(esc, 1.6, 0.04, 0.04, m.escuro, -2.2, 3.55, baixo.W / 2 - 0.05);
    const g = new THREE.Group();
    g.add(baixo.grupo, cima.grupo, esc);
    // o contêiner de cima explode mais alto
    for (const p of cima.partes) p.userData.dir = p.userData.dir.clone().add(new THREE.Vector3(0, 1.6, 0));
    return { grupo: g, partes: [...baixo.partes, ...cima.partes, esc], L: 7.9, W: 2.44, H: 5.2 };
  },
  canteiro(m) {
    const g = new THREE.Group();
    const partes = [];
    for (let i = 0; i < 3; i++) {
      const c = conteiner(m, {
        frente: i === 2 ? [] : [
          { x: -1.9, w: 0.85, y: 0, h: 2.05, tipo: 'porta' },
          { x: 0.6, w: 1.2, y: 1.0, h: 0.8, tipo: 'janela' },
          { x: 2.1, w: 0.6, y: 1.4, h: 0.5, tipo: 'janela' },
        ],
      });
      c.grupo.position.z = i === 0 ? 1.45 : -1.45;
      if (i === 2) {
        c.grupo.position.set(0.8, 2.59, 0);
        c.partes.find((p) => p.name === 'base').visible = false;
      }
      g.add(c.grupo);
      partes.push(...c.partes);
    }
    return { grupo: g, partes, L: 6.06, W: 8, H: 5.2 };
  },
};

// Sombra macia sob o modelo (uma textura de 64 px, sem mapa de sombra).
let texSombra;
function sombra() {
  if (!texSombra) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.18)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
    texSombra = new THREE.CanvasTexture(cv);
  }
  return new THREE.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false });
}

const LINHA = new THREE.LineBasicMaterial({ color: '#f6f2ea', transparent: true, opacity: 0.9 });

// Monta um modelo pronto para o palco: pivô no centro, peças registradas, linhas do croqui sob demanda.
export function criarModelo(tipo, cor, cor2, opcoes = {}) {
  const m = kit(cor, opcoes.estrutura);
  const m2 = cor2 ? kit(cor2, '#111') : m;
  const c = MODELOS[tipo](m, m2);
  const caixaB = new THREE.Box3().setFromObject(c.grupo);
  const tam = caixaB.getSize(new THREE.Vector3());
  const centro = caixaB.getCenter(new THREE.Vector3());

  const raiz = new THREE.Group();
  const miolo = new THREE.Group();
  miolo.position.set(-centro.x, -centro.y, -centro.z);
  miolo.add(c.grupo);
  raiz.add(miolo);

  const somb = new THREE.Mesh(geoPlano(1, 1), sombra());
  somb.rotation.x = -Math.PI / 2;
  somb.scale.set(tam.x * 1.5, tam.z * 2.4, 1);
  somb.position.set(centro.x, caixaB.min.y + 0.01, centro.z);
  somb.renderOrder = -1;
  miolo.add(somb);

  for (const p of c.partes) p.userData.base = p.position.clone();

  const mats = new Set([...Object.values(m), ...Object.values(m2)]);
  let linhas = null;
  let branco = -1;

  const modelo = {
    raiz,
    tam,
    diag: Math.hypot(tam.x, tam.z * 0.6),
    altura: tam.y,
    sombra: somb,
    explodir(k) {
      for (const p of c.partes) p.position.copy(p.userData.base).addScaledVector(p.userData.dir, k);
      somb.material.opacity = 1 - Math.min(1, k * 1.5);
    },
    branco(k) {
      if (k === branco) return;
      branco = k;
      for (const mt of mats) mt.color.copy(mt.userData.orig).lerp(BRANCO, k);
    },
    // as linhas do croqui saem das próprias peças (EdgesGeometry), criadas na primeira vez
    linhas() {
      if (linhas) return linhas;
      linhas = [];
      const lista = [];
      c.grupo.traverse((o) => { if (o.isMesh) lista.push(o); });
      for (const o of lista) {
        const key = 'e' + o.geometry.uuid;
        if (!cacheGeo.has(key)) cacheGeo.set(key, new THREE.EdgesGeometry(o.geometry, 25));
        const l = new THREE.LineSegments(cacheGeo.get(key), LINHA);
        l.position.copy(o.position);
        l.rotation.copy(o.rotation);
        l.scale.copy(o.scale);
        l.visible = o.visible && o.parent.visible;
        o.parent.add(l);
        linhas.push(l);
      }
      return linhas;
    },
    mostrarLinhas(v) {
      if (!linhas && !v) return;
      for (const l of modelo.linhas()) l.visible = v;
    },
    mostrarSolido(v) {
      c.grupo.traverse((o) => { if (o.isMesh) o.visible = v; });
    },
    clipar(planosSolido, planosLinha) {
      for (const mt of mats) mt.clippingPlanes = planosSolido;
      LINHA.clippingPlanes = planosLinha;
    },
  };
  modelo.explodir(0);
  return modelo;
}

export { LINHA };
