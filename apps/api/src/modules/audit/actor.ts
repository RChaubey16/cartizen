/** Who performed an admin action, and the request it came from (for correlating logs). */
export type Actor = {
  userId: string;
  requestId: string;
};
