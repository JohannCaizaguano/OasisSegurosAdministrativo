-- Sprint 8 (HU-50, HU-31, HU-52, HU-62, HU-68):
-- importación de pagos de aseguradora, recuperación/TOTP, último ingreso y renovación de pólizas.

-- AlterEnum
ALTER TYPE "tipo_importacion" ADD VALUE IF NOT EXISTS 'PAGOS_ASEGURADORA';

-- AlterTable usuario
ALTER TABLE "usuario"
  ADD COLUMN "ultimo_ingreso_en" TIMESTAMPTZ(3),
  ADD COLUMN "totp_secreto" TEXT,
  ADD COLUMN "totp_activo" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "totp_codigos_recuperacion" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- CreateIndex usuario
CREATE INDEX "idx_usuario_ultimo_ingreso_en" ON "usuario"("ultimo_ingreso_en");

-- CreateIndex token_recuperacion
CREATE INDEX "idx_token_recuperacion_usuario_usado" ON "token_recuperacion"("usuario_id", "usado_en");

-- AlterTable poliza
ALTER TABLE "poliza"
  ADD COLUMN "poliza_anterior_id" UUID;

-- CreateIndex poliza
CREATE UNIQUE INDEX "uq_poliza_anterior" ON "poliza"("poliza_anterior_id");

-- AddForeignKey poliza
ALTER TABLE "poliza"
  ADD CONSTRAINT "fk_poliza_anterior"
  FOREIGN KEY ("poliza_anterior_id") REFERENCES "poliza"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable importacion
ALTER TABLE "importacion"
  ADD COLUMN "aseguradora_id" UUID;

-- CreateIndex importacion
CREATE INDEX "idx_importacion_aseguradora_id" ON "importacion"("aseguradora_id");

-- AddForeignKey importacion
ALTER TABLE "importacion"
  ADD CONSTRAINT "fk_importacion_aseguradora"
  FOREIGN KEY ("aseguradora_id") REFERENCES "aseguradora"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable pago
ALTER TABLE "pago"
  ADD COLUMN "importacion_id" UUID;

-- CreateIndex pago
CREATE INDEX "idx_pago_importacion_id" ON "pago"("importacion_id");

-- AddForeignKey pago
ALTER TABLE "pago"
  ADD CONSTRAINT "fk_pago_importacion"
  FOREIGN KEY ("importacion_id") REFERENCES "importacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
