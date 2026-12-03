import { hash } from 'argon2';
import { config as cargarEnv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  aCentavos,
  aMonto,
  aplicarPagoACuotas,
  validarCedula,
  validarRuc,
  fechaEnGuayaquil,
  POLITICA_DATOS_VERSION,
  proponerPlanCuotas,
  sumarMesesRecortando,
  type CuotaAplicable,
} from '@oasis/shared';

import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { textoDeBusqueda } from '../src/modules/clientes/domain/busqueda-cliente';
import {
  serializarCanonico,
  type PayloadRecibo,
} from '../src/modules/recibos/domain/payload-recibo';
import { ViemHasherRecibosAdapter } from '../src/modules/recibos/infrastructure/blockchain/viem-hasher-recibos.adapter';
import { NodeCriptoAdapter } from '../src/modules/recibos/infrastructure/crypto/node-cripto.adapter';

cargarEnv({ path: ['.env', '../../.env'], quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('Falta DATABASE_URL para ejecutar el seed');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const NODE_ENV = process.env.NODE_ENV ?? 'development';

/** Lee una variable de entorno tratando la cadena vacía como ausente. */
function leerTexto(variable: string): string | undefined {
  const valor = process.env[variable];
  return valor !== undefined && valor.trim().length > 0 ? valor.trim() : undefined;
}

const ADMIN_EMAIL = leerTexto('SEED_ADMIN_EMAIL') ?? 'admin@oasis.com';

const CLAVES_POR_DEFECTO = {
  SEED_ADMIN_PASSWORD: 'Admin.Oasis1',
  SEED_OPERADOR_PASSWORD: 'Operador.Oasis1',
  SEED_CLIENTE_PASSWORD: 'Cliente.Oasis1',
} as const;

/**
 * Devuelve la contraseña de seed y se niega a sembrar en producción con la
 * contraseña por defecto (o sin definirla).
 */
function claveDeSeed(variable: keyof typeof CLAVES_POR_DEFECTO): string {
  const valor = leerTexto(variable);
  const porDefecto: string = CLAVES_POR_DEFECTO[variable];
  if (NODE_ENV === 'production' && (valor === undefined || valor === porDefecto)) {
    throw new Error(
      `El seed no puede ejecutarse en producción con la contraseña por defecto: ` +
        `defina ${variable} con un valor distinto de "${porDefecto}"`,
    );
  }
  return valor ?? porDefecto;
}

// D18: los mismos códigos que siembra la migración `cobertura_ramos_s5`.
const RAMOS = [
  { codigo: 'VIDA', nombre: 'Vida' },
  { codigo: 'ASISTENCIA_MEDICA', nombre: 'Asistencia médica' },
  { codigo: 'VEHICULOS', nombre: 'Vehículos' },
  { codigo: 'EQUIPOS_ELECTRONICOS', nombre: 'Equipos electrónicos' },
  { codigo: 'AEREO_DRONES', nombre: 'Aéreo (drones)' },
  { codigo: 'EQUIPOS_MAQUINARIA', nombre: 'Equipos y maquinaria' },
] as const;

const METODOS_PAGO = [
  { codigo: 'DEBITO_BANCARIO', nombre: 'Débito bancario' },
  { codigo: 'TRANSFERENCIA', nombre: 'Transferencia' },
  { codigo: 'DEPOSITO', nombre: 'Depósito' },
  { codigo: 'EFECTIVO', nombre: 'Efectivo' },
  { codigo: 'TARJETA', nombre: 'Tarjeta' },
] as const;

// El ABI pensado para el contenedor de recibos: la verificación recalcula el hash con el
// mismo adaptador que usa el API, así un recibo sembrado se verifica igual que uno emitido.
const cripto = new NodeCriptoAdapter();
const hasher = new ViemHasherRecibosAdapter();
const CHAIN_ID = Number(leerTexto('CHAIN_ID') ?? '31337');
const CONTRACT_ADDRESS = leerTexto('CONTRACT_ADDRESS');

const HOY = fechaEnGuayaquil(new Date());
const PRIMER_DIA_DEL_MES = `${HOY.slice(0, 7)}-01`;

const aFecha = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** D4 de S6: las cuentas de cliente del seed nacen con la política v1.0 aceptada (no la piden). */
const FECHA_POLITICA = aFecha('2026-11-02');

/** Primer día del mes `mesesAtras` meses atrás, con el día indicado. */
function mesAtras(mesesAtras: number, dia = 1): string {
  return `${sumarMesesRecortando(PRIMER_DIA_DEL_MES, -mesesAtras).slice(0, 8)}${String(dia).padStart(2, '0')}`;
}

/** Un año de vigencia menos un día, como lo calcula el alta de pólizas. */
function finDeAnio(inicio: string): string {
  const fin = aFecha(sumarMesesRecortando(inicio, 12));
  fin.setUTCDate(fin.getUTCDate() - 1);
  return fin.toISOString().slice(0, 10);
}

interface ClienteSemilla {
  tipoIdentificacion: 'CEDULA' | 'RUC';
  identificacion: string;
  nombres?: string;
  apellidos?: string;
  razonSocial?: string;
  email: string;
  telefono?: string;
}

/** PRNG determinista: los datos parecen aleatorios pero el seed es idempotente. */
function aleatorio(semilla: number): () => number {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const PROVINCIAS = ['17', '17', '17', '01', '09', '18', '06', '10', '11', '23', '07', '02'];

/** Completa el dígito verificador probando 0-9 con el validador compartido (RN-11). */
function conVerificador(base: string, sufijo: string, esValido: (valor: string) => boolean) {
  for (let digito = 0; digito < 10; digito++) {
    const candidato = `${base}${digito}${sufijo}`;
    if (esValido(candidato)) return candidato;
  }
  throw new Error(`No hay dígito verificador válido para ${base}`);
}

function digitos(siguiente: () => number, cantidad: number): string {
  return Array.from({ length: cantidad }, () => Math.floor(siguiente() * 10)).join('');
}

function cedulaAleatoria(semilla: number): string {
  const siguiente = aleatorio(semilla);
  const provincia = PROVINCIAS[Math.floor(siguiente() * PROVINCIAS.length)] ?? '17';
  const tercero = Math.floor(siguiente() * 6);
  return conVerificador(`${provincia}${tercero}${digitos(siguiente, 6)}`, '', validarCedula);
}

/** RUC de sociedad privada (tercer dígito 9) terminado en 001. */
function rucAleatorio(semilla: number): string {
  const siguiente = aleatorio(semilla);
  const provincia = PROVINCIAS[Math.floor(siguiente() * PROVINCIAS.length)] ?? '17';
  return conVerificador(`${provincia}9${digitos(siguiente, 6)}`, '001', validarRuc);
}

// Las aseguradoras con las que trabaja Oasis (PRODUCT_BACKLOG §1.2). Sus RUC son generados con
// verificador válido; la demostración no los usa fuera del sistema.
// ponytail: sustituir por los RUC reales al cargar los datos de la empresa.
const ASEGURADORAS = [
  'Aseguradora del Sur',
  'Seguros Unidos',
  'Sweaden Seguros',
  'Interoceánica',
  'Prestasalud',
  'Ecuasanitas',
].map((nombre, indice) => ({ nombre, ruc: rucAleatorio(9001 + indice) }));

const NOMBRES = [
  ['María Fernanda', 'Cabrera Rosero'],
  ['Andrea Paola', 'Mejía Tapia'],
  ['Jorge Luis', 'Narváez Guevara'],
  ['Gabriela Estefanía', 'Calderón Ruiz'],
  ['Santiago Javier', 'Ortiz Benítez'],
  ['Daniela Alejandra', 'Pozo Cevallos'],
  ['Luis Fernando', 'Almeida Játiva'],
  ['Karla Michelle', 'Zambrano Loor'],
  ['Pablo Esteban', 'Troya Andrade'],
  ['Verónica Isabel', 'Guerrón Salas'],
  ['Marco Antonio', 'Yánez Pinto'],
  ['Cristina Elizabeth', 'Bravo Terán'],
  ['Henry Patricio', 'Chiriboga Ayala'],
  ['Sofía Valentina', 'Jaramillo Cueva'],
  ['Édison Raúl', 'Quishpe Toapanta'],
  ['Mónica Alexandra', 'Salazar Egas'],
] as const;

const EMPRESAS = [
  ['Distribuidora Andina de Alimentos S.A.', 'ventas@distandina.com.ec'],
  ['Constructora Quitumbe Cía. Ltda.', 'gerencia@quitumbe.com.ec'],
  ['Transportes Pichincha S.A.', 'flota@transpichincha.com.ec'],
  ['Servicios Tecnológicos Cotopaxi S.A.', 'admin@sertec-cotopaxi.com.ec'],
] as const;

function sinAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// 16 personas y 4 empresas; la primera es la cuenta de demostración `cliente@oasis.com`.
const CLIENTES: ClienteSemilla[] = [
  ...NOMBRES.map(([nombres, apellidos], i): ClienteSemilla => {
    const [primero = ''] = nombres.split(' ');
    const [apellido = ''] = apellidos.split(' ');
    return {
      tipoIdentificacion: 'CEDULA',
      identificacion: i === 0 ? '1710034065' : cedulaAleatoria(1000 + i),
      nombres,
      apellidos,
      email: `${sinAcentos(primero)}.${sinAcentos(apellido)}@correo.ec`,
      telefono: `+59398${digitos(aleatorio(2000 + i), 7)}`,
    };
  }),
  ...EMPRESAS.map(([razonSocial, email], i): ClienteSemilla => ({
    tipoIdentificacion: 'RUC',
    identificacion: rucAleatorio(3000 + i),
    razonSocial,
    email,
    telefono: `+5932${digitos(aleatorio(4000 + i), 7)}`,
  })),
];

type EstadoPagoSemilla = 'REGISTRADO' | 'VALIDADO' | 'RECHAZADO';

interface PagoSemilla {
  referencia: string;
  monto: string;
  fechaPago: string;
  metodo: 'TRANSFERENCIA' | 'DEPOSITO' | 'EFECTIVO' | 'TARJETA' | 'DEBITO_BANCARIO';
  estado: EstadoPagoSemilla;
  motivoRechazo?: string;
  nota?: string;
  /** HU-17: el cliente reportó el pago con su comprobante. */
  reportadoPorCliente?: boolean;
}

interface PolizaSemilla {
  numero: string;
  cliente: string;
  aseguradora: string;
  ramo: string;
  prima: string;
  cuotas: number;
  inicio: string;
  fin: string;
  estado: 'VIGENTE' | 'VENCIDA' | 'CANCELADA';
  cobertura: string;
  condiciones: string;
  pagos: PagoSemilla[];
}

type Ramo = (typeof RAMOS)[number]['codigo'];

interface Plantilla {
  /** Índice en CLIENTES y en ASEGURADORAS. */
  cliente: number;
  aseguradora: number;
  ramo: Ramo;
  prefijo: string;
  prima: string;
  cuotas: number;
  mesesAtras: number;
  estado?: PolizaSemilla['estado'];
  /** Cuotas ya vencidas que se dejan sin pagar (mora). */
  mora?: number;
  /** Pago reportado por el cliente y aún por validar. */
  porValidar?: boolean;
  rechazado?: boolean;
  metodo?: PagoSemilla['metodo'];
}

const COBERTURAS: Record<Ramo, [string, string]> = {
  VIDA: [
    'Muerte por cualquier causa e invalidez total permanente',
    'Carencia de 90 días para enfermedad grave.',
  ],
  ASISTENCIA_MEDICA: [
    'Consulta, emergencias, hospitalización y medicinas',
    'Red de clínicas en convenio; copago del 20 %.',
  ],
  VEHICULOS: [
    'Daños materiales, responsabilidad civil y robo total',
    'Deducible del 10 % en daños.',
  ],
  EQUIPOS_ELECTRONICOS: [
    'Rotura accidental y hurto de equipos electrónicos',
    'Cobertura en las oficinas declaradas; deducible del 5 %.',
  ],
  AEREO_DRONES: [
    'Responsabilidad civil y daños al dron',
    'Operación dentro de las zonas autorizadas por la DGAC.',
  ],
  EQUIPOS_MAQUINARIA: [
    'Daños por accidente a maquinaria pesada',
    'Deducible del 8 %; mantenimiento al día.',
  ],
};

/**
 * Cartera de demostración: cada póliza cuenta una situación distinta (al día, con mora, con un
 * pago por validar, con un rechazo, vencida y cancelada). Aseguradoras: 0 Sur, 1 Unidos,
 * 2 Sweaden, 3 Interoceánica, 4 Prestasalud, 5 Ecuasanitas (las dos últimas, solo asistencia médica).
 */
const PLANTILLAS: Plantilla[] = [
  {
    cliente: 0,
    aseguradora: 0,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '1036.80',
    cuotas: 12,
    mesesAtras: 2,
    mora: 1,
    porValidar: true,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 0,
    aseguradora: 2,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '510.00',
    cuotas: 12,
    mesesAtras: 5,
  },
  {
    cliente: 1,
    aseguradora: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '960.00',
    cuotas: 12,
    mesesAtras: 3,
  },
  {
    cliente: 1,
    aseguradora: 0,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '1188.00',
    cuotas: 12,
    mesesAtras: 4,
  },
  {
    cliente: 2,
    aseguradora: 1,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '864.00',
    cuotas: 12,
    mesesAtras: 5,
    mora: 2,
  },
  {
    cliente: 3,
    aseguradora: 2,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '420.00',
    cuotas: 12,
    mesesAtras: 6,
  },
  {
    cliente: 4,
    aseguradora: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '1320.00',
    cuotas: 12,
    mesesAtras: 2,
    porValidar: true,
  },
  {
    cliente: 4,
    aseguradora: 3,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '720.00',
    cuotas: 4,
    mesesAtras: 7,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 5,
    aseguradora: 0,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '540.00',
    cuotas: 12,
    mesesAtras: 8,
  },
  {
    cliente: 6,
    aseguradora: 2,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '1050.00',
    cuotas: 6,
    mesesAtras: 3,
    rechazado: true,
  },
  {
    cliente: 7,
    aseguradora: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '780.00',
    cuotas: 12,
    mesesAtras: 4,
  },
  {
    cliente: 8,
    aseguradora: 1,
    ramo: 'AEREO_DRONES',
    prefijo: 'DRN',
    prima: '640.00',
    cuotas: 2,
    mesesAtras: 1,
    metodo: 'TARJETA',
  },
  {
    cliente: 9,
    aseguradora: 3,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '930.00',
    cuotas: 6,
    mesesAtras: 5,
    mora: 1,
  },
  {
    cliente: 10,
    aseguradora: 0,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '360.00',
    cuotas: 12,
    mesesAtras: 9,
  },
  {
    cliente: 11,
    aseguradora: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '1140.00',
    cuotas: 12,
    mesesAtras: 2,
  },
  {
    cliente: 12,
    aseguradora: 2,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '804.00',
    cuotas: 12,
    mesesAtras: 6,
    porValidar: true,
  },
  {
    cliente: 13,
    aseguradora: 1,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '480.00',
    cuotas: 12,
    mesesAtras: 3,
  },
  {
    cliente: 14,
    aseguradora: 3,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '690.00',
    cuotas: 1,
    mesesAtras: 14,
    estado: 'VENCIDA',
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 15,
    aseguradora: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '900.00',
    cuotas: 12,
    mesesAtras: 7,
    mora: 3,
  },
  {
    cliente: 16,
    aseguradora: 0,
    ramo: 'EQUIPOS_MAQUINARIA',
    prefijo: 'MAQ',
    prima: '4800.00',
    cuotas: 6,
    mesesAtras: 4,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 16,
    aseguradora: 2,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '2640.00',
    cuotas: 12,
    mesesAtras: 5,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 17,
    aseguradora: 1,
    ramo: 'EQUIPOS_MAQUINARIA',
    prefijo: 'MAQ',
    prima: '7200.00',
    cuotas: 6,
    mesesAtras: 3,
    mora: 1,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 18,
    aseguradora: 3,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '5400.00',
    cuotas: 12,
    mesesAtras: 6,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 18,
    aseguradora: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '6120.00',
    cuotas: 12,
    mesesAtras: 2,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 19,
    aseguradora: 2,
    ramo: 'EQUIPOS_ELECTRONICOS',
    prefijo: 'EQP',
    prima: '1860.00',
    cuotas: 4,
    mesesAtras: 2,
    porValidar: true,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 19,
    aseguradora: 0,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '1500.00',
    cuotas: 12,
    mesesAtras: 19,
    estado: 'CANCELADA',
  },
];

function polizaDesde(plantilla: Plantilla, indice: number): PolizaSemilla {
  const inicio = mesAtras(plantilla.mesesAtras);
  const plan = proponerPlanCuotas(plantilla.prima, plantilla.cuotas, inicio);
  const numero = `${plantilla.prefijo}-${inicio.slice(0, 4)}-${String(2001 + indice).padStart(5, '0')}`;
  const metodo = plantilla.metodo ?? 'DEBITO_BANCARIO';

  // Se pagan las cuotas ya vencidas menos la mora; una póliza cancelada no recibe pagos.
  const vencidas = plan.filter((cuota) => cuota.fechaVencimiento <= HOY).length;
  const pagadas =
    plantilla.estado === 'CANCELADA' ? 0 : Math.max(vencidas - (plantilla.mora ?? 0), 0);
  const pagos: PagoSemilla[] = plan.slice(0, pagadas).map((cuota) => ({
    referencia: `${metodo.slice(0, 3)}-${numero}-${cuota.numero}`,
    monto: cuota.valor,
    fechaPago: cuota.fechaVencimiento,
    metodo,
    estado: 'VALIDADO',
  }));

  const siguiente = plan[pagadas];
  if (siguiente && plantilla.porValidar) {
    pagos.push({
      referencia: `TRF-${numero}-${siguiente.numero}`,
      monto: siguiente.valor,
      fechaPago: HOY,
      metodo: 'TRANSFERENCIA',
      estado: 'REGISTRADO',
      reportadoPorCliente: true,
    });
  }
  if (plantilla.rechazado) {
    pagos.push({
      referencia: `DEP-${numero}-R`,
      monto: plan[0]?.valor ?? plantilla.prima,
      fechaPago: plan[0]?.fechaVencimiento ?? inicio,
      metodo: 'DEPOSITO',
      estado: 'RECHAZADO',
      motivoRechazo: 'El comprobante no coincide con el monto depositado.',
    });
  }

  const [cobertura, condiciones] = COBERTURAS[plantilla.ramo];
  return {
    numero,
    cliente: CLIENTES[plantilla.cliente]?.identificacion ?? '',
    aseguradora: ASEGURADORAS[plantilla.aseguradora]?.ruc ?? '',
    ramo: plantilla.ramo,
    prima: plantilla.prima,
    cuotas: plantilla.cuotas,
    inicio,
    fin: finDeAnio(inicio),
    estado: plantilla.estado ?? 'VIGENTE',
    cobertura,
    condiciones,
    pagos,
  };
}

const POLIZAS: PolizaSemilla[] = PLANTILLAS.map(polizaDesde);

async function sembrarCatalogo(): Promise<void> {
  // Catálogos: `upsert` por código para que el seed sea idempotente.
  for (const ramo of RAMOS) {
    await prisma.ramo.upsert({
      where: { codigo: ramo.codigo },
      update: { nombre: ramo.nombre },
      create: ramo,
    });
  }
  for (const metodo of METODOS_PAGO) {
    await prisma.metodoPago.upsert({
      where: { codigo: metodo.codigo },
      update: { nombre: metodo.nombre },
      create: metodo,
    });
  }
  for (const aseguradora of ASEGURADORAS) {
    await prisma.aseguradora.upsert({
      where: { ruc: aseguradora.ruc },
      update: { nombre: aseguradora.nombre },
      create: aseguradora,
    });
  }
}

async function sembrarCliente(datos: ClienteSemilla) {
  const campos = {
    nombres: datos.nombres ?? null,
    apellidos: datos.apellidos ?? null,
    razonSocial: datos.razonSocial ?? null,
    email: datos.email,
    telefono: datos.telefono ?? null,
  };
  // D8: la búsqueda compara cada palabra contra esta copia normalizada.
  const busqueda = textoDeBusqueda({ ...campos, identificacion: datos.identificacion });
  return prisma.cliente.upsert({
    where: { identificacion: datos.identificacion },
    update: { ...campos, busqueda },
    create: {
      tipoPersona: datos.razonSocial ? 'JURIDICA' : 'NATURAL',
      tipoIdentificacion: datos.tipoIdentificacion,
      identificacion: datos.identificacion,
      ...campos,
      busqueda,
    },
  });
}

async function sembrarPoliza(
  datos: PolizaSemilla,
  clienteId: string,
  aseguradoraId: string,
  ramoId: string,
) {
  const existente = await prisma.poliza.findUnique({ where: { numero: datos.numero } });
  if (existente) return existente;

  // D12: mismo plan que propone el API, con las cuotas vencidas ya marcadas como el cron.
  const plan = proponerPlanCuotas(datos.prima, datos.cuotas, datos.inicio);
  return prisma.poliza.create({
    data: {
      numero: datos.numero,
      clienteId,
      aseguradoraId,
      ramoId,
      primaTotal: datos.prima,
      fechaInicio: aFecha(datos.inicio),
      fechaFin: aFecha(datos.fin),
      estado: datos.estado,
      cobertura: datos.cobertura,
      condiciones: datos.condiciones,
      cuotas: {
        create: plan.map((cuota) => ({
          numero: cuota.numero,
          valor: cuota.valor,
          fechaVencimiento: aFecha(cuota.fechaVencimiento),
          estado: cuota.fechaVencimiento < HOY ? 'VENCIDA' : 'PENDIENTE',
        })),
      },
    },
  });
}

/** HU-36 (D11): reparte el pago entre las cuotas pendientes, igual que `ValidarPagoUseCase`. */
async function aplicarPago(
  tx: Prisma.TransactionClient,
  pagoId: string,
  polizaId: string,
  monto: string,
): Promise<void> {
  const cuotas = await tx.cuota.findMany({ where: { polizaId } });
  const aplicables: CuotaAplicable[] = cuotas.map((cuota) => ({
    id: cuota.id,
    numero: cuota.numero,
    valor: cuota.valor.toFixed(2),
    valorPagado: cuota.valorPagado.toFixed(2),
    fechaVencimiento: cuota.fechaVencimiento.toISOString().slice(0, 10),
    estado: cuota.estado,
  }));

  const resultado = aplicarPagoACuotas(aplicables, monto, HOY);
  await tx.aplicacionPago.createMany({
    data: resultado.aplicaciones.map((aplicacion) => ({ pagoId, polizaId, ...aplicacion })),
  });
  for (const cuota of resultado.cuotas) {
    await tx.cuota.update({
      where: { id: cuota.id },
      data: { valorPagado: cuota.valorPagado, estado: cuota.estado },
    });
  }
}

/** Recibo PENDIENTE_ANCLAJE: el worker lo ancla al arrancar con `pnpm dev`. */
async function crearRecibo(
  tx: Prisma.TransactionClient,
  datos: { pagoId: string; numeroPoliza: string; monto: string; fechaPago: string },
): Promise<void> {
  if (!CONTRACT_ADDRESS) return;

  const id = cripto.generarId();
  const codigo = cripto.generarCodigo();
  const sal = cripto.generarSal();
  const emitidoEn = new Date(`${datos.fechaPago}T15:20:00.000Z`).toISOString();
  const payload: PayloadRecibo = {
    codigo,
    pagoId: datos.pagoId,
    numeroPoliza: datos.numeroPoliza,
    monto: datos.monto,
    moneda: 'USD',
    fechaPago: datos.fechaPago,
    emitidoEn,
  };
  const payloadCanonico = serializarCanonico(payload);
  const hashRecibo = hasher.hashRecibo(payloadCanonico, sal);

  await tx.recibo.create({
    data: {
      id,
      codigo,
      pagoId: datos.pagoId,
      idOnchain: hasher.hashTexto(id),
      hashRecibo: hashRecibo.hash,
      sal: hashRecibo.sal,
      payloadCanonico,
      chainId: CHAIN_ID,
      contractAddress: CONTRACT_ADDRESS,
      creadoEn: new Date(emitidoEn),
    },
  });
}

async function sembrarPagos(
  poliza: { id: string; numero: string },
  pagos: PagoSemilla[],
  usuarioOperadorId: string,
  usuarioClienteId: string,
): Promise<void> {
  for (const datos of pagos) {
    const existente = await prisma.pago.findUnique({
      where: {
        polizaId_referencia: { polizaId: poliza.id, referencia: datos.referencia },
      },
    });
    if (existente) continue;

    const metodo = await prisma.metodoPago.findUniqueOrThrow({
      where: { codigo: datos.metodo },
    });
    // Sin contrato desplegado no se puede emitir recibo: el pago queda por validar.
    const validado = datos.estado === 'VALIDADO' && Boolean(CONTRACT_ADDRESS);
    const estado: EstadoPagoSemilla =
      datos.estado === 'VALIDADO' && !validado ? 'REGISTRADO' : datos.estado;
    const validadoEn = validado ? new Date(`${datos.fechaPago}T15:20:00.000Z`) : null;
    const rechazadoEn =
      estado === 'RECHAZADO' ? new Date(`${datos.fechaPago}T16:40:00.000Z`) : null;

    await prisma.$transaction(async (tx) => {
      const pago = await tx.pago.create({
        data: {
          polizaId: poliza.id,
          monto: datos.monto,
          fechaPago: aFecha(datos.fechaPago),
          metodoPagoId: metodo.id,
          referencia: datos.referencia,
          estado,
          registradoPorId: datos.reportadoPorCliente ? usuarioClienteId : usuarioOperadorId,
          validadoPorId: validado ? usuarioOperadorId : null,
          validadoEn,
          rechazadoPorId: estado === 'RECHAZADO' ? usuarioOperadorId : null,
          rechazadoEn,
          motivoRechazo: estado === 'RECHAZADO' ? (datos.motivoRechazo ?? null) : null,
          nota: datos.nota ?? null,
        },
      });
      if (validado) {
        await aplicarPago(tx, pago.id, poliza.id, datos.monto);
        await crearRecibo(tx, {
          pagoId: pago.id,
          numeroPoliza: poliza.numero,
          monto: datos.monto,
          fechaPago: datos.fechaPago,
        });
      }
    });
  }
}

/** HU-45: unas pocas entradas para que la bitácora no arranque vacía en la demo. */
async function sembrarBitacora(ids: {
  adminId: string;
  operadorId: string;
  clienteId: string;
  primerPagoValidadoId?: string;
  pagoRechazadoId?: string;
}): Promise<void> {
  if ((await prisma.bitacoraAuditoria.count()) > 0) return;

  await prisma.bitacoraAuditoria.createMany({
    data: [
      {
        usuarioId: ids.operadorId,
        accion: 'INICIAR_SESION',
        entidad: 'Usuario',
        entidadId: ids.operadorId,
        ip: '190.95.7.21',
        detalle: { email: 'operador@oasis.com' },
      },
      {
        usuarioId: ids.operadorId,
        accion: 'CREAR',
        entidad: 'Cliente',
        entidadId: ids.clienteId,
        ip: '190.95.7.21',
        detalle: { identificacion: '1710034065' },
      },
      ...(ids.primerPagoValidadoId
        ? [
            {
              usuarioId: ids.operadorId,
              accion: 'VALIDAR',
              entidad: 'Pago',
              entidadId: ids.primerPagoValidadoId,
              ip: '190.95.7.21',
              detalle: { monto: '86.40' },
            },
          ]
        : []),
      ...(ids.pagoRechazadoId
        ? [
            {
              usuarioId: ids.operadorId,
              accion: 'RECHAZAR',
              entidad: 'Pago',
              entidadId: ids.pagoRechazadoId,
              ip: '190.95.7.21',
              detalle: { motivo: 'El comprobante no coincide con el monto depositado.' },
            },
          ]
        : []),
      {
        usuarioId: ids.adminId,
        accion: 'INICIAR_SESION',
        entidad: 'Usuario',
        entidadId: ids.adminId,
        ip: '190.95.7.22',
        detalle: { email: ADMIN_EMAIL },
      },
    ],
  });
}

async function main() {
  const admin = await prisma.usuario.upsert({
    where: { email: ADMIN_EMAIL },
    update: {},
    create: {
      email: ADMIN_EMAIL,
      passwordHash: await hash(claveDeSeed('SEED_ADMIN_PASSWORD')),
      nombre: 'Verónica Salazar Ponce',
      rol: 'ADMIN',
    },
  });

  const operador = await prisma.usuario.upsert({
    where: { email: 'operador@oasis.com' },
    update: {},
    create: {
      email: 'operador@oasis.com',
      passwordHash: await hash(claveDeSeed('SEED_OPERADOR_PASSWORD')),
      nombre: 'Diego Andrade Molina',
      rol: 'OPERADOR',
    },
  });

  await sembrarCatalogo();

  // Todas las cuentas de cliente comparten la clave de seed; la primera es `cliente@oasis.com`.
  const claveCliente = await hash(claveDeSeed('SEED_CLIENTE_PASSWORD'));
  const clientes = new Map<string, { id: string; usuarioId: string }>();
  for (const [indice, datos] of CLIENTES.entries()) {
    const cliente = await sembrarCliente(datos);
    const email = indice === 0 ? 'cliente@oasis.com' : datos.email;
    const usuario = await prisma.usuario.upsert({
      where: { email },
      // Sin política aceptada, el guard de D4 mandaría a las e2e de sprints anteriores a aceptarla.
      update: { politicaVersion: POLITICA_DATOS_VERSION, politicaAceptadaEn: FECHA_POLITICA },
      create: {
        email,
        passwordHash: claveCliente,
        nombre: datos.razonSocial ?? `${datos.nombres} ${datos.apellidos}`,
        rol: 'CLIENTE',
        clienteId: cliente.id,
        debeCambiarContrasena: false,
        politicaVersion: POLITICA_DATOS_VERSION,
        politicaAceptadaEn: FECHA_POLITICA,
      },
    });
    clientes.set(datos.identificacion, { id: cliente.id, usuarioId: usuario.id });
  }

  const aseguradoras = new Map<string, { id: string }>();
  for (const aseguradora of await prisma.aseguradora.findMany()) {
    aseguradoras.set(aseguradora.ruc, aseguradora);
  }
  const ramos = new Map<string, { id: string }>();
  for (const ramo of await prisma.ramo.findMany()) {
    ramos.set(ramo.codigo, ramo);
  }

  let pagosValidados = 0;
  let pagosRechazados = 0;
  let primerPagoValidadoId: string | undefined;
  let pagoRechazadoId: string | undefined;

  for (const datos of POLIZAS) {
    const cliente = clientes.get(datos.cliente);
    const aseguradora = aseguradoras.get(datos.aseguradora);
    const ramo = ramos.get(datos.ramo);
    if (!cliente || !aseguradora || !ramo) {
      throw new Error(`Faltan datos de referencia para la póliza ${datos.numero}`);
    }

    const poliza = await sembrarPoliza(datos, cliente.id, aseguradora.id, ramo.id);
    await sembrarPagos(poliza, datos.pagos, operador.id, cliente.usuarioId);

    const validados = await prisma.pago.findMany({
      where: { polizaId: poliza.id, estado: 'VALIDADO' },
      select: { id: true, monto: true },
      orderBy: { fechaPago: 'asc' },
    });
    pagosValidados += validados.length;
    const rechazados = await prisma.pago.findMany({
      where: { polizaId: poliza.id, estado: 'RECHAZADO' },
      select: { id: true },
    });
    pagosRechazados += rechazados.length;
    primerPagoValidadoId ??= validados[0]?.id;
    pagoRechazadoId ??= rechazados[0]?.id;

    const pagado =
      aCentavos(datos.prima) -
      validados.reduce((total, pago) => total + aCentavos(pago.monto.toFixed(2)), 0);
    console.log(
      `  ${datos.numero}  ${datos.estado.padEnd(9)}  ${datos.cliente}  saldo USD ${aMonto(pagado).padStart(8)}`,
    );
  }

  await sembrarBitacora({
    adminId: admin.id,
    operadorId: operador.id,
    clienteId: clientes.get('1710034065')?.id ?? '',
    primerPagoValidadoId,
    pagoRechazadoId,
  });

  const totalClientes = await prisma.cliente.count();
  const totalPolizas = await prisma.poliza.count();
  const totalRecibos = await prisma.recibo.count();

  console.log('Seed completado:');
  console.log(`  ADMIN     ${ADMIN_EMAIL}     / ${claveDeSeed('SEED_ADMIN_PASSWORD')}`);
  console.log(`  OPERADOR  operador@oasis.com  / ${claveDeSeed('SEED_OPERADOR_PASSWORD')}`);
  console.log(`  CLIENTE   cliente@oasis.com   / ${claveDeSeed('SEED_CLIENTE_PASSWORD')}`);
  console.log(
    `  Catálogo: ${RAMOS.length} ramos, ${METODOS_PAGO.length} métodos, ${ASEGURADORAS.length} aseguradoras`,
  );
  console.log(
    `  Cartera: ${totalClientes} clientes, ${totalPolizas} pólizas, ${pagosValidados} pagos validados, ${pagosRechazados} rechazados, ${totalRecibos} recibos`,
  );
  if (!CONTRACT_ADDRESS) {
    console.warn(
      '  Aviso: CONTRACT_ADDRESS no está definido; los pagos quedaron REGISTRADOS y sin recibo. ' +
        'Ejecuta `pnpm dev:chain` y vuelve a sembrar.',
    );
  }
}

main()
  .catch((error) => {
    console.error('Seed falló:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
