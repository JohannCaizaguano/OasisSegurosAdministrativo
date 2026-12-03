-- Sprint S6: portal del cliente, importación, solicitudes del titular y notificaciones.
-- Decisiones: D1 a D4 (cuenta y política), D8 (búsqueda sin tildes), D9 a D11 (importación),
-- D12 y D13 (solicitudes del titular), D17 (anulación del pago).

-- CreateEnum
CREATE TYPE "tipo_importacion" AS ENUM ('CLIENTES', 'POLIZAS');

-- CreateEnum
CREATE TYPE "tipo_solicitud_titular" AS ENUM ('ACCESO', 'RECTIFICACION', 'ELIMINACION');

-- CreateEnum
CREATE TYPE "estado_solicitud_titular" AS ENUM ('PENDIENTE', 'RESUELTA', 'RECHAZADA');

-- AlterEnum
ALTER TYPE "estado_pago" ADD VALUE 'ANULADO';

-- D17: un pago ANULADO conserva su autor y fecha de validación (se anuló un pago ya validado) y no
-- tiene datos de rechazo. Sin esta rama, el CHECK de H04 rechazaría la anulación (HU-27).
ALTER TABLE "pago" DROP CONSTRAINT "ck_pago_estado_coherente";
ALTER TABLE "pago" ADD CONSTRAINT "ck_pago_estado_coherente" CHECK (
  ("estado" = 'REGISTRADO'
     AND num_nonnulls("validado_por_id", "validado_en", "rechazado_por_id", "rechazado_en", "motivo_rechazo") = 0)
  OR ("estado" = 'VALIDADO'
     AND "validado_por_id" IS NOT NULL AND "validado_en" IS NOT NULL
     AND num_nonnulls("rechazado_por_id", "rechazado_en", "motivo_rechazo") = 0)
  OR ("estado" = 'RECHAZADO'
     AND "rechazado_por_id" IS NOT NULL AND "rechazado_en" IS NOT NULL AND "motivo_rechazo" IS NOT NULL
     AND num_nonnulls("validado_por_id", "validado_en") = 0)
  OR ("estado" = 'ANULADO'
     AND "validado_por_id" IS NOT NULL AND "validado_en" IS NOT NULL
     AND num_nonnulls("rechazado_por_id", "rechazado_en", "motivo_rechazo") = 0)
) NOT VALID;
ALTER TABLE "pago" VALIDATE CONSTRAINT "ck_pago_estado_coherente";

-- AlterTable
ALTER TABLE "aplicacion_pago" ADD COLUMN     "revertida_en" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "cliente" ADD COLUMN     "busqueda" TEXT;

-- D8: `busqueda` es la forma normalizada de los campos buscables. El API la escribe con
-- `normalizarBusqueda`; la extensión `unaccent` solo se usa en este backfill (la búsqueda después
-- compara contra la columna, sin funciones).
CREATE EXTENSION IF NOT EXISTS unaccent;

UPDATE "cliente"
SET "busqueda" = btrim(
  regexp_replace(
    lower(unaccent(concat_ws(' ', "nombres", "apellidos", "razon_social", "identificacion", "email"))),
    '\s+',
    ' ',
    'g'
  )
);

-- AlterTable
ALTER TABLE "recibo" ADD COLUMN     "anonimizado_en" TIMESTAMPTZ(3),
ADD COLUMN     "anulado_en" TIMESTAMPTZ(3),
ADD COLUMN     "anulado_por_id" UUID,
ADD COLUMN     "motivo_anulacion" TEXT,
ADD COLUMN     "motivo_hash" TEXT;

-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "debe_cambiar_contrasena" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "aceptacion_politica" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "aceptada_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,

    CONSTRAINT "pk_aceptacion_politica" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "importacion" (
    "id" UUID NOT NULL,
    "tipo" "tipo_importacion" NOT NULL,
    "archivo_nombre" TEXT NOT NULL,
    "total_filas" INTEGER NOT NULL,
    "importadas" INTEGER NOT NULL DEFAULT 0,
    "con_error" INTEGER NOT NULL DEFAULT 0,
    "resumen" JSONB,
    "usuario_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_importacion" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitud_titular" (
    "id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "tipo" "tipo_solicitud_titular" NOT NULL,
    "estado" "estado_solicitud_titular" NOT NULL DEFAULT 'PENDIENTE',
    "recibida_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vence_en" TIMESTAMPTZ(3) NOT NULL,
    "resuelta_en" TIMESTAMPTZ(3),
    "resuelta_por_id" UUID,
    "nota" TEXT,

    CONSTRAINT "pk_solicitud_titular" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_aceptacion_politica_usuario_id" ON "aceptacion_politica"("usuario_id");

-- CreateIndex
CREATE INDEX "idx_importacion_usuario_creado_en" ON "importacion"("usuario_id", "creado_en");

-- CreateIndex
CREATE INDEX "idx_solicitud_titular_estado_vence_en" ON "solicitud_titular"("estado", "vence_en");

-- CreateIndex
CREATE INDEX "idx_solicitud_titular_cliente_id" ON "solicitud_titular"("cliente_id");

-- CreateIndex
CREATE INDEX "idx_recibo_anulado_por_id" ON "recibo"("anulado_por_id");

-- AddForeignKey
ALTER TABLE "aceptacion_politica" ADD CONSTRAINT "fk_aceptacion_politica_usuario" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recibo" ADD CONSTRAINT "fk_recibo_anulado_por" FOREIGN KEY ("anulado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "importacion" ADD CONSTRAINT "fk_importacion_usuario" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitud_titular" ADD CONSTRAINT "fk_solicitud_titular_cliente" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitud_titular" ADD CONSTRAINT "fk_solicitud_titular_resuelta_por" FOREIGN KEY ("resuelta_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
