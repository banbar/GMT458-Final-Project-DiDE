
BEGIN;

CREATE OR REPLACE VIEW disaster.fault_lines_clean AS
SELECT a.*
FROM disaster.fault_lines a
WHERE NOT EXISTS (
    SELECT 1
    FROM disaster.fault_lines b
    WHERE b.id < a.id
      AND a.fault_type IS NOT DISTINCT FROM b.fault_type
      AND a.geom && b.geom
      AND ST_Equals(a.geom, b.geom)
);

COMMIT;
