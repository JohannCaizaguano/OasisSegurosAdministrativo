import { randomUUID } from 'node:crypto';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import {
  cabecerasDeSesion,
  ENLACE_PAGOS,
  crearPolizaPropia,
  esperarCarga,
  hoyEnGuayaquil,
  iniciarSesion,
} from './ayudas';

/**
 * HT-13 (Claroscuro): cada pantalla cumple WCAG 2 AA con axe, muestra el foco al tabular, no
 * desborda a 360 px, no deja el foco bajo las barras fijas, pide recursos solo al mismo origen y,
 * en el portal del CLIENTE, ofrece objetivos de al menos 44 × 44 px. La Etapa B agrega entradas a `PANTALLAS`.
 */
const CUENTAS = {
  ADMIN: { email: 'admin@oasis.com', password: 'Admin.Oasis1' },
  OPERADOR: { email: 'operador@oasis.com', password: 'Operador.Oasis1' },
  CLIENTE: { email: 'cliente@oasis.com', password: 'Cliente.Oasis1' },
} as const;

type Rol = keyof typeof CUENTAS;

interface Pantalla {
  nombre: string;
  /** Ruta fija o resuelta en la prueba (p. ej., el id de un recibo). */
  ruta: string | ((request: APIRequestContext, ip: string) => Promise<string>);
  /** `null`: pantalla sin sesión. */
  rol: Rol | null;
  /** Elemento que indica que la pantalla terminó de cargar. */
  lista: (page: Page) => Locator;
  /** Acciones tras cargar la ruta, p. ej. abrir un diálogo (Etapa B). */
  preparar?: (page: Page) => Promise<void>;
  /** Un diálogo modal tapa las barras a propósito: no se mide el foco bajo ellas. */
  esDialogo?: boolean;
  /** Las pantallas obligatorias van sin riel ni barra inferior: no hay barras que tapen el foco. */
  sinBarras?: boolean;
}

const titulo = (nombre: string | RegExp) => (page: Page) =>
  page.getByRole('heading', { level: 1, name: nombre });

const region = (nombre: string) => (page: Page) => page.getByRole('region', { name: nombre });

const PANTALLAS: Pantalla[] = [
  { nombre: 'inicio de sesión', ruta: '/login', rol: null, lista: titulo('Iniciar sesión') },
  {
    nombre: 'inicio del personal',
    ruta: '/',
    rol: 'OPERADOR',
    lista: titulo(/^(Buenos días|Buenas tardes|Buenas noches),/),
  },
  { nombre: 'inicio del cliente', ruta: '/portal', rol: 'CLIENTE', lista: titulo(/Hola,/) },
  { nombre: 'pagos', ruta: '/pagos', rol: 'OPERADOR', lista: titulo('Pagos') },
  {
    nombre: 'pagos con la leyenda de estados abierta',
    ruta: '/pagos',
    rol: 'OPERADOR',
    preparar: (page) => page.getByTestId('leyenda-estados').locator('summary').click(),
    lista: (page) => page.getByTestId('leyenda-estados').locator('dd').first(),
  },
  { nombre: 'recibos', ruta: '/recibos', rol: 'OPERADOR', lista: titulo('Recibos') },
  {
    nombre: 'detalle del recibo',
    ruta: rutaDetalleRecibo,
    rol: 'OPERADOR',
    lista: (page) => page.getByTestId('estado-recibo'),
  },
  { nombre: 'clientes', ruta: '/clientes', rol: 'OPERADOR', lista: titulo('Clientes') },
  { nombre: 'pólizas', ruta: '/polizas', rol: 'OPERADOR', lista: titulo('Pólizas') },
  {
    nombre: 'pólizas por vencer en 30 días',
    ruta: '/polizas?venceEnDias=30',
    rol: 'OPERADOR',
    lista: titulo('Pólizas'),
  },
  {
    nombre: 'admin con las usuarios',
    ruta: '/admin',
    rol: 'ADMIN',
    lista: (page) =>
      page.getByRole('link', { name: /^Usuarios/ }).and(page.locator('[aria-current]')),
  },
  {
    nombre: 'admin con cuentas de clientes',
    ruta: '/admin?pestana=usuarios',
    rol: 'ADMIN',
    preparar: (page) => page.getByRole('button', { name: 'Cuentas de clientes' }).click(),
    lista: (page) => page.getByRole('button', { name: 'Cuentas de clientes', pressed: true }),
  },
  {
    nombre: 'admin con la bitácora',
    ruta: '/admin?pestana=bitacora',
    rol: 'ADMIN',
    lista: (page) =>
      page.getByRole('link', { name: /^Bitácora/ }).and(page.locator('[aria-current]')),
  },
  {
    nombre: 'admin con las aseguradoras',
    ruta: '/admin?pestana=aseguradoras',
    rol: 'ADMIN',
    lista: (page) =>
      page.getByRole('link', { name: /^Aseguradoras/ }).and(page.locator('[aria-current]')),
  },
  {
    nombre: 'página no encontrada',
    ruta: '/esta-ruta-no-existe',
    rol: null,
    lista: titulo('Página no encontrada'),
  },
  { nombre: 'mi cuenta (personal)', ruta: '/cuenta', rol: 'OPERADOR', lista: titulo('Mi cuenta') },
  {
    nombre: 'inicio del administrador con el saldo de la operadora',
    ruta: '/',
    rol: 'ADMIN',
    lista: (page) => page.getByRole('heading', { name: 'Salud del anclaje' }),
  },
  {
    nombre: 'formulario de pago',
    ruta: '/pagos',
    rol: 'OPERADOR',
    preparar: (page) => page.getByTestId('boton-nuevo-pago').click(),
    lista: dialogo('Registrar pago'),
    esDialogo: true,
  },
  {
    nombre: 'validar pago',
    ruta: rutaConPagoRegistrado,
    rol: 'OPERADOR',
    preparar: (page) => accionDePago(page, 'Validar'),
    lista: dialogo('Validar pago'),
    esDialogo: true,
  },
  {
    nombre: 'validar pagos en lote',
    ruta: rutaConPagoRegistrado,
    rol: 'OPERADOR',
    preparar: async (page) => {
      await page
        .getByRole('checkbox', { name: /^Seleccionar pago / })
        .first()
        .check();
      await page.getByRole('button', { name: 'Validar seleccionados' }).click();
    },
    lista: dialogo('Validar pagos en lote'),
    esDialogo: true,
  },
  {
    nombre: 'rechazar pago con un chip elegido',
    ruta: rutaConPagoRegistrado,
    rol: 'OPERADOR',
    preparar: async (page) => {
      await accionDePago(page, 'Rechazar');
      await page.getByRole('dialog').getByRole('button', { name: 'Pago duplicado' }).click();
    },
    lista: dialogo('Rechazar pago'),
    esDialogo: true,
  },
  {
    nombre: 'plan de cuotas editando',
    ruta: rutaConPolizaPropia,
    rol: 'OPERADOR',
    preparar: async (page) => {
      await page.getByRole('button', { name: `Plan de cuotas de ${polizaDelPlan}` }).click();
      const plan = page.getByRole('dialog');
      await plan.getByRole('button', { name: 'Cambiar plan' }).click();
      await plan.getByRole('button', { name: 'Proponer' }).click();
    },
    lista: (page) => page.getByRole('dialog').getByRole('status'),
    esDialogo: true,
  },
  { nombre: 'cartera', ruta: '/cartera', rol: 'OPERADOR', lista: titulo('Cartera') },
  {
    nombre: 'detalle de póliza',
    ruta: rutaDetallePoliza,
    rol: 'OPERADOR',
    lista: titulo(/^Póliza /),
  },
  {
    nombre: 'detalle del pago',
    ruta: rutaDetallePago,
    rol: 'OPERADOR',
    lista: titulo(/^Pago /),
  },
  {
    nombre: 'recibo imprimible (personal)',
    ruta: async (request, ip) => `/recibos/${(await emitirReciboPropio(request, ip)).id}/imprimir`,
    rol: 'OPERADOR',
    lista: titulo('Recibo de pago'),
  },
  {
    nombre: 'recibo imprimible (cliente)',
    ruta: async (request, ip) =>
      `/portal/recibos/${(await emitirReciboPropio(request, ip, true)).id}`,
    rol: 'CLIENTE',
    lista: titulo('Recibo de pago'),
  },
  {
    nombre: 'verificación del cliente',
    ruta: async (request, ip) =>
      `/recibos/verificar/${(await emitirReciboPropio(request, ip, true)).codigo}`,
    rol: 'CLIENTE',
    lista: (page) => page.getByTestId('resultado-verificacion'),
  },
  {
    nombre: 'ficha del cliente',
    ruta: rutaDetalleCliente,
    rol: 'OPERADOR',
    lista: region('Cartera del cliente'),
  },
  { nombre: 'importación', ruta: '/importar', rol: 'OPERADOR', lista: titulo('Importar') },
  {
    nombre: 'solicitudes del titular',
    ruta: '/solicitudes-titular',
    rol: 'OPERADOR',
    lista: titulo('Solicitudes del titular'),
  },
  {
    nombre: 'política de datos',
    ruta: '/politica',
    rol: 'CLIENTE',
    lista: titulo('Política de tratamiento de datos personales'),
    sinBarras: true,
  },
  {
    nombre: 'portal: pólizas',
    ruta: '/portal/polizas',
    rol: 'CLIENTE',
    lista: titulo('Mis pólizas'),
  },
  {
    nombre: 'portal: detalle de póliza',
    ruta: rutaPortalPoliza,
    rol: 'CLIENTE',
    lista: titulo(/^Póliza /),
  },
  {
    nombre: 'portal: recibos',
    ruta: '/portal/recibos',
    rol: 'CLIENTE',
    lista: titulo('Mis recibos'),
  },
  { nombre: 'portal: cuenta', ruta: '/portal/cuenta', rol: 'CLIENTE', lista: titulo('Mi cuenta') },
  {
    nombre: 'portal: mis pagos',
    ruta: '/portal/pagos',
    rol: 'CLIENTE',
    lista: titulo('Mis pagos'),
  },
  {
    nombre: 'portal: detalle del pago',
    ruta: rutaPortalPago,
    rol: 'CLIENTE',
    lista: titulo(/^Pago del /),
  },
  {
    nombre: 'portal: solicitudes de datos',
    ruta: '/portal/solicitudes',
    rol: 'CLIENTE',
    lista: titulo('Solicitudes de datos'),
  },
  {
    nombre: 'admin con el estado del sistema',
    ruta: '/admin?pestana=sistema',
    rol: 'ADMIN',
    lista: (page) =>
      page.getByRole('link', { name: /^Sistema/ }).and(page.locator('[aria-current]')),
  },
  {
    nombre: 'recuperar contraseña',
    ruta: '/recuperar',
    rol: null,
    lista: titulo('Recuperar contraseña'),
  },
  {
    nombre: 'restablecer contraseña',
    ruta: '/restablecer#token=token-diseno-e2e-123456',
    rol: null,
    lista: titulo('Nueva contraseña'),
  },
  {
    nombre: 'cargar notificación de aseguradora',
    ruta: '/pagos/cargar-aseguradora',
    rol: 'OPERADOR',
    lista: titulo('Cargar notificación de pagos'),
  },
];

/** Un pago REGISTRADO de una póliza propia del cliente del seed, para abrir su detalle (D19). */
async function rutaPortalPago(request: APIRequestContext, ip: string): Promise<string> {
  const delCliente = await cabecerasDeSesion(request, ip, CUENTAS.CLIENTE);
  const polizas = await request.get('/api/v1/mis-polizas?page=1&pageSize=1', {
    headers: delCliente,
  });
  const clienteId = ((await polizas.json()) as { data: Array<{ clienteId: string }> }).data[0]
    .clienteId;

  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  const { id: polizaId } = await crearPolizaPropia(request, headers, { clienteId });
  const pago = await request.post('/api/v1/pagos', {
    headers,
    data: {
      polizaId,
      monto: '10.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'TRANSFERENCIA',
      referencia: `E2E-DISENO-${randomUUID()}`,
    },
  });
  expect(pago.ok(), await pago.text()).toBeTruthy();
  return `/portal/pagos/${((await pago.json()) as { id: string }).id}`;
}

/** Póliza propia con cobertura y condiciones para el detalle (HU-51). */
async function rutaDetallePoliza(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  const { id } = await crearPolizaPropia(request, headers, {
    cobertura: 'Daños materiales\nResponsabilidad civil',
    condiciones: 'Deducible del 10 %',
  });
  return `/polizas/${id}`;
}

/** Ficha de un cliente con su cartera: la póliza propia le da pólizas y saldo (T17). */
async function rutaDetalleCliente(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  const { clienteId } = await crearPolizaPropia(request, headers);
  return `/clientes/${clienteId}`;
}

/** Pago REGISTRADO sobre una póliza propia (D22): su página es la que se mide. */
async function rutaDetallePago(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  const { id: polizaId } = await crearPolizaPropia(request, headers);
  const pago = await request.post('/api/v1/pagos', {
    headers,
    data: {
      polizaId,
      monto: '10.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'TRANSFERENCIA',
      referencia: `E2E-DISENO-${randomUUID()}`,
    },
  });
  expect(pago.ok(), await pago.text()).toBeTruthy();
  return `/pagos/${((await pago.json()) as { id: string }).id}`;
}

/** Una póliza del cliente del seed, desde su propio portal (D19). */
async function rutaPortalPoliza(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.CLIENTE);
  const respuesta = await request.get('/api/v1/mis-polizas?page=1&pageSize=1', { headers });
  const { data } = (await respuesta.json()) as { data: Array<{ id: string }> };
  return `/portal/polizas/${data[0].id}`;
}

/**
 * Recibo nuevo sobre una póliza propia (D22). Con `delClienteDelSeed`, la póliza es de
 * `cliente@oasis.com`, para que el CLIENTE pueda abrirlo (RN-07).
 */
async function emitirReciboPropio(
  request: APIRequestContext,
  ip: string,
  delClienteDelSeed = false,
): Promise<{ id: string; codigo: string }> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  let clienteId: string | undefined;
  if (delClienteDelSeed) {
    const delCliente = await cabecerasDeSesion(request, ip, CUENTAS.CLIENTE);
    const polizas = await request.get('/api/v1/mis-polizas?page=1&pageSize=1', {
      headers: delCliente,
    });
    clienteId = ((await polizas.json()) as { data: Array<{ clienteId: string }> }).data[0]
      .clienteId;
  }
  const { id: polizaId } = await crearPolizaPropia(request, headers, { clienteId });
  const pago = await request.post('/api/v1/pagos', {
    headers,
    data: {
      polizaId,
      monto: '10.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'TRANSFERENCIA',
      referencia: `E2E-DISENO-${randomUUID()}`,
    },
  });
  expect(pago.ok(), await pago.text()).toBeTruthy();
  const validado = await request.patch(
    `/api/v1/pagos/${((await pago.json()) as { id: string }).id}/validar`,
    { headers, data: { confirmado: true } },
  );
  expect(validado.ok(), await validado.text()).toBeTruthy();
  return ((await validado.json()) as { recibo: { id: string; codigo: string } }).recibo;
}

function dialogo(nombre: string) {
  return (page: Page) => page.getByRole('dialog', { name: nombre });
}

/** Garantiza un pago REGISTRADO (sobre una póliza propia, D22) para abrir validar o rechazar. */
async function rutaConPagoRegistrado(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  const { id: polizaId } = await crearPolizaPropia(request, headers);
  const pago = await request.post('/api/v1/pagos', {
    headers,
    data: {
      polizaId,
      monto: '10.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'DEBITO_BANCARIO',
      referencia: `E2E-DISENO-${randomUUID()}`,
    },
  });
  expect(pago.ok(), await pago.text()).toBeTruthy();
  return '/pagos';
}

let polizaDelPlan = '';

/** Póliza propia y reciente: aparece en la primera página de `PolizasPage`. */
async function rutaConPolizaPropia(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);
  polizaDelPlan = (await crearPolizaPropia(request, headers)).numero;
  return '/polizas';
}

const ESCRITORIO = { width: 1280, height: 800 };
const TELEFONO = { width: 360, height: 740 };
const PASOS_DE_TABULACION = 10;

/** Un recibo existente (preferiblemente anclado) o uno propio emitido al validar un pago nuevo. */
async function rutaDetalleRecibo(request: APIRequestContext, ip: string): Promise<string> {
  const headers = await cabecerasDeSesion(request, ip, CUENTAS.OPERADOR);

  for (const filtro of ['&estado=ANCLADO', '']) {
    const respuesta = await request.get(`/api/v1/recibos?page=1&pageSize=1${filtro}`, { headers });
    const { data } = (await respuesta.json()) as { data: Array<{ id: string }> };
    if (data.length > 0) return `/recibos/${data[0].id}`;
  }

  // Sin recibos, se emite uno sobre una póliza propia: los datos del seed no se alteran (D22).
  const { id: polizaId } = await crearPolizaPropia(request, headers);
  const pago = await request.post('/api/v1/pagos', {
    headers,
    data: {
      polizaId,
      monto: '10.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'TRANSFERENCIA',
      referencia: `E2E-DISENO-${randomUUID()}`,
    },
  });
  expect(pago.ok()).toBeTruthy();
  const { id } = (await pago.json()) as { id: string };
  const validado = await request.patch(`/api/v1/pagos/${id}/validar`, {
    headers,
    data: { confirmado: true },
  });
  expect(validado.ok()).toBeTruthy();
  const { recibo } = (await validado.json()) as { recibo: { id: string } };
  return `/recibos/${recibo.id}`;
}

/**
 * Abre la acción de una fila de Pagos: en escritorio el botón directo y, bajo 760 px, el menú «⋯»
 * de la fila (DESIGN.md: las tres acciones no caben en el teléfono).
 */
async function accionDePago(page: Page, accion: 'Revisar' | 'Validar' | 'Rechazar'): Promise<void> {
  const telefono = (page.viewportSize()?.width ?? 1280) < 760;
  const directo =
    accion === 'Revisar'
      ? page.getByRole('button', { name: /^Ver detalle del pago/ })
      : page.getByTestId(new RegExp(`^boton-${accion.toLowerCase()}-`));
  if (!telefono) {
    await directo.first().click();
    return;
  }
  await page
    .getByTestId(/^menu-acciones-pago-/)
    .first()
    .click();
  await page.getByRole('menuitem', { name: accion, exact: true }).first().click();
}

async function abrir(page: Page, ruta: string, pantalla: Pantalla): Promise<void> {
  await page.goto(ruta);
  if (pantalla.preparar) {
    await esperarCarga(page);
    await pantalla.preparar(page);
  }
  await expect(pantalla.lista(page)).toBeVisible();
  await esperarCarga(page);
}

async function sinViolacionesAxe(page: Page, contexto: string): Promise<void> {
  // A mitad del fundido de entrada el texto aún es translúcido y axe mediría un contraste falso.
  await enReposo(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const resumen = violations.map((v) => ({
    regla: v.id,
    impacto: v.impact,
    ayuda: v.help,
    nodos: v.nodes.map((n) => ({ selector: n.target.join(' '), detalle: n.failureSummary })),
  }));
  expect.soft(resumen, `violaciones de axe en ${contexto}`).toEqual([]);
}

/**
 * Espera a que terminen las animaciones de entrada. El parpadeo del icono de «En mora»
 * (DESIGN.md) es infinito por diseño: se ignora para no esperarlo jamás.
 */
const enReposo = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animacion) =>
          animacion.playState !== 'running' ||
          animacion.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );

/** Se ejecuta en el navegador: no puede usar nada de este módulo. */
function indicadorDeFoco(el: Element): { contorno: string; sombra: string } {
  const estilo = getComputedStyle(el);
  const contorno =
    estilo.outlineStyle !== 'none' && Number.parseFloat(estilo.outlineWidth) > 0
      ? `${estilo.outlineStyle} ${estilo.outlineWidth} ${estilo.outlineColor}`
      : 'none';
  return { contorno, sombra: estilo.boxShadow || 'none' };
}

/**
 * Tabula desde el inicio del documento y, en cada parada, compara el elemento enfocado con él mismo
 * sin foco: botones y tarjetas ya llevan sombra en reposo, así que solo cuenta un cambio.
 */
async function focoVisibleAlTabular(page: Page, contexto: string): Promise<void> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  let paradas = 0;
  for (let paso = 0; paso < PASOS_DE_TABULACION; paso++) {
    await page.keyboard.press('Tab');
    const enfocado = await page.evaluateHandle(() =>
      document.activeElement === document.body ? null : document.activeElement,
    );
    const elemento = enfocado.asElement();
    if (!elemento) continue;
    paradas++;
    const html = await elemento.evaluate((el) => el.outerHTML.slice(0, 160));
    await enReposo(page);
    const conFoco = await elemento.evaluate(indicadorDeFoco);
    await elemento.evaluate((el) => (el as HTMLElement).blur());
    await enReposo(page);
    const sinFoco = await elemento.evaluate(indicadorDeFoco);
    await elemento.evaluate((el) => (el as HTMLElement).focus());
    const cambia =
      (conFoco.contorno !== 'none' && conFoco.contorno !== sinFoco.contorno) ||
      (conFoco.sombra !== 'none' && conFoco.sombra !== sinFoco.sombra);
    expect
      .soft(cambia, `foco sin indicador en ${contexto}: ${html} (${JSON.stringify(conFoco)})`)
      .toBe(true);
  }
  expect(paradas, `ninguna parada de tabulación en ${contexto}`).toBeGreaterThan(0);
}

const PASOS_BAJO_BARRAS = 40;

/** WCAG 2.4.11: al tabular, el elemento enfocado no queda debajo de una barra fija o pegajosa. */
async function focoNoTapadoPorBarras(page: Page, contexto: string): Promise<void> {
  await expect(page.locator('[data-barra]').first()).toBeAttached();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  const tapados: string[] = [];
  for (let paso = 0; paso < PASOS_BAJO_BARRAS; paso++) {
    await page.keyboard.press('Tab');
    await enReposo(page);
    const tapado = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el.closest('[data-barra]')) return null;
      // El salto al contenido se superpone a propósito, por encima de todo (z-50).
      if (getComputedStyle(el).position === 'fixed') return null;
      const caja = el.getBoundingClientRect();
      for (const barra of document.querySelectorAll<HTMLElement>('[data-barra]')) {
        const posicion = getComputedStyle(barra).position;
        if (posicion !== 'fixed' && posicion !== 'sticky') continue;
        const b = barra.getBoundingClientRect();
        const seCruzan =
          caja.left < b.right && caja.right > b.left && caja.top < b.bottom && caja.bottom > b.top;
        if (seCruzan) {
          return `${el.outerHTML.slice(0, 120)} [${Math.round(caja.top)}–${Math.round(caja.bottom)}] bajo ${barra.dataset.barra} [${Math.round(b.top)}–${Math.round(b.bottom)}]`;
        }
      }
      return null;
    });
    if (tapado) tapados.push(tapado);
  }
  expect.soft(tapados, `foco bajo las barras fijas en ${contexto}`).toEqual([]);
}

async function sinDesborde(page: Page, contexto: string): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth), {
      message: `desborde horizontal en ${contexto}`,
      timeout: 15_000,
    })
    .toBeLessThanOrEqual(TELEFONO.width);
}

const INTERACTIVOS =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, ' +
  '[role="button"], [role="link"], [role="tab"], [role="combobox"], [role="checkbox"], ' +
  '[tabindex]:not([tabindex="-1"])';

/** WCAG 2.5.5 en el portal del CLIENTE (DESIGN.md): todo objetivo visible mide ≥ 44 × 44. */
async function objetivosDe44(page: Page, contexto: string): Promise<void> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await enReposo(page);
  // Una sola ida al navegador: el portal acumula pólizas entre corridas y medir de a un elemento
  // agotaba el tiempo de la prueba. `sr-only` se mide enfocado, que es cuando recupera su tamaño.
  const pequenos = await page.evaluate((selector) => {
    const resultado: string[] = [];
    for (const objetivo of document.querySelectorAll<HTMLElement>(selector)) {
      const estilo = getComputedStyle(objetivo);
      if (!objetivo.checkVisibility() || estilo.visibility === 'hidden') continue;
      const recortado = estilo.clipPath !== 'none' || estilo.clip !== 'auto';
      if (recortado) objetivo.focus();
      const caja = objetivo.getBoundingClientRect();
      if (recortado) objetivo.blur();
      if (caja.width === 0 && caja.height === 0) continue;
      if (caja.width < 44 || caja.height < 44) {
        resultado.push(
          `${Math.round(caja.width)}×${Math.round(caja.height)} ${objetivo.outerHTML.slice(0, 120)}`,
        );
      }
    }
    return resultado;
  }, INTERACTIVOS);
  expect.soft(pequenos, `objetivos menores de 44 × 44 px en ${contexto}`).toEqual([]);
}

PANTALLAS.forEach((pantalla, indice) => {
  test(`la pantalla «${pantalla.nombre}» cumple el sistema de diseño (${pantalla.rol ?? 'sin sesión'})`, async ({
    page,
    request,
    baseURL,
  }) => {
    const ip = `10.13.0.${indice + 1}`;
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });
    const origen = new URL(baseURL ?? 'http://localhost:5173').origin;
    const externas: string[] = [];
    page.on('request', (peticion) => {
      const url = new URL(peticion.url());
      if (url.protocol.startsWith('http') && url.origin !== origen) externas.push(peticion.url());
    });

    await page.setViewportSize(ESCRITORIO);
    if (pantalla.rol) {
      const cuenta = CUENTAS[pantalla.rol];
      await iniciarSesion(page, cuenta.email, cuenta.password);
    }
    const ruta =
      typeof pantalla.ruta === 'string'
        ? pantalla.ruta
        : await pantalla.ruta(request, `10.13.1.${indice + 1}`);

    await abrir(page, ruta, pantalla);
    await sinViolacionesAxe(page, `${pantalla.nombre} a 1280 px`);
    await focoVisibleAlTabular(page, pantalla.nombre);
    if (pantalla.rol === 'CLIENTE') await objetivosDe44(page, `${pantalla.nombre} a 1280 px`);

    await page.setViewportSize(TELEFONO);
    await abrir(page, ruta, pantalla);
    await sinDesborde(page, `${pantalla.nombre} a 360 px`);
    await sinViolacionesAxe(page, `${pantalla.nombre} a 360 px`);
    if (pantalla.rol && !pantalla.esDialogo && !pantalla.sinBarras) {
      await focoNoTapadoPorBarras(page, `${pantalla.nombre} a 360 px`);
    }
    if (pantalla.rol === 'CLIENTE') await objetivosDe44(page, `${pantalla.nombre} a 360 px`);

    expect(externas, `peticiones a otros orígenes en ${pantalla.nombre}`).toEqual([]);
  });
});

test('el riel se recorre con el teclado: Tab hasta un ítem y Enter navega (HT-13)', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.13.2.1' });
  await page.setViewportSize(ESCRITORIO);
  await iniciarSesion(page, CUENTAS.OPERADOR.email, CUENTAS.OPERADOR.password);
  await esperarCarga(page);

  const riel = page.getByRole('navigation', { name: 'Navegación principal' });
  await expect(riel.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');

  // El primer Tab alcanza el salto al contenido, y Enter lleva el foco al `main`.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#contenido')).toBeFocused();

  // Desde el inicio del documento, Tab hasta «Pagos» del riel y Enter. `blur()` no mueve el punto
  // de partida de la tabulación (sigue en `main`); enfocar `body` con `tabindex="-1"` sí lo hace.
  await page.evaluate(() => {
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  await page.evaluate(() => document.body.removeAttribute('tabindex'));
  const pagos = riel.getByRole('link', { name: ENLACE_PAGOS });
  let alcanzado = false;
  for (let paso = 0; paso < 20 && !alcanzado; paso++) {
    await page.keyboard.press('Tab');
    alcanzado = await pagos.evaluate((el) => el === document.activeElement);
  }
  expect(alcanzado, 'el ítem «Pagos» del riel debe alcanzarse con Tab').toBe(true);
  await page.keyboard.press('Enter');

  // D26 c: con pagos por validar, el enlace abre el listado ya filtrado.
  await expect(page).toHaveURL(/\/pagos(\?estado=REGISTRADO)?$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Pagos' })).toBeVisible();
  await expect(pagos).toHaveAttribute('aria-current', 'page');
  await expect(riel.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  await expect(riel.locator('[aria-current="page"]')).toHaveCount(1);
});
