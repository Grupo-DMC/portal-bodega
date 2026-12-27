/* Recorre a mano los flujos que el comparador no ve, sobre la app construida y con su CSP real:
   aviso flotante, teclado, foco, CSV, notas, marcas, permisos y desborde de 320 a 1920.
   APP=http://localhost:3100 APP_PASS=… node docs/demo/recorrer-bodega.mjs */
import fs from "node:fs";
import { chromium } from "playwright";
const APP = process.env.APP ?? "http://localhost:3000", OUT = "comparacion/recorrido";
fs.mkdirSync(OUT, { recursive: true });
const nav = await chromium.launch(), errores = [];
let mal = 0;
const ok = (t, c, d = "") => { if (!c) mal++; console.log(`${c ? "OK " : "MAL"} ${t}${c || d === "" ? "" : `  →  ${JSON.stringify(d)}`}`); };
async function paso(t, f) { try { await f(); } catch (e) { ok(t, false, e.message.split("\n")[0]); } }
async function entra(u, op = {}) {
  const cx = await nav.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-CL", ...op }), pg = await cx.newPage();
  pg.on("console", (m) => m.type() === "error" && errores.push(`${u} ${pg.url()} ${m.text().slice(0, 200)}`));
  pg.on("pageerror", (e) => errores.push(`${u} ${pg.url()} ${e.message.slice(0, 200)}`));
  await pg.goto(APP + "/login");
  await pg.fill("[name=username]", u); await pg.fill("[name=password]", process.env.APP_PASS ?? "");
  await pg.click("[type=submit]"); await pg.waitForURL((x) => !x.pathname.startsWith("/login"));
  return pg;
}
const foco = (pg) => pg.evaluate(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName);
const pg = await entra("avidal"), va = async (r) => { await pg.goto(APP + r, { waitUntil: "networkidle" }); };

await paso("desborde", async () => {
  for (const r of ["/", "/movimientos", "/movimientos/SD51"]) {
    const x = [];
    await va(r);
    for (const w of [320, 360, 390, 480, 600, 700, 768, 900, 1024, 1200, 1440, 1680, 1920]) {
      await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(1200); // la grúa se desliza al achicar, igual que en la demo
      const d = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (d > 0) x.push([w, d]);
    }
    ok(`sin desborde de 320 a 1920 en ${r}`, !x.length, x);
  }
  await pg.setViewportSize({ width: 1440, height: 900 });
});

await paso("campana", async () => {
  await va("/");
  await pg.focus("#nb"); await pg.keyboard.press("Enter"); await pg.waitForSelector("#nd[open]");
  ok("campana: el foco entra al panel", (await foco(pg)) === "ndt", await foco(pg));
  for (let i = 0; i < 40; i++) await pg.keyboard.press("Tab");
  ok("campana: el foco no sale del panel", await pg.evaluate(() => !!document.activeElement?.closest("#nd") || document.activeElement === document.body));
  await pg.keyboard.press("Escape"); await pg.waitForSelector("#nd:not([open])", { state: "attached" });
  ok("campana: Escape cierra y devuelve el foco", (await foco(pg)) === "nb", await foco(pg));
  await pg.click("#nb"); await pg.waitForSelector("#nd[open]"); await pg.mouse.click(200, 500);
  await pg.waitForTimeout(400);
  ok("campana: clic afuera cierra", !(await pg.locator("#nd[open]").count()));
  await pg.click("#nb"); await pg.click("[data-n=all]"); await pg.waitForTimeout(800);
  ok("campana: marcar todo quita el número", await pg.locator("#nbb").isHidden());
  await va("/"); ok("campana: sigue leído al recargar", await pg.locator("#nbb").isHidden());
});

await paso("inicio", async () => {
  await va("/");
  const x0 = await pg.locator(".lift").evaluate((e) => e.style.transform);
  await pg.focus("[data-bay=SD52]"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(900);
  ok("inicio: elegir con teclado cambia la tarjeta", (await pg.locator("#tag h2").textContent()) === "SD52");
  ok("inicio: la grúa se mueve", (await pg.locator(".lift").evaluate((e) => e.style.transform)) !== x0);
  await pg.screenshot({ path: `${OUT}/inicio-produccion.png`, fullPage: true });
  if (await pg.locator("[data-ix]").count()) {
    await pg.click("[data-ix]"); await pg.waitForURL("**/movimientos");
    ok("inicio: el aviso de saldos abre solo los que no calzan", (await pg.locator(".mo-e").count()) > 0 && (await pg.locator(".mo-e").count()) === (await pg.locator(".mo-e .no").count()));
  }
});

await paso("documento", async () => {
  await va("/movimientos");
  await pg.locator("#mol .mo-n [data-ev]").first().click(); await pg.waitForSelector("#mdd[open]");
  const t = await pg.locator("#mdt").textContent();
  await pg.keyboard.press("ArrowRight"); await pg.waitForTimeout(200);
  ok("documento: la flecha pasa al siguiente", (await pg.locator("#mdt").textContent()) !== t);
  await pg.fill("#mdn", "Nota de prueba"); await pg.keyboard.press("Enter");
  await pg.waitForSelector("#toast.show");
  ok("documento: aviso flotante al anotar", (await pg.locator("#toast").textContent()) === "Nota guardada en el documento", await pg.locator("#toast").textContent());
  ok("aviso flotante visible y encima", await pg.locator("#toast").isVisible());
  await pg.waitForTimeout(400); await pg.screenshot({ path: `${OUT}/aviso-flotante.png` });
  ok("documento: la nota aparece", (await pg.locator("#mdd .ra-h").textContent()).includes("Nota de prueba"));
  await pg.click("[data-ma]"); await pg.waitForSelector("[data-ma][aria-pressed=true]");
  await pg.waitForTimeout(2800); ok("aviso flotante se va solo", !(await pg.locator("#toast.show").count()));
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
  ok("documento: Escape cierra", !(await pg.locator("#mdd[open]").count()));
  ok("documento: la marca se ve en la lista", (await pg.locator("#mol .ma").count()) > 0);
  await va("/movimientos"); ok("documento: la marca sigue al recargar", (await pg.locator("#mol .ma").count()) > 0);
});

await paso("búsqueda", async () => {
  await va("/movimientos");
  const caja = pg.locator("#mq input").first();
  await caja.fill("sd-51"); await pg.waitForTimeout(200); const a = await pg.locator("#mot").textContent();
  await caja.fill("SD51"); await pg.waitForTimeout(200);
  ok("búsqueda: guion y mayúsculas dan lo mismo", a === (await pg.locator("#mot").textContent()) && a.length > 0, a);
  await pg.click("[data-csv=movimientos] > button");
  const [d] = await Promise.all([pg.waitForEvent("download"), pg.click("[data-cv=f]")]);
  const csv = fs.readFileSync(await d.path(), "utf8");
  ok("CSV filtrado: BOM, ; y títulos", csv.startsWith("\uFEFF\"Fecha\";\"Hora\""), csv.slice(0, 40));
  await caja.fill("zzzz"); await pg.waitForTimeout(200);
  ok("búsqueda sin resultados muestra el mensaje", await pg.locator("#mon").isVisible());
  await caja.fill(""); await pg.click("[data-mw=t]"); await pg.waitForTimeout(200);
  ok("tabla: 15 filas por página como máximo", (await pg.locator("#mol tbody tr:visible").count()) <= 15);
});

await paso("rutas", async () => {
  await va("/no-existe"); ok("dirección que no existe lleva a Inicio", new URL(pg.url()).pathname === "/", pg.url());
  for (const r of ["/despacho", "/cotizaciones", "/inventario", "/productos", "/ficha/SD51", "/configuracion"]) {
    const x = await pg.goto(APP + r); ok(`pantalla anterior sigue abriendo: ${r}`, x.status() === 200, x.status());
  }
  await va("/"); await pg.click(".btn-logout"); await pg.waitForURL("**/login"); ok("Salir cierra la sesión", true);
});

await paso("permisos", async () => {
  const v = await entra("gcoloma");
  await v.goto(APP + "/movimientos", { waitUntil: "networkidle" });
  ok("Ventas no ve Maestros ni Configuración", !(await v.locator("#dd-mae, .menu-link[href='/configuracion']").count()));
  await v.locator("#mol .mo-n [data-ev]").first().click(); await v.fill("#mdn", "No debería guardarse"); await v.keyboard.press("Enter");
  await v.waitForSelector("#toast.show"); const t = await v.locator("#toast").textContent();
  ok("Ventas no puede anotar: el servidor lo rechaza", t !== "Nota guardada en el documento", t);
  console.log(`    aviso: ${t}`);
});
ok("consola sin errores", !errores.length, [...new Set(errores)]);
await nav.close();
console.log(mal ? `\n${mal} con problemas` : "\nTodo bien");
