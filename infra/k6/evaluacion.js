// Evaluación de la eficiencia de desempeño (HT-10, ISO/IEC 25023:2016).
//
// Reproduce los escenarios del trabajo de titulación (capítulo III, tablas 3-5 y 3-6):
//   E1 · carga base:   5 solicitudes/s repartidas entre OP1, OP2, OP3 y OP6; 1 validación (OP4) cada 10 s
//   E2 · carga máxima: 20 solicitudes/s repartidas entre OP1, OP2, OP3 y OP6; 1 validación cada 5 s
// Las validaciones empiezan al terminar el calentamiento (30 en E1 y 60 en E2 por repetición).
// Cada repetición dura 6 min: 1 min de calentamiento (no se analiza) y 5 min de medición, con tasa de
// llegada constante desde el primer segundo (sin rampa). Cada solicitud lleva la etiqueta `op`, que usa
// `infra/evaluacion/analisis_eficiencia.py`. OP5 (anclaje) se mide en la tabla Recibo, no aquí.
//
// Uso (desde un equipo externo al VPS, una vez por repetición):
//   k6 run -e ESCENARIO=E2 -e BASE_URL=https://dominio -e EMAIL=... -e PASSWORD=... \
//     --out json=datos/E2/rep1/k6.json infra/k6/evaluacion.js
// Al terminar, `handleSummary` deja `inicio.txt` (inicio de la medición) y `resumen.json` en SALIDA.
// Requiere THROTTLE_GLOBAL_LIMIT=1800 en el servidor durante la evaluación (despliegue.md).
import http from 'k6/http';
import exec from 'k6/execution';
import { check } from 'k6';

import { credenciales, iniciarSesion } from './lib.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const ESCENARIO = (__ENV.ESCENARIO || 'E1').toUpperCase();
const SALIDA = __ENV.SALIDA || '.';

const PARAMETROS = {
  E1: { tasa: 5, validacionCada: 10, usuarios: 5 },
  E2: { tasa: 20, validacionCada: 5, usuarios: 20 },
};
if (!PARAMETROS[ESCENARIO]) {
  throw new Error(`ESCENARIO debe ser E1 o E2 (recibido: ${ESCENARIO}).`);
}
const { tasa, validacionCada, usuarios } = PARAMETROS[ESCENARIO];
const CALENTAMIENTO_S = 60;
const MEDICION_S = 300;
const DURACION = `${CALENTAMIENTO_S + MEDICION_S}s`;
// Las validaciones corren solo durante la medición: 30 en E1 y 60 en E2 por repetición.
const VALIDACIONES = MEDICION_S / validacionCada;

// La cuarta parte de la tasa para cada operación síncrona. k6 admite tasas enteras por unidad de
// tiempo, así que se expresan por minuto (5/4 · 60 = 75 y 20/4 · 60 = 300).
function porOperacion(exec) {
  return {
    executor: 'constant-arrival-rate',
    exec,
    rate: (tasa * 60) / 4,
    timeUnit: '1m',
    duration: DURACION,
    preAllocatedVUs: usuarios,
    maxVUs: usuarios * 3,
  };
}

export const options = {
  setupTimeout: '5m',
  scenarios: {
    op1_listar_polizas: porOperacion('listarPolizas'),
    op2_registrar_poliza: porOperacion('registrarPoliza'),
    op3_registrar_pago: porOperacion('registrarPago'),
    op6_verificar_recibo: porOperacion('verificarRecibo'),
    op4_validar_pago: {
      executor: 'constant-arrival-rate',
      exec: 'validarPago',
      rate: 1,
      timeUnit: `${validacionCada}s`,
      startTime: `${CALENTAMIENTO_S}s`,
      duration: `${MEDICION_S}s`,
      preAllocatedVUs: 2,
      maxVUs: 5,
    },
  },
  // Umbrales de las fichas (EC-01 y EC-02): informativos, el cálculo oficial lo hace el script de
  // Python sobre la muestra. No abortan la repetición.
  thresholds: {
    'http_req_waiting{op:OP1}': ['p(95)<1000'],
    'http_req_waiting{op:OP2}': ['p(95)<1000'],
    'http_req_waiting{op:OP3}': ['p(95)<1000'],
    'http_req_waiting{op:OP4}': ['p(95)<1000'],
    'http_req_waiting{op:OP6}': ['p(95)<1000'],
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'max'],
};

function hoy() {
  // Fecha de Guayaquil (UTC−5): la API rechaza fechas de pago futuras.
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

function obtener(url, cabeceras) {
  const r = http.get(url, { headers: cabeceras, tags: { op: 'preparacion' } });
  if (r.status !== 200) {
    throw new Error(`GET ${url} devolvió ${r.status}: ${r.body}`);
  }
  const cuerpo = r.json();
  return Array.isArray(cuerpo) ? cuerpo : cuerpo.data || [];
}

function iniciarSesionCon(baseUrl, email, password) {
  const r = http.post(`${baseUrl}/api/v1/auth/login`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json', Origin: baseUrl },
    tags: { op: 'preparacion' },
  });
  const token = r.json('accessToken');
  if (!token) {
    throw new Error(`El login de ${email} devolvió ${r.status}: ${r.body}`);
  }
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
}

export function setup() {
  const { password } = credenciales();
  const sesion = iniciarSesion(BASE_URL);
  const h = sesion.cabeceras;
  const api = `${BASE_URL}/api/v1`;

  // Una sesión por usuario concurrente del escenario (5 en E1, 20 en E2) para respetar
  // el límite por usuario de OP6 (30 verificaciones/min por cuenta).
  const sesiones = [];
  for (let u = 1; u <= usuarios; u += 1) {
    const emailEval = `eval.op${String(u).padStart(2, '0')}@oasisseguros.ec`;
    sesiones.push(iniciarSesionCon(BASE_URL, emailEval, password));
  }

  const polizas = [];
  for (let pagina = 1; pagina <= 5; pagina += 1) {
    polizas.push(...obtener(`${api}/polizas?estado=VIGENTE&page=${pagina}&pageSize=100`, h));
  }
  const recibos = [];
  for (let pagina = 1; pagina <= 3; pagina += 1) {
    recibos.push(...obtener(`${api}/recibos?page=${pagina}&pageSize=100`, h).map((r) => r.codigo));
  }
  const clientes = obtener(`${api}/clientes?page=1&pageSize=100`, h).map((c) => c.id);
  const aseguradoras = obtener(`${api}/aseguradoras?page=1&pageSize=100`, h).map((a) => a.id);
  const ramos = obtener(`${api}/ramos`, h).map((r) => r.id);
  if (
    !polizas.length ||
    !recibos.length ||
    !clientes.length ||
    !aseguradoras.length ||
    !ramos.length
  ) {
    throw new Error('Faltan datos sintéticos: carga los datos de la evaluación antes de medir.');
  }

  // Pagos REGISTRADOS que OP4 validará: se crean antes de medir para que la validación no sume
  // solicitudes de OP3 a la tasa del escenario.
  const pendientes = [];
  for (let i = 0; i < VALIDACIONES; i += 1) {
    const poliza = polizas[i % polizas.length];
    const r = http.post(
      `${api}/pagos`,
      JSON.stringify({
        polizaId: poliza.id,
        monto: '1.00',
        fechaPago: hoy(),
        metodo: 'DEBITO_BANCARIO',
        referencia: `EVAL-${ESCENARIO}-PREP-${Date.now()}-${i}`,
      }),
      { headers: h, tags: { op: 'preparacion' } },
    );
    if (r.status !== 201) {
      throw new Error(`No se pudo preparar el pago ${i}: ${r.status} ${r.body}`);
    }
    pendientes.push(r.json('id'));
  }

  return {
    cabeceras: h,
    sesiones,
    polizas: polizas.map((p) => p.id),
    recibos,
    clientes,
    aseguradoras,
    ramos,
    pendientes,
    inicioMedicion: new Date(Date.now() + CALENTAMIENTO_S * 1000).toISOString(),
  };
}

function elegir(lista, i) {
  return lista[i % lista.length];
}

export function listarPolizas(d) {
  const idx = exec.scenario.iterationInTest;
  const pagina = 1 + (idx % 5);
  const r = http.get(
    `${BASE_URL}/api/v1/polizas?estado=VIGENTE&orden=fechaFinAsc&page=${pagina}&pageSize=20`,
    { headers: elegir(d.sesiones, idx), tags: { op: 'OP1' } },
  );
  check(r, { 'OP1 200': (x) => x.status === 200 });
}

export function registrarPoliza(d) {
  const i = exec.scenario.iterationInTest;
  const inicio = hoy();
  const fin = new Date(Date.parse(inicio) + 365 * 86400 * 1000).toISOString().slice(0, 10);
  // HU-65: el API asigna el correlativo `POL-AAAA-NNNNN` automáticamente.
  const r = http.post(
    `${BASE_URL}/api/v1/polizas`,
    JSON.stringify({
      clienteId: elegir(d.clientes, i),
      aseguradoraId: elegir(d.aseguradoras, i),
      ramoId: elegir(d.ramos, i),
      primaTotal: '1200.00',
      fechaInicio: inicio,
      fechaFin: fin,
    }),
    { headers: elegir(d.sesiones, i), tags: { op: 'OP2' } },
  );
  check(r, { 'OP2 201': (x) => x.status === 201 });
}

export function registrarPago(d) {
  const i = exec.scenario.iterationInTest;
  const r = http.post(
    `${BASE_URL}/api/v1/pagos`,
    JSON.stringify({
      polizaId: elegir(d.polizas, i),
      monto: '1.00',
      fechaPago: hoy(),
      metodo: 'DEBITO_BANCARIO',
      referencia: `EVAL-${ESCENARIO}-${Date.now()}-${i}`,
    }),
    { headers: elegir(d.sesiones, i), tags: { op: 'OP3' } },
  );
  check(r, { 'OP3 201': (x) => x.status === 201 });
}

export function validarPago(d) {
  const idx = exec.scenario.iterationInTest;
  if (idx >= d.pendientes.length) {
    return;
  }
  const id = d.pendientes[idx];
  const r = http.patch(
    `${BASE_URL}/api/v1/pagos/${id}/validar`,
    JSON.stringify({ confirmado: true, nota: 'evaluación HT-10' }),
    { headers: elegir(d.sesiones, idx), tags: { op: 'OP4' } },
  );
  check(r, {
    'OP4 200': (x) => x.status === 200,
    'OP4 recibo encolado': (x) => x.json('recibo.estado') === 'PENDIENTE_ANCLAJE',
  });
}

export function verificarRecibo(d) {
  const idx = exec.scenario.iterationInTest;
  const codigo = elegir(d.recibos, idx);
  const r = http.get(`${BASE_URL}/api/v1/recibos/${codigo}/verificacion`, {
    headers: elegir(d.sesiones, idx),
    tags: { op: 'OP6' },
  });
  check(r, { 'OP6 200': (x) => x.status === 200 });
}

export function handleSummary(data) {
  return {
    [`${SALIDA}/inicio.txt`]: `${data.setup_data ? data.setup_data.inicioMedicion : ''}\n`,
    [`${SALIDA}/resumen.json`]: JSON.stringify(data, null, 2),
  };
}
