const API_URL = 'http://127.0.0.1:3000/api';

// Motor de persistencia local para que el APK funcione sin servidor externo ni túneles
window.fetch = function(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    const responder = (status, data) => Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: () => Promise.resolve(data),
        text: () => Promise.resolve(JSON.stringify(data))
    });

    if (!localStorage.getItem('oa_users')) {
        localStorage.setItem('oa_users', JSON.stringify([{
            id: 1, nombre: 'Gael', correo: 'gael@omegagenda.com',
            password: '1234', foto: 'default', pais: 'México', ciudad: 'Cancún'
        }]));
    }
    if (!localStorage.getItem('oa_eventos')) {
        localStorage.setItem('oa_eventos', JSON.stringify([{
            id: 1, nombre: 'Exposición OmegAgenda',
            descripcion: 'Demostración de aplicación móvil híbrida', fecha: '2026-12-07'
        }]));
    }

    let users = JSON.parse(localStorage.getItem('oa_users'));
    let eventos = JSON.parse(localStorage.getItem('oa_eventos'));

    if (url.includes('/api/login') && method === 'POST') {
        const u = users.find(x => x.correo.toLowerCase() === (body.correo || '').toLowerCase() && x.password === body.password);
        return u ? responder(200, { mensaje: 'Bienvenido/a ' + u.nombre, usuario: u })
                 : responder(401, { error: 'Correo o contraseña incorrectos' });
    }

    if (url.includes('/api/registro') && method === 'POST') {
        if (users.some(x => x.correo.toLowerCase() === (body.correo || '').toLowerCase())) {
            return responder(400, { error: 'Ese correo ya está registrado' });
        }
        const nuevo = {
            id: Date.now(), nombre: body.nombre, correo: body.correo,
            password: body.password, foto: 'default',
            pais: body.pais || 'México', ciudad: body.ciudad || 'Cancún'
        };
        users.push(nuevo);
        localStorage.setItem('oa_users', JSON.stringify(users));
        return responder(200, { mensaje: 'Registro exitoso', usuario: nuevo });
    }

    if (url.includes('/api/usuario/')) {
        const correo = decodeURIComponent(url.split('/api/usuario/')[1].split('?')[0]);
        const idx = users.findIndex(x => x.correo.toLowerCase() === correo.toLowerCase());
        if (method === 'PUT' && idx >= 0) {
            users[idx] = { ...users[idx], ...body };
            localStorage.setItem('oa_users', JSON.stringify(users));
            return responder(200, { mensaje: 'Perfil actualizado', usuario: users[idx] });
        }
        return idx >= 0 ? responder(200, { ...users[idx], usuario: users[idx] })
                        : responder(404, { error: 'Usuario no encontrado' });
    }

    if (url.includes('/api/eventos/fecha')) {
        const fecha = new URL(url, 'http://localhost').searchParams.get('fecha');
        if (method === 'DELETE') {
            eventos = eventos.filter(e => e.fecha !== fecha);
            localStorage.setItem('oa_eventos', JSON.stringify(eventos));
            return responder(200, { mensaje: 'Tarea eliminada correctamente' });
        }
        const ev = eventos.find(e => e.fecha === fecha);
        return responder(200, { dato: ev || null, datos: ev ? [ev] : [] });
    }

    if (url.includes('/api/eventos')) {
        if (method === 'POST') {
            const idx = eventos.findIndex(e => e.fecha === body.fecha);
            if (idx >= 0) {
                eventos[idx].nombre = body.nombre;
                eventos[idx].descripcion = body.descripcion;
            } else {
                eventos.push({ id: Date.now(), nombre: body.nombre, descripcion: body.descripcion, fecha: body.fecha });
            }
            localStorage.setItem('oa_eventos', JSON.stringify(eventos));
            return responder(200, { id: Date.now(), mensaje: 'Tarea guardada en el dispositivo' });
        }
        return responder(200, { datos: eventos });
    }
};

let usuarioActual = null;
let fechaActualCal = new Date();
let fechaElegidaModal = '';
let eventosCache = [];
let fotoBase64Pendiente = null;

// --- SERVICIO GLOBAL DE MÚSICA (MusicaService.java) ---
const playlistGlobal = [
    'audio/cancion_uno.mp3',
    'audio/cancion_dos.mp3',
    'audio/cancion_tres.mp3'
];
let indiceMusica = 0;
let audioGlobal = new Audio();
let musicaReproduciendo = false;

audioGlobal.addEventListener('ended', () => {
    indiceMusica = (indiceMusica + 1) % playlistGlobal.length;
    reproducirPistaActual();
});

function reproducirPistaActual() {
    const vol = parseInt(localStorage.getItem('volumenMusica') || '50', 10);
    audioGlobal.src = playlistGlobal[indiceMusica];
    audioGlobal.volume = vol / 100;
    document.getElementById('lblPistaActual').textContent =
        `Pista ${indiceMusica + 1} de ${playlistGlobal.length}: ${playlistGlobal[indiceMusica].split('/')[1]}`;

    audioGlobal.play().then(() => {
        musicaReproduciendo = true;
        document.getElementById('btnMusicaPausa').textContent = '⏸ Pausa';
    }).catch(() => {
        // Si aún no copias los MP3 a www/audio/, no bloquea la app
        musicaReproduciendo = false;
        document.getElementById('btnMusicaPausa').textContent = '▶ Play';
    });
}

function cambiarVolumenGlobal(valor) {
    localStorage.setItem('volumenMusica', valor);
    document.getElementById('lblVolumen').textContent = valor;
    audioGlobal.volume = valor / 100;
}

function controlMusicaGlobal(comando) {
    if (comando === 'PAUSA_PLAY') {
        if (musicaReproduciendo) {
            audioGlobal.pause();
            musicaReproduciendo = false;
            document.getElementById('btnMusicaPausa').textContent = '▶ Play';
        } else {
            if (!audioGlobal.src) {
                reproducirPistaActual();
            } else {
                audioGlobal.play();
                musicaReproduciendo = true;
                document.getElementById('btnMusicaPausa').textContent = '⏸ Pausa';
            }
        }
    } else if (comando === 'ANTERIOR') {
        if (indiceMusica > 0) {
            indiceMusica--;
            reproducirPistaActual();
        }
    } else if (comando === 'SIGUIENTE') {
        if (indiceMusica < playlistGlobal.length - 1) {
            indiceMusica++;
            reproducirPistaActual();
        }
    }
}

// --- UTILIDADES Y TOAST ---
function mostrarToast(mensaje) {
    const toast = document.getElementById('toastBox');
    toast.textContent = mensaje;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2800);
}

// --- LOGIN Y REGISTRO (BienvenidaActivity.java) ---
function mostrarRegistro(verRegistro) {
    document.getElementById('cardLogin').classList.toggle('hidden', verRegistro);
    document.getElementById('cardRegistro').classList.toggle('hidden', !verRegistro);
}

async function iniciarSesion() {
    const correo = document.getElementById('etCorreoLogin').value.trim();
    const password = document.getElementById('etPasswordLogin').value.trim();

    if (!correo || !password) {
        mostrarToast('Llena todos los campos');
        return;
    }

    try {
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ correo, password })
        });
        const data = await res.json();

        if (!res.ok) {
            mostrarToast(data.error || 'Error al iniciar sesión');
            return;
        }

        usuarioActual = data.usuario;
        localStorage.setItem('correoLogueado', usuarioActual.correo);
        mostrarToast(data.mensaje);
        entrarAlSistema();
    } catch (err) {
        mostrarToast(`Error (${API_URL}): ${err.message}`);
    }
}

async function registrarUsuario() {
    const nombre = document.getElementById('regNombre').value.trim();
    const correo = document.getElementById('regCorreo').value.trim();
    const password = document.getElementById('regPassword').value.trim();
    const pais = document.getElementById('regPais').value.trim();
    const ciudad = document.getElementById('regCiudad').value.trim();

    try {
        const res = await fetch(`${API_URL}/registro`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombre, correo, password, pais, ciudad })
        });
        const data = await res.json();
        if (!res.ok) {
            mostrarToast(data.error);
            return;
        }
        mostrarToast(data.mensaje);
        mostrarRegistro(false);
    } catch (err) {
        mostrarToast(`Error (${API_URL}): ${err.message}`);
    }
}

function entrarAlSistema() {
    document.getElementById('vistaAuth').classList.add('hidden');
    document.getElementById('vistaApp').classList.remove('hidden');
    document.getElementById('saludoUsuarioText').textContent =
        `¡Hola, ${usuarioActual.nombre}! Selecciona una fecha en tu calendario.`;

    const volGuardado = localStorage.getItem('volumenMusica') || '50';
    document.getElementById('sbVolumen').value = volGuardado;
    document.getElementById('lblVolumen').textContent = volGuardado;

    reproducirPistaActual();
    refrescarFotoPerfilUI();
    cargarEventosYRenderizarCalendario();
    cargarDiarioInterno();
    iniciarSensoresDiario();
}

function cerrarSesion() {
    audioGlobal.pause();
    audioGlobal.currentTime = 0;
    musicaReproduciendo = false;
    localStorage.removeItem('correoLogueado');
    usuarioActual = null;
    document.getElementById('vistaApp').classList.add('hidden');
    document.getElementById('vistaAuth').classList.remove('hidden');
}

// --- NAVEGACIÓN Y DRAWER (CalendarioActivity.java) ---
function toggleDrawer(abrir) {
    document.getElementById('sidebar').classList.toggle('open', abrir);
    document.getElementById('drawerBackdrop').classList.toggle('hidden', !abrir);
}

function cambiarVista(tabId, btnElement) {
    document.querySelectorAll('.tab-view').forEach(v => v.classList.add('hidden'));
    document.getElementById(tabId).classList.remove('hidden');

    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    if (btnElement) {
        btnElement.classList.add('active');
    } else {
        const navMatch = document.querySelector(`.nav-item[data-tab="${tabId}"]`);
        if (navMatch) navMatch.classList.add('active');
    }

    const titulos = {
        tabCalendario: 'Calendario',
        tabDiario: 'Mi Diario Personal',
        tabEntrenamiento: 'Planificador de Entrenamiento',
        tabPerfil: 'Perfil de Usuario',
        tabAjustes: 'Ajustes y Música'
    };
    document.getElementById('tituloTopbar').textContent = titulos[tabId] || 'OmegAgenda';
    toggleDrawer(false);

    if (tabId === 'tabPerfil') cargarDatosPerfil();
}

function animarMascota(claseAnim) {
    const mascota = document.getElementById('ivMascota');
    mascota.classList.remove('anim-fade', 'anim-saludar');
    void mascota.offsetWidth; // Reinicia animación CSS
    mascota.classList.add(claseAnim);
}

// --- CALENDARIO Y CRUD DE TAREAS (GestorEventoActivity.java) ---
async function cargarEventosYRenderizarCalendario() {
    try {
        const res = await fetch(`${API_URL}/eventos`);
        const data = await res.json();
        eventosCache = data.datos || [];
    } catch (e) {
        eventosCache = [];
    }
    renderizarCalendario();
}

function cambiarMes(delta) {
    fechaActualCal.setMonth(fechaActualCal.getMonth() + delta);
    renderizarCalendario();
}

function renderizarCalendario() {
    const meses = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const year = fechaActualCal.getFullYear();
    const month = fechaActualCal.getMonth();

    document.getElementById('mesAnioLabel').textContent = `${meses[month]} ${year}`;
    const primerDiaSemana = new Date(year, month, 1).getDay();
    const diasEnMes = new Date(year, month + 1, 0).getDate();

    const grid = document.getElementById('calDiasGrid');
    grid.innerHTML = '';

    for (let i = 0; i < primerDiaSemana; i++) {
        const empty = document.createElement('div');
        empty.className = 'cal-cell empty';
        grid.appendChild(empty);
    }

    for (let dia = 1; dia <= diasEnMes; dia++) {
        // Formato idéntico a CalendarioActivity.java: dayOfMonth + "/" + (month + 1) + "/" + year
        const fechaStr = `${dia}/${month + 1}/${year}`;
        const tieneEvento = eventosCache.some(ev => ev.fecha === fechaStr);

        const cell = document.createElement('div');
        cell.className = 'cal-cell' + (tieneEvento ? ' has-event' : '');
        cell.textContent = dia;
        cell.onclick = () => abrirModalEvento(fechaStr);
        grid.appendChild(cell);
    }
}

async function abrirModalEvento(fechaStr) {
    fechaElegidaModal = fechaStr;
    document.getElementById('modalFechaTitulo').textContent = `Tarea para el ${fechaStr}`;
    document.getElementById('etTituloEvento').value = '';
    document.getElementById('etNotasEvento').value = '';

    try {
        const res = await fetch(`${API_URL}/eventos/fecha?fecha=${encodeURIComponent(fechaStr)}`);
        const data = await res.json();

        if (data.tarea) {
            document.getElementById('etTituloEvento').value = data.tarea.nombre;
            document.getElementById('etNotasEvento').value = data.tarea.descripcion;
            document.getElementById('btnGuardarEvento').textContent = 'Actualizar Tarea';
            document.getElementById('btnEliminarEvento').classList.remove('hidden');
        } else {
            document.getElementById('btnGuardarEvento').textContent = 'Guardar Tarea';
            document.getElementById('btnEliminarEvento').classList.add('hidden');
        }
    } catch (e) {
        mostrarToast('Error al consultar fecha en SQLite');
    }

    document.getElementById('modalEvento').classList.remove('hidden');
}

function cerrarModalEvento() {
    document.getElementById('modalEvento').classList.add('hidden');
}

async function guardarEventoSQL() {
    const nombre = document.getElementById('etTituloEvento').value.trim();
    const descripcion = document.getElementById('etNotasEvento').value.trim();

    if (!nombre) {
        mostrarToast('El nombre de la tarea no puede estar vacío');
        return;
    }

    try {
        const res = await fetch(`${API_URL}/eventos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombre, descripcion, fecha: fechaElegidaModal })
        });
        const data = await res.json();
        mostrarToast(data.mensaje);
        cerrarModalEvento();
        cargarEventosYRenderizarCalendario();
    } catch (e) {
        mostrarToast('Error al guardar en SQLite');
    }
}

async function eliminarEventoSQL() {
    try {
        const res = await fetch(`${API_URL}/eventos/fecha?fecha=${encodeURIComponent(fechaElegidaModal)}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        mostrarToast(data.mensaje || data.error);
        cerrarModalEvento();
        cargarEventosYRenderizarCalendario();
    } catch (e) {
        mostrarToast('Error al borrar de SQLite');
    }
}

// --- DIARIO PERSONAL, AUDIO Y SENSORES (DiarioActivity.java) ---
let audioDiario = new Audio();
let posAudioDiario = 0;

function guardarDiarioInterno() {
    const texto = document.getElementById('etNotaDiario').value;
    localStorage.setItem('diario_txt', texto);
    mostrarToast('Guardado correctamente');
}

function cargarDiarioInterno() {
    const texto = localStorage.getItem('diario_txt') || '';
    document.getElementById('etNotaDiario').value = texto;
}

function cargarAudioDiario(event) {
    const file = event.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    audioDiario.src = url;
    posAudioDiario = 0;
    document.getElementById('tvEstadoAudio').textContent = `Audio cargado: ${file.name}`;
}

function audioDiarioCtrl(accion) {
    if (!audioDiario.src) {
        mostrarToast('Selecciona primero un archivo de audio');
        return;
    }
    if (accion === 'play' && audioDiario.paused) {
        audioDiario.play();
    } else if (accion === 'pause' && !audioDiario.paused) {
        audioDiario.pause();
        posAudioDiario = audioDiario.currentTime;
    } else if (accion === 'resume' && audioDiario.paused) {
        audioDiario.currentTime = posAudioDiario;
        audioDiario.play();
    } else if (accion === 'stop') {
        audioDiario.pause();
        audioDiario.currentTime = 0;
        posAudioDiario = 0;
    }
}

function togglePrivacidadManual(activar) {
    document.getElementById('pantallaPrivacidad').classList.toggle('hidden', !activar);
}

window.onProximidadNativa = function(cubierto, distancia, rangoMax) {
    const lblSensor = document.getElementById('estadoSensorProx');
    if (lblSensor) {
        lblSensor.textContent = cubierto
            ? `Sensor de proximidad: CUBIERTO (${distancia} cm)`
            : `Sensor de proximidad: Activo (${distancia} cm / máx ${rangoMax} cm)`;
    }

    const tabDiario = document.getElementById('tabDiario');
    const enDiario = tabDiario && !tabDiario.classList.contains('hidden');
    if (cubierto && enDiario) {
        togglePrivacidadManual(true);
    } else if (!cubierto) {
        togglePrivacidadManual(false);
    }
};

function simularAgitacion() {
    document.getElementById('etNotaDiario').value = '';
    mostrarToast('¡Borrado por movimiento!');
}

window.onProximidadNativa = function(cubierto, detalle) {
    const lblSensor = document.getElementById('estadoSensorProx');
    if (lblSensor) {
        lblSensor.textContent = cubierto
            ? `Sensor de proximidad: CUBIERTO (${detalle})`
            : `Sensor de proximidad: Activo (${detalle})`;
    }

    const tabDiario = document.getElementById('tabDiario');
    const enDiario = tabDiario && !tabDiario.classList.contains('hidden');
    if (cubierto && enDiario) {
        togglePrivacidadManual(true);
    } else if (!cubierto) {
        togglePrivacidadManual(false);
    }
};

function iniciarSensoresDiario() {
    // Acelerómetro (Agitación en DiarioActivity.java)
    let ultimoX = 0, ultimoY = 0, ultimoZ = 0, ultimoTiempo = 0;
    window.addEventListener('devicemotion', (event) => {
        const acc = event.accelerationIncludingGravity;
        if (!acc) return;
        const actual = Date.now();
        if (actual - ultimoTiempo > 100) {
            const diff = actual - ultimoTiempo;
            ultimoTiempo = actual;
            const speed = Math.abs(acc.x + acc.y + acc.z - ultimoX - ultimoY - ultimoZ) / diff * 10000;
            if (speed > 800 && !document.getElementById('tabDiario').classList.contains('hidden')) {
                simularAgitacion();
            }
            ultimoX = acc.x; ultimoY = acc.y; ultimoZ = acc.z;
        }
    });
}

// --- PLANIFICADOR DE ENTRENAMIENTO (EntrenamientoActivity.java) ---
function generarRutina() {
    const edad = document.getElementById('etEdad').value;
    const pesoStr = document.getElementById('etPeso').value;
    const estatura = document.getElementById('etEstatura').value;

    if (!edad || !pesoStr || !estatura) {
        mostrarToast('Por favor llena edad, peso y estatura');
        return;
    }

    const peso = parseFloat(pesoStr);
    const cbAbdomen = document.getElementById('cbAbdomen').checked;
    const cbPierna = document.getElementById('cbPierna').checked;
    const cbBrazo = document.getElementById('cbBrazo').checked;

    let plan = '📊 TU PLAN PERSONALIZADO:\n\n';
    if (peso > 80) {
        plan += '🥗 Dieta: Déficit Calórico Moderado (Alto en proteínas, reducir carbohidratos de noche).\n\n';
    } else {
        plan += '🥗 Dieta: Mantenimiento / Superávit Ligero (Equilibrio de carnes, verduras y cereales).\n\n';
    }

    plan += '🏋️ RUTINA SEMANAL:\n';
    if (cbAbdomen) plan += '- Lunes y Jueves: Rutina de Core (Planchas, Crunches, Elevación de piernas).\n';
    if (cbPierna) plan += '- Martes y Viernes: Tren Inferior (Sentadillas, Peso Muerto, Prensa).\n';
    if (cbBrazo) plan += '- Miércoles y Sábado: Tren Superior (Curl de Bíceps, Extensiones de Tríceps).\n';
    if (!cbAbdomen && !cbPierna && !cbBrazo) {
        plan += '- Rutina Full Body general (3 días a la semana) para acondicionamiento.\n';
    }
    plan += '\n💧 Recuerda mantenerte hidratado.';

    document.getElementById('tvResultadoPlan').textContent = plan;
}

// --- PERFIL DE USUARIO Y CÁMARA ---
function refrescarFotoPerfilUI() {
    const avatarTop = document.getElementById('avatarTop');
    const avatarIcono = document.getElementById('avatarIcono');
    const preview = document.getElementById('imgPerfilPreview');

    if (usuarioActual && usuarioActual.foto && usuarioActual.foto !== 'default') {
        avatarTop.src = usuarioActual.foto;
        avatarTop.classList.remove('hidden');
        avatarIcono.classList.add('hidden');
        preview.src = usuarioActual.foto;
    } else {
        avatarTop.classList.add('hidden');
        avatarIcono.classList.remove('hidden');
        preview.src = '';
    }
}

function cargarDatosPerfil() {
    if (!usuarioActual) return;
    document.getElementById('perfNombre').value = usuarioActual.nombre || '';
    document.getElementById('perfCorreo').value = usuarioActual.correo || '';
    document.getElementById('perfPais').value = usuarioActual.pais || '';
    document.getElementById('perfCiudad').value = usuarioActual.ciudad || '';
    refrescarFotoPerfilUI();
}

function tomarFotoPerfil() {
    if (navigator.camera) {
        navigator.camera.getPicture(
            (imageData) => {
                fotoBase64Pendiente = 'data:image/jpeg;base64,' + imageData;
                document.getElementById('imgPerfilPreview').src = fotoBase64Pendiente;
                mostrarToast('Foto capturada. Presiona Guardar Cambios.');
            },
            (err) => mostrarToast('Cámara cancelada: ' + err),
            { quality: 60, destinationType: Camera.DestinationType.DATA_URL, correctOrientation: true }
        );
    } else {
        document.getElementById('inputGaleria').click();
    }
}

function seleccionarFotoGaleria(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        fotoBase64Pendiente = e.target.result;
        document.getElementById('imgPerfilPreview').src = fotoBase64Pendiente;
        mostrarToast('Imagen seleccionada. Presiona Guardar Cambios.');
    };
    reader.readAsDataURL(file);
}

async function guardarPerfil() {
    const nombre = document.getElementById('perfNombre').value.trim();
    const pais = document.getElementById('perfPais').value.trim();
    const ciudad = document.getElementById('perfCiudad').value.trim();

    try {
        const res = await fetch(`${API_URL}/usuario/${encodeURIComponent(usuarioActual.correo)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombre, pais, ciudad, foto: fotoBase64Pendiente })
        });
        const data = await res.json();
        usuarioActual.nombre = nombre;
        usuarioActual.pais = pais;
        usuarioActual.ciudad = ciudad;
        if (fotoBase64Pendiente) {
            usuarioActual.foto = fotoBase64Pendiente;
            fotoBase64Pendiente = null;
        }
        refrescarFotoPerfilUI();
        mostrarToast(data.mensaje);
    } catch (e) {
        mostrarToast('Error al actualizar perfil');
    }
}