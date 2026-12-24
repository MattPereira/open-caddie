-- Stop of #790: "account", "session", "verificationToken" and "user"."emailVerified"
-- left schema.ts, but the deployed code still selects "emailVerified", so all
-- four stay until the next step drops them.
SELECT 1;
