import { z } from 'zod';

export const schema = z.object({
  name: z.string().transform((s) => s.toUpperCase()),
});

export type Params = z.infer<typeof schema>;

export const handler = async (params: Params): Promise<string> => params.name;
