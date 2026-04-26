const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

const app = express();
app.use(cors());
app.use(express.json());

// ================= CONFIG API_URL =================
const API_URL = process.env.VITE_API_URL || "http://localhost:3000";

// ================= FRONTEND =================
app.use(express.static(__dirname));

app.get("/", (req, res) => {
  let html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  // Reemplaza marcador en tu HTML
  html = html.replace("__API_URL__", API_URL);
  res.send(html);
});

// ================= ARCHIVOS JSON =================
const FILE = "usuarios.json";
const FILE_RESERVAS = "reservas.json";

if (!fs.existsSync(FILE)) {
  fs.writeFileSync(FILE, JSON.stringify([
    { usuario: "admin", clave: "123456", rol: "admin" }
  ], null, 2));
}

if (!fs.existsSync(FILE_RESERVAS)) {
  fs.writeFileSync(FILE_RESERVAS, JSON.stringify([], null, 2));
}

const leer = () => JSON.parse(fs.readFileSync(FILE));
const guardar = (data) => fs.writeFileSync(FILE, JSON.stringify(data, null, 2));

const readData = () => JSON.parse(fs.readFileSync(FILE_RESERVAS));
const writeData = (data) => fs.writeFileSync(FILE_RESERVAS, JSON.stringify(data, null, 2));

// ================= LOGIN =================
app.post("/api/login", (req, res) => {
  const { usuario, clave } = req.body;
  const usuarios = leer();
  const user = usuarios.find(u => u.usuario === usuario && u.clave === clave);
  if (!user) return res.json({ error: "Datos incorrectos" });
  res.json({ mensaje: "Login correcto", rol: user.rol });
});

// ================= REGISTRO =================
app.post("/api/register", (req, res) => {
  const { usuario, correo, clave } = req.body;
  let usuarios = leer();
  if (!usuario || !correo || !clave) return res.json({ error: "Todos los campos son obligatorios" });
  if (usuarios.find(u => u.usuario === usuario)) return res.json({ error: "El usuario ya existe" });
  usuarios.push({ usuario, correo, clave, rol: "usuario" });
  guardar(usuarios);
  res.json({ mensaje: "Registro exitoso" });
});

// ================= RESERVAS =================
app.get("/api/reservas", (req, res) => res.json(readData()));

app.post("/api/reservas", (req, res) => {
  const { usuario, puesto, computador, fecha, inicio, fin } = req.body;
  let reservas = readData();
  const nueva = { id: Date.now(), usuario, puesto, computador, fecha, inicio, fin, estado: "Activa" };
  reservas.push(nueva);
  writeData(reservas);
  res.json({ mensaje: "Reserva creada" });
});

app.put("/api/reservas/:id", (req, res) => {
  let reservas = readData();
  reservas = reservas.map(r => (r.id == req.params.id ? { ...r, estado: "Cancelada" } : r));
  writeData(reservas);
  res.json({ mensaje: "Cancelada" });
});

app.put("/api/cancelar/:id", (req, res) => {
  let reservas = readData();
  reservas = reservas.map(r => (r.id == req.params.id ? { ...r, estado: "Cancelada" } : r));
  writeData(reservas);
  res.json({ mensaje: "Cancelada" });
});

app.get("/api/misReservas/:usuario", (req, res) => {
  const usuario = req.params.usuario;
  res.json(readData().filter(r => r.usuario === usuario));
});

app.put("/api/modificar/:id", (req, res) => {
  let reservas = readData();
  const { fecha, inicio, fin } = req.body;
  let reserva = reservas.find(r => r.id == req.params.id);
  if (!reserva) return res.json({ error: "Reserva no encontrada" });
  reserva.fecha = fecha; reserva.inicio = inicio; reserva.fin = fin;
  writeData(reservas);
  res.json({ mensaje: "Reserva modificada" });
});

app.post("/api/guardarReservas", (req, res) => {
  try { writeData(req.body); res.json({ mensaje: "Reservas actualizadas" }); }
  catch (error) { console.log(error); res.status(500).json({ error: "Error guardando reservas" }); }
});

// ================= CORREO (ETHEREAL) =================
let transporter;
(async () => {
  const account = await nodemailer.createTestAccount();
  transporter = nodemailer.createTransport({
    host: "smtp.ethereal.email", port: 587, secure: false,
    auth: { user: account.user, pass: account.pass }
  });
  console.log("✅ Servidor listo para enviar correos");
  console.log("📧 Cuenta:", account.user);
})();

// ================= RECUPERAR =================
let tokens = [];
app.post("/api/recuperar", async (req, res) => {
  if (!transporter) return res.status(500).json({ error: "Correo no listo aún" });
  try {
    const { usuario, correo } = req.body;
    let usuarios = leer();
    const user = usuarios.find(u => u.usuario === usuario && u.correo === correo);
    if (!user) return res.json({ error: "Datos incorrectos" });
    const token = Date.now(); tokens.push({ correo, token });
    const link = `${API_URL}/reset.html?token=${token}&correo=${correo}`;
    const info = await transporter.sendMail({
      from: "SIREQ <no-reply@sireq.com>", to: correo,
      subject: "Recuperar contraseña",
      html: `<h3>SIREQ</h3><p>Haz clic aquí:</p><a href="${link}">${link}</a>`
    });
    console.log("📩 CORREO ENVIADO"); console.log("🔗 VER CORREO:", nodemailer.getTestMessageUrl(info));
    res.json({ mensaje: "Correo enviado", preview: nodemailer.getTestMessageUrl(info) });
  } catch (error) { console.log("❌ ERROR:", error); res.status(500).json({ error: "Error enviando correo" }); }
});

app.post("/api/reset", (req, res) => {
  const { correo, token, nuevaClave } = req.body;
  const existe = tokens.find(t => t.correo === correo && t.token == token);
  if (!existe) return res.json({ error: "Token inválido" });
  let usuarios = leer();
  usuarios = usuarios.map(u => (u.correo === correo ? { ...u, clave: nuevaClave } : u));
  guardar(usuarios);
  tokens = tokens.filter(t => !(t.correo === correo && t.token == token));
  res.json({ mensaje: "Contraseña actualizada" });
});

// ================= SERVER =================
app.listen(3000, () => {
  console.log("Servidor corriendo en http://localhost:3000");
});

// ================= RECURSOS =================
const FILE_RECURSOS = "recursos.json";
if (!fs.existsSync(FILE_RECURSOS)) fs.writeFileSync(FILE_RECURSOS, JSON.stringify([], null, 2));
const leerRecursos = () => JSON.parse(fs.readFileSync(FILE_RECURSOS));
const guardarRecursos = (data) => fs.writeFileSync(FILE_RECURSOS, JSON.stringify(data, null, 2));

app.get("/api/recursos", (req, res) => res.json(leerRecursos()));
app.post("/api/recursos", (req, res) => {
  const { nombre, tipo } = req.body;
  if (!nombre || !tipo) return res.json({ error: "Faltan datos" });
  let recursos = leerRecursos();
  recursos.push({ id: Date.now(), nombre, tipo });
  guardarRecursos(recursos);
  res.json({ mensaje: "Recurso creado" });
});
app.put("/api/recursos/:id", (req, res) => {
  let recursos = leerRecursos();
  recursos = recursos.map(r => (r.id == req.params.id ? { ...r, nombre: req.body.nombre || r.nombre, tipo: req.body.tipo || r.tipo } : r));
  guardarRecursos(recursos);
  res.json({ mensaje: "Recurso actualizado" });
});
app.delete("/api/recursos/:id", (req, res) => {
  let recursos = leerRecursos();
  recursos = recursos.filter(r => r.id != req.params.id);
  guardarRecursos(recursos);
  res.json({ mensaje: "Recurso eliminado" });
});

// ================= Fallback para rutas no encontradas =================
app.use((req, res) => {
  res.status(404).send("🚀 API SIREQ en funcionamiento. Usa /api/... para acceder a los endpoints.");
});
