-- Durable, idempotent WhatsApp AI work queue and side-effect keys.
CREATE TABLE IF NOT EXISTS public.ai_message_jobs (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider text NOT NULL CHECK (provider IN ('twilio', 'meta')),
  provider_message_id text NOT NULL,
  inbound_message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  request_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','reply_sent','side_effects_completed','failed')),
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  reply_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  outbound_provider_message_id text,
  reply_sent_at timestamptz,
  side_effects_completed_at timestamptz,
  last_error_code text,
  last_error_at timestamptz,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_message_id)
);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_claim ON public.ai_message_jobs(status, available_at, created_at);
ALTER TABLE public.ai_message_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_message_jobs FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.ai_knowledge_cache (
  cache_key text PRIMARY KEY,
  knowledge_version text NOT NULL,
  context text NOT NULL,
  match_count integer NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_knowledge_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_knowledge_cache FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS idx_ai_knowledge_cache_expiry ON public.ai_knowledge_cache(expires_at);

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS source_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS leads_source_message_unique ON public.leads(source_message_id) WHERE source_message_id IS NOT NULL;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS idempotency_key text;
CREATE UNIQUE INDEX IF NOT EXISTS appointments_idempotency_unique ON public.appointments(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS messages_provider_external_unique ON public.messages(provider, external_message_id) WHERE external_message_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ingest_and_enqueue_ai_message(
  p_phone_number text, p_external_message_id text, p_provider text, p_message_type text,
  p_content text, p_metadata jsonb, p_request_id text
) RETURNS TABLE (customer jsonb, conversation jsonb, message jsonb, job jsonb, is_duplicate boolean, resumed_ai boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ingest record; v_message messages%ROWTYPE; v_job ai_message_jobs%ROWTYPE;
BEGIN
  SELECT * INTO v_ingest FROM ingest_whatsapp_message(p_phone_number,p_external_message_id,p_provider,p_message_type,p_content,p_metadata);
  SELECT * INTO v_message FROM messages WHERE provider=p_provider AND external_message_id=p_external_message_id;
  IF NOT v_ingest.is_duplicate AND (v_ingest.conversation->>'handling_mode') = 'ai' THEN
    INSERT INTO ai_message_jobs(provider,provider_message_id,inbound_message_id,conversation_id,customer_id,request_id)
    VALUES(p_provider,p_external_message_id,v_message.id,(v_ingest.conversation->>'id')::uuid,(v_ingest.customer->>'id')::uuid,p_request_id)
    ON CONFLICT(provider,provider_message_id) DO NOTHING RETURNING * INTO v_job;
  ELSE SELECT * INTO v_job FROM ai_message_jobs WHERE provider=p_provider AND provider_message_id=p_external_message_id; END IF;
  RETURN QUERY SELECT v_ingest.customer,v_ingest.conversation,to_jsonb(v_message),to_jsonb(v_job),v_ingest.is_duplicate,v_ingest.resumed_ai;
END; $$;

CREATE OR REPLACE FUNCTION public.claim_ai_message_jobs(p_limit integer DEFAULT 5, p_max_attempts integer DEFAULT 5)
RETURNS SETOF public.ai_message_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  RETURN QUERY UPDATE ai_message_jobs j SET status='processing', attempts=j.attempts+1, claimed_at=now(), updated_at=now()
  WHERE j.id IN (SELECT id FROM ai_message_jobs
    WHERE attempts < LEAST(GREATEST(p_max_attempts,1),20)
      AND available_at<=now()
      AND (status IN ('pending','failed','reply_sent') OR (status='processing' AND claimed_at < now() - interval '5 minutes'))
    ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT LEAST(GREATEST(p_limit,1),20))
  RETURNING j.*;
END; $$;
REVOKE ALL ON FUNCTION public.ingest_and_enqueue_ai_message(text,text,text,text,text,jsonb,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.claim_ai_message_jobs(integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_and_enqueue_ai_message(text,text,text,text,text,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_ai_message_jobs(integer,integer) TO service_role;
