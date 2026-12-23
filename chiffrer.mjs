// node chiffrer.mjs <texte.txt> <cle.txt> : chiffre le mot dans message.json. La clé reste hors du dépôt.
import fs from 'fs'; import { webcrypto as c } from 'crypto';
const [, , T, C] = process.argv, b = u => Buffer.from(u).toString('base64url');
if (!fs.existsSync(C)) fs.writeFileSync(C, b(c.getRandomValues(new Uint8Array(16))));
const k = await c.subtle.importKey('raw', Buffer.from(fs.readFileSync(C, 'utf8').trim(), 'base64url'), 'AES-GCM', false, ['encrypt']), iv = c.getRandomValues(new Uint8Array(12));
fs.writeFileSync('message.json', JSON.stringify({ iv: b(iv), texte: b(new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(fs.readFileSync(T, 'utf8').trim().replace(/\r/g, ''))))) }));
