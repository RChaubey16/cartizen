-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "agent_name" TEXT,
ADD COLUMN     "agent_token_id" UUID,
ADD COLUMN     "entity_label" TEXT;

-- Cartizen: entries made by agents used to keep the token id in the metadata. Confirmations also
-- carry it, but those are made by the user.
UPDATE "audit_logs"
   SET "agent_token_id" = ("metadata"->>'agentTokenId')::uuid
 WHERE "metadata" ? 'agentTokenId'
   AND "action" <> 'agent_checkout.confirm';

UPDATE "audit_logs" AS log
   SET "agent_name" = token."name"
  FROM "access_tokens" AS token
 WHERE token."id" = log."agent_token_id";

-- CreateIndex
CREATE INDEX "audit_logs_agent_token_id_created_at_idx" ON "audit_logs"("agent_token_id", "created_at");
