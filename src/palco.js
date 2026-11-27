// O palco WebGL: um canvas fixo entre o fundo das seções e o texto delas.
// A cada quadro desenha (1) o vão — a forma da marca — num shader de tela cheia, com quatro miolos
// (ondas na cor do projeto, céu, planta técnica e branco); (2) os contêineres 3D. A borda reta da seção
// que sobe divide o vão e os modelos (scissor), sem véu nem fade.
// Leveza: um laço só, densidade de pixels limitada e reduzida sozinha se o aparelho engasga,
// nada desenhado quando nada está à vista, nenhum arquivo 3D para baixar.
import * as THREE from 'three';
import { criarModelo } from './modelos.js';
import { animar, ease, clamp, lerp } from './util.js';

const VERT = /* glsl */ `
void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec2 uRes;      // tamanho do canvas em px css
uniform float uDpr;
uniform vec4 uRect;     // x, y (do topo), largura, altura em px css
uniform float uRaio;
uniform float uSplit;   // y (do topo) da borda da seção que sobe
uniform float uModoA;   // miolo acima da borda
uniform float uModoB;   // miolo abaixo da borda
uniform vec3 uCor, uCor2, uFundo;
uniform float uCheio, uT;
uniform vec4 uOnda;     // base da onda 1, base da onda 2, amplitude 1, amplitude 2

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

vec3 projeto(vec2 uv){
  float y = 1.0 - uv.y;
  float x = uv.x;
  float t = uT;
  float w1 = uOnda.x + uOnda.z * sin(x * 3.1 + t * 0.35) + uOnda.z * 0.55 * sin(x * 7.3 - t * 0.5) + 0.09 * (x - 0.5) * sin(t * 0.13);
  float w2 = uOnda.y + uOnda.w * sin(x * 2.3 - t * 0.28 + 1.7) + uOnda.w * 0.6 * sin(x * 5.9 + t * 0.41) - 0.08 * (x - 0.5) * sin(t * 0.11 + 1.0);
  vec3 c1 = clamp(uCor * 1.12, 0.0, 1.0);
  vec3 col = uFundo;
  col = mix(col, c1, smoothstep(w1 + 0.17, w1 - 0.12, y));
  col += c1 * 0.38 * exp(-pow((y - (w1 - 0.02)) / 0.07, 2.0));
  col = mix(col, uCor2, smoothstep(w2 + 0.14, w2 - 0.1, y));
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.012;
  return mix(col, uCor, uCheio);
}

vec3 ceu(vec2 uv){
  vec3 alto = vec3(0.33, 0.55, 0.82);
  vec3 baixo = vec3(0.80, 0.87, 0.93);
  vec3 col = mix(alto, baixo, smoothstep(0.0, 1.0, uv.y));
  vec2 q = vec2(uv.x * 2.4 + uT * 0.018, uv.y * 3.6);
  float n = fbm(q + vec2(0.0, fbm(q * 0.6 + uT * 0.01)));
  float nuvem = smoothstep(0.48, 0.78, n) * (1.0 - uv.y * 0.5);
  col = mix(col, vec3(1.0, 0.99, 0.97), nuvem * 0.92);
  return col;
}

vec3 planta(vec2 p){
  vec3 col = vec3(0.33, 0.45, 0.37);
  vec2 g = mod(p - uRect.xy, 16.0);
  vec2 G = mod(p - uRect.xy, 80.0);
  float fino = max(step(g.x, 1.0), step(g.y, 1.0));
  float grosso = max(step(G.x, 1.0), step(G.y, 1.0));
  col = mix(col, vec3(0.95), fino * 0.12);
  col = mix(col, vec3(0.95), grosso * 0.28);
  // cota na base, com dois tiques
  vec2 uv = (p - uRect.xy) / uRect.zw;
  float cy = abs(p.y - (uRect.y + uRect.w * 0.9));
  float cota = step(cy, 0.6) * step(0.18, uv.x) * step(uv.x, 0.82);
  float tique = step(abs(uv.x - 0.18) * uRect.z, 0.7) + step(abs(uv.x - 0.82) * uRect.z, 0.7);
  tique *= step(cy, 7.0);
  col = mix(col, vec3(0.97), clamp(cota + tique, 0.0, 1.0) * 0.7);
  return col;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 c = uRect.xy + uRect.zw * 0.5;
  vec2 q = abs(p - c) - uRect.zw * 0.5 + uRaio;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRaio;
  float a = clamp(0.5 - d, 0.0, 1.0);
  if (a <= 0.0) discard;
  float modo = p.y < uSplit ? uModoA : uModoB;
  if (modo < -0.5) discard;
  vec2 uv = (p - uRect.xy) / uRect.zw;
  vec3 col;
  if (modo < 0.5) col = projeto(uv);
  else if (modo < 1.5) col = ceu(uv);
  else if (modo < 2.5) col = planta(p);
  else col = vec3(0.975, 0.97, 0.955);
  gl_FragColor = vec4(col * a, a);
}
`;

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// Etapas do processo: croqui (linhas), fabricação (peças separadas), montagem (maquete branca), entrega.
const ETAPAS = [
  { revela: 0, explode: 0, branco: 1 },
  { revela: 1, explode: 1, branco: 1 },
  { revela: 1, explode: 0, branco: 1 },
  { revela: 1, explode: 0, branco: 0 },
];

export function criarPalco({ canvas, projetos, servicos, el }) {
  const celular = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;
  const fraco = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 2;
  let dprMax = Math.min(window.devicePixelRatio || 1, celular ? 1.5 : 1.75);
  if (fraco) dprMax = Math.min(dprMax, 1.25);
  let dpr = dprMax;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: dpr < 1.6,
    powerPreference: celular ? 'low-power' : 'high-performance',
    premultipliedAlpha: true,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(dpr);

  // ---------- camadas ----------
  const uni = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uDpr: { value: dpr },
    uRect: { value: new THREE.Vector4() },
    uRaio: { value: 0 },
    uSplit: { value: 1e5 },
    uModoA: { value: 0 },
    uModoB: { value: 0 },
    uCor: { value: rgb(projetos[0].cor) },
    uCor2: { value: rgb(projetos[0].cor2) },
    uFundo: { value: rgb('#0c0b0a') },
    uCheio: { value: 0 },
    uT: { value: 0 },
    uOnda: { value: celular ? new THREE.Vector4(0.5, 0.26, 0.05, 0.04) : new THREE.Vector4(0.44, 0.17, 0.06, 0.05) },
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: uni, transparent: true, depthTest: false, depthWrite: false })
  );
  quad.frustumCulled = false;
  const cenaQuad = new THREE.Scene();
  cenaQuad.add(quad);
  const camQuad = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const cena = new THREE.Scene();
  cena.add(new THREE.HemisphereLight(0xfff4e6, 0x40362e, 1.7));
  const sol = new THREE.DirectionalLight(0xffffff, 1.9);
  sol.position.set(-6, 10, 8);
  cena.add(sol);

  const FOV = 19;
  const D = 60;
  const cam = new THREE.PerspectiveCamera(FOV, 1, 1, 300);
  const camBase = new THREE.PerspectiveCamera(FOV, 1, 1, 300);
  const elev = THREE.MathUtils.degToRad(8);
  camBase.position.set(0, Math.sin(elev) * D, Math.cos(elev) * D);
  camBase.lookAt(0, 0, 0);
  const plano = new THREE.Plane();
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();

  // ---------- modelos ----------
  const cacheProj = new Map();
  const modeloProjeto = (i) => {
    if (!cacheProj.has(i)) {
      const p = projetos[i];
      const m = criarModelo(p.modelo, p.corpo, p.corpo2);
      m.vista = p.vista;
      m.raiz.visible = false;
      cena.add(m.raiz);
      cacheProj.set(i, m);
    }
    return cacheProj.get(i);
  };
  const brancas = [];
  const modeloBranca = (i) => {
    if (!brancas[i]) {
      const s = servicos[i];
      const m = criarModelo(s.modelo, '#ffffff');
      m.branco(1);
      m.vista = s.vista;
      m.raiz.visible = false;
      cena.add(m.raiz);
      brancas[i] = m;
    }
    return brancas[i];
  };

  const st = {
    proj: 0,
    serv: 0,
    trocaK: 1, // escala da troca de projeto
    servK: 1,
    giro: 0,
    giroV: 0,
    arrastando: false,
    mx: 0, my: 0, mxs: 0, mys: 0,
    etapa: { ...ETAPAS[0] },
    abertura: null, // { rect, raio, cheio, linhas, revela }
    t0: performance.now(),
  };

  // ---------- medidas ----------
  let W = 1, H = 1;
  const r = {};
  function medir() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === W && h === H) return;
    W = w; H = h;
    renderer.setSize(W, H, false);
    cam.aspect = camBase.aspect = W / H;
    cam.updateProjectionMatrix();
    camBase.updateProjectionMatrix();
    camBase.updateMatrixWorld();
    uni.uRes.value.set(W, H);
  }

  const ret = (e) => e.getBoundingClientRect();

  function telaParaMundo(sx, sy, out) {
    ndc.set((sx / W) * 2 - 1, -((sy / H) * 2 - 1));
    ray.setFromCamera(ndc, camBase);
    camBase.getWorldDirection(tmp);
    plano.setFromNormalAndCoplanarPoint(tmp.negate(), new THREE.Vector3());
    ray.ray.intersectPlane(plano, out);
    return out;
  }
  const mundoPorPx = () => (2 * D * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / H;

  function posar(m, pose, k = 1, extraGiro = 0) {
    const wpp = mundoPorPx();
    let s = (pose.w * wpp) / m.diag;
    if (pose.hmax) s = Math.min(s, (pose.hmax * wpp) / m.altura);
    s *= m.vista?.escala ?? 1;
    telaParaMundo(pose.x, pose.y, m.raiz.position);
    m.raiz.scale.setScalar(Math.max(0.0001, s * k));
    m.raiz.rotation.set(0, THREE.MathUtils.degToRad(m.vista?.giro ?? -30) + st.giro + extraGiro, 0);
    m.raiz.updateMatrixWorld();
    return s * k;
  }

  const planoS = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const planoL1 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const planoL2 = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const alturaMundo = (m, s, k) => m.raiz.position.y + (-m.altura / 2 + m.altura * k) * s - 0.0001;

  // estado de desenho de um modelo: revela (0 = só croqui, 1 = obra), linhas desenhadas até, explode, branco
  function estado(m, s, { revela = 1, linhas = 1, explode = 0, branco = 0 }) {
    m.explodir(explode * 1.0);
    m.branco(branco);
    if (revela >= 1) {
      m.mostrarLinhas(false);
      m.clipar(null, null);
      return;
    }
    m.mostrarLinhas(true);
    const ys = alturaMundo(m, s, revela * 1.02);
    planoS.constant = ys;
    planoL1.constant = -ys;
    planoL2.constant = alturaMundo(m, s, linhas * 1.02);
    m.clipar([planoS], [planoL1, planoL2]);
  }

  // ---------- poses ----------
  const vaoRect = () => {
    const b = ret(el.vao);
    return { x: b.left, y: b.top, w: b.width, h: b.height };
  };
  const poseHero = () => {
    const hs = el.hero.clientHeight;
    return celular || W < 760
      ? { x: W / 2, y: hs * 0.5, w: W * 1.05, hmax: hs * 0.26 }
      : { x: W / 2, y: hs * 0.76, w: Math.min(W * 0.8, hs * 1.45), hmax: hs * 0.5 };
  };
  const poseVao = (v) => ({ x: v.x + v.w / 2, y: v.y + v.h * 0.6, w: v.w * 0.92, hmax: v.h * 0.5 });
  const poseFecho = (v) => ({ x: v.x + v.w / 2, y: v.y + v.h * 0.66, w: v.w * 1.12, hmax: v.h * 0.55 });

  // ---------- desenho ----------
  function desenharVao(rect, raio, modoA, modoB, split, cheio) {
    uni.uRect.value.set(rect.x, rect.y, rect.w, rect.h);
    uni.uRaio.value = Math.min(raio, rect.w / 2, rect.h / 2);
    uni.uModoA.value = modoA;
    uni.uModoB.value = modoB;
    uni.uSplit.value = split;
    uni.uCheio.value = cheio;
    renderer.setScissorTest(false);
    renderer.render(cenaQuad, camQuad);
  }

  function desenharModelo(m, topo, base) {
    topo = clamp(topo, 0, H);
    base = clamp(base, 0, H);
    if (base - topo < 1) return;
    renderer.setScissorTest(true);
    renderer.setScissor(0, H - base, W, base - topo);
    m.raiz.visible = true;
    renderer.render(cena, cam);
    m.raiz.visible = false;
  }

  let ultimoVazio = false;
  let tAnt = performance.now();
  let medias = 0, nQ = 0;

  function quadro(agora) {
    requestAnimationFrame(quadro);
    if (document.hidden) return;
    const dt = Math.min(0.05, (agora - tAnt) / 1000);
    tAnt = agora;
    medir();

    // qualidade adaptativa: se a média passa de ~26 ms, baixa a densidade de pixels
    medias += dt; nQ++;
    if (nQ === 90) {
      if (medias / nQ > 0.026 && dpr > 1) {
        dpr = Math.max(1, dpr - 0.25);
        renderer.setPixelRatio(dpr);
        renderer.setSize(W, H, false);
        uni.uDpr.value = dpr;
      }
      medias = 0; nQ = 0;
    }

    const t = (agora - st.t0) / 1000;
    uni.uT.value = t;

    // inércia do arrasto
    if (!st.arrastando) {
      st.giro += st.giroV * dt;
      st.giroV *= Math.pow(0.04, dt);
    }

    // câmera segue o mouse com atraso
    st.mxs += (st.mx - st.mxs) * Math.min(1, dt * 3);
    st.mys += (st.my - st.mys) * Math.min(1, dt * 3);

    const sy = window.scrollY;
    const hs = el.hero.clientHeight;
    const pHero = clamp(sy / hs, 0, 1);
    const eh = ease.inOutQuart(pHero);

    // tops das seções que sobem por trás do vão
    const tServ = ret(el.servicos).top;
    const tProc = ret(el.processo).top;
    const tDia = ret(el.diario).top;
    const bF = ret(el.fecho);
    const fechoVisivel = bF.top < H && bF.bottom > 0;

    const fases = [
      { top: -1e9, modo: 0, obj: 'proj' },
      { top: tServ, modo: 1, obj: 'serv' },
      { top: tProc, modo: 2, obj: 'proc' },
      { top: tDia, modo: -1, obj: null },
    ];
    let cur = 0;
    for (let i = 0; i < fases.length; i++) if (fases[i].top <= 0) cur = i;
    const prox = fases[cur + 1] && fases[cur + 1].top < H ? fases[cur + 1] : null;
    const split = prox ? prox.top : 1e5;
    const algoFixo = fases[cur].modo >= 0 || (prox && prox.modo >= 0);

    // paralaxe: forte no alto, nenhuma no fecho
    const par = fechoVisivel && !algoFixo ? 0 : 1 - pHero * 0.6;
    cam.position.copy(camBase.position).add(tmp.set(st.mxs * 1.6 * par, -st.mys * 1.0 * par, 0));
    cam.lookAt(0, 0, 0);

    if (!algoFixo && !fechoVisivel && !st.abertura) {
      if (!ultimoVazio) { renderer.setScissorTest(false); renderer.clear(); }
      ultimoVazio = true;
      return;
    }
    ultimoVazio = false;
    renderer.setScissorTest(false);
    renderer.clear();

    const v = vaoRect();
    const mProj = modeloProjeto(st.proj);

    if (st.abertura) {
      const a = st.abertura;
      desenharVao(a.rect, a.raio, 0, 0, 1e5, a.cheio);
      const s = posar(mProj, poseHero(), st.trocaK);
      estado(mProj, s, { revela: a.revela, linhas: a.linhas });
      if (a.linhas > 0 || a.revela > 0) desenharModelo(mProj, 0, H);
      return;
    }

    if (algoFixo) {
      // vão: em tela cheia no hero, encolhendo até o vão preso
      const rect = {
        x: lerp(0, v.x, eh), y: lerp(0, v.y, eh), w: lerp(W, v.w, eh), h: lerp(H, v.h, eh),
      };
      desenharVao(rect, v.w * 0.06 * eh, fases[cur].modo, prox ? prox.modo : fases[cur].modo, split, 0);

      const desenhar = (fase, offset, topo, base) => {
        if (!fase.obj) return;
        if (fase.obj === 'proj' || fase.obj === 'proc') {
          const ph = poseHero();
          const pv = poseVao(v);
          const pose = fase.obj === 'proj'
            ? { x: lerp(ph.x, pv.x, eh), y: lerp(ph.y, pv.y, eh) + offset, w: lerp(ph.w, pv.w, eh), hmax: lerp(ph.hmax, pv.hmax, eh) }
            : { ...pv, y: pv.y + offset };
          const balanco = fase.obj === 'proc' ? Math.sin(t * 0.5) * 0.45 : 0;
          const s = posar(mProj, pose, st.trocaK, balanco);
          estado(mProj, s, fase.obj === 'proc' ? st.etapa : {});
          desenharModelo(mProj, topo, base);
        } else {
          const mb = modeloBranca(st.serv);
          const pv = poseVao(v);
          const s = posar(mb, { ...pv, y: pv.y + offset }, st.servK, Math.sin(t * 0.3) * 0.12);
          estado(mb, s, { branco: 1 });
          desenharModelo(mb, topo, base);
        }
      };
      desenhar(fases[cur], prox ? prox.top - H : 0, 0, split);
      if (prox) desenhar(prox, prox.top, split, H);
    }

    if (fechoVisivel) {
      const b = ret(el.fechoVao);
      const fv = { x: b.left, y: b.top, w: b.width, h: b.height };
      // o vão branco do fecho, preso à seção
      desenharVaoNoFecho(fv, bF);
      const s = posar(mProj, poseFecho(fv), st.trocaK);
      estado(mProj, s, {});
      desenharModelo(mProj, Math.max(bF.top, algoFixo ? split : 0), bF.bottom);
    }
  }

  function desenharVaoNoFecho(fv, bF) {
    uni.uRect.value.set(fv.x, fv.y, fv.w, fv.h);
    uni.uRaio.value = fv.w * 0.06;
    uni.uModoA.value = 3;
    uni.uModoB.value = 3;
    uni.uSplit.value = 1e5;
    uni.uCheio.value = 0;
    const topo = clamp(bF.top, 0, H);
    const base = clamp(bF.bottom, 0, H);
    renderer.setScissorTest(true);
    renderer.setScissor(0, H - base, W, base - topo);
    renderer.render(cenaQuad, camQuad);
  }

  // ---------- ações ----------
  let trocando = false;
  async function trocarProjeto(i) {
    if (trocando || i === st.proj) return;
    trocando = true;
    const p = projetos[i];
    const de1 = uni.uCor.value.clone();
    const de2 = uni.uCor2.value.clone();
    const para1 = rgb(p.cor);
    const para2 = rgb(p.cor2);
    animar(1100, ease.inOutQuart, (k) => {
      uni.uCor.value.lerpVectors(de1, para1, k);
      uni.uCor2.value.lerpVectors(de2, para2, k);
    });
    await animar(420, ease.inQuart, (k) => { st.trocaK = 1 - k; });
    st.proj = i;
    modeloProjeto(i);
    await animar(800, ease.outBack, (k) => { st.trocaK = k; });
    trocando = false;
  }

  let trocandoServ = false;
  async function trocarServico(i) {
    if (trocandoServ || i === st.serv) return;
    trocandoServ = true;
    await animar(380, ease.inQuart, (k) => { st.servK = 1 - k; });
    st.serv = i;
    modeloBranca(i);
    await animar(700, ease.outBack, (k) => { st.servK = k; });
    trocandoServ = false;
  }

  let animEtapa = 0;
  function irEtapa(i) {
    const de = { ...st.etapa };
    const para = ETAPAS[i];
    const id = ++animEtapa;
    // a linha que sobe: indo para o croqui, a obra desce; saindo dele, sobe
    animar(1100, ease.inOutQuart, (k) => {
      if (id !== animEtapa) return;
      st.etapa.revela = lerp(de.revela, para.revela, k);
      st.etapa.explode = lerp(de.explode, para.explode, k);
      st.etapa.branco = lerp(de.branco, para.branco, k);
      st.etapa.linhas = 1;
    });
  }

  // compila os shaders antes de precisar deles (nada de tranco na primeira troca)
  function aquecer() {
    medir();
    const m = modeloProjeto(0);
    m.linhas();
    renderer.compile(cena, cam);
    renderer.compile(cenaQuad, camQuad);
  }

  function preparar() {
    // os outros modelos são montados com calma, um por vez, quando o navegador estiver livre
    const fila = [...projetos.map((_, i) => () => modeloProjeto(i)), ...servicos.map((_, i) => () => modeloBranca(i))];
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 120));
    const passo = () => { const f = fila.shift(); if (f) { f(); idle(passo); } };
    idle(passo);
  }

  aquecer();
  requestAnimationFrame(quadro);

  return {
    st,
    trocarProjeto,
    trocarServico,
    irEtapa,
    preparar,
    get projeto() { return st.proj; },
    mouse(x, y) { st.mx = x; st.my = y; },
    arrastar(dxPx) { st.giro += (dxPx / W) * 2.4; },
    soltar(vPxS) { st.giroV = (vPxS / W) * 2.4; },
    abertura(a) { st.abertura = a; },
    retanguloInicial: () => ({ W, H }),
  };
}
