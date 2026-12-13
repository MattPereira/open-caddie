import { z } from "zod";

export const CLIENT_ERROR_LIMIT = 20;
export const CLIENT_ERROR_MESSAGE_MAX = 2000;

export const ClientErrorSchema = z.object({
  at: z.string().max(40),
  kind: z.enum(["error", "unhandledrejection", "console", "boundary"]),
  message: z.string().max(CLIENT_ERROR_MESSAGE_MAX),
  digest: z.string().max(100).optional(),
});

export type ClientError = z.infer<typeof ClientErrorSchema>;
