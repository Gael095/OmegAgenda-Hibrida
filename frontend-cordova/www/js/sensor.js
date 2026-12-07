// ==================== 1. COMPONENTE DEL DISPOSITIVO: CÁMARA ====================
function capturarFotografia(callbackImagen) {
    // Si estamos en dispositivo móvil con plugin nativo de Cordova
    if (navigator.camera) {
        navigator.camera.getPicture(
            (imageData) => {
                const base64 = 'data:image/jpeg;base64,' + imageData;
                callbackImagen(base64);
            },
            (err) => {
                mostrarToast('Cámara cancelada o no disponible: ' + err, true);
            },
            {
                quality: 50,
                destinationType: Camera.DestinationType.DATA_URL,
                sourceType: Camera.PictureSourceType.CAMERA,
                targetWidth: 600,
                targetHeight: 600
            }
        );
    } else {
        // Respaldo automático para pruebas en Computadora de escritorio
        const inputFile = document.createElement('input');
        inputFile.type = 'file';
        inputFile.accept = 'image/*';
        inputFile.onchange = (e) => {
            const archivo = e.target.files[0];
            if (!archivo) return;
            const lector = new FileReader();
            lector.onload = () => callbackImagen(lector.result);
            lector.readAsDataURL(archivo);
        };
        inputFile.click();
    }
}

// ==================== 2. SENSOR 1: ACELERÓMETRO (DETECCIÓN DE AGITADO) ====================
let ultimoShake = 0;

function iniciarAcelerometro() {
    const procesarMovimiento = (x, y, z) => {
        const txtEjes = document.getElementById('datos-acelerometro');
        if (txtEjes) {
            txtEjes.textContent = `Ejes: X: ${x.toFixed(2)} | Y: ${y.toFixed(2)} | Z: ${z.toFixed(2)} m/s²`;
        }

        // Calcular fuerza total para detectar sacudida (Shake)
        const aceleracionTotal = Math.sqrt(x * x + y * y + z * z);
        const ahora = Date.now();
        if (aceleracionTotal > 22 && (ahora - ultimoShake) > 2000) {
            ultimoShake = ahora;
            ejecutarAccionAgitado();
        }
    };

    // Plugin Cordova Device Motion
    if (navigator.accelerometer) {
        navigator.accelerometer.watchAcceleration(
            (acc) => procesarMovimiento(acc.x, acc.y, acc.z),
            (err) => console.warn('Error acelerómetro Cordova:', err),
            { frequency: 300 }
        );
    } else if (window.DeviceMotionEvent) {
        // Estándar Web API móvil
        window.addEventListener('devicemotion', (event) => {
            const acc = event.accelerationIncludingGravity;
            if (acc && acc.x !== null) {
                procesarMovimiento(acc.x, acc.y, acc.z);
            }
        });
    }
}

function ejecutarAccionAgitado() {
    mostrarToast('¡Gesto de agitado detectado! Alternando música de enfoque...');
    if (musicaSonando) {
        detenerMusicaFondo();
    } else {
        reproducirMusicaFondo();
    }
}

// ==================== 3. SENSOR 2: LUZ AMBIENTAL (TEMA AUTOMÁTICO) ====================
function iniciarSensorLuz() {
    const aplicarNivelLux = (lux) => {
        const esOscuro = lux < 50;
        document.body.classList.toggle('dark-theme', esOscuro);

        const badge = document.getElementById('badge-sensor-luz');
        const lectura = document.getElementById('datos-luz');
        if (badge) badge.textContent = `Luz: ${Math.round(lux)} lx`;
        if (lectura) {
            lectura.textContent = `Iluminación detectada: ${Math.round(lux)} Lux (${esOscuro ? 'Modo Nocturno Activo' : 'Modo Claro'})`;
        }
    };

    // Evento nativo de Sensor de Luz Ambiental en WebView/Navegador
    window.addEventListener('devicelight', (event) => {
        aplicarNivelLux(event.value);
    });

    if ('AmbientLightSensor' in window) {
        try {
            const sensor = new AmbientLightSensor();
            sensor.addEventListener('reading', () => aplicarNivelLux(sensor.illuminance));
            sensor.start();
        } catch (e) {
            console.log('AmbientLightSensor requiere permiso explícito:', e);
        }
    }

    // Control manual de calibración/prueba en Ajustes
    const sliderLux = document.getElementById('slider-lux');
    if (sliderLux) {
        sliderLux.addEventListener('ionInput', (e) => aplicarNivelLux(e.detail.value));
    }
}

// ==================== 4. SERVICIO DE MÚSICA AMBIENTAL EN BUCLE ====================
let audioCtx = null;
let gainNode = null;
let intervaloMusica = null;
let musicaSonando = false;

function reproducirMusicaFondo() {
    if (musicaSonando) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    gainNode = audioCtx.createGain();
    const vol = document.getElementById('slider-volumen').value / 100;
    gainNode.gain.value = vol * 0.15;
    gainNode.connect(audioCtx.destination);

    const notas = [261.63, 329.63, 392.00, 493.88]; // Acorde ambiental suave (Do Maj7)
    let indice = 0;

    const tocarNota = () => {
        if (!musicaSonando) return;
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notas[indice % notas.length], audioCtx.currentTime);
        osc.connect(gainNode);
        osc.start();
        osc.stop(audioCtx.currentTime + 1.4);
        indice++;
    };

    musicaSonando = true;
    tocarNota();
    intervaloMusica = setInterval(tocarNota, 1500);
    mostrarToast('Música de enfoque en reproducción');
}

function detenerMusicaFondo() {
    musicaSonando = false;
    clearInterval(intervaloMusica);
    if (audioCtx) {
        audioCtx.close();
        audioCtx = null;
    }
    mostrarToast('Música detenida');
}