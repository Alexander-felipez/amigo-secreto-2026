// ============================================================
// Amigo Secreto — Navidad 2026
// Frontend estático para GitHub Pages + RPC seguras en Supabase
// ============================================================

const SUPABASE_URL = 'https://nsxhqfmjfzlkydmhsrta.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_LCezwEViJAyqmvS-agkOlg_MUzEbVRR';

const CARNET_REGEX = /^[0-9]{7,8}$/;

// Estado en memoria (nunca almacena parejas ni carnets en localStorage)
let participants = [];
let pendingDraw = null;
let isBusy = false;

// Referencias DOM
const elSelect = document.getElementById('participante-select');
const elCarnet = document.getElementById('carnet-input');
const elCounter = document.getElementById('digit-counter');
const elAlreadyNote = document.getElementById('already-drawn-note');
const elFormError = document.getElementById('form-error');
const elSubmitBtn = document.getElementById('submit-btn');
const elSubmitLabel = document.getElementById('submit-btn-label');
const elForm = document.getElementById('sorteo-form');
const elProgressText = document.getElementById('progress-text');

const elViewForm = document.getElementById('view-form');
const elViewAnim = document.getElementById('view-animation');
const elViewResult = document.getElementById('view-result');
const elGiftBox = document.getElementById('gift-box');
const elAnimTitle = document.getElementById('anim-title');
const elAnimSubtitle = document.getElementById('anim-subtitle');
const elRouletteSlot = document.getElementById('roulette-slot');

const elResultBadge = document.getElementById('result-badge');
const elResultUserName = document.getElementById('result-user-name');
const elResultSecretName = document.getElementById('result-secret-name');
const elResultFooterNote = document.getElementById('result-footer-note');
const elHideResultBtn = document.getElementById('hide-result-btn');

const elModal = document.getElementById('confirm-modal');
const elConfirmName = document.getElementById('confirm-name');
const elConfirmCarnet = document.getElementById('confirm-carnet');
const elModalCancel = document.getElementById('modal-cancel-btn');
const elModalConfirm = document.getElementById('modal-confirm-btn');

// ============================================================
// Comunicación directa con RPC de Supabase (sin dependencias externas)
// ============================================================
async function callRpc(fnName, payload = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    try {
      const errBody = await response.json();
      if (errBody && errBody.message) detail = errBody.message;
    } catch {
      // Ignorar si no es JSON
    }
    throw new Error(detail);
  }

  return response.json();
}

// ============================================================
// Carga de participantes (solo id, nombre y estado booleano)
// ============================================================
async function loadParticipants() {
  try {
    const data = await callRpc('amigo_secreto_tmp_listar');
    participants = Array.isArray(data) ? data : [];

    const previousSelected = elSelect.value;
    elSelect.innerHTML = '';

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = '— Selecciona tu nombre —';
    elSelect.appendChild(defaultOpt);

    for (const p of participants) {
      const opt = document.createElement('option');
      opt.value = String(p.id);
      opt.textContent = p.ya_sorteado ? `✅ ${p.nombre} (ya sorteó)` : `🎁 ${p.nombre}`;
      elSelect.appendChild(opt);
    }

    if (previousSelected && participants.some((p) => String(p.id) === previousSelected)) {
      elSelect.value = previousSelected;
    }

    elSelect.disabled = false;
    updateProgress();
    updateFormState();
  } catch (err) {
    elProgressText.textContent = 'No se pudo conectar al sorteo';
    showError('No pudimos cargar la lista de participantes. Revisa tu conexión e intenta recargar la página.');
    console.error('Error cargando participantes:', err);
  }
}

function updateProgress() {
  const total = participants.length;
  const done = participants.filter((p) => p.ya_sorteado).length;
  if (total === 0) {
    elProgressText.textContent = 'Sin participantes registrados';
  } else if (done === total) {
    elProgressText.textContent = `🎉 ¡Los ${total} participantes ya realizaron su sorteo!`;
  } else {
    elProgressText.textContent = `${done} de ${total} participantes ya sortearon`;
  }
}

function getSelectedParticipant() {
  const id = Number(elSelect.value);
  return participants.find((p) => p.id === id) || null;
}

// ============================================================
// Validación estricta de carnet (7 u 8 dígitos, solo números)
// ============================================================
function sanitizeCarnetInput() {
  const digitsOnly = elCarnet.value.replace(/\D/g, '').slice(0, 8);
  if (elCarnet.value !== digitsOnly) {
    elCarnet.value = digitsOnly;
  }

  const len = digitsOnly.length;
  if (len === 7 || len === 8) {
    elCounter.textContent = `✓ ${len} dígitos válidos`;
    elCounter.classList.add('valid');
  } else {
    elCounter.textContent = `${len} / 7–8 dígitos`;
    elCounter.classList.remove('valid');
  }

  hideError();
  updateFormState();
}

function updateFormState() {
  const selected = getSelectedParticipant();
  const carnetValid = CARNET_REGEX.test(elCarnet.value);

  if (selected && selected.ya_sorteado) {
    elAlreadyNote.classList.remove('hidden');
    elSubmitLabel.textContent = 'Volver a ver mi Amigo Secreto';
  } else {
    elAlreadyNote.classList.add('hidden');
    elSubmitLabel.textContent = 'Sortear mi Amigo Secreto';
  }

  elSubmitBtn.disabled = isBusy || !selected || !carnetValid;
}

function showError(msg) {
  elFormError.textContent = msg;
  elFormError.classList.remove('hidden');
}

function hideError() {
  elFormError.textContent = '';
  elFormError.classList.add('hidden');
}

// ============================================================
// Flujo de envío, modal de confirmación y revelación animada
// ============================================================
elSelect.addEventListener('change', () => {
  hideError();
  updateFormState();
});

elCarnet.addEventListener('input', sanitizeCarnetInput);

// Al pegar texto (ej. "CI 12345678 LP"), extraer solo los primeros 8 dígitos
elCarnet.addEventListener('paste', (e) => {
  e.preventDefault();
  const pasted = (e.clipboardData || window.clipboardData).getData('text') || '';
  const digitsOnly = pasted.replace(/\D/g, '').slice(0, 8);
  elCarnet.value = digitsOnly;
  sanitizeCarnetInput();
});

// Bloquear teclas no numéricas en escritorio
elCarnet.addEventListener('keydown', (e) => {
  const allowed = [
    'Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'
  ];
  if (allowed.includes(e.key) || e.ctrlKey || e.metaKey) return;
  if (!/^[0-9]$/.test(e.key) || elCarnet.value.length >= 8) {
    // Permitir sobrescribir si hay texto seleccionado
    if (elCarnet.selectionStart === elCarnet.selectionEnd) {
      e.preventDefault();
    }
  }
});

elForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (isBusy) return;

  const selected = getSelectedParticipant();
  const carnet = elCarnet.value.trim();

  if (!selected) {
    showError('Por favor selecciona tu nombre de la lista.');
    return;
  }

  if (!CARNET_REGEX.test(carnet)) {
    showError('El carnet debe tener exactamente 7 u 8 dígitos numéricos.');
    elCarnet.focus();
    return;
  }

  hideError();

  // Si ya sorteó anteriormente, consultamos directamente (ya está ligado en BD)
  if (selected.ya_sorteado) {
    executeDraw(selected, carnet);
    return;
  }

  // Si es la primera vez, mostramos el modal de confirmación obligatorio
  pendingDraw = { participant: selected, carnet };
  elConfirmName.textContent = selected.nombre;
  elConfirmCarnet.textContent = carnet;
  elModal.classList.remove('hidden');
  elModalConfirm.focus();
});

elModalCancel.addEventListener('click', () => {
  elModal.classList.add('hidden');
  pendingDraw = null;
  elCarnet.focus();
});

elModal.addEventListener('click', (e) => {
  if (e.target === elModal && !isBusy) {
    elModal.classList.add('hidden');
    pendingDraw = null;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !elModal.classList.contains('hidden') && !isBusy) {
    elModal.classList.add('hidden');
    pendingDraw = null;
  }
});

elModalConfirm.addEventListener('click', () => {
  if (!pendingDraw || isBusy) return;
  const { participant, carnet } = pendingDraw;
  elModal.classList.add('hidden');
  pendingDraw = null;
  executeDraw(participant, carnet);
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Ruleta de suspenso que desacelera suavemente y se detiene en el ganador real
async function runRouletteSuspense(poolNames, winnerName, isRepeat) {
  const candidates = poolNames.length > 0 ? poolNames : ['🎁 Sorpresa', '🎄 Navidad', '✨ Magia'];
  elRouletteSlot.classList.remove('winner');

  // Frecuencia progresivamente más lenta (efecto ruleta real)
  const delays = isRepeat
    ? [75, 95, 130, 180, 250]
    : [55, 55, 60, 65, 70, 80, 95, 115, 140, 175, 220, 280, 360];

  let prev = '';
  for (let i = 0; i < delays.length; i++) {
    let pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (candidates.length > 1 && pick === prev) {
      pick = candidates[(candidates.indexOf(pick) + 1) % candidates.length];
    }
    prev = pick;

    elRouletteSlot.textContent = pick;
    elRouletteSlot.classList.add('tick');
    await sleep(Math.min(45, delays[i] / 2));
    elRouletteSlot.classList.remove('tick');
    await sleep(delays[i]);
  }

  // Parada final en el ganador real
  elRouletteSlot.textContent = `✨ ${winnerName} ✨`;
  elRouletteSlot.classList.add('winner');
}

async function executeDraw(participant, carnet) {
  isBusy = true;
  updateFormState();
  hideError();

  // Mostrar animación de regalo agitándose + ruleta girando
  elViewForm.classList.add('hidden');
  elViewResult.classList.add('hidden');
  elViewAnim.classList.remove('hidden');
  elGiftBox.classList.remove('opened');
  elGiftBox.classList.add('shaking');
  elRouletteSlot.classList.remove('winner', 'tick');
  elRouletteSlot.textContent = '🎄 Mezclando nombres…';
  elAnimTitle.textContent = participant.ya_sorteado
    ? 'Verificando tu carnet…'
    : 'Girando la ruleta navideña…';
  elAnimSubtitle.textContent = participant.ya_sorteado
    ? 'Recuperando tu Amigo Secreto asignado 🔒'
    : '¡Suerte! Preparando tu regalo en total secreto ✨';

  try {
    // Consultar el resultado real en Supabase
    const result = await callRpc('amigo_secreto_tmp_sortear', {
      p_participante_id: participant.id,
      p_carnet: carnet,
    });

    if (!result || !result.ok) {
      elViewAnim.classList.add('hidden');
      elViewForm.classList.remove('hidden');
      showError(
        (result && result.message) ||
          'No se pudo completar el sorteo. Verifica tus datos e intenta de nuevo.'
      );
      await loadParticipants();
      return;
    }

    // Ruleta visual con los demás nombres (nunca incluye al propio usuario)
    const otherNames = participants
      .filter((p) => p.id !== participant.id)
      .map((p) => p.nombre);

    await runRouletteSuspense(otherNames, result.amigo_secreto, result.ya_habia_sorteado);

    // Animación de apertura de tapa + doble explosión de confeti festivo
    elGiftBox.classList.remove('shaking');
    elGiftBox.classList.add('opened');
    elAnimTitle.textContent = '🎉 ¡Aquí está tu Amigo Secreto!';
    elAnimSubtitle.textContent = 'Recuerda: el regalo es arriba de Bs. 50 🎁';
    launchConfetti();

    await sleep(950);

    // Mostrar tarjeta de resultado final + segunda oleada de confeti
    elResultUserName.textContent = result.tu_nombre;
    elResultSecretName.textContent = result.amigo_secreto;

    if (result.ya_habia_sorteado) {
      elResultBadge.textContent = '🔒 Tu sorteo ya registrado';
      elResultFooterNote.textContent =
        'Este es el mismo Amigo Secreto que se te asignó originalmente. Tu resultado no cambia ni se vuelve a sortear.';
    } else {
      elResultBadge.textContent = '✨ ¡Sorteo registrado con éxito!';
      elResultFooterNote.textContent =
        '📸 Te recomendamos tomar una captura de pantalla. Si cierras la página, puedes volver a entrar con tu mismo nombre y carnet para verlo nuevamente.';
    }

    elViewAnim.classList.add('hidden');
    elViewResult.classList.remove('hidden');
    launchConfetti();

    // Actualizar contador en segundo plano
    await loadParticipants();
  } catch (err) {
    elViewAnim.classList.add('hidden');
    elViewForm.classList.remove('hidden');
    showError('Ocurrió un error de conexión al consultar el sorteo. Intenta nuevamente en unos segundos.');
    console.error('Error en sorteo:', err);
  } finally {
    isBusy = false;
    updateFormState();
  }
}

elHideResultBtn.addEventListener('click', () => {
  elViewResult.classList.add('hidden');
  elViewForm.classList.remove('hidden');
  elResultSecretName.textContent = '';
  elResultUserName.textContent = '';
  elSelect.value = '';
  elCarnet.value = '';
  sanitizeCarnetInput();
  loadParticipants();
});

// ============================================================
// Animación de nieve suave en el fondo
// ============================================================
(function initSnow() {
  const canvas = document.getElementById('snow-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  const flakes = [];
  const FLAKE_COUNT = 48;

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }

  window.addEventListener('resize', resize);
  resize();

  for (let i = 0; i < FLAKE_COUNT; i++) {
    flakes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 2.6,
      speedY: 0.35 + Math.random() * 0.85,
      drift: (Math.random() - 0.5) * 0.4,
      opacity: 0.25 + Math.random() * 0.55,
    });
  }

  function tick() {
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      f.y += f.speedY;
      f.x += f.drift + Math.sin(f.y * 0.012) * 0.25;
      if (f.y > height + 5) {
        f.y = -5;
        f.x = Math.random() * width;
      }
      if (f.x > width + 5) f.x = -5;
      if (f.x < -5) f.x = width + 5;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 250, 240, ${f.opacity})`;
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }

  tick();
})();

// ============================================================
// Explosión de confeti navideño al abrir el regalo
// ============================================================
function launchConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = (canvas.width = window.innerWidth);
  const height = (canvas.height = window.innerHeight);
  const colors = ['#f5c96b', '#ffe3a3', '#e53935', '#55efc4', '#ffffff', '#ff9f43'];

  const particles = Array.from({ length: 95 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 7.5;
    return {
      x: width / 2,
      y: height * 0.44,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3.5,
      w: 5 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 0.25,
      alpha: 1,
    };
  });

  function frame() {
    ctx.clearRect(0, 0, width, height);
    let alive = 0;

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.16;
      p.vx *= 0.985;
      p.rot += p.vrot;
      p.alpha -= 0.011;

      if (p.alpha > 0) {
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    }

    if (alive > 0) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  }

  frame();
}

// Iniciar aplicación
loadParticipants();
