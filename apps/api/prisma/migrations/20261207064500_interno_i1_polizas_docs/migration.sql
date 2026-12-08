-- AlterTable
ALTER TABLE "poliza"
  ADD COLUMN "bien_asegurado" TEXT,
  ADD COLUMN "beneficiarios" TEXT,
  ADD COLUMN "deducible" TEXT;

-- CreateTable
CREATE TABLE "documento_poliza" (
  "id" UUID NOT NULL,
  "poliza_id" UUID NOT NULL,
  "nombre_original" TEXT NOT NULL,
  "tipo_mime" TEXT NOT NULL,
  "tamano_bytes" INTEGER NOT NULL,
  "ruta_almacen" TEXT NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_por_id" UUID NOT NULL,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "pk_documento_poliza" PRIMARY KEY ("id"),
  CONSTRAINT "ck_documento_poliza_tamano" CHECK ("tamano_bytes" > 0 AND "tamano_bytes" <= 5242880)
);

-- CreateIndex
CREATE INDEX "idx_documento_poliza_poliza_id" ON "documento_poliza"("poliza_id");

-- AddForeignKey
ALTER TABLE "documento_poliza"
  ADD CONSTRAINT "fk_documento_poliza_poliza"
  FOREIGN KEY ("poliza_id") REFERENCES "poliza"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_poliza"
  ADD CONSTRAINT "fk_documento_poliza_creado_por"
  FOREIGN KEY ("creado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
