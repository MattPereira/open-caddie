UPDATE "user"
SET "role" = CASE WHEN "isPlatformAdmin" THEN 'admin' ELSE 'user' END
WHERE "role" IS DISTINCT FROM CASE WHEN "isPlatformAdmin" THEN 'admin' ELSE 'user' END;
