-- Stop of #806: "user"."isPlatformAdmin" left schema.ts, but the deployed code
-- still selects it, so it stays until the next step drops it.
SELECT 1;
