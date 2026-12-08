import type { IndicadoresCliente } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type {
  DatosIndicadoresPersonal,
  IndicadoresRepositoryPort,
  RangoIndicadores,
} from '../../application/ports/indicadores.repository.port';

type CobroMensual = { mes: string; monto: string; pagos: number };
type Segmento = {
  id: string;
  nombre: string;
  polizas: number;
  primaVigente: string;
  pendiente: string;
};

const NOMBRE_CLIENTE = Prisma.sql`COALESCE(NULLIF(c."razon_social", ''), CONCAT_WS(' ', c."nombres", c."apellidos"))`;
// Montos como texto con 2 decimales exactos (numeric, nunca float).
const DOS = (expresion: Prisma.Sql) => Prisma.sql`(${expresion})::numeric(14,2)::text`;

/**
 * Lecturas agregadas del panel (HU-30). «Hoy» llega como fecha de Guayaquil y toda la
 * comparación va con `date`, nunca con `now()` del servidor.
 */
@Injectable()
export class PrismaIndicadoresRepository implements IndicadoresRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async indicadoresPersonal(
    hoy: string,
    rango?: RangoIndicadores,
  ): Promise<DatosIndicadoresPersonal> {
    const [porValidar, antiguos, meses, cuotas, polizas, recibos, aseguradoras, ramos, proximas] =
      await Promise.all([
        this.porValidarTotales(),
        this.pagosPorValidarAntiguos(hoy),
        this.cobranzaMensual(hoy, undefined, rango),
        this.resumenCuotas(hoy),
        this.resumenPolizas(hoy),
        this.resumenRecibos(),
        this.segmentosPorAseguradora(),
        this.segmentosPorRamo(),
        this.proximasCuotas(hoy),
      ]);

    const { porVencer30Dias, ...resumenPolizas } = polizas;
    return {
      porValidar: { ...porValidar, antiguos },
      cobranza: {
        meses,
        mesActual: meses[11].monto,
        mesAnterior: meses[10].monto,
        esperadoMes: cuotas.esperadoMes,
        cubiertoMes: cuotas.cubiertoMes,
      },
      cartera: {
        alDia: cuotas.alDia,
        porVencer: cuotas.porVencer,
        vencida: cuotas.vencida,
        cuotasPorVencer: cuotas.cuotasPorVencer,
        cuotasVencidas: cuotas.cuotasVencidas,
      },
      polizas: resumenPolizas,
      polizasPorVencer30Dias: porVencer30Dias,
      recibos,
      porAseguradora: aseguradoras,
      porRamo: ramos,
      proximasCuotas: proximas,
    };
  }

  async indicadoresCliente(clienteId: string, hoy: string): Promise<IndicadoresCliente> {
    const [polizas, cuotas, pagosPorMes] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          id: string;
          numero: string;
          ramo: string;
          ramoCodigo: string;
          aseguradora: string;
          estado: IndicadoresCliente['polizas'][number]['estado'];
          enMora: boolean;
          fechaInicio: string;
          fechaFin: string;
          primaTotal: string;
          pagado: string;
        }>
      >`
        SELECT p."id", p."numero", r."nombre" AS "ramo", r."codigo" AS "ramoCodigo",
               a."nombre" AS "aseguradora", p."estado"::text AS "estado",
               EXISTS (
                 SELECT 1 FROM "cuota" q
                 WHERE q."poliza_id" = p."id"
                   AND (q."estado" = 'VENCIDA'
                        OR (q."estado" <> 'PAGADA' AND q."fecha_vencimiento" < ${hoy}::date))
               ) AS "enMora",
               TO_CHAR(p."fecha_inicio", 'YYYY-MM-DD') AS "fechaInicio",
               TO_CHAR(p."fecha_fin", 'YYYY-MM-DD') AS "fechaFin",
               ${DOS(Prisma.sql`p."prima_total"`)} AS "primaTotal",
               ${DOS(Prisma.sql`COALESCE((
                 SELECT SUM(g."monto") FROM "pago" g
                 WHERE g."poliza_id" = p."id" AND g."estado" = 'VALIDADO'), 0)`)} AS "pagado"
        FROM "poliza" p
        JOIN "ramo" r ON r."id" = p."ramo_id"
        JOIN "aseguradora" a ON a."id" = p."aseguradora_id"
        WHERE p."cliente_id" = ${clienteId}::uuid
        ORDER BY p."fecha_inicio" DESC, p."numero"`,
      this.prisma.$queryRaw<
        Array<{
          polizaId: string;
          numero: number;
          fechaVencimiento: string;
          valor: string;
          pendiente: string;
          estado: 'PENDIENTE' | 'PARCIAL' | 'PAGADA' | 'VENCIDA';
        }>
      >`
        SELECT q."poliza_id" AS "polizaId", q."numero",
               TO_CHAR(q."fecha_vencimiento", 'YYYY-MM-DD') AS "fechaVencimiento",
               ${DOS(Prisma.sql`q."valor"`)} AS "valor",
               ${DOS(Prisma.sql`q."valor" - q."valor_pagado"`)} AS "pendiente",
               q."estado"::text AS "estado"
        FROM "cuota" q
        JOIN "poliza" p ON p."id" = q."poliza_id"
        WHERE p."cliente_id" = ${clienteId}::uuid
        ORDER BY q."poliza_id", q."numero"`,
      this.cobranzaMensual(hoy, clienteId),
    ]);

    const cuotasPorPoliza = new Map<string, IndicadoresCliente['polizas'][number]['cuotas']>();
    for (const { polizaId, ...cuota } of cuotas) {
      const lista = cuotasPorPoliza.get(polizaId) ?? [];
      lista.push(cuota);
      cuotasPorPoliza.set(polizaId, lista);
    }

    return {
      polizas: polizas.map((poliza) => ({
        ...poliza,
        cuotas: cuotasPorPoliza.get(poliza.id) ?? [],
      })),
      pagosPorMes,
    };
  }

  private async porValidarTotales(): Promise<{ total: number; monto: string }> {
    const [fila] = await this.prisma.$queryRaw<Array<{ total: number; monto: string }>>`
      SELECT COUNT(*)::int AS "total", ${DOS(Prisma.sql`COALESCE(SUM("monto"), 0)`)} AS "monto"
      FROM "pago" WHERE "estado" = 'REGISTRADO'`;
    return fila;
  }

  private pagosPorValidarAntiguos(hoy: string) {
    return this.prisma.$queryRaw<
      Array<{
        id: string;
        numeroPoliza: string;
        cliente: string;
        monto: string;
        fechaPago: string;
        diasEspera: number;
      }>
    >`
      SELECT g."id", p."numero" AS "numeroPoliza", ${NOMBRE_CLIENTE} AS "cliente",
             ${DOS(Prisma.sql`g."monto"`)} AS "monto",
             TO_CHAR(g."fecha_pago", 'YYYY-MM-DD') AS "fechaPago",
             GREATEST(${hoy}::date - (g."created_at" AT TIME ZONE 'America/Guayaquil')::date, 0)::int
               AS "diasEspera"
      FROM "pago" g
      JOIN "poliza" p ON p."id" = g."poliza_id"
      JOIN "cliente" c ON c."id" = p."cliente_id"
      WHERE g."estado" = 'REGISTRADO'
      ORDER BY g."created_at", g."id"
      LIMIT 4`;
  }

  /** Doce meses de Guayaquil hasta el actual, sin huecos; `clienteId` limita al portal. */
  private cobranzaMensual(
    hoy: string,
    clienteId?: string,
    rango?: RangoIndicadores,
  ): Promise<CobroMensual[]> {
    const filtroCliente = clienteId
      ? Prisma.sql`AND p."cliente_id" = ${clienteId}::uuid`
      : Prisma.empty;
    // HU-30: con rango, la cobranza cuenta solo los pagos del periodo elegido.
    const condiciones = [
      rango?.desde ? Prisma.sql`g2."fecha_pago" >= ${rango.desde}::date` : null,
      rango?.hasta ? Prisma.sql`g2."fecha_pago" <= ${rango.hasta}::date` : null,
    ].filter((condicion): condicion is Prisma.Sql => condicion !== null);
    const filtroRango =
      condiciones.length > 0 ? Prisma.sql`AND ${Prisma.join(condiciones, ' AND ')}` : Prisma.empty;
    return this.prisma.$queryRaw<CobroMensual[]>`
      WITH meses AS (
        SELECT generate_series(
          DATE_TRUNC('month', ${hoy}::date) - INTERVAL '11 months',
          DATE_TRUNC('month', ${hoy}::date),
          INTERVAL '1 month')::date AS "inicio"
      )
      SELECT TO_CHAR(m."inicio", 'YYYY-MM') AS "mes",
             ${DOS(Prisma.sql`COALESCE(SUM(g."monto"), 0)`)} AS "monto",
             COUNT(g."id")::int AS "pagos"
      FROM meses m
      LEFT JOIN (
        SELECT g2."id", g2."monto", g2."fecha_pago"
        FROM "pago" g2
        JOIN "poliza" p ON p."id" = g2."poliza_id"
        WHERE g2."estado" = 'VALIDADO' ${filtroCliente} ${filtroRango}
      ) g ON g."fecha_pago" >= m."inicio" AND g."fecha_pago" < m."inicio" + INTERVAL '1 month'
      GROUP BY m."inicio"
      ORDER BY m."inicio"`;
  }

  /** Esperado/cubierto del mes (todas las cuotas que vencen en él) y cartera (no PAGADAS). */
  private async resumenCuotas(hoy: string) {
    const [fila] = await this.prisma.$queryRaw<
      Array<{
        esperadoMes: string;
        cubiertoMes: string;
        alDia: string;
        porVencer: string;
        vencida: string;
        cuotasPorVencer: number;
        cuotasVencidas: number;
      }>
    >`
      WITH ref AS (
        SELECT ${hoy}::date AS "hoy", DATE_TRUNC('month', ${hoy}::date)::date AS "mes"
      ), c AS (
        SELECT q."valor", q."valor_pagado", q."fecha_vencimiento", q."estado", ref."hoy", ref."mes"
        FROM "cuota" q
        JOIN "poliza" p ON p."id" = q."poliza_id" AND p."estado" = 'VIGENTE'
        CROSS JOIN ref
      )
      SELECT
        ${DOS(Prisma.sql`COALESCE(SUM("valor") FILTER (
          WHERE "fecha_vencimiento" >= "mes" AND "fecha_vencimiento" < "mes" + INTERVAL '1 month'), 0)`)} AS "esperadoMes",
        ${DOS(Prisma.sql`COALESCE(SUM("valor_pagado") FILTER (
          WHERE "fecha_vencimiento" >= "mes" AND "fecha_vencimiento" < "mes" + INTERVAL '1 month'), 0)`)} AS "cubiertoMes",
        ${DOS(Prisma.sql`COALESCE(SUM("valor" - "valor_pagado") FILTER (
          WHERE "estado" <> 'PAGADA' AND "fecha_vencimiento" > "hoy" + 7), 0)`)} AS "alDia",
        ${DOS(Prisma.sql`COALESCE(SUM("valor" - "valor_pagado") FILTER (
          WHERE "estado" <> 'PAGADA' AND "fecha_vencimiento" BETWEEN "hoy" AND "hoy" + 7), 0)`)} AS "porVencer",
        ${DOS(Prisma.sql`COALESCE(SUM("valor" - "valor_pagado") FILTER (
          WHERE "estado" <> 'PAGADA' AND "fecha_vencimiento" < "hoy"), 0)`)} AS "vencida",
        (COUNT(*) FILTER (
          WHERE "estado" <> 'PAGADA' AND "fecha_vencimiento" BETWEEN "hoy" AND "hoy" + 7))::int AS "cuotasPorVencer",
        (COUNT(*) FILTER (
          WHERE "estado" <> 'PAGADA' AND "fecha_vencimiento" < "hoy"))::int AS "cuotasVencidas"
      FROM c`;
    return fila;
  }

  private async resumenPolizas(hoy: string) {
    const [fila] = await this.prisma.$queryRaw<
      Array<{
        vigentes: number;
        enMora: number;
        primaVigente: string;
        clientesActivos: number;
        porVencer30Dias: number;
      }>
    >`
      SELECT COUNT(*)::int AS "vigentes",
             (COUNT(*) FILTER (WHERE EXISTS (
               SELECT 1 FROM "cuota" q
               WHERE q."poliza_id" = p."id"
                 AND (q."estado" = 'VENCIDA'
                      OR (q."estado" <> 'PAGADA' AND q."fecha_vencimiento" < ${hoy}::date))
             )))::int AS "enMora",
             ${DOS(Prisma.sql`COALESCE(SUM(p."prima_total"), 0)`)} AS "primaVigente",
             COUNT(DISTINCT p."cliente_id")::int AS "clientesActivos",
             (COUNT(*) FILTER (
               WHERE p."fecha_fin" BETWEEN ${hoy}::date AND ${hoy}::date + 30
             ))::int AS "porVencer30Dias"
      FROM "poliza" p
      WHERE p."estado" = 'VIGENTE'`;
    return fila;
  }

  private async resumenRecibos() {
    const [fila] = await this.prisma.$queryRaw<
      Array<{ anclados: number; enProceso: number; fallidos: number }>
    >`
      SELECT (COUNT(*) FILTER (WHERE "estado" = 'ANCLADO'))::int AS "anclados",
             (COUNT(*) FILTER (WHERE "estado" IN ('PENDIENTE_ANCLAJE', 'ENVIADO')))::int AS "enProceso",
             (COUNT(*) FILTER (WHERE "estado" = 'FALLIDO'))::int AS "fallidos"
      FROM "recibo"`;
    return fila;
  }

  private segmentosPorAseguradora(): Promise<Segmento[]> {
    return this.prisma.$queryRaw<Segmento[]>`
      WITH pendiente AS (
        SELECT "poliza_id", SUM("valor" - "valor_pagado") AS "monto"
        FROM "cuota" WHERE "estado" <> 'PAGADA' GROUP BY "poliza_id"
      )
      SELECT a."id", a."nombre", COUNT(*)::int AS "polizas",
             ${DOS(Prisma.sql`SUM(p."prima_total")`)} AS "primaVigente",
             ${DOS(Prisma.sql`COALESCE(SUM(pe."monto"), 0)`)} AS "pendiente"
      FROM "poliza" p
      JOIN "aseguradora" a ON a."id" = p."aseguradora_id"
      LEFT JOIN pendiente pe ON pe."poliza_id" = p."id"
      WHERE p."estado" = 'VIGENTE'
      GROUP BY a."id", a."nombre"
      ORDER BY SUM(p."prima_total") DESC, a."nombre"`;
  }

  private segmentosPorRamo(): Promise<Array<Segmento & { codigo: string }>> {
    return this.prisma.$queryRaw<Array<Segmento & { codigo: string }>>`
      WITH pendiente AS (
        SELECT "poliza_id", SUM("valor" - "valor_pagado") AS "monto"
        FROM "cuota" WHERE "estado" <> 'PAGADA' GROUP BY "poliza_id"
      )
      SELECT r."id", r."nombre", r."codigo", COUNT(*)::int AS "polizas",
             ${DOS(Prisma.sql`SUM(p."prima_total")`)} AS "primaVigente",
             ${DOS(Prisma.sql`COALESCE(SUM(pe."monto"), 0)`)} AS "pendiente"
      FROM "poliza" p
      JOIN "ramo" r ON r."id" = p."ramo_id"
      LEFT JOIN pendiente pe ON pe."poliza_id" = p."id"
      WHERE p."estado" = 'VIGENTE'
      GROUP BY r."id", r."nombre", r."codigo"
      ORDER BY SUM(p."prima_total") DESC, r."nombre"`;
  }

  /** Primero las vencidas y luego por fecha: el orden por vencimiento ya lo da. */
  private proximasCuotas(hoy: string) {
    return this.prisma.$queryRaw<
      Array<{
        cuotaId: string;
        polizaId: string;
        numeroPoliza: string;
        cliente: string;
        numero: number;
        fechaVencimiento: string;
        pendiente: string;
        diasRestantes: number;
      }>
    >`
      SELECT q."id" AS "cuotaId", p."id" AS "polizaId", p."numero" AS "numeroPoliza",
             ${NOMBRE_CLIENTE} AS "cliente", q."numero",
             TO_CHAR(q."fecha_vencimiento", 'YYYY-MM-DD') AS "fechaVencimiento",
             ${DOS(Prisma.sql`q."valor" - q."valor_pagado"`)} AS "pendiente",
             (q."fecha_vencimiento" - ${hoy}::date)::int AS "diasRestantes"
      FROM "cuota" q
      JOIN "poliza" p ON p."id" = q."poliza_id" AND p."estado" = 'VIGENTE'
      JOIN "cliente" c ON c."id" = p."cliente_id"
      WHERE q."estado" <> 'PAGADA'
      ORDER BY q."fecha_vencimiento", q."numero", q."id"
      LIMIT 6`;
  }
}
