/* global document, window, Image -- se usan dentro de page.evaluate, en el navegador */
// Imprime docs/diseno/SRPP-diseno-final-claroscuro.pdf desde index.html con el Chromium de
// @playwright/test de apps/web. Desde la raíz del repositorio:
//   pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs              imprime el PDF
//   pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs --prototipo  recaptura el prototipo e imprime
//   pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs --spa <dir>  importa los PNG de capturar-spa.mjs e imprime
//   --solo-capturas  no imprime el PDF; CHROMIUM_PATH=<ejecutable>  usa ese Chromium en lugar del de Playwright
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const CAPTURAS = join(RAIZ, 'docs/diseno/pdf/capturas');
const SALIDA = join(RAIZ, 'docs/diseno/SRPP-diseno-final-claroscuro.pdf');
const { chromium } = createRequire(join(RAIZ, 'apps/web/package.json'))('@playwright/test');

// Ancho máximo de cada captura: lo que ocupa en la hoja A4 a ~200 ppp. JPEG porque Chromium lo
// incrusta tal cual en el PDF; PNG o WebP se reescriben sin pérdida y el archivo crece varias veces.
const ANCHO_MAXIMO = 1600;
const CALIDAD_JPEG = 0.8;

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

// El prototipo vive dentro de una IIFE; para llevarlo a cada pantalla se exponen su estado y sus
// funciones de navegación solo en la copia que sirve este script.
const GANCHO = "document.documentElement.lang='es-EC';\nrender();";
function servir() {
  const servidor = createServer((req, res) => {
    const ruta = normalize(join(RAIZ, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!ruta.startsWith(RAIZ) || !statSync(ruta, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404).end();
      return;
    }
    let cuerpo = readFileSync(ruta);
    if (ruta.endsWith(`prototipo${sep}index.html`)) {
      const html = cuerpo.toString('utf8');
      if (!html.includes(GANCHO))
        throw new Error('El prototipo cambió: actualice GANCHO en imprimir.mjs');
      cuerpo = html.replace(
        GANCHO,
        `window.__proto={UI,go,setRole,render,mGo,mTab,openSheet,dlgCliente,dlgPoliza,get D(){return D}};\n${GANCHO}`,
      );
    }
    res
      .writeHead(200, { 'content-type': TIPOS[extname(ruta)] ?? 'application/octet-stream' })
      .end(cuerpo);
  });
  return new Promise((ok) => servidor.listen(0, '127.0.0.1', () => ok(servidor)));
}

async function aJpeg(pagina, png, nombre) {
  const datos = await pagina.evaluate(
    async ({ b64, ancho, calidad }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const escala = Math.min(1, ancho / img.naturalWidth);
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(img.naturalWidth * escala);
      lienzo.height = Math.round(img.naturalHeight * escala);
      const ctx = lienzo.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
      return lienzo.toDataURL('image/jpeg', calidad).split(',')[1];
    },
    { b64: png.toString('base64'), ancho: ANCHO_MAXIMO, calidad: CALIDAD_JPEG },
  );
  writeFileSync(join(CAPTURAS, `${nombre}.jpg`), Buffer.from(datos, 'base64'));
  process.stdout.write(`captura ${nombre}\n`);
}

// Capturas de la SPA: los PNG que deja capturar-spa.mjs (2x, 1280 × 800 o 360 × 740) pasan a
// `spa-<nombre>.jpg`. Si index.html pide una que no existe, la impresión falla por el 404.
async function importarSpa(pagina, carpeta) {
  const pngs = readdirSync(carpeta).filter((f) => f.endsWith('.png') && !f.endsWith('.error.png'));
  if (!pngs.length) throw new Error(`No hay capturas PNG en ${carpeta}`);
  for (const archivo of pngs) {
    await aJpeg(pagina, readFileSync(join(carpeta, archivo)), `spa-${archivo.slice(0, -4)}`);
  }
}

// Pantallas que la SPA aún no tiene (S8 y versión posterior), tomadas del prototipo. `p` es
// window.__proto.
const PROTOTIPO = [
  ['login', (p) => p.setRole('login')],
  [
    'admin-sistema',
    (p) => {
      p.setRole('admin');
      p.UI.adm = 'sistema';
      p.go('admin');
    },
  ],
  [
    'cargar',
    (p) => {
      p.setRole('staff');
      Object.assign(p.UI.carga, { step: 'preview', file: 'cobros-sweaden-octubre.xlsx' });
      p.go('cargar');
    },
  ],
  [
    'mesa-notificacion',
    (p) => {
      p.setRole('staff');
      p.go('validar', p.D.pays.find((x) => x.deb && x.estado === 'por').id);
    },
  ],
  [
    'mesa-comprobante',
    (p) => {
      p.setRole('staff');
      p.go('validar', 'p1');
      p.UI.rej = { open: true, chip: 'La referencia no corresponde' };
      p.render();
    },
  ],
  [
    'segundo-factor',
    (p) => {
      p.setRole('login');
      p.UI.totp = 'diego.andrade@oasisseguros.ec';
      p.render();
    },
  ],
  [
    'admin-catalogos',
    (p) => {
      p.setRole('admin');
      p.UI.adm = 'catalogos';
      p.go('admin');
    },
  ],
  [
    'admin-seguridad',
    (p) => {
      p.setRole('admin');
      p.UI.adm = 'seguridad';
      p.go('admin');
    },
  ],
  [
    'reporte-conciliacion',
    (p) => {
      p.setRole('admin');
      p.UI.rp = 'conc';
      p.go('reportes');
    },
  ],
  [
    'reporte-cartera',
    (p) => {
      p.setRole('admin');
      p.UI.rp = 'cart';
      p.go('reportes');
    },
  ],
  [
    'tel-reportar',
    (p) => {
      p.D.consent = true;
      p.setRole('client');
      p.mGo('reportar', 'vida');
    },
    true,
  ],
];
// Sin la barra del prototipo ni el marco del teléfono: el PDF dibuja el suyo para todas las capturas.
const SIN_MARCO =
  '.pbar,.toast,.guide,.notch,.fondo-sel{display:none!important}' +
  '.phone{border:0!important;border-radius:0!important;box-shadow:none!important}';
async function capturarPrototipo(navegador, base, conversor) {
  const ctx = await navegador.newContext({
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    locale: 'es-EC',
  });
  const pagina = await ctx.newPage();
  const fuentes = `@font-face{font-family:Figtree;font-weight:300 900;src:url(${base}/apps/web/node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2)}@font-face{font-family:Outfit;font-weight:100 900;src:url(${base}/apps/web/node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2)}`;
  await pagina.route(/fonts\.googleapis\.com/, (r) =>
    r.fulfill({ contentType: 'text/css', body: fuentes }),
  );
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(e.message));
  for (const [nombre, preparar, telefono] of PROTOTIPO) {
    await pagina.goto(`${base}/docs/diseno/prototipo/index.html`);
    await pagina.addStyleTag({ content: SIN_MARCO });
    await pagina.evaluate(`(${preparar.toString()})(window.__proto)`);
    await pagina.evaluate(() => document.fonts.ready);
    await pagina.waitForTimeout(500);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    const png = telefono
      ? await pagina.locator('.phone .scr').screenshot()
      : await pagina.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 800 } });
    await aJpeg(conversor, png, `proto-${nombre}`);
  }
  await ctx.close();
  if (errores.length) throw new Error(`Errores del prototipo:\n${errores.join('\n')}`);
}

const args = process.argv.slice(2);
const servidor = await servir();
const base = `http://127.0.0.1:${servidor.address().port}`;
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const conversor = await navegador.newPage();
  const spa = args.indexOf('--spa');
  if (spa !== -1) await importarSpa(conversor, args[spa + 1]);
  if (args.includes('--prototipo')) await capturarPrototipo(navegador, base, conversor);

  if (args.includes('--solo-capturas')) process.exit(0);
  const pagina = await navegador.newPage();
  const faltantes = [];
  pagina.on('response', (r) => r.status() === 404 && faltantes.push(r.url()));
  await pagina.goto(`${base}/docs/diseno/pdf/index.html`, { waitUntil: 'networkidle' });
  await pagina.evaluate(() => document.fonts.ready);
  if (faltantes.length) throw new Error(`Recursos que no existen:\n${faltantes.join('\n')}`);
  const desbordes = await pagina.evaluate(() =>
    [...document.querySelectorAll('.hoja')].flatMap((h, i) =>
      [h, ...h.querySelectorAll('.cuerpo')].some(
        (n) => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1,
      )
        ? [i + 1]
        : [],
    ),
  );
  if (desbordes.length) throw new Error(`Páginas que desbordan: ${desbordes.join(', ')}`);
  await pagina.pdf({ path: SALIDA, preferCSSPageSize: true, printBackground: true });
  const hojas = await pagina.locator('.hoja').count();
  process.stdout.write(
    `PDF: ${SALIDA} · ${hojas} páginas · ${(statSync(SALIDA).size / 1048576).toFixed(2)} MB\n`,
  );
} finally {
  await navegador.close();
  servidor.close();
}
