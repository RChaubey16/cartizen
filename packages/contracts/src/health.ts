import { z } from 'zod';

export const HealthCheckResultSchema = z.object({
  status: z.enum(['up', 'down']),
  latencyMs: z.number().optional(),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  checks: z.record(z.string(), HealthCheckResultSchema).optional(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
