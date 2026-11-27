// Guará Contêiner — a ligação de tudo: a cor do modelo, a abertura (o vão a traço que enche e abre),
// a troca de modelo, a pílula do cursor, o arrasto, os textos das cenas por marco, os carrosséis e a barra.
// O palco 3D entra por import() durante a abertura; sem WebGL, a página aparece inteira, sem ele.
import { projetos, servicos } from './projetos.js';
import { animar, ease, esperar, clamp, lerp } from './util.js';
import { criarPalco } from './palco.js';

const html = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const toque = matchMedia('(hover: none), (pointer: coarse)').matches;
const quadro = () => new Promise((r) => requestAnimationFrame(() => r()));

requestAnimationFrame(() => requestAnimationFrame(() => html.classList.add('assentou')));

const el = {
  hero: $('[data-hero]'),
  servicos: $('#servicos'),
  processo: $('#processo'),
  diario: $('#obras'),
  fecho: $('[data-fecho]'),
  fechoVao: $('[data-fecho-vao]'),
  vao: $('[data-vao]'),
};

let palco = null;
let proj = 0;
let ocupado = false;

// ---------- a cor e o modelo ----------
function aplicarCor(i) {
  const p = projetos[i];
  html.style.setProperty('--cor', p.cor);
  html.style.setProperty('--cor-funda', p.cor2);
  $('[data-nome]').textContent = p.nome;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = '#0c0b0a';
}

function trocar(dir) {
  if (ocupado) return;
  ocupado = true;
  proj = (proj + dir + projetos.length) % projetos.length;
  aplicarCor(proj);
  palco?.trocarProjeto(proj);
  pilulaTexto();
  setTimeout(() => { ocupado = false; }, 1250);
}

$$('[data-proj]').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation();
  trocar(Number(b.dataset.proj));
}));

// ---------- abertura ----------
async function abrir() {
  const ab = $('.abertura');
  const tracos = $$('.traco', ab);
  const carregado = true;

  const pulou = html.classList.contains('pronto');
  if (!pulou) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    // o traço anda com o download de verdade, com no mínimo 1,4 s
    const t0 = performance.now();
    let prog = 0;
    await new Promise((res) => {
      const passo = () => {
        const tempo = clamp((performance.now() - t0) / 1400, 0, 1);
        const alvo = carregado ? tempo : Math.min(tempo, 0.86);
        prog += (alvo - prog) * 0.14;
        if (carregado && tempo >= 1 && prog > 0.985) prog = 1;
        tracos.forEach((t, i) => { t.style.strokeDashoffset = String(1 - clamp(prog * 1.3 - i * 0.07, 0, 1)); });
        if (prog >= 1) res();
        else requestAnimationFrame(passo);
      };
      passo();
    });
    ab.classList.add('cheia');
    await esperar(320);
  }

  try {
    palco = criarPalco({ canvas: $('[data-palco]'), projetos, servicos, el });
    html.classList.add('com-gl');
  } catch (err) {
    console.warn('Sem 3D:', err);
    html.classList.add('sem-gl');
    html.classList.remove('abrindo');
    return;
  }

  ligarArrasto();

  if (pulou || html.classList.contains('liberado')) {
    html.classList.remove('abrindo');
    palco.preparar();
    return;
  }

  // o palco desenha o mesmo vão no mesmo lugar e abre até cobrir a tela
  const b = $('svg', ab).getBoundingClientRect();
  const r0 = { x: b.left + b.width * 0.02, y: b.top + b.height * (2 / 108), w: b.width * 0.96, h: b.height * (104 / 108) };
  const raio0 = b.width * 0.08;
  const cv = $('[data-palco]');
  const r1 = { x: 0, y: 0, w: cv.clientWidth, h: cv.clientHeight };
  const a = { rect: { ...r0 }, raio: raio0, cheio: 1, linhas: 0, revela: 0 };
  palco.abertura(a);
  await quadro();
  await quadro();
  ab.style.display = 'none';

  const abre = animar(1400, ease.inOutCubic, (k) => {
    a.rect = { x: lerp(r0.x, r1.x, k), y: lerp(r0.y, r1.y, k), w: lerp(r0.w, r1.w, k), h: lerp(r0.h, r1.h, k) };
    a.raio = lerp(raio0, 0, k);
  });
  // dentro do vão a casa nasce em croqui: a linha sobe
  esperar(200).then(() => animar(1100, ease.inOutQuart, (k) => { a.linhas = k; }));
  esperar(1950).then(() => html.classList.remove('abrindo'));
  await abre;
  // com o vão aberto, a cor vira as ondas e a obra sobe por cima do croqui
  animar(700, ease.inOutQuart, (k) => { a.cheio = 1 - k; });
  await animar(1050, ease.inOutQuart, (k) => { a.revela = k; });
  palco.abertura(null);
  palco.preparar();
}

// ---------- arrasto e mouse ----------
function ligarArrasto() {
  const hero = el.hero;
  let ativo = false, moveu = false, x0 = 0, xa = 0, ta = 0, v = 0, id = null;
  hero.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    ativo = true; moveu = false; x0 = xa = e.clientX; ta = performance.now(); v = 0; id = e.pointerId;
    palco.st.arrastando = true;
    palco.st.giroV = 0;
  });
  window.addEventListener('pointermove', (e) => {
    if (!toque) palco.mouse((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
    if (!ativo || e.pointerId !== id) return;
    const dx = e.clientX - xa;
    const agora = performance.now();
    if (Math.abs(e.clientX - x0) > 6) {
      if (!moveu) { moveu = true; html.classList.add('arrastando'); try { hero.setPointerCapture(id); } catch (_) {} }
    }
    if (moveu) {
      palco.arrastar(dx);
      const dt = Math.max(1, agora - ta);
      v = lerp(v, (dx / dt) * 1000, 0.5);
    }
    xa = e.clientX; ta = agora;
  });
  const fim = (e) => {
    if (!ativo || (e && e.pointerId !== id)) return;
    ativo = false;
    palco.st.arrastando = false;
    if (moveu) palco.soltar(performance.now() - ta < 80 ? v * 0.35 : 0);
    html.classList.remove('arrastando');
    if (moveu) { hero.dataset.arrastou = '1'; setTimeout(() => { delete hero.dataset.arrastou; }, 50); }
  };
  window.addEventListener('pointerup', fim);
  window.addEventListener('pointercancel', fim);
}

// ---------- a pílula do cursor (só com mouse, só no hero, nunca rolando) ----------
const pil = $('[data-pilula]');
let pilZona = 0, pilX = 0, pilY = 0, pilTX = 0, pilTY = 0, pilOn = false;
function pilulaTexto() {
  const t = $('.pilula__txt', pil);
  pil.classList.toggle('pilula--seta', pilZona !== 0);
  t.textContent = pilZona < 0 ? '← Modelo anterior' : pilZona > 0 ? 'Próximo modelo →' : projetos[proj].nome;
}
if (!toque) {
  const hero = el.hero;
  hero.addEventListener('pointermove', (e) => {
    const sobre = e.target.closest('a, button');
    const pode = window.scrollY < 30 && !sobre && !html.classList.contains('abrindo');
    const z = e.clientX < innerWidth * 0.13 ? -1 : e.clientX > innerWidth * 0.87 ? 1 : 0;
    if (z !== pilZona) { pilZona = z; pilulaTexto(); }
    pilTX = e.clientX; pilTY = e.clientY;
    if (!pilOn && pode) { pilX = pilTX; pilY = pilTY; }
    pilOn = pode;
    pil.classList.toggle('on', pode);
    hero.classList.toggle('com-pilula', pode);
  });
  hero.addEventListener('pointerleave', () => { pilOn = false; pil.classList.remove('on'); });
  hero.addEventListener('click', (e) => {
    if (e.target.closest('a, button') || hero.dataset.arrastou || window.scrollY > 30) return;
    trocar(pilZona === 0 ? 1 : pilZona);
  });
  const anda = () => {
    pilX += (pilTX - pilX) * 0.22;
    pilY += (pilTY - pilY) * 0.22;
    if (pilOn) pil.style.transform = `translate3d(${pilX}px, ${pilY}px, 0)`;
    requestAnimationFrame(anda);
  };
  anda();
  pilulaTexto();
}

// ---------- carrosséis (serviços e processo) ----------
const carrosseis = {};
$$('[data-carrossel]').forEach((c) => {
  const nome = c.dataset.carrossel;
  const itens = $$('.item', c);
  const est = { i: 0, itens };
  const mostrar = (i) => {
    est.i = (i + itens.length) % itens.length;
    itens.forEach((it, k) => {
      it.classList.remove('ativo');
      it.toggleAttribute('hidden', k !== est.i);
    });
    void c.offsetWidth; // reinicia a revelação
    itens[est.i].classList.add('ativo');
    if (nome === 'servicos') palco?.trocarServico(est.i);
    else palco?.irEtapa(est.i);
  };
  est.mostrar = mostrar;
  carrosseis[nome] = est;
  itens.forEach((it, k) => { it.toggleAttribute('hidden', k !== 0); });
  itens[0].classList.add('ativo');
  $(`[data-ant="${nome}"]`).addEventListener('click', () => mostrar(est.i - 1));
  $(`[data-prox="${nome}"]`).addEventListener('click', () => mostrar(est.i + 1));
  c.closest('.cena').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); mostrar(est.i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(est.i - 1); }
  });
});

// ---------- rolagem: hero, cenas por marco, janela, barra ----------
const heroTxt = $('.hero__txt');
const heroSetas = $('.hero__setas');
const cenas = $$('[data-cena]');
const janela = $('[data-janela]');
const topo = $('[data-topo]');
const rodape = $('[data-rodape]');
const tons = $$('[data-tom]');
const notas = $$('.nota');

let agendado = false;
function aoRolar() {
  agendado = false;
  const H = innerHeight;
  const sy = window.scrollY;
  const hs = el.hero.clientHeight;
  const p = clamp(sy / hs, 0, 1);
  heroTxt.style.transform = `translate3d(0, ${(-p * 110).toFixed(1)}px, 0)`;
  heroTxt.style.opacity = String(clamp(1 - p * 1.7, 0, 1));
  heroSetas.style.opacity = String(clamp(1 - p * 2.5, 0, 1));
  heroSetas.style.visibility = p > 0.4 ? 'hidden' : '';

  // textos por marco: entram por tempo quando a cena prende; só voltam ao começo quando ela some por baixo
  for (const c of cenas) {
    const top = c.getBoundingClientRect().top;
    const limiar = c.id === 'processo' ? H * 0.35 : H * 0.1;
    if (top <= limiar) c.classList.add('entrou');
    else if (top >= H) c.classList.remove('entrou');
  }

  if (janela) {
    const t = el.servicos.getBoundingClientRect().top;
    janela.style.transform = `translate3d(${(-t * 0.06).toFixed(1)}px, ${(t * 0.18).toFixed(1)}px, 0)`;
  }

  for (const n of notas) if (n.getBoundingClientRect().top < H * 0.9) n.classList.add('entrou');

  // a barra: escura sobre as seções claras, some quando o rodapé chega
  let tom = 'escuro';
  for (const s of tons) {
    const b = s.getBoundingClientRect();
    if (b.top <= 36 && b.bottom > 36) tom = s.dataset.tom;
  }
  topo.classList.toggle('topo--claro', tom === 'claro');
  topo.classList.toggle('topo--some', rodape.getBoundingClientRect().top < 72);
}
const pedir = () => { if (!agendado) { agendado = true; requestAnimationFrame(aoRolar); } };
window.addEventListener('scroll', pedir, { passive: true });
window.addEventListener('resize', pedir);

// "rolando": nada acende sozinho com a página rolando sob o cursor parado
let tRol;
window.addEventListener('scroll', () => {
  html.classList.add('rolando');
  if (pilOn) { pilOn = false; pil.classList.remove('on'); }
  clearTimeout(tRol);
  tRol = setTimeout(() => html.classList.remove('rolando'), 160);
}, { passive: true });

aplicarCor(0);
aoRolar();
abrir();

// para prints: ?pronto&rolar=2.5 abre a página já rolada 2,5 telas (e &modelo=2 escolhe o modelo)
const q = new URLSearchParams(location.search);
if (q.has('modelo')) { proj = Number(q.get('modelo')) % projetos.length; aplicarCor(proj); }
if (q.has('rolar')) {
  const ir = () => {
    window.scrollTo({ top: Number(q.get('rolar')) * innerHeight, behavior: 'instant' });
    if (q.has('modelo')) palco?.trocarProjeto(proj);
    if (q.has('etapa')) carrosseis.processo?.mostrar(Number(q.get('etapa')));
    if (q.has('servico')) carrosseis.servicos?.mostrar(Number(q.get('servico')));
  };
  setTimeout(ir, 600);
}
