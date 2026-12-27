/** Revisa un archivo de variables sin mostrar ningún valor. Uso: npm run verificar-env [-- .env.production] */
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { revisarEntorno } from "../src/server/entorno.ts";

const f = process.argv[2] ?? ".env.production";
if (!existsSync(f)) { console.error(`No existe ${f}`); process.exit(1); }
const e = parseEnv(readFileSync(f, "utf8")), { errores, avisos } = revisarEntorno(e, true);
for (const [k, v] of Object.entries(e)) if (/<<.*>>/.test(v) && !errores.some((x) => x.includes(k))) avisos.push(`${k} está sin completar.`);
console.log(`${f}: ${Object.keys(e).length} variables`);
for (const x of errores) console.log(`  FALTA  ${x}`);
for (const x of avisos) console.log(`  aviso  ${x}`);
console.log(errores.length ? "No está lista." : "Lista para producción.");
process.exit(errores.length ? 1 : 0);
