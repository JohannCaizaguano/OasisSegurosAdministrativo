import { hash } from 'argon2';
import { config as cargarEnv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  aplicarPagoACuotas,
  fechaEnGuayaquil,
  POLITICA_DATOS_VERSION,
  proponerPlanCuotas,
  sumarMesesRecortando,
  validarCedula,
  validarRuc,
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

/**
 * Seed realista de Oasis Seguros (demostración y operación previa a la carga de Excel reales).
 *
 * No reemplaza a `prisma/seed.ts` (usado por las pruebas automatizadas de v1.0.0).
 * Ejecución:
 *   pnpm --filter @oasis/api exec tsx prisma/seed-oasis.ts
 */

cargarEnv({ path: ['.env', '../../.env'], quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('Falta DATABASE_URL para ejecutar seed-oasis.ts');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const NODE_ENV = process.env.NODE_ENV ?? 'development';

function leerTexto(variable: string): string | undefined {
  const valor = process.env[variable];
  return valor !== undefined && valor.trim().length > 0 ? valor.trim() : undefined;
}

const CLAVES_POR_DEFECTO = {
  SEED_ADMIN_PASSWORD: 'Admin.Oasis1',
  SEED_OPERADOR_PASSWORD: 'Operador.Oasis1',
  SEED_CLIENTE_PASSWORD: 'Cliente.Oasis1',
} as const;

function claveDeSeed(variable: keyof typeof CLAVES_POR_DEFECTO): string {
  const valor = leerTexto(variable);
  const porDefecto: string = CLAVES_POR_DEFECTO[variable];
  if (NODE_ENV === 'production' && (valor === undefined || valor === porDefecto)) {
    throw new Error(
      `No se permite sembrar en producción con la contraseña por defecto: defina ${variable}.`,
    );
  }
  return valor ?? porDefecto;
}

// ---------------------------------------------------------------------------
// 1. Personal real de Oasis Seguros (Quito, 4 integrantes)
// ---------------------------------------------------------------------------
const PERSONAL_OASIS = [
  {
    email: 'jose.khipo@oasisseguros.ec',
    nombre: 'José Khipo',
    cargo: 'Gerente General',
    rol: 'ADMIN' as const,
    claveVar: 'SEED_ADMIN_PASSWORD' as const,
  },
  {
    email: 'carlos.khipo@oasisseguros.ec',
    nombre: 'Carlos Khipo',
    cargo: 'Coordinador Administrativo',
    rol: 'ADMIN' as const,
    claveVar: 'SEED_ADMIN_PASSWORD' as const,
  },
  {
    email: 'marisol.khipo@oasisseguros.ec',
    nombre: 'Marisol Khipo',
    cargo: 'Coordinadora Comercial',
    rol: 'OPERADOR' as const,
    claveVar: 'SEED_OPERADOR_PASSWORD' as const,
  },
  {
    email: 'irma.casco@oasisseguros.ec',
    nombre: 'Irma Casco',
    cargo: 'Ejecutiva Comercial',
    rol: 'OPERADOR' as const,
    claveVar: 'SEED_OPERADOR_PASSWORD' as const,
  },
] as const;

// ---------------------------------------------------------------------------
// 2. Catálogos reales de Oasis Seguros
// ---------------------------------------------------------------------------
const RAMOS = [
  { codigo: 'VIDA', nombre: 'Vida' },
  { codigo: 'ASISTENCIA_MEDICA', nombre: 'Asistencia médica' },
  { codigo: 'VEHICULOS', nombre: 'Vehículos' },
  { codigo: 'EQUIPOS_ELECTRONICOS', nombre: 'Equipos electrónicos' },
  { codigo: 'AEREO_DRONES', nombre: 'Aéreo (drones)' },
  { codigo: 'EQUIPOS_MAQUINARIA', nombre: 'Equipos y maquinaria' },
] as const;

type CodigoRamo = (typeof RAMOS)[number]['codigo'];

const METODOS_PAGO = [
  { codigo: 'DEBITO_BANCARIO', nombre: 'Débito bancario' },
  { codigo: 'TRANSFERENCIA', nombre: 'Transferencia' },
  { codigo: 'DEPOSITO', nombre: 'Depósito' },
  { codigo: 'EFECTIVO', nombre: 'Efectivo' },
  { codigo: 'TARJETA', nombre: 'Tarjeta' },
] as const;

type CodigoMetodo = (typeof METODOS_PAGO)[number]['codigo'];

const cripto = new NodeCriptoAdapter();
const hasher = new ViemHasherRecibosAdapter();
const CHAIN_ID = Number(leerTexto('CHAIN_ID') ?? '31337');
const CONTRACT_ADDRESS = leerTexto('CONTRACT_ADDRESS');

const HOY = fechaEnGuayaquil(new Date());
const ANIO_ACTUAL = Number(HOY.slice(0, 4));
const PRIMER_DIA_MES = `${HOY.slice(0, 7)}-01`;
const aFecha = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const FECHA_POLITICA = aFecha('2026-11-02');

function mesRelativo(meses: number, dia = 1): string {
  return `${sumarMesesRecortando(PRIMER_DIA_MES, meses).slice(0, 8)}${String(dia).padStart(2, '0')}`;
}

function finDeAnio(inicio: string): string {
  const fin = aFecha(sumarMesesRecortando(inicio, 12));
  fin.setUTCDate(fin.getUTCDate() - 1);
  return fin.toISOString().slice(0, 10);
}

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

const PROVINCIAS = ['17', '17', '17', '17', '06', '18', '01', '09', '10', '05'];

function conVerificador(base: string, sufijo: string, esValido: (v: string) => boolean): string {
  for (let d = 0; d < 10; d++) {
    const candidato = `${base}${d}${sufijo}`;
    if (esValido(candidato)) return candidato;
  }
  throw new Error(`No hay dígito verificador válido para ${base}`);
}

function digitos(sig: () => number, n: number): string {
  return Array.from({ length: n }, () => Math.floor(sig() * 10)).join('');
}

function cedulaValida(semilla: number): string {
  const sig = aleatorio(semilla);
  const prov = PROVINCIAS[Math.floor(sig() * PROVINCIAS.length)] ?? '17';
  const tercero = Math.floor(sig() * 6);
  return conVerificador(`${prov}${tercero}${digitos(sig, 6)}`, '', validarCedula);
}

function rucValido(semilla: number): string {
  const sig = aleatorio(semilla);
  const prov = PROVINCIAS[Math.floor(sig() * PROVINCIAS.length)] ?? '17';
  return conVerificador(`${prov}9${digitos(sig, 6)}`, '001', validarRuc);
}

function sinAcentos(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// 6 aseguradoras reales con las que opera Oasis Seguros
const ASEGURADORAS = [
  'Aseguradora del Sur',
  'Seguros Unidos',
  'Sweaden Seguros',
  'Interoceánica',
  'Prestasalud',
  'Ecuasanitas',
].map((nombre, i) => ({ nombre, ruc: rucValido(9101 + i) }));

// ---------------------------------------------------------------------------
// 3. Cartera equilibrada: 24 clientes (18 personas naturales + 6 empresas)
// ---------------------------------------------------------------------------
interface ClienteSemilla {
  tipoIdentificacion: 'CEDULA' | 'RUC';
  identificacion: string;
  nombres?: string;
  apellidos?: string;
  razonSocial?: string;
  email: string;
  telefono: string;
}

const PERSONAS_NATURALES = [
  ['Patricio Fernando', 'Molina Paredes'],
  ['Lorena Elizabeth', 'Vargas Espinoza'],
  ['Cristian Eduardo', 'Hidalgo Moreno'],
  ['Tatiana Carolina', 'Pazmiño León'],
  ['Esteban Alejandro', 'Cárdenas Naranjo'],
  ['Verónica Alexandra', 'Proaño Villacís'],
  ['Mauricio Javier', 'Robalino Guevara'],
  ['Gabriela Fernanda', 'Chávez Romero'],
  ['Diego Sebastián', 'Carrera Benalcázar'],
  ['Paulina Mercedes', 'Sánchez Velasco'],
  ['Andrés Felipe', 'Zurita Cevallos'],
  ['Natalia Sofía', 'Bautista Andrade'],
  ['Juan Carlos', 'Toscano Herrera'],
  ['Silvana Paola', 'Grijalva Salazar'],
  ['Fabián Enrique', 'Lozada Quintero'],
  ['karina Valeria', 'Oña Guayasamín'],
  ['Roberto Danilo', 'Cevallos Tapia'],
  ['Camila Alejandra', 'Núñez Córdova'],
] as const;

const EMPRESAS_CLIENTES = [
  ['Agroindustrial Sierra Verde S.A.', 'finanzas@sierraverde.com.ec'],
  ['Constructora Valle Alto Cía. Ltda.', 'contabilidad@vallealto.com.ec'],
  ['Logística y Transporte Andino S.A.', 'operaciones@logiandino.com.ec'],
  ['Clínica Dental Quito Norte S.A.', 'administracion@dentalquitonorte.ec'],
  ['TecnoDrones Ecuador Cía. Ltda.', 'gerencia@tecnodrones.ec'],
  ['Importadora Industrial Chimborazo S.A.', 'tesoreria@impchimborazo.com.ec'],
] as const;

const CLIENTES: ClienteSemilla[] = [
  ...PERSONAS_NATURALES.map(([nombresRaw, apellidos], i): ClienteSemilla => {
    const nombres = nombresRaw.charAt(0).toUpperCase() + nombresRaw.slice(1);
    const [p1 = ''] = nombres.split(' ');
    const [a1 = ''] = apellidos.split(' ');
    return {
      tipoIdentificacion: 'CEDULA',
      identificacion: cedulaValida(5100 + i),
      nombres,
      apellidos,
      email: `${sinAcentos(p1)}.${sinAcentos(a1)}@correo.ec`,
      telefono: `+5939${8 + (i % 2)}${digitos(aleatorio(6100 + i), 7)}`,
    };
  }),
  ...EMPRESAS_CLIENTES.map(([razonSocial, email], i): ClienteSemilla => ({
    tipoIdentificacion: 'RUC',
    identificacion: rucValido(7100 + i),
    razonSocial,
    email,
    telefono: `+5932${digitos(aleatorio(8100 + i), 7)}`,
  })),
];

// ---------------------------------------------------------------------------
// 4. Coberturas y condiciones realistas por ramo
// ---------------------------------------------------------------------------
const COBERTURAS: Record<CodigoRamo, readonly [string, string]> = {
  VIDA: [
    'Fallecimiento por cualquier causa hasta USD 50 000; muerte accidental doble indemnización; incapacidad total y permanente.',
    'Vigencia anual renovable. Período de gracia de 30 días. Exclusión por suicidio durante el primer año de vigencia.',
  ],
  ASISTENCIA_MEDICA: [
    'Hospitalización, cirugía, consultas externas y emergencias hasta USD 30 000 anuales en red hospitalaria nacional.',
    'Copago del 20 % en consultas ambulatorias; deducible anual de USD 150. Carencia de 30 días para enfermedades no accidentales.',
  ],
  VEHICULOS: [
    'Todo riesgo vehicular: choque, vuelco, robo total o parcial, responsabilidad civil hasta USD 25 000 y asistencia vial 24/7.',
    'Deducible del 10 % del valor del siniestro, mínimo 1 % del valor asegurado. Rastreo satelital obligatorio en unidades > USD 20 000.',
  ],
  EQUIPOS_ELECTRONICOS: [
    'Cobertura contra daños materiales súbitos e imprevistos, variación de voltaje y robo con fractura para equipos de oficina y servidores.',
    'Deducible del 10 % del reclamo, mínimo USD 200. Excluye desgaste normal y fallas cubiertas por garantía de fábrica.',
  ],
  AEREO_DRONES: [
    'Casco aéreo para aeronaves no tripuladas (drones agrícolas y de fotogrametría) y responsabilidad civil frente a terceros hasta USD 50 000.',
    'Operación exclusiva por piloto con credencial DGAC vigente. Deducible del 15 % por pérdida total o parcial en vuelo.',
  ],
  EQUIPOS_MAQUINARIA: [
    'Rotura de maquinaria y equipo contratista en obra o tránsito local contra incendio, vuelco, colisión e impericia.',
    'Deducible del 10 % del valor del siniestro, mínimo USD 500. Requiere bitácora de mantenimiento preventivo vigente.',
  ],
};

// ---------------------------------------------------------------------------
// 5. 32 pólizas distribuidas según la cartera real de Oasis Seguros:
//    14 Vida, 8 Asistencia médica, 4 Vehículos, 2 Equipos electrónicos,
//    2 Aéreo (drones), 2 Equipos y maquinaria.
// ---------------------------------------------------------------------------
type PatronPagos =
  | 'AL_DIA'
  | 'AL_DIA_CON_PENDIENTE'
  | 'CON_MORA'
  | 'CON_RECHAZO'
  | 'LIQUIDADA'
  | 'VENCIDA_HIST'
  | 'CANCELADA_HIST';

interface PlantillaPoliza {
  clienteIdx: number;
  aseguradoraIdx: number; // 0: Sur, 1: Unidos, 2: Sweaden, 3: Interoceánica, 4: Prestasalud, 5: Ecuasanitas
  ramo: CodigoRamo;
  prima: string;
  cuotas: number;
  mesesAtras: number;
  diaInicio?: number;
  patron: PatronPagos;
  metodoPreferido: CodigoMetodo;
  /** Por vencer en menos de 30 días (HU-67). */
  porVencer?: boolean;
}

const PLANTILLAS: PlantillaPoliza[] = [
  // --- 14 PÓLIZAS DE VIDA (fuerte principal de Oasis Seguros) ---
  {
    clienteIdx: 0,
    aseguradoraIdx: 0,
    ramo: 'VIDA',
    prima: '720.00',
    cuotas: 12,
    mesesAtras: 6,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 1,
    aseguradoraIdx: 1,
    ramo: 'VIDA',
    prima: '600.00',
    cuotas: 12,
    mesesAtras: 5,
    patron: 'AL_DIA_CON_PENDIENTE',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 2,
    aseguradoraIdx: 0,
    ramo: 'VIDA',
    prima: '840.00',
    cuotas: 12,
    mesesAtras: 7,
    patron: 'CON_MORA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 3,
    aseguradoraIdx: 2,
    ramo: 'VIDA',
    prima: '540.00',
    cuotas: 12,
    mesesAtras: 4,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 4,
    aseguradoraIdx: 3,
    ramo: 'VIDA',
    prima: '960.00',
    cuotas: 12,
    mesesAtras: 8,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 5,
    aseguradoraIdx: 0,
    ramo: 'VIDA',
    prima: '480.00',
    cuotas: 12,
    mesesAtras: 11,
    diaInicio: 20,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
    porVencer: true,
  },
  {
    clienteIdx: 6,
    aseguradoraIdx: 1,
    ramo: 'VIDA',
    prima: '660.00',
    cuotas: 12,
    mesesAtras: 3,
    patron: 'AL_DIA_CON_PENDIENTE',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 7,
    aseguradoraIdx: 2,
    ramo: 'VIDA',
    prima: '780.00',
    cuotas: 12,
    mesesAtras: 6,
    patron: 'CON_RECHAZO',
    metodoPreferido: 'DEPOSITO',
  },
  {
    clienteIdx: 8,
    aseguradoraIdx: 0,
    ramo: 'VIDA',
    prima: '600.00',
    cuotas: 6,
    mesesAtras: 5,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 9,
    aseguradoraIdx: 3,
    ramo: 'VIDA',
    prima: '900.00',
    cuotas: 12,
    mesesAtras: 9,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 10,
    aseguradoraIdx: 1,
    ramo: 'VIDA',
    prima: '540.00',
    cuotas: 12,
    mesesAtras: 4,
    patron: 'CON_MORA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 11,
    aseguradoraIdx: 0,
    ramo: 'VIDA',
    prima: '720.00',
    cuotas: 12,
    mesesAtras: 14,
    patron: 'VENCIDA_HIST',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 12,
    aseguradoraIdx: 2,
    ramo: 'VIDA',
    prima: '600.00',
    cuotas: 1,
    mesesAtras: 2,
    patron: 'LIQUIDADA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 13,
    aseguradoraIdx: 0,
    ramo: 'VIDA',
    prima: '840.00',
    cuotas: 12,
    mesesAtras: 6,
    patron: 'CANCELADA_HIST',
    metodoPreferido: 'DEBITO_BANCARIO',
  },

  // --- 8 PÓLIZAS DE ASISTENCIA MÉDICA (Prestasalud y Ecuasanitas) ---
  {
    clienteIdx: 0,
    aseguradoraIdx: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '1320.00',
    cuotas: 12,
    mesesAtras: 6,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 3,
    aseguradoraIdx: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '1560.00',
    cuotas: 12,
    mesesAtras: 5,
    patron: 'AL_DIA_CON_PENDIENTE',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 14,
    aseguradoraIdx: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '1200.00',
    cuotas: 12,
    mesesAtras: 11,
    diaInicio: 24,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
    porVencer: true,
  },
  {
    clienteIdx: 15,
    aseguradoraIdx: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '1800.00',
    cuotas: 12,
    mesesAtras: 7,
    patron: 'CON_MORA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 16,
    aseguradoraIdx: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '1440.00',
    cuotas: 12,
    mesesAtras: 4,
    patron: 'AL_DIA',
    metodoPreferido: 'TARJETA',
  },
  {
    clienteIdx: 17,
    aseguradoraIdx: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '1680.00',
    cuotas: 12,
    mesesAtras: 3,
    patron: 'AL_DIA_CON_PENDIENTE',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 21,
    aseguradoraIdx: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '4200.00',
    cuotas: 12,
    mesesAtras: 6,
    patron: 'AL_DIA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 18,
    aseguradoraIdx: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prima: '3600.00',
    cuotas: 12,
    mesesAtras: 13,
    patron: 'VENCIDA_HIST',
    metodoPreferido: 'TRANSFERENCIA',
  },

  // --- 4 PÓLIZAS DE VEHÍCULOS ---
  {
    clienteIdx: 2,
    aseguradoraIdx: 2,
    ramo: 'VEHICULOS',
    prima: '1140.00',
    cuotas: 12,
    mesesAtras: 5,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
  },
  {
    clienteIdx: 4,
    aseguradoraIdx: 0,
    ramo: 'VEHICULOS',
    prima: '980.00',
    cuotas: 6,
    mesesAtras: 4,
    patron: 'AL_DIA_CON_PENDIENTE',
    metodoPreferido: 'TARJETA',
  },
  {
    clienteIdx: 20,
    aseguradoraIdx: 1,
    ramo: 'VEHICULOS',
    prima: '5400.00',
    cuotas: 12,
    mesesAtras: 6,
    patron: 'CON_MORA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 9,
    aseguradoraIdx: 3,
    ramo: 'VEHICULOS',
    prima: '1260.00',
    cuotas: 12,
    mesesAtras: 11,
    diaInicio: 27,
    patron: 'AL_DIA',
    metodoPreferido: 'DEBITO_BANCARIO',
    porVencer: true,
  },

  // --- 2 PÓLIZAS DE EQUIPOS ELECTRÓNICOS ---
  {
    clienteIdx: 21,
    aseguradoraIdx: 0,
    ramo: 'EQUIPOS_ELECTRONICOS',
    prima: '1650.00',
    cuotas: 6,
    mesesAtras: 3,
    patron: 'AL_DIA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 23,
    aseguradoraIdx: 2,
    ramo: 'EQUIPOS_ELECTRONICOS',
    prima: '2100.00',
    cuotas: 6,
    mesesAtras: 4,
    patron: 'CON_RECHAZO',
    metodoPreferido: 'DEPOSITO',
  },

  // --- 2 PÓLIZAS DE AÉREO (DRONES) ---
  {
    clienteIdx: 22,
    aseguradoraIdx: 3,
    ramo: 'AEREO_DRONES',
    prima: '3200.00',
    cuotas: 4,
    mesesAtras: 5,
    patron: 'AL_DIA_CON_PENDIENTE',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 18,
    aseguradoraIdx: 0,
    ramo: 'AEREO_DRONES',
    prima: '2800.00',
    cuotas: 4,
    mesesAtras: 2,
    patron: 'AL_DIA',
    metodoPreferido: 'TRANSFERENCIA',
  },

  // --- 2 PÓLIZAS DE EQUIPOS Y MAQUINARIA ---
  {
    clienteIdx: 19,
    aseguradoraIdx: 1,
    ramo: 'EQUIPOS_MAQUINARIA',
    prima: '4800.00',
    cuotas: 6,
    mesesAtras: 4,
    patron: 'AL_DIA',
    metodoPreferido: 'TRANSFERENCIA',
  },
  {
    clienteIdx: 23,
    aseguradoraIdx: 2,
    ramo: 'EQUIPOS_MAQUINARIA',
    prima: '3900.00',
    cuotas: 6,
    mesesAtras: 5,
    patron: 'CON_MORA',
    metodoPreferido: 'DEPOSITO',
  },
];

type EstadoPagoSemilla = 'REGISTRADO' | 'VALIDADO' | 'RECHAZADO';

interface PagoSemilla {
  referencia: string;
  monto: string;
  fechaPago: string;
  metodo: CodigoMetodo;
  estado: EstadoPagoSemilla;
  motivoRechazo?: string;
  nota?: string;
  reportadoPorCliente?: boolean;
}

function construirPagos(
  numero: string,
  plan: ReturnType<typeof proponerPlanCuotas>,
  plantilla: PlantillaPoliza,
): PagoSemilla[] {
  const pagos: PagoSemilla[] = [];
  const vencidasHastaHoy = plan.filter((c) => c.fechaVencimiento <= HOY);

  const agregarValidados = (cuotas: typeof plan) => {
    for (const c of cuotas) {
      pagos.push({
        referencia: `${numero}-C${String(c.numero).padStart(2, '0')}`,
        monto: c.valor,
        fechaPago: c.fechaVencimiento,
        metodo: plantilla.metodoPreferido,
        estado: 'VALIDADO',
        nota:
          plantilla.metodoPreferido === 'DEBITO_BANCARIO'
            ? 'Débito bancario confirmado en notificación de aseguradora.'
            : 'Pago conciliado contra comprobante.',
      });
    }
  };

  switch (plantilla.patron) {
    case 'LIQUIDADA':
    case 'VENCIDA_HIST':
      agregarValidados(plan);
      break;
    case 'CANCELADA_HIST':
      agregarValidados(plan.slice(0, Math.min(3, plan.length)));
      break;
    case 'AL_DIA':
      agregarValidados(vencidasHastaHoy);
      break;
    case 'AL_DIA_CON_PENDIENTE': {
      const nVal = Math.max(0, vencidasHastaHoy.length - 1);
      agregarValidados(vencidasHastaHoy.slice(0, nVal));
      const pendiente = vencidasHastaHoy[nVal] ?? plan[0];
      if (pendiente) {
        pagos.push({
          referencia: `${numero}-C${String(pendiente.numero).padStart(2, '0')}`,
          monto: pendiente.valor,
          fechaPago: HOY,
          metodo: plantilla.metodoPreferido,
          estado: 'REGISTRADO',
          reportadoPorCliente: plantilla.clienteIdx % 2 === 0,
          nota: 'Pendiente de validación por el área operativa.',
        });
      }
      break;
    }
    case 'CON_MORA': {
      const nVal = Math.max(1, vencidasHastaHoy.length - 2);
      agregarValidados(vencidasHastaHoy.slice(0, nVal));
      break;
    }
    case 'CON_RECHAZO': {
      const nVal = Math.max(1, vencidasHastaHoy.length - 1);
      agregarValidados(vencidasHastaHoy.slice(0, nVal));
      const rech = vencidasHastaHoy[nVal] ?? plan[plan.length - 1];
      if (rech) {
        pagos.push({
          referencia: `${numero}-C${String(rech.numero).padStart(2, '0')}-R`,
          monto: rech.valor,
          fechaPago: HOY,
          metodo: 'DEPOSITO',
          estado: 'RECHAZADO',
          motivoRechazo: 'El monto del comprobante no coincide con el valor de la cuota.',
        });
      }
      break;
    }
  }
  return pagos;
}

async function aplicarPago(
  tx: Prisma.TransactionClient,
  pagoId: string,
  polizaId: string,
  monto: string,
): Promise<void> {
  const cuotas = await tx.cuota.findMany({ where: { polizaId } });
  const aplicables: CuotaAplicable[] = cuotas.map((c) => ({
    id: c.id,
    numero: c.numero,
    valor: c.valor.toFixed(2),
    valorPagado: c.valorPagado.toFixed(2),
    fechaVencimiento: c.fechaVencimiento.toISOString().slice(0, 10),
    estado: c.estado,
  }));
  const res = aplicarPagoACuotas(aplicables, monto, HOY);
  await tx.aplicacionPago.createMany({
    data: res.aplicaciones.map((ap) => ({ pagoId, polizaId, ...ap })),
  });
  for (const c of res.cuotas) {
    await tx.cuota.update({
      where: { id: c.id },
      data: { valorPagado: c.valorPagado, estado: c.estado },
    });
  }
}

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

async function main() {
  // 1. Personal real de Oasis Seguros
  const personalIds = new Map<string, string>();
  for (const miembro of PERSONAL_OASIS) {
    const u = await prisma.usuario.upsert({
      where: { email: miembro.email },
      update: { nombre: miembro.nombre, rol: miembro.rol, activo: true },
      create: {
        email: miembro.email,
        passwordHash: await hash(claveDeSeed(miembro.claveVar)),
        nombre: miembro.nombre,
        rol: miembro.rol,
        debeCambiarContrasena: false,
      },
    });
    personalIds.set(miembro.email, u.id);
  }

  const joseId = personalIds.get('jose.khipo@oasisseguros.ec')!;
  const carlosId = personalIds.get('carlos.khipo@oasisseguros.ec')!;
  const marisolId = personalIds.get('marisol.khipo@oasisseguros.ec')!;
  const irmaId = personalIds.get('irma.casco@oasisseguros.ec')!;
  const operadores = [marisolId, irmaId];

  // 2. Catálogos
  for (const ramo of RAMOS) {
    await prisma.ramo.upsert({
      where: { codigo: ramo.codigo },
      update: { nombre: ramo.nombre, activo: true },
      create: ramo,
    });
  }
  for (const metodo of METODOS_PAGO) {
    await prisma.metodoPago.upsert({
      where: { codigo: metodo.codigo },
      update: { nombre: metodo.nombre, activo: true },
      create: metodo,
    });
  }
  for (const aseg of ASEGURADORAS) {
    await prisma.aseguradora.upsert({
      where: { ruc: aseg.ruc },
      update: { nombre: aseg.nombre, activo: true },
      create: aseg,
    });
  }

  // 3. Clientes (18 personas naturales + 6 empresas) y sus cuentas CLIENTE
  const claveCliente = await hash(claveDeSeed('SEED_CLIENTE_PASSWORD'));
  const clientesMap: Array<{ id: string; usuarioId: string; identificacion: string }> = [];

  for (const datos of CLIENTES) {
    const campos = {
      nombres: datos.nombres ?? null,
      apellidos: datos.apellidos ?? null,
      razonSocial: datos.razonSocial ?? null,
      email: datos.email,
      telefono: datos.telefono,
    };
    const busqueda = textoDeBusqueda({ ...campos, identificacion: datos.identificacion });
    const cliente = await prisma.cliente.upsert({
      where: { identificacion: datos.identificacion },
      update: { ...campos, busqueda, activo: true },
      create: {
        tipoPersona: datos.razonSocial ? 'JURIDICA' : 'NATURAL',
        tipoIdentificacion: datos.tipoIdentificacion,
        identificacion: datos.identificacion,
        ...campos,
        busqueda,
      },
    });

    const usuario = await prisma.usuario.upsert({
      where: { email: datos.email },
      update: { politicaVersion: POLITICA_DATOS_VERSION, politicaAceptadaEn: FECHA_POLITICA },
      create: {
        email: datos.email,
        passwordHash: claveCliente,
        nombre: datos.razonSocial ?? `${datos.nombres} ${datos.apellidos}`,
        rol: 'CLIENTE',
        clienteId: cliente.id,
        debeCambiarContrasena: false,
        politicaVersion: POLITICA_DATOS_VERSION,
        politicaAceptadaEn: FECHA_POLITICA,
      },
    });
    clientesMap.push({
      id: cliente.id,
      usuarioId: usuario.id,
      identificacion: datos.identificacion,
    });
  }

  const asegDb = await prisma.aseguradora.findMany();
  const asegPorRuc = new Map(asegDb.map((a) => [a.ruc, a.id]));
  const ramoDb = await prisma.ramo.findMany();
  const ramoPorCod = new Map(ramoDb.map((r) => [r.codigo, r.id]));
  const metodoDb = await prisma.metodoPago.findMany();
  const metodoPorCod = new Map(metodoDb.map((m) => [m.codigo, m.id]));

  // 4. Pólizas (POL-AAAA-00001..00032), cuotas, pagos y recibos
  let totalValidados = 0;
  let totalPendientes = 0;
  let totalRechazados = 0;

  for (const [idx, pl] of PLANTILLAS.entries()) {
    const correlativo = idx + 1;
    const numero = `POL-${ANIO_ACTUAL}-${String(correlativo).padStart(5, '0')}`;
    const cliente = clientesMap[pl.clienteIdx];
    const asegId = asegPorRuc.get(ASEGURADORAS[pl.aseguradoraIdx].ruc)!;
    const ramoId = ramoPorCod.get(pl.ramo)!;
    const inicio = mesRelativo(-pl.mesesAtras, pl.diaInicio ?? (idx % 20) + 1);
    const fin = finDeAnio(inicio);
    const estadoPoliza =
      pl.patron === 'VENCIDA_HIST'
        ? 'VENCIDA'
        : pl.patron === 'CANCELADA_HIST'
          ? 'CANCELADA'
          : 'VIGENTE';
    const [cobertura, condiciones] = COBERTURAS[pl.ramo];
    const plan = proponerPlanCuotas(pl.prima, pl.cuotas, inicio);

    let poliza = await prisma.poliza.findUnique({ where: { numero } });
    if (!poliza) {
      poliza = await prisma.poliza.create({
        data: {
          numero,
          clienteId: cliente.id,
          aseguradoraId: asegId,
          ramoId,
          primaTotal: pl.prima,
          fechaInicio: aFecha(inicio),
          fechaFin: aFecha(fin),
          estado: estadoPoliza,
          cobertura,
          condiciones,
          cuotas: {
            create: plan.map((c) => ({
              numero: c.numero,
              valor: c.valor,
              fechaVencimiento: aFecha(c.fechaVencimiento),
              estado: c.fechaVencimiento < HOY ? 'VENCIDA' : 'PENDIENTE',
            })),
          },
        },
      });
    }

    const operadorId = operadores[idx % operadores.length];
    const validadorId = idx % 3 === 0 ? carlosId : operadorId;
    const pagos = construirPagos(numero, plan, pl);

    for (const p of pagos) {
      const ya = await prisma.pago.findUnique({
        where: { polizaId_referencia: { polizaId: poliza.id, referencia: p.referencia } },
      });
      if (ya) continue;

      const validado = p.estado === 'VALIDADO' && Boolean(CONTRACT_ADDRESS);
      const estadoFinal: EstadoPagoSemilla =
        p.estado === 'VALIDADO' && !validado ? 'REGISTRADO' : p.estado;

      await prisma.$transaction(async (tx) => {
        const pago = await tx.pago.create({
          data: {
            polizaId: poliza.id,
            monto: p.monto,
            fechaPago: aFecha(p.fechaPago),
            metodoPagoId: metodoPorCod.get(p.metodo)!,
            referencia: p.referencia,
            estado: estadoFinal,
            registradoPorId: p.reportadoPorCliente ? cliente.usuarioId : operadorId,
            validadoPorId: validado ? validadorId : null,
            validadoEn: validado ? new Date(`${p.fechaPago}T15:20:00.000Z`) : null,
            rechazadoPorId: estadoFinal === 'RECHAZADO' ? validadorId : null,
            rechazadoEn:
              estadoFinal === 'RECHAZADO' ? new Date(`${p.fechaPago}T16:30:00.000Z`) : null,
            motivoRechazo: estadoFinal === 'RECHAZADO' ? (p.motivoRechazo ?? null) : null,
            nota: p.nota ?? null,
          },
        });
        if (validado) {
          await aplicarPago(tx, pago.id, poliza.id, p.monto);
          await crearRecibo(tx, {
            pagoId: pago.id,
            numeroPoliza: poliza.numero,
            monto: p.monto,
            fechaPago: p.fechaPago,
          });
        }
      });

      if (estadoFinal === 'VALIDADO') totalValidados++;
      else if (estadoFinal === 'REGISTRADO') totalPendientes++;
      else if (estadoFinal === 'RECHAZADO') totalRechazados++;
    }
  }

  // 5. Sincronizar secuencia_poliza (ADR-035) para que la próxima póliza sea POL-AAAA-00033
  await prisma.secuenciaPoliza.upsert({
    where: { anio: ANIO_ACTUAL },
    update: { ultimoNumero: Math.max(PLANTILLAS.length, 32) },
    create: { anio: ANIO_ACTUAL, ultimoNumero: PLANTILLAS.length },
  });

  // 6. Entradas iniciales de bitácora atribuidas al equipo real
  if ((await prisma.bitacoraAuditoria.count()) === 0) {
    await prisma.bitacoraAuditoria.createMany({
      data: [
        {
          usuarioId: joseId,
          accion: 'INICIAR_SESION',
          entidad: 'Usuario',
          entidadId: joseId,
          ip: '190.95.7.10',
          detalle: { email: 'jose.khipo@oasisseguros.ec', cargo: 'Gerente General' },
        },
        {
          usuarioId: carlosId,
          accion: 'INICIAR_SESION',
          entidad: 'Usuario',
          entidadId: carlosId,
          ip: '190.95.7.11',
          detalle: { email: 'carlos.khipo@oasisseguros.ec', cargo: 'Coordinador Administrativo' },
        },
        {
          usuarioId: marisolId,
          accion: 'CREAR',
          entidad: 'Cliente',
          entidadId: clientesMap[0].id,
          ip: '190.95.7.12',
          detalle: { identificacion: clientesMap[0].identificacion },
        },
        {
          usuarioId: irmaId,
          accion: 'CREAR',
          entidad: 'Cliente',
          entidadId: clientesMap[1].id,
          ip: '190.95.7.13',
          detalle: { identificacion: clientesMap[1].identificacion },
        },
      ],
    });
  }

  const totalClientes = await prisma.cliente.count();
  const totalPolizas = await prisma.poliza.count();
  const totalRecibos = await prisma.recibo.count();

  console.log('Seed realista de Oasis Seguros completado:');
  console.log('  Personal (4):');
  for (const m of PERSONAL_OASIS) {
    console.log(
      `    ${m.rol.padEnd(8)} ${m.email.padEnd(32)} / ${claveDeSeed(m.claveVar)}  (${m.nombre} — ${m.cargo})`,
    );
  }
  console.log(
    `  Clientes: ${totalClientes} (18 personas naturales + 6 empresas; clave cliente: ${claveDeSeed('SEED_CLIENTE_PASSWORD')})`,
  );
  console.log(
    `  Cartera: ${totalPolizas} pólizas (14 Vida, 8 Asistencia médica, 4 Vehículos, 2 Electrónicos, 2 Drones, 2 Maquinaria)`,
  );
  console.log(
    `  Pagos nuevos sembrados: ${totalValidados} validados, ${totalPendientes} pendientes, ${totalRechazados} rechazados | Recibos totales: ${totalRecibos}`,
  );
  if (!CONTRACT_ADDRESS) {
    console.warn(
      '  Aviso: CONTRACT_ADDRESS no está definido; los pagos quedaron REGISTRADOS sin recibo on-chain.',
    );
  }
}

main()
  .catch((error) => {
    console.error('seed-oasis falló:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
