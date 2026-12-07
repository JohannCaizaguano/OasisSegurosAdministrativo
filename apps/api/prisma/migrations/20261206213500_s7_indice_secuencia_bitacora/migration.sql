-- Sprint 7 (HT-17, HU-65, HU-66): índice compuesto en pago, secuencia anual de pólizas y
-- bitácora con usuario_id nullable para acciones automáticas del sistema.

CREATE INDEX "idx_pago_poliza_estado" ON "pago"("poliza_id", "estado");

CREATE TABLE "secuencia_poliza" (
  "anio" INTEGER NOT NULL,
  "ultimo_numero" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "pk_secuencia_poliza" PRIMARY KEY ("anio")
);

ALTER TABLE "bitacora_auditoria" ALTER COLUMN "usuario_id" DROP NOT NULL;
