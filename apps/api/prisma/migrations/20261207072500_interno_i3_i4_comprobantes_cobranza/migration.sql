-- AlterTable
ALTER TABLE "pago"
  ADD COLUMN "comprobante_nombre" TEXT,
  ADD COLUMN "comprobante_mime" TEXT;

-- CreateTable
CREATE TABLE "gestion_cobranza" (
  "id" UUID NOT NULL,
  "cuota_id" UUID NOT NULL,
  "contactado" BOOLEAN NOT NULL DEFAULT true,
  "nota" TEXT NOT NULL,
  "promesa_pago_fecha" DATE,
  "creado_por_id" UUID NOT NULL,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "pk_gestion_cobranza" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_gestion_cobranza_cuota_id" ON "gestion_cobranza"("cuota_id");

-- AddForeignKey
ALTER TABLE "gestion_cobranza"
  ADD CONSTRAINT "fk_gestion_cobranza_cuota"
  FOREIGN KEY ("cuota_id") REFERENCES "cuota"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_cobranza"
  ADD CONSTRAINT "fk_gestion_cobranza_creado_por"
  FOREIGN KEY ("creado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
