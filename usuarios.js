// Administra a los integrantes de la familia desde la terminal.
//
//   node usuarios.js agregar <usuario> <contraseña> [nombre visible] [color]
//   node usuarios.js borrar <usuario>
//   node usuarios.js lista
//
// Ejemplo: node usuarios.js agregar mama 'UnaClaveLarga123' "Mamá" "#e4572e"
import { loadUsers, saveUsers, hashPassword } from './auth.js';

const COLORES = ['#e4572e', '#2e86de', '#17a589', '#8e44ad', '#f39c12', '#d6336c', '#16a2b8', '#6c757d'];
const [cmd, rawUser, pass, nombre, color] = process.argv.slice(2);
const users = loadUsers();
const user = (rawUser || '').trim().toLowerCase();

if (cmd === 'agregar') {
  if (!/^[a-z0-9_-]{2,20}$/.test(user) || !pass) {
    console.error('Uso: node usuarios.js agregar <usuario> <contraseña> [nombre] [color]');
    console.error('El usuario: 2–20 letras minúsculas, números, - o _ (sin espacios ni acentos).');
    process.exit(1);
  }
  if (pass.length < 8) {
    console.error('La contraseña debe tener al menos 8 caracteres.');
    process.exit(1);
  }
  const existente = users[user];
  users[user] = {
    name: nombre || existente?.name || user,
    color: color || existente?.color || COLORES[Object.keys(users).length % COLORES.length],
    password: hashPassword(pass),
  };
  saveUsers(users);
  console.log(`${existente ? 'Actualizado' : 'Agregado'}: ${user} (${users[user].name})`);
} else if (cmd === 'borrar') {
  if (!users[user]) {
    console.error(`No existe el usuario "${user}".`);
    process.exit(1);
  }
  delete users[user];
  saveUsers(users);
  console.log(`Borrado: ${user}`);
} else if (cmd === 'lista') {
  const nombres = Object.entries(users);
  if (!nombres.length) console.log('Todavía no hay usuarios.');
  for (const [u, p] of nombres) console.log(`${u}\t${p.name}\t${p.color}`);
} else {
  console.log('Comandos: agregar, borrar, lista');
  console.log("Ejemplo: node usuarios.js agregar mama 'UnaClaveLarga123' \"Mamá\"");
}
