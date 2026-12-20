import type { AccessTokenScope } from '@cartizen/contracts';
import type { z } from 'zod';
import { AppException } from '../../common/errors/app.exception.js';
import type { AgentContext } from '../identity/agent-context.js';

/** One MCP tool: what agents see, and the function that answers a call. */
export type McpTool<
  Input extends z.ZodType = z.ZodType,
  Output extends z.ZodType = z.ZodType,
  Caller = AgentContext | null,
> = {
  name: string;
  title: string;
  description: string;
  /** Hints for clients, e.g. to decide when to ask the user. */
  hints: { readOnly: boolean; idempotent: boolean };
  /** The scope the caller's token needs to see this tool; null for public tools. */
  scope: AccessTokenScope | null;
  inputSchema: Input;
  outputSchema: Output;
  run: (input: z.output<Input>, caller: Caller) => Promise<z.output<Output>>;
  /** Ids of the resources a result is about, for the audit log. */
  resourceIds: (output: z.output<Output>) => string[];
};

/** What every public tool has in common. */
type PublicTool<I extends z.ZodType, O extends z.ZodType> = Omit<
  McpTool<I, O>,
  'hints' | 'scope' | 'run'
> & { run: (input: z.output<I>) => Promise<z.output<O>> };

/** A tool that acts for a user, so it always has an agent as its caller. */
type AgentTool<I extends z.ZodType, O extends z.ZodType> = McpTool<I, O, AgentContext> & {
  scope: AccessTokenScope;
};

/**
 * Declares a public read-only tool with its handler types inferred from the schemas, then
 * widens it so different tools fit in one list. That is safe because the SDK validates the
 * input against `inputSchema` before `run` sees it.
 *
 * @param tool - The tool definition.
 * @returns The tool, ready to register.
 */
export function definePublicTool<I extends z.ZodType, O extends z.ZodType>(
  tool: PublicTool<I, O>,
): McpTool {
  return {
    ...tool,
    hints: { readOnly: true, idempotent: true },
    scope: null,
  } as unknown as McpTool;
}

/**
 * Declares a tool that acts for the user behind an access token. Calling it without one
 * throws UNAUTHORIZED. The scope here only decides who sees the tool; the application
 * service it calls enforces it.
 *
 * @param tool - The tool definition.
 * @returns The tool, ready to register.
 */
export function defineAgentTool<I extends z.ZodType, O extends z.ZodType>(
  tool: AgentTool<I, O>,
): McpTool {
  return {
    ...tool,
    run: async (input: z.output<I>, caller: AgentContext | null) => {
      if (!caller) throw AppException.unauthorized('An access token is required');
      return tool.run(input, caller);
    },
  } as unknown as McpTool;
}
