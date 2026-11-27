import { z } from "zod";

export const peopleSearchQuerySchema = z
  .object({
    search: z.string().trim().min(2).max(120),
  })
  .strict();

export type PeopleSearchQuery = z.infer<typeof peopleSearchQuerySchema>;

export const personSchema = z
  .object({
    id: z.string(),
    email: z.email(),
    name: z.string().nullable(),
    avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
  })
  .strict();

export type Person = z.infer<typeof personSchema>;

export const peopleSearchResponseSchema = z.object({
  data: z.array(personSchema),
});

export type PeopleSearchResponse = z.infer<typeof peopleSearchResponseSchema>;
