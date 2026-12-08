-- AlterTable
ALTER TABLE "usuario"
  ADD COLUMN "cargo" TEXT;

-- AlterTable
ALTER TABLE "cliente"
  ADD COLUMN "direccion" TEXT,
  ADD COLUMN "contacto_alterno" TEXT,
  ADD COLUMN "representante_legal" TEXT;

-- CreateTable
CREATE TABLE "nota_cliente" (
  "id" UUID NOT NULL,
  "cliente_id" UUID NOT NULL,
  "contenido" TEXT NOT NULL,
  "creado_por_id" UUID NOT NULL,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "pk_nota_cliente" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_nota_cliente_cliente_id" ON "nota_cliente"("cliente_id");

-- AddForeignKey
ALTER TABLE "nota_cliente"
  ADD CONSTRAINT "fk_nota_cliente_cliente"
  FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nota_cliente"
  ADD CONSTRAINT "fk_nota_cliente_creado_por"
  FOREIGN KEY ("creado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
