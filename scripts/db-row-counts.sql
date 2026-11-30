BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT format($count$
  SELECT %L || E'\t' || count(*) FROM %I.%I
$count$, tablename, schemaname, tablename)
FROM pg_tables
WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
ORDER BY tablename COLLATE "C"
\gexec
COMMIT;
