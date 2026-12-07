/* global document, window -- se usan dentro de page.evaluate, en el navegador */
// Captura en PNG (2x) las pantallas de la SPA que usa index.html, con el sistema levantado
// (API en :3000, SPA en :5173, seed cargado). Desde la raíz del repositorio:
//   pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/capturar-spa.mjs <dir>
//   pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs --spa <dir>
// Opciones: SPA_URL (por defecto http://localhost:5173), `--solo <nombre,...>` recaptura algunas.
// No crea datos: la vista previa de la importación vive en Redis y no se confirma; «Auténtico» y
// «No coincide» simulan la respuesta del API (el nodo local se reinicia y olvida los registros).
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const { chromium, expect } = createRequire(join(RAIZ, 'apps/web/package.json'))('@playwright/test');

const BASE = process.env.SPA_URL ?? 'http://localhost:5173';
const args = process.argv.slice(2);
const iSolo = args.indexOf('--solo');
const SOLO = iSolo === -1 ? undefined : args.splice(iSolo, 2)[1].split(',');
if (!args[0]) throw new Error('Indique la carpeta de salida de los PNG');
const SALIDA = resolve(args[0]);

const ESCRITORIO = { width: 1280, height: 800 };
const TELEFONO = { width: 360, height: 740 };
const CUENTAS = {
  ADMIN: ['admin@oasis.com', 'Admin.Oasis1'],
  OPERADOR: ['operador@oasis.com', 'Operador.Oasis1'],
  // Cliente del seed sin las pólizas que las e2e acumulan en cliente@oasis.com; tiene un pago por validar.
  CLIENTE: ['santiago.ortiz@correo.ec', 'Cliente.Oasis1'],
  // Cliente del seed con una cuota vencida (RN-16).
  CLIENTE_MORA: ['jorge.narvaez@correo.ec', 'Cliente.Oasis1'],
};

let ipLibre = 1;
const nuevaIp = () => `10.99.${Math.floor(ipLibre / 250)}.${(ipLibre++ % 250) + 1}`;

/** GET al API con una sesión propia; para elegir los registros que se muestran. */
async function api(rol, ruta) {
  const ip = nuevaIp();
  const [email, password] = CUENTAS[rol];
  const login = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ email, password }),
  });
  const { accessToken } = await login.json();
  const r = await fetch(`${BASE}/api/v1${ruta}`, {
    headers: { Authorization: `Bearer ${accessToken}`, 'X-Forwarded-For': ip },
  });
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r.json();
}
const primero = async (rol, ruta) => (await api(rol, ruta)).data[0];
const clienteDelPortal = async () =>
  (await primero('CLIENTE', '/mis-polizas?page=1&pageSize=1')).clienteId;

const titulo = (page, nombre) => page.getByRole('heading', { level: 1, name: nombre });
const dialogo = (page, nombre) => page.getByRole('dialog', { name: nombre });

/** Espera a que no haya esqueletos ni animaciones en curso (el parpadeo infinito de «En mora» no cuenta). */
async function enReposo(page) {
  await expect(page.locator('main .animate-pulse')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  await page.waitForTimeout(250);
}

async function iniciarSesion(page, rol) {
  const [email, password] = CUENTAS[rol];
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByTestId('boton-login').click();
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: /^(Hola|Buenos días|Buenas tardes|Buenas noches),/,
    }),
  ).toBeVisible({ timeout: 15_000 });
}

const contextos = new Map();
async function pagina(navegador, rol, ancho) {
  const clave = `${rol}-${ancho === TELEFONO ? 'tel' : 'esc'}`;
  if (!contextos.has(clave)) {
    const ctx = await navegador.newContext({
      viewport: ancho,
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
      locale: 'es-EC',
      timezoneId: 'America/Guayaquil',
      hasTouch: ancho === TELEFONO,
    });
    const page = await ctx.newPage();
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': nuevaIp() });
    if (rol) await iniciarSesion(page, rol);
    contextos.set(clave, page);
  }
  return contextos.get(clave);
}

/** Sustituye la respuesta real del API (por defecto, la verificación) por una variante. */
function simularRespuesta(page, cambiar, patron = '**/api/v1/recibos/*/verificacion') {
  return page.route(patron, async (ruta) => {
    const real = await (await ruta.fetch()).json();
    await ruta.fulfill({ json: cambiar(real) });
  });
}

const CSV_IMPORTACION = [
  'tipoIdentificacion,identificacion,nombres,apellidos,razonSocial,email,telefono',
  'CEDULA,1710034065,María Fernanda,Cabrera Rosero,,mf.cabrera@correo.ec,0991234567',
  'CEDULA,1712345679,Rosa Elena,Vaca Paredes,,rosa.vaca@correo.ec,0987654321',
  'CEDULA,1712345670,Juan Carlos,Erazo Mena,,sin-arroba,0991112233',
  'RUC,1790012345001,,,Ferretería El Ejido S.A.,compras@elejido.com.ec,022345678',
].join('\n');

/**
 * Cada captura: nombre del PNG, rol (null sin sesión), tamaño, ruta (o función que la resuelve) y
 * los pasos para llegar al estado. `elemento` captura solo ese nodo en lugar de la ventana;
 * `contraido` contrae el riel antes de capturar y lo vuelve a expandir.
 */
const CAPTURAS = [
  { nombre: 'ingreso', rol: null, ruta: '/login', listo: (p) => titulo(p, 'Iniciar sesión') },
  {
    nombre: 'ingreso-tel',
    rol: null,
    tel: true,
    ruta: '/login',
    listo: (p) => titulo(p, 'Iniciar sesión'),
  },
  { nombre: 'inicio-operador', rol: 'OPERADOR', ruta: '/' },
  {
    nombre: 'inicio-operador-cartera',
    rol: 'OPERADOR',
    ruta: '/',
    // Desde el registro rápido: próximas cuotas, actividad, cartera y prima por aseguradora.
    preparar: (p) =>
      p.getByText('Registro rápido', { exact: true }).evaluate((el) => {
        window.scrollBy(0, el.getBoundingClientRect().top - 90);
      }),
  },
  {
    nombre: 'inicio-admin',
    rol: 'ADMIN',
    ruta: '/',
    preparar: (p) => p.getByRole('heading', { name: 'Salud del anclaje' }).scrollIntoViewIfNeeded(),
  },
  {
    nombre: 'buscador',
    rol: 'OPERADOR',
    ruta: '/',
    preparar: async (p) => {
      await p.keyboard.press('Control+k');
      await expect(p.getByRole('combobox', { name: 'Buscar cliente' })).toBeFocused();
    },
  },
  {
    nombre: 'buscador-cliente',
    rol: 'OPERADOR',
    ruta: '/',
    preparar: async (p) => {
      await p.keyboard.press('/');
      await p.getByRole('combobox', { name: 'Buscar cliente' }).fill('mejia');
      await expect(p.getByRole('option').first()).toBeVisible();
    },
  },
  // Con el riel contraído (92 px), la lista de 1280 px muestra todas sus columnas.
  {
    nombre: 'pagos',
    rol: 'OPERADOR',
    ruta: '/pagos',
    contraido: true,
    listo: (p) => titulo(p, 'Pagos'),
  },
  {
    nombre: 'pago-detalle',
    rol: 'OPERADOR',
    ruta: async () =>
      `/pagos/${(await primero('OPERADOR', `/pagos?page=1&pageSize=1&estado=VALIDADO&clienteId=${await clienteDelPortal()}`)).id}`,
    listo: (p) => titulo(p, /^Pago /),
  },
  {
    nombre: 'dialogo-validar',
    rol: 'OPERADOR',
    ruta: async () => `/pagos?estado=REGISTRADO&clienteId=${await clienteDelPortal()}`,
    preparar: (p) =>
      p
        .getByTestId(/^boton-validar-/)
        .first()
        .click(),
    listo: (p) => dialogo(p, 'Validar pago'),
  },
  {
    nombre: 'dialogo-rechazar',
    rol: 'OPERADOR',
    ruta: async () => `/pagos?estado=REGISTRADO&clienteId=${await clienteDelPortal()}`,
    preparar: async (p) => {
      await p
        .getByTestId(/^boton-rechazar-/)
        .first()
        .click();
      await p.getByRole('dialog').getByRole('button', { name: 'Pago duplicado' }).click();
    },
    listo: (p) => dialogo(p, 'Rechazar pago'),
  },
  {
    nombre: 'formulario-pago',
    rol: 'OPERADOR',
    ruta: '/pagos',
    preparar: async (p) => {
      await p.getByTestId('boton-nuevo-pago').click();
      // El combobox abre su lista al enfocarse; un clic en el título la cierra y deja ver el formulario.
      await dialogo(p, 'Registrar pago').getByText('Qué se paga').click();
    },
    listo: (p) => dialogo(p, 'Registrar pago'),
  },
  { nombre: 'clientes', rol: 'OPERADOR', ruta: '/clientes', listo: (p) => titulo(p, 'Clientes') },
  {
    nombre: 'cliente-ficha',
    rol: 'OPERADOR',
    ruta: async () => `/clientes/${await clienteDelPortal()}`,
    listo: (p) => p.getByRole('region', { name: 'Cartera del cliente' }),
  },
  {
    nombre: 'dialogo-cliente',
    rol: 'OPERADOR',
    ruta: '/clientes',
    preparar: (p) => p.getByRole('button', { name: 'Nuevo cliente' }).click(),
    listo: (p) => dialogo(p, 'Nuevo cliente'),
  },
  {
    nombre: 'polizas',
    rol: 'OPERADOR',
    ruta: '/polizas',
    contraido: true,
    listo: (p) => titulo(p, 'Pólizas'),
  },
  {
    nombre: 'poliza-detalle',
    rol: 'OPERADOR',
    ruta: async () => `/polizas/${(await primero('CLIENTE', '/mis-polizas?page=1&pageSize=1')).id}`,
    listo: (p) => titulo(p, /^Póliza /),
  },
  {
    nombre: 'plan-cuotas',
    rol: 'OPERADOR',
    ruta: async () => `/polizas/${(await primero('CLIENTE', '/mis-polizas?page=1&pageSize=1')).id}`,
    preparar: (p) => p.getByRole('button', { name: 'Cuotas', exact: true }).click(),
    listo: (p) => p.getByRole('dialog'),
  },
  {
    nombre: 'dialogo-poliza',
    rol: 'OPERADOR',
    ruta: '/polizas',
    preparar: (p) => p.getByRole('button', { name: 'Nueva póliza' }).click(),
    listo: (p) => dialogo(p, 'Nueva póliza'),
  },
  { nombre: 'cartera', rol: 'OPERADOR', ruta: '/cartera', listo: (p) => titulo(p, 'Cartera') },
  { nombre: 'recibos', rol: 'OPERADOR', ruta: '/recibos', listo: (p) => titulo(p, 'Recibos') },
  {
    nombre: 'recibo-detalle',
    rol: 'OPERADOR',
    ruta: async () => `/recibos/${(await primero('CLIENTE', '/mis-recibos?page=1&pageSize=1')).id}`,
    listo: (p) => p.getByTestId('estado-recibo'),
  },
  {
    nombre: 'recibo-fallido',
    rol: 'ADMIN',
    ruta: async () =>
      `/recibos/${(await primero('ADMIN', '/recibos?page=1&pageSize=1&estado=FALLIDO')).id}`,
    listo: (p) => p.getByTestId('estado-recibo'),
  },
  {
    nombre: 'recibo-anular',
    rol: 'ADMIN',
    ruta: async () => `/recibos/${(await primero('CLIENTE', '/mis-recibos?page=1&pageSize=1')).id}`,
    preparar: async (p) => {
      await p.getByRole('button', { name: 'Anular recibo' }).click();
      await p
        .getByRole('dialog')
        .getByRole('textbox')
        .fill('El cliente pagó dos veces la misma cuota por error.');
    },
    listo: (p) => p.getByRole('dialog'),
  },
  {
    nombre: 'recibo-imprimible',
    rol: 'OPERADOR',
    ruta: async () =>
      `/recibos/${(await primero('CLIENTE', '/mis-recibos?page=1&pageSize=1')).id}/imprimir`,
    listo: (p) => titulo(p, 'Recibo de pago'),
  },
  ...[
    [
      'autentico',
      'CLIENTE',
      '/mis-recibos?page=1&pageSize=1',
      (r) => ({ ...r, estado: 'AUTENTICO', hashOnchain: r.hashRecibo }),
    ],
    [
      'no-coincide',
      'CLIENTE',
      '/mis-recibos?page=1&pageSize=1',
      (r) => ({ ...r, estado: 'NO_COINCIDE', hashOnchain: `0x${'7c'.repeat(32)}` }),
    ],
    ['en-proceso', 'ADMIN', '/recibos?page=1&pageSize=1&estado=FALLIDO'],
    ['anulado', 'ADMIN', '/recibos?page=1&pageSize=1&estado=ANULADO'],
    ['no-encontrado'],
  ].map(([caso, rol, consulta, cambiar]) => ({
    nombre: `verificacion-${caso}`,
    rol: 'OPERADOR',
    ruta: async () =>
      `/recibos/verificar/${consulta ? (await primero(rol, consulta)).codigo : 'RC-000000000000'}`,
    simular: cambiar,
    elemento: (p) => p.getByTestId('resultado-verificacion'),
  })),
  {
    nombre: 'importar',
    rol: 'OPERADOR',
    ruta: '/importar',
    preparar: async (p) => {
      await p.getByRole('radio', { name: /Clientes/ }).check();
      await p.getByRole('button', { name: 'Continuar' }).click();
      await p.getByRole('button', { name: 'Continuar' }).click();
      await p.getByLabel('Archivo para importar').setInputFiles({
        name: 'clientes-octubre.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(CSV_IMPORTACION, 'utf8'),
      });
      await p.getByRole('button', { name: 'Revisar archivo' }).click();
      await expect(p.getByRole('heading', { level: 2, name: 'Vista previa' })).toBeVisible();
    },
  },
  {
    nombre: 'solicitudes',
    rol: 'OPERADOR',
    ruta: '/solicitudes-titular',
    listo: (p) => titulo(p, 'Solicitudes del titular'),
  },
  { nombre: 'admin-usuarios', rol: 'ADMIN', ruta: '/admin?pestana=usuarios' },
  {
    nombre: 'usuario-nuevo',
    rol: 'ADMIN',
    ruta: '/admin?pestana=usuarios',
    preparar: (p) => p.getByRole('button', { name: 'Nuevo usuario' }).click(),
    listo: (p) => dialogo(p, 'Nuevo usuario'),
  },
  { nombre: 'admin-bitacora', rol: 'ADMIN', ruta: '/admin?pestana=bitacora' },
  { nombre: 'admin-aseguradoras', rol: 'ADMIN', ruta: '/admin?pestana=aseguradoras' },
  { nombre: 'admin-anclaje', rol: 'ADMIN', ruta: '/admin?pestana=anclaje' },
  { nombre: 'cuenta', rol: 'ADMIN', ruta: '/cuenta', listo: (p) => titulo(p, 'Mi cuenta') },

  // Teléfono del personal
  { nombre: 'tel-inicio-personal', rol: 'OPERADOR', tel: true, ruta: '/' },
  {
    nombre: 'tel-hoja-mas',
    rol: 'ADMIN',
    tel: true,
    ruta: '/',
    preparar: (p) =>
      p
        .getByRole('navigation', { name: 'Navegación del personal' })
        .getByRole('button', { name: 'Más' })
        .click(),
    listo: (p) => p.getByRole('dialog'),
  },
  {
    nombre: 'tel-pagos',
    rol: 'OPERADOR',
    tel: true,
    ruta: '/pagos',
    listo: (p) => titulo(p, 'Pagos'),
  },
  {
    nombre: 'tel-filtros',
    rol: 'OPERADOR',
    tel: true,
    ruta: '/pagos',
    preparar: (p) => p.getByRole('button', { name: /^Filtros/ }).click(),
    listo: (p) => p.getByRole('dialog'),
  },
  {
    nombre: 'tel-buscador',
    rol: 'OPERADOR',
    tel: true,
    ruta: '/',
    preparar: (p) => p.getByRole('button', { name: 'Buscar', exact: true }).click(),
    listo: (p) => p.getByRole('dialog'),
  },
  {
    nombre: 'tel-poliza-detalle',
    rol: 'OPERADOR',
    tel: true,
    ruta: async () => `/polizas/${(await primero('CLIENTE', '/mis-polizas?page=1&pageSize=1')).id}`,
    listo: (p) => titulo(p, /^Póliza /),
  },

  // Portal del cliente
  {
    nombre: 'tel-politica',
    rol: 'CLIENTE',
    tel: true,
    ruta: '/politica',
    // El cliente del seed ya la aceptó: se simula la política pendiente del primer ingreso.
    simular: (sesion) => ({ ...sesion, politicaPendiente: true }),
    patron: '**/api/v1/auth/me',
    preparar: (p) => p.getByLabel('He leído y acepto la política de tratamiento de datos').check(),
    listo: (p) => p.getByTestId('boton-aceptar-politica'),
  },
  {
    nombre: 'tel-portal-mora',
    rol: 'CLIENTE_MORA',
    tel: true,
    ruta: '/portal/polizas',
    listo: (p) => titulo(p, 'Mis pólizas'),
  },
  { nombre: 'tel-portal-inicio', rol: 'CLIENTE', tel: true, ruta: '/portal' },
  {
    nombre: 'tel-portal-polizas',
    rol: 'CLIENTE',
    tel: true,
    ruta: '/portal/polizas',
    listo: (p) => titulo(p, 'Mis pólizas'),
  },
  {
    nombre: 'tel-portal-poliza',
    rol: 'CLIENTE',
    tel: true,
    ruta: async () =>
      `/portal/polizas/${(await primero('CLIENTE', '/mis-polizas?page=1&pageSize=1')).id}`,
    listo: (p) => titulo(p, /^Póliza /),
  },
  {
    nombre: 'tel-portal-recibos',
    rol: 'CLIENTE',
    tel: true,
    ruta: '/portal/recibos',
    listo: (p) => titulo(p, 'Mis recibos'),
  },
  {
    nombre: 'tel-portal-recibo',
    rol: 'CLIENTE',
    tel: true,
    ruta: async () =>
      `/portal/recibos/${(await primero('CLIENTE', '/mis-recibos?page=1&pageSize=1')).id}`,
    listo: (p) => titulo(p, 'Recibo de pago'),
  },
  {
    nombre: 'tel-portal-verificar',
    rol: 'CLIENTE',
    tel: true,
    ruta: async () =>
      `/recibos/verificar/${(await primero('CLIENTE', '/mis-recibos?page=1&pageSize=1')).codigo}`,
    simular: (r) => ({ ...r, estado: 'AUTENTICO', hashOnchain: undefined }),
    listo: (p) => p.getByTestId('resultado-verificacion'),
  },
  {
    nombre: 'tel-portal-cuenta',
    rol: 'CLIENTE',
    tel: true,
    ruta: '/portal/cuenta',
    listo: (p) => titulo(p, 'Mi cuenta'),
  },
];

mkdirSync(SALIDA, { recursive: true });
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const fallidas = [];
try {
  for (const c of CAPTURAS) {
    if (SOLO && !SOLO.includes(c.nombre)) continue;
    const page = await pagina(navegador, c.rol, c.tel ? TELEFONO : ESCRITORIO);
    try {
      if (c.simular) await simularRespuesta(page, c.simular, c.patron);
      const ruta = typeof c.ruta === 'function' ? await c.ruta() : c.ruta;
      // Cada carga renueva la sesión con /auth/refresh: una IP nueva por carga evita el límite de tasa.
      await page.setExtraHTTPHeaders({ 'X-Forwarded-For': nuevaIp() });
      await page.goto(`${BASE}${ruta}`);
      await enReposo(page);
      if (c.contraido) await page.getByRole('button', { name: 'Contraer menú' }).click();
      if (c.preparar) {
        await c.preparar(page);
        await enReposo(page);
      }
      if (c.listo) await expect(c.listo(page)).toBeVisible({ timeout: 15_000 });
      await enReposo(page);
      const png = c.elemento
        ? await c.elemento(page).screenshot()
        : await page.screenshot({ animations: 'disabled', caret: 'hide' });
      writeFileSync(join(SALIDA, `${c.nombre}.png`), png);
      process.stdout.write(`captura ${c.nombre}\n`);
      if (c.contraido) await page.getByRole('button', { name: 'Expandir menú' }).click();
    } catch (error) {
      fallidas.push(`${c.nombre}: ${error.message.split('\n')[0]}`);
      writeFileSync(join(SALIDA, `${c.nombre}.error.png`), await page.screenshot());
    } finally {
      if (c.simular) await page.unrouteAll();
      await page.keyboard.press('Escape').catch(() => {});
    }
  }
} finally {
  await navegador.close();
}
if (fallidas.length) {
  process.stderr.write(`No se capturaron:\n${fallidas.join('\n')}\n`);
  process.exitCode = 1;
}
