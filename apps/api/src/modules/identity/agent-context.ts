import type { AccessTokenScope } from '@cartizen/contracts';
import { AppException } from '../../common/errors/app.exception.js';
import type { Actor } from '../audit/actor.js';

/** An AI agent acting for a user, identified by one of the user's access tokens. */
export type AgentContext = {
  userId: string;
  tokenId: string;
  /** The token's name, e.g. "Claude on my laptop". */
  tokenName: string;
  scopes: readonly AccessTokenScope[];
  requestId: string;
};

/**
 * Checks that the agent's token allows an action. Application services call this, so the
 * rule holds for every interface. Throws FORBIDDEN when the scope is missing.
 *
 * @param agent - The agent.
 * @param scope - The scope the action needs.
 * @returns Nothing; it only throws when the scope is missing.
 */
export function assertScope(agent: AgentContext, scope: AccessTokenScope): void {
  if (!agent.scopes.includes(scope)) {
    throw AppException.forbidden(`This access token lacks the ${scope} scope`);
  }
}

/**
 * Describes the agent for the audit log: the user it acts for and the token it used.
 *
 * @param agent - The agent.
 * @returns The audit actor.
 */
export function toActor(agent: AgentContext): Actor {
  return {
    userId: agent.userId,
    requestId: agent.requestId,
    agent: { tokenId: agent.tokenId, name: agent.tokenName },
  };
}
