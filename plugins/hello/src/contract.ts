// zod/mini keeps the panel bundle small: this module is bundled into dist/ui.js.
import * as z from "zod/mini";

/** Wire contract of `GET /calls`, shared by the server entry and the panel entry. */
export const callsQuerySchema = z.object({
  roomId: z.optional(z.string().check(z.minLength(1), z.maxLength(64))),
});

export const helloCallSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  messageId: z.string(),
  userId: z.string(),
  args: z.string(),
  // The server sends a Date, which JSON turns into an ISO string; parsing restores the Date.
  createdAt: z.coerce.date(),
});

export const callsResponseSchema = z.object({ data: z.array(helloCallSchema) });

export type HelloCall = z.output<typeof helloCallSchema>;
export type CallsResponse = z.output<typeof callsResponseSchema>;
