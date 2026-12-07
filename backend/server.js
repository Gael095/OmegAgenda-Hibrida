const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors({ origin: '*' }));
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
    next();
});
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, '../frontend-cordova/www')));

const dbPath = path.join(__dirname, 'omegagenda.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('Error al abrir SQLite:', err.message);
    else console.log('Base de datos SQL lista en:', dbPath);
});

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS tareas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT,
        descripcion TEXT,
        fecha TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT,
        correo TEXT UNIQUE,
        password TEXT,
        foto TEXT,
        pais TEXT,
        ciudad TEXT
    )`);

    // Agrega las columnas automáticamente si omegagenda.db ya existía
    db.run(`ALTER TABLE usuarios ADD COLUMN foto TEXT DEFAULT 'default'`, () => {});
    db.run(`ALTER TABLE usuarios ADD COLUMN pais TEXT DEFAULT 'México'`, () => {});
    db.run(`ALTER TABLE usuarios ADD COLUMN ciudad TEXT DEFAULT 'Cancún'`, () => {});

    db.get(`SELECT id FROM usuarios WHERE correo = ?`, ['gael@omegagenda.com'], (err, row) => {
        if (!err && !row) {
            db.run(
                `INSERT INTO usuarios (nombre, correo, password, foto, pais, ciudad) VALUES (?, ?, ?, ?, ?, ?)`,
                ['Gael', 'gael@omegagenda.com', '1234', 'default', 'México', 'Cancún']
            );
        }
    });
});

app.post('/api/login', (req, res) => {
    const { correo, password } = req.body;
    db.get(`SELECT * FROM usuarios WHERE correo = ?`, [correo], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(404).json({ error: 'Este correo no está registrado' });
        if (user.password !== password) {
            return res.status(401).json({ error: 'Este correo o contraseña es incorrecto' });
        }
        res.json({ mensaje: `Bienvenido/a ${user.nombre}`, usuario: user });
    });
});

app.post('/api/registro', (req, res) => {
    const { nombre, correo, password, pais, ciudad } = req.body;
    if (!nombre || !correo || !password) {
        return res.status(400).json({ error: 'Llena todos los campos obligatorios' });
    }
    db.run(
        `INSERT INTO usuarios (nombre, correo, password, foto, pais, ciudad) VALUES (?, ?, ?, 'default', ?, ?)`,
        [nombre, correo, password, pais || 'México', ciudad || 'Cancún'],
        function (err) {
            if (err) return res.status(400).json({ error: 'El correo ya está registrado' });
            res.json({ id: this.lastID, mensaje: 'Usuario registrado exitosamente' });
        }
    );
});

app.get('/api/usuario/:correo', (req, res) => {
    db.get(`SELECT id, nombre, correo, foto, pais, ciudad FROM usuarios WHERE correo = ?`, [req.params.correo], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.json({ usuario: row });
    });
});

app.put('/api/usuario/:correo', (req, res) => {
    const { nombre, pais, ciudad, foto } = req.body;
    db.run(
        `UPDATE usuarios SET nombre = ?, pais = ?, ciudad = ?, foto = COALESCE(?, foto) WHERE correo = ?`,
        [nombre, pais, ciudad, foto, req.params.correo],
        function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ mensaje: 'Perfil actualizado correctamente' });
        }
    );
});

app.get('/api/eventos', (req, res) => {
    db.all(`SELECT * FROM tareas ORDER BY id DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ datos: rows });
    });
});

app.get('/api/eventos/fecha', (req, res) => {
    const { fecha } = req.query;
    db.get(`SELECT * FROM tareas WHERE fecha = ?`, [fecha], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ tarea: row || null });
    });
});

app.post('/api/eventos', (req, res) => {
    const { nombre, descripcion, fecha } = req.body;
    if (!nombre) return res.status(400).json({ error: 'El título no puede estar vacío' });

    db.get(`SELECT id FROM tareas WHERE fecha = ?`, [fecha], (err, existente) => {
        if (err) return res.status(500).json({ error: err.message });
        if (existente) {
            db.run(
                `UPDATE tareas SET nombre = ?, descripcion = ? WHERE fecha = ?`,
                [nombre, descripcion, fecha],
                function (errUpd) {
                    if (errUpd) return res.status(500).json({ error: errUpd.message });
                    res.json({ mensaje: 'Tarea actualizada correctamente', modo: 'actualizado' });
                }
            );
        } else {
            db.run(
                `INSERT INTO tareas (nombre, descripcion, fecha) VALUES (?, ?, ?)`,
                [nombre, descripcion, fecha],
                function (errIns) {
                    if (errIns) return res.status(500).json({ error: errIns.message });
                    res.json({ id: this.lastID, mensaje: 'Tarea insertada correctamente en SQLite', modo: 'insertado' });
                }
            );
        }
    });
});

app.delete('/api/eventos/fecha', (req, res) => {
    const { fecha } = req.query;
    db.run(`DELETE FROM tareas WHERE fecha = ?`, [fecha], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes > 0) {
            res.json({ mensaje: 'Tarea eliminada de SQLite exitosamente' });
        } else {
            res.status(404).json({ error: 'No se encontró la tarea para eliminar' });
        }
    });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`API OmegAgenda activa en http://127.0.0.1:${PORT}`);
});