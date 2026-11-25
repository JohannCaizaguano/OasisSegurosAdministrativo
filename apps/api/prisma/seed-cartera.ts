import { hash } from 'argon2';
import { proponerPlanCuotas, validarCedula, validarRuc, sumarMesesRecortando } from '@oasis/shared';

import {
  HOY,
  claveDeSeed,
  finDeAnio,
  mesAtras,
  prisma,
  sembrarCliente,
  sembrarPagos,
  sembrarPoliza,
  type ClienteSemilla,
  type PagoSemilla,
  type PolizaSemilla,
} from './seed';

/**
 * Cartera de 20 clientes con cuenta de acceso y las aseguradoras con las que trabaja Oasis
 * (PRODUCT_BACKLOG §1.2). Se ejecuta después del seed base:
 * `pnpm --filter @oasis/api exec tsx prisma/seed-cartera.ts`. Es idempotente.
 *
 * Las identificaciones cumplen el verificador (RN-11) pero son sintéticas, y los RUC de las
 * aseguradoras son marcadores con formato válido.
 * ponytail: sustituir los RUC por los de cada aseguradora antes de usar la base con datos reales.
 */

const ASEGURADORAS = [
  { ruc: '1790001001001', nombre: 'Aseguradora del Sur' },
  { ruc: '1790002002001', nombre: 'Seguros Unidos' },
  { ruc: '1790003003001', nombre: 'Sweaden Seguros' },
  { ruc: '1790004004001', nombre: 'Interoceánica' },
  { ruc: '1790005005001', nombre: 'Prestasalud' },
  { ruc: '1790006006001', nombre: 'Ecuasanitas' },
];

/** Completa el dígito verificador probando 0-9 con el validador compartido. */
function conVerificador(base: string, sufijo: string, esValido: (v: string) => boolean): string {
  for (let d = 0; d < 10; d++) {
    const candidato = `${base}${d}${sufijo}`;
    if (esValido(candidato)) return candidato;
  }
  throw new Error(`No hay verificador válido para ${base}`);
}

const PROVINCIAS = ['17', '17', '17', '01', '09', '18', '06', '10', '11', '23'];

function cedula(n: number): string {
  const cuerpo = String((n * 7919 + 1_000_003) % 10_000_000).padStart(7, '0');
  return conVerificador(
    `${PROVINCIAS[n % PROVINCIAS.length]}${n % 6}${cuerpo}`.slice(0, 9),
    '',
    validarCedula,
  );
}

function ruc(n: number): string {
  const cuerpo = String((n * 104_729 + 2_000_003) % 10_000_000).padStart(7, '0');
  return conVerificador(
    `${PROVINCIAS[n % PROVINCIAS.length]}9${cuerpo}`.slice(0, 9),
    '001',
    validarRuc,
  );
}

const NOMBRES = [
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
  ['Ricardo Xavier', 'Llerena Pazmiño'],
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

const CLIENTES: ClienteSemilla[] = [
  ...NOMBRES.map(([nombres, apellidos], i): ClienteSemilla => {
    const [primero] = nombres.split(' ');
    const [apellido] = apellidos.split(' ');
    return {
      tipoIdentificacion: 'CEDULA',
      identificacion: cedula(i + 1),
      nombres,
      apellidos,
      email: `${sinAcentos(primero ?? '')}.${sinAcentos(apellido ?? '')}@correo.ec`,
      telefono: `+59398${String(4_100_000 + i * 73_211).slice(0, 7)}`,
    };
  }),
  ...EMPRESAS.map(([razonSocial, email], i): ClienteSemilla => ({
    tipoIdentificacion: 'RUC',
    identificacion: ruc(i + 1),
    razonSocial,
    email,
    telefono: `+5932${String(2_500_000 + i * 91_337).slice(0, 7)}`,
  })),
];

type Ramo = PolizaSemilla['ramo'];

interface Plantilla {
  /** Índice en CLIENTES. */
  cliente: number;
  aseguradora: number;
  ramo: Ramo;
  prefijo: string;
  prima: string;
  cuotas: number;
  mesesAtras: number;
  estado?: PolizaSemilla['estado'];
  /** Cuotas vencidas sin pagar (mora). */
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

// Índices de ASEGURADORAS: 0 Sur, 1 Unidos, 2 Sweaden, 3 Interoceánica, 4 Prestasalud, 5 Ecuasanitas.
const PLANTILLAS: Plantilla[] = [
  {
    cliente: 0,
    aseguradora: 0,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '1188.00',
    cuotas: 12,
    mesesAtras: 4,
  },
  {
    cliente: 0,
    aseguradora: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '960.00',
    cuotas: 12,
    mesesAtras: 3,
  },
  {
    cliente: 1,
    aseguradora: 1,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '864.00',
    cuotas: 12,
    mesesAtras: 5,
    mora: 2,
  },
  {
    cliente: 2,
    aseguradora: 2,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '420.00',
    cuotas: 12,
    mesesAtras: 6,
  },
  {
    cliente: 3,
    aseguradora: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '1320.00',
    cuotas: 12,
    mesesAtras: 2,
    porValidar: true,
  },
  {
    cliente: 3,
    aseguradora: 3,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '720.00',
    cuotas: 4,
    mesesAtras: 7,
    metodo: 'TRANSFERENCIA',
  },
  {
    cliente: 4,
    aseguradora: 0,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '540.00',
    cuotas: 12,
    mesesAtras: 8,
  },
  {
    cliente: 5,
    aseguradora: 2,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '1050.00',
    cuotas: 6,
    mesesAtras: 3,
    rechazado: true,
    metodo: 'DEPOSITO',
  },
  {
    cliente: 6,
    aseguradora: 4,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '780.00',
    cuotas: 12,
    mesesAtras: 4,
  },
  {
    cliente: 7,
    aseguradora: 1,
    ramo: 'AEREO_DRONES',
    prefijo: 'DRN',
    prima: '640.00',
    cuotas: 2,
    mesesAtras: 1,
    metodo: 'TARJETA',
  },
  {
    cliente: 8,
    aseguradora: 3,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '930.00',
    cuotas: 6,
    mesesAtras: 5,
    mora: 1,
  },
  {
    cliente: 9,
    aseguradora: 0,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '360.00',
    cuotas: 12,
    mesesAtras: 9,
  },
  {
    cliente: 10,
    aseguradora: 5,
    ramo: 'ASISTENCIA_MEDICA',
    prefijo: 'ASM',
    prima: '1140.00',
    cuotas: 12,
    mesesAtras: 2,
  },
  {
    cliente: 11,
    aseguradora: 2,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '804.00',
    cuotas: 12,
    mesesAtras: 6,
    porValidar: true,
  },
  {
    cliente: 12,
    aseguradora: 1,
    ramo: 'VIDA',
    prefijo: 'VID',
    prima: '480.00',
    cuotas: 12,
    mesesAtras: 3,
  },
  {
    cliente: 13,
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
    cliente: 14,
    aseguradora: 0,
    ramo: 'VEHICULOS',
    prefijo: 'VEH',
    prima: '1020.00',
    cuotas: 12,
    mesesAtras: 1,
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

function polizaDesde(
  plantilla: Plantilla,
  indice: number,
  identificaciones: string[],
): PolizaSemilla {
  const inicio = mesAtras(plantilla.mesesAtras);
  const plan = proponerPlanCuotas(plantilla.prima, plantilla.cuotas, inicio);
  const numero = `${plantilla.prefijo}-${inicio.slice(0, 4)}-${String(2000 + indice).padStart(5, '0')}`;
  const metodo = plantilla.metodo ?? 'DEBITO_BANCARIO';

  // Cuotas ya vencidas, menos las que se dejan en mora; una póliza cancelada no paga.
  const vencidas = plan.filter((cuota) => cuota.fechaVencimiento <= HOY);
  const pagadas =
    plantilla.estado === 'CANCELADA' ? 0 : Math.max(vencidas.length - (plantilla.mora ?? 0), 0);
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
      fechaPago: sumarMesesRecortando(inicio, 1),
      metodo: 'DEPOSITO',
      estado: 'RECHAZADO',
      motivoRechazo: 'El comprobante no coincide con el monto depositado.',
    });
  }

  const [cobertura, condiciones] = COBERTURAS[plantilla.ramo];
  return {
    numero,
    cliente: identificaciones[plantilla.cliente] ?? '',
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

async function main() {
  const operador = await prisma.usuario.findUnique({ where: { email: 'operador@oasis.com' } });
  if (!operador) {
    throw new Error('Ejecute primero el seed base: pnpm --filter @oasis/api seed');
  }

  for (const aseguradora of ASEGURADORAS) {
    await prisma.aseguradora.upsert({
      where: { ruc: aseguradora.ruc },
      update: { nombre: aseguradora.nombre },
      create: aseguradora,
    });
  }
  const aseguradoras = new Map((await prisma.aseguradora.findMany()).map((a) => [a.ruc, a.id]));
  const ramos = new Map((await prisma.ramo.findMany()).map((r) => [r.codigo, r.id]));

  const passwordHash = await hash(claveDeSeed('SEED_CLIENTE_PASSWORD'));
  const clientes = new Map<string, { clienteId: string; usuarioId: string }>();
  for (const datos of CLIENTES) {
    const cliente = await sembrarCliente(datos);
    const usuario = await prisma.usuario.upsert({
      where: { email: datos.email },
      update: {},
      create: {
        email: datos.email,
        passwordHash,
        nombre: datos.razonSocial ?? `${datos.nombres} ${datos.apellidos}`,
        rol: 'CLIENTE',
        clienteId: cliente.id,
      },
    });
    clientes.set(datos.identificacion, { clienteId: cliente.id, usuarioId: usuario.id });
  }

  const identificaciones = CLIENTES.map((c) => c.identificacion);
  for (const [indice, plantilla] of PLANTILLAS.entries()) {
    const datos = polizaDesde(plantilla, indice, identificaciones);
    const cliente = clientes.get(datos.cliente);
    const aseguradoraId = aseguradoras.get(datos.aseguradora);
    const ramoId = ramos.get(datos.ramo);
    if (!cliente || !aseguradoraId || !ramoId) {
      throw new Error(`Faltan datos de referencia para la póliza ${datos.numero}`);
    }
    const poliza = await sembrarPoliza(datos, cliente.clienteId, aseguradoraId, ramoId);
    await sembrarPagos(poliza, datos.pagos, operador.id, cliente.usuarioId);
  }

  console.log(
    `Cartera sembrada: ${CLIENTES.length} clientes con acceso (contraseña SEED_CLIENTE_PASSWORD), ` +
      `${ASEGURADORAS.length} aseguradoras y ${PLANTILLAS.length} pólizas.`,
  );
}

main()
  .catch((error) => {
    console.error('Seed de cartera falló:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
