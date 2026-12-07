const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'omegagenda.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error al conectar con SQLite:', err.message);
    } else {
        console.log('Base de datos SQL de OmegAgenda lista en:', dbPath);
    }
});

db.serialize(() => {
    // 1. Tabla de Usuarios (Login y Perfil)
    db.run(`CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        correo TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        objetivo TEXT DEFAULT 'Organización Integral',
        foto_base64 TEXT
    )`);

    // Usuario por defecto para pruebas inmediatas
    db.run(`INSERT OR IGNORE INTO usuarios (id, nombre, correo, password, objetivo) 
            VALUES (1, 'Gael', 'gael@omegagenda.com', '1234', 'Ingeniería y Alto Rendimiento')`);

    // 2. Tabla de Eventos (Calendario Principal)
    db.run(`CREATE TABLE IF NOT EXISTS eventos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        fecha TEXT NOT NULL,
        hora TEXT NOT NULL,
        prioridad TEXT DEFAULT 'Media',
        descripcion TEXT
    )`);

    // 3. Tabla de Entrenamiento (Planificador de Rutinas)
    db.run(`CREATE TABLE IF NOT EXISTS rutinas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ejercicio TEXT NOT NULL,
        detalle TEXT NOT NULL,
        dia_semana TEXT NOT NULL,
        completada INTEGER DEFAULT 0
    )`);

    // 4. Tabla de Diario Personal (Notas + Fotografía de Cámara)
    db.run(`CREATE TABLE IF NOT EXISTS diario (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        contenido TEXT NOT NULL,
        fecha TEXT NOT NULL,
        foto_base64 TEXT
    )`);
});

module.exports = db;