-- Recibos de una repetición de la evaluación (HT-10), para recibos.csv del escenario.
-- Uso en el VPS (al terminar la repetición y cuando la cola de anclaje esté vacía):
--   docker compose -p oasis exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
--     -v rep="'rep1'" -v desde="'2026-12-29T03:00:00Z'" -f - < infra/evaluacion/recibos.sql \
--     >> datos/E2/recibos.csv
-- La primera vez se agrega la cabecera: id,repeticion,estado,creadoEn,ancladoEn
-- `desde` es el inicio de la repetición (calentamiento incluido): los recibos se crean al validar.
\pset format csv
\pset tuples_only on
SELECT r.id, :rep AS repeticion, r.estado, r.creado_en AS "creadoEn", r.anclado_en AS "ancladoEn"
FROM recibo r
WHERE r.creado_en >= (:desde)::timestamptz - interval '1 minute'
ORDER BY r.creado_en;
