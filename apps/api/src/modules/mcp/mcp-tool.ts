import type { z } from 'zod';

/** One MCP tool: what agents see, and the function that answers a call. */
export type McpTool<Input extends z.ZodType = z.ZodType, Output extends z.ZodType = z.ZodType> = {
  name: string;
  title: string;
  description: string;
  inputSchema: Input;
  outputSchema: Output;
  run: (input: z.output<Input>) => Promise<z.output<Output>>;
  /** Ids of the resources a result is about, for the audit log. */
  resourceIds: (output: z.output<Output>) => string[];
};

/**
 * Declares a tool with its handler types inferred from the schemas, then widens it so
 * different tools fit in one list. That is safe because the SDK validates the input
 * against `inputSchema` before `run` sees it.
 *
 * @param tool - The tool definition.
 * @returns The same tool, ready to register.
 */
export function defineTool<Input extends z.ZodType, Output extends z.ZodType>(
  tool: McpTool<Input, Output>,
): McpTool {
  return tool as unknown as McpTool;
}
