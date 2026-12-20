/** Who performed an action, and the request it came from (for correlating logs). */
export type Actor = {
  userId: string;
  requestId: string;
  /** Set when an AI agent acted for the user: the access token it used. */
  agent?: { tokenId: string; name: string };
};
