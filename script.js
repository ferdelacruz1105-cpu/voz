const IGNORAR = ['silencio', 'ruido', 'ruido de fondo', 'background', 'noise', '_background_noise_', 'unknown'];
const UMBRAL  = 0.85;

// ── NOMBRES ───────────────────────────────────────────────────────────────────
const NOMBRES = {
  A:[
    {n:'Alejandro',g:'Masculino'},{n:'Andrea',g:'Femenino'},{n:'Andrés',g:'Masculino'},
    {n:'Alicia',g:'Femenino'},{n:'Arturo',g:'Masculino'},{n:'Amanda',g:'Femenino'},
    {n:'Álvaro',g:'Masculino'},{n:'Ariana',g:'Femenino'},{n:'Antonio',g:'Masculino'},
    {n:'Adriana',g:'Femenino'},{n:'Abel',g:'Masculino'},{n:'Aurora',g:'Femenino'},
    {n:'Augusto',g:'Masculino'},{n:'Alma',g:'Femenino'},{n:'Alfredo',g:'Masculino'},
    {n:'Amelia',g:'Femenino'},{n:'Axel',g:'Masculino'},{n:'Astrid',g:'Femenino'}
  ],
  E:[
    {n:'Eduardo',g:'Masculino'},{n:'Elena',g:'Femenino'},{n:'Emilio',g:'Masculino'},
    {n:'Emilia',g:'Femenino'},{n:'Ernesto',g:'Masculino'},{n:'Estela',g:'Femenino'},
    {n:'Enrique',g:'Masculino'},{n:'Eva',g:'Femenino'},{n:'Esteban',g:'Masculino'},
    {n:'Esther',g:'Femenino'},{n:'Ezequiel',g:'Masculino'},{n:'Esperanza',g:'Femenino'},
    {n:'Edgardo',g:'Masculino'},{n:'Elisa',g:'Femenino'},{n:'Elías',g:'Masculino'},
    {n:'Emma',g:'Femenino'}
  ],
  I:[
    {n:'Ignacio',g:'Masculino'},{n:'Isabel',g:'Femenino'},{n:'Iván',g:'Masculino'},
    {n:'Irene',g:'Femenino'},{n:'Isaac',g:'Masculino'},{n:'Ingrid',g:'Femenino'},
    {n:'Isidro',g:'Masculino'},{n:'Inés',g:'Femenino'},{n:'Ilario',g:'Masculino'},
    {n:'Iris',g:'Femenino'},{n:'Ismael',g:'Masculino'},{n:'Ivanna',g:'Femenino'}
  ],
  O:[
    {n:'Oscar',g:'Masculino'},{n:'Olivia',g:'Femenino'},{n:'Omar',g:'Masculino'},
    {n:'Oriana',g:'Femenino'},{n:'Orlando',g:'Masculino'},{n:'Ofelia',g:'Femenino'},
    {n:'Osvaldo',g:'Masculino'},{n:'Odette',g:'Femenino'},{n:'Octavio',g:'Masculino'},
    {n:'Olga',g:'Femenino'},{n:'Obdulio',g:'Masculino'},{n:'Ornella',g:'Femenino'}
  ],
  U:[
    {n:'Ulises',g:'Masculino'},{n:'Úrsula',g:'Femenino'},{n:'Ubaldo',g:'Masculino'},
    {n:'Uma',g:'Femenino'},{n:'Urbano',g:'Masculino'},{n:'Uxía',g:'Femenino'}
  ]
};

//ESTADO 
let recognizer    = null;
let clases        = [];
let historial     = [];
let lastLetra     = '';
let escuchando    = false;
let audioCtx      = null;
let analyser      = null;
let animFrameID   = null;
let silencioTimer = null;

// INICIAR
async function iniciar() {

  const music = document.getElementById("bgMusic");

  if (music) {
      music.volume = 0.1;
      music.play();
  }

  const btn = document.getElementById('btnIniciar');
  const msg = document.getElementById('loadingMsg');
  const txtBtn = document.getElementById('btnTexto');

  btn.disabled       = true;
  txtBtn.textContent = 'Cargando...';

  const BASE = window.location.href.split('/').slice(0,-1).join('/') + '/';
  console.log('BASE:', BASE);

  //Leer clases desde metadata.json
  msg.textContent = 'Leyendo metadata...';
  try {
    const res  = await fetch(BASE + 'metadata.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const meta = await res.json();
    clases = meta.wordLabels || meta.labels || [];
    console.log('Clases:', clases);
  } catch(e) {
    msg.textContent = '— Error: ' + e.message;
    btn.disabled = false; txtBtn.textContent = 'Iniciar'; return;
  }

  //Cargar librería speechCommands y el modelo
  msg.textContent = 'Cargando modelo...';
  try {
    await cargarScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/speech-commands@0.5.4/dist/speech-commands.min.js');
    recognizer = window.speechCommands.create(
      'BROWSER_FFT', undefined,
      BASE + 'model.json',
      BASE + 'metadata.json'
    );
    await recognizer.ensureModelLoaded();
    clases = recognizer.wordLabels();
    console.log('Clases recognizer:', clases);
  } catch(e) {
    msg.textContent = '— Error modelo: ' + e.message;
    console.error(e);
    btn.disabled = false; txtBtn.textContent = 'Iniciar'; return;
  }

  //Iniciar escucha
  msg.textContent = 'Activando micrófono...';
  try {
    await recognizer.listen(
      resultado => procesarResultado(resultado),
      { overlapFactor: 0.8, probabilityThreshold: 0.0, invokeCallbackOnNoiseAndUnknown: true }
    );
    escuchando = true;
    console.log('Escuchando ✓');
  } catch(e) {
    msg.textContent = '— Sin micrófono: ' + e.message;
    btn.disabled = false; txtBtn.textContent = 'Iniciar'; return;
  }

  //decorativa con AudioContext propio
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    audioCtx.createMediaStreamSource(stream).connect(analyser);
    animarWaveform();
  } catch(e) { /* decorativa, no crítica */ }

  //Mostrar app
  document.getElementById('pantallaInicio').classList.add('section-hidden');
  document.getElementById('appSection').classList.remove('section-hidden');
  buildPredChips(clases);
  setStatus('Escuchando', 'listening');
}

function cargarScript(url) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${url}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = url; s.onload = resolve;
    s.onerror = () => reject(new Error('No se pudo cargar: ' + url));
    document.head.appendChild(s);
  });
}

// DETENER
function detener() {

  const music = document.getElementById("bgMusic");

  if (music) {
      music.pause();
      music.currentTime = 0;
  }

  if (recognizer && recognizer.isListening())
      recognizer.stopListening();

  document.getElementById('pantallaInicio').classList.remove('section-hidden');
  document.getElementById('appSection').classList.add('section-hidden');
  document.getElementById('btnIniciar').disabled   = false;
  document.getElementById('btnTexto').textContent  = 'Iniciar';
  document.getElementById('loadingMsg').textContent = '';
  lastLetra = '';
}

// WAVEFORM
function animarWaveform() {
  const bars = document.querySelectorAll('.wb');
  const tmp  = new Uint8Array(analyser.frequencyBinCount);
  function frame() {
    if (!escuchando) return;
    analyser.getByteFrequencyData(tmp);
    bars.forEach((b, i) => {
      const v = tmp[i * 5] || 0;
      b.style.height  = Math.max(2, v / 7) + 'px';
      b.style.opacity = (0.3 + (v / 255) * 0.7).toFixed(2);
    });
    animFrameID = requestAnimationFrame(frame);
  }
  frame();
}

// PROCESAR RESULTADO
function procesarResultado(resultado) {
  const scores = resultado.scores;
  const preds  = {};
  clases.forEach((c, i) => { preds[c] = scores[i] || 0; });

  // Chips
  document.querySelectorAll('.pred-chip').forEach(chip => {
    const val = preds[chip.dataset.class] || 0;
    chip.querySelector('.chip-pct').textContent = Math.round(val * 100) + '%';
    chip.classList.toggle('active', val > 0.5);
  });

  // Ganadora
  let mejor = '', mejorVal = 0;
  Object.entries(preds).forEach(([cls, val]) => {
    if (val > mejorVal) { mejorVal = val; mejor = cls; }
  });

  //Barra de confianza
  const pct = Math.round(mejorVal * 100);
  document.getElementById('pctLabel').textContent = pct + '%';
  document.getElementById('confFill').style.width  = pct + '%';

  const esIgnorada = IGNORAR.some(ig => mejor.toLowerCase().trim() === ig.toLowerCase().trim());

  if (mejorVal >= UMBRAL && !esIgnorada) {
    clearTimeout(silencioTimer); silencioTimer = null;
    const letra = mejor.toUpperCase().trim();
    mostrarLetra(letra);
    if (letra !== lastLetra) {
      mostrarNombres(letra);
      agregarHistorial(letra);
      lastLetra = letra;
    }
  } else {
    if (!silencioTimer) {
      silencioTimer = setTimeout(() => {
        const el = document.getElementById('letraDisplay');
        if (el) {
          el.textContent = '—';
          el.classList.remove('active', 'flash');
        }
        lastLetra = ''; silencioTimer = null;
      }, 800);
    }
  }
}

// UI
function mostrarLetra(letra) {
  const el   = document.getElementById('letraDisplay');
  const glow = document.getElementById('letraGlow');
  if (!el) return;

  if (el.textContent !== letra) {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    if (glow) {
      glow.style.transform = 'translate(-50%,-50%) scale(1.6)';
      glow.style.opacity   = '0.8';
      setTimeout(() => {
        glow.style.transform = 'translate(-50%,-50%) scale(1)';
        glow.style.opacity   = '1';
      }, 500);
    }
  }
  el.classList.add('active');
  el.textContent = letra;
}

function mostrarNombres(letra) {
  const grid   = document.getElementById('nombresGrid');
  const titulo = document.getElementById('nombresTitle');
  const count  = document.getElementById('nombresCount');
  if (!grid || !titulo) return;

  const lista = NOMBRES[letra] || [];
  titulo.textContent = lista.length ? `Nombres con "${letra}"` : `Sin nombres para "${letra}"`;
  count.textContent  = lista.length ? lista.length + ' encontrados' : '';

  setTimeout(() => {
    grid.innerHTML = '';
    lista.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'nombre-card';
      card.innerHTML = `<span class="nombre-txt">${item.n}</span><div class="genero">${item.g}</div>`;
      grid.appendChild(card);
      setTimeout(() => card.classList.add('visible'), i * 40);
    });
  }, 100);
}

function agregarHistorial(letra) {
  historial.unshift(letra);
  if (historial.length > 10) historial.pop();
  const items = document.getElementById('historyTrack').querySelectorAll('.hist-item');
  items.forEach((el, i) => {
    el.textContent = historial[i] || '—';
    el.classList.toggle('filled', !!historial[i]);
    if (i === 0 && historial[0]) {
      el.classList.remove('new'); void el.offsetWidth; el.classList.add('new');
    }
  });
}

function setStatus(msg, estado) {
  const txt = document.getElementById('statusText');
  const dot = document.getElementById('statusDot');
  if (txt) txt.textContent = msg;
  if (dot) dot.className = 'nav-dot' + (estado ? ' ' + estado : '');
}

function buildPredChips(labels) {
  const row = document.getElementById('predsRow');
  if (!row) return;
  row.innerHTML = '';
  labels.forEach(cls => {
    const chip = document.createElement('div');
    chip.className    = 'pred-chip';
    chip.dataset.class = cls;
    chip.innerHTML    = `<span class="chip-label">${cls}</span><span class="chip-pct">0%</span>`;
    row.appendChild(chip);
  });
}