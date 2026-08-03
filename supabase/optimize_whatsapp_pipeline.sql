-- Idempotent repair for an existing shared-workspace database.
-- These definitions are identical to schema.sql and are service-role-only.

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS human_takeover_until timestamptz;

CREATE OR REPLACE FUNCTION public.ingest_whatsapp_message(
  p_phone_number text, p_external_message_id text, p_provider text,
  p_message_type text, p_content text, p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS TABLE (customer jsonb, conversation jsonb, is_duplicate boolean, resumed_ai boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_phone text := regexp_replace(trim(p_phone_number), '^whatsapp:', '', 'i');
  v_customer public.customers%ROWTYPE;
  v_conversation public.conversations%ROWTYPE;
  v_duplicate boolean := false;
  v_resumed boolean := false;
  v_now timestamptz := now();
BEGIN
  IF v_phone = '' OR p_external_message_id IS NULL OR trim(p_external_message_id) = '' THEN
    RAISE EXCEPTION 'Phone number and external message ID are required';
  END IF;
  INSERT INTO public.customers (phone_number) VALUES (v_phone)
  ON CONFLICT (phone_number) DO UPDATE SET phone_number = EXCLUDED.phone_number
  RETURNING * INTO v_customer;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_customer.id::text || ':' || p_provider, 0));
  SELECT * INTO v_conversation FROM public.conversations
  WHERE customer_id = v_customer.id AND provider = p_provider AND status = 'open'
  ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.conversations (customer_id, channel, provider, status, handling_mode)
    VALUES (v_customer.id, 'whatsapp', p_provider, 'open', 'ai') RETURNING * INTO v_conversation;
    INSERT INTO public.conversation_activity (conversation_id, activity_type, description, actor_type)
    VALUES (v_conversation.id, 'conversation_created', 'New conversation started', 'system');
  END IF;
  IF EXISTS (SELECT 1 FROM public.messages WHERE external_message_id = p_external_message_id) THEN
    v_duplicate := true;
    RETURN QUERY SELECT to_jsonb(v_customer), to_jsonb(v_conversation), v_duplicate, v_resumed;
    RETURN;
  END IF;
  IF v_conversation.handling_mode = 'human'
     AND (v_conversation.human_takeover_until IS NULL OR v_conversation.human_takeover_until <= v_now) THEN
    UPDATE public.conversations SET handling_mode = 'ai', human_takeover_until = NULL
    WHERE id = v_conversation.id RETURNING * INTO v_conversation;
    v_resumed := true;
    INSERT INTO public.conversation_activity (conversation_id, activity_type, description, actor_type)
    VALUES (v_conversation.id, 'assigned_to_ai', 'AI resumed after the human takeover timeout', 'system');
  END IF;
  INSERT INTO public.messages
    (conversation_id, customer_id, direction, sender_type, message_type, content, external_message_id, provider, metadata)
  VALUES (v_conversation.id, v_customer.id, 'inbound', 'customer', p_message_type, p_content,
          p_external_message_id, p_provider, COALESCE(p_metadata, '{}'::jsonb));
  UPDATE public.conversations SET last_message_at = v_now
  WHERE id = v_conversation.id RETURNING * INTO v_conversation;
  INSERT INTO public.conversation_activity (conversation_id, activity_type, description, actor_type)
  VALUES (v_conversation.id, 'message_received', 'Customer sent a ' || p_message_type || ' message', 'customer');
  RETURN QUERY SELECT to_jsonb(v_customer), to_jsonb(v_conversation), v_duplicate, v_resumed;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_whatsapp_outbound(
  p_conversation_id uuid, p_customer_id uuid, p_external_message_id text,
  p_provider text, p_content text, p_metadata jsonb DEFAULT '{}'::jsonb,
  p_sender_type text DEFAULT 'ai', p_message_type text DEFAULT 'text'
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_message public.messages%ROWTYPE;
BEGIN
  SELECT * INTO v_message FROM public.messages WHERE external_message_id = p_external_message_id;
  IF FOUND THEN RETURN to_jsonb(v_message); END IF;
  INSERT INTO public.messages
    (conversation_id, customer_id, direction, sender_type, message_type, content, external_message_id, provider, metadata)
  VALUES (p_conversation_id, p_customer_id, 'outbound', p_sender_type, p_message_type, p_content,
          p_external_message_id, p_provider, COALESCE(p_metadata, '{}'::jsonb)) RETURNING * INTO v_message;
  UPDATE public.conversations SET last_message_at = v_message.created_at WHERE id = p_conversation_id;
  INSERT INTO public.conversation_activity (conversation_id, activity_type, description, actor_type)
  VALUES (p_conversation_id, 'message_sent',
          CASE WHEN p_sender_type = 'ai' THEN 'AI sent a message' ELSE 'Human sent a message' END, p_sender_type);
  RETURN to_jsonb(v_message);
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_whatsapp_message(text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_whatsapp_outbound(uuid, uuid, text, text, text, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_whatsapp_message(text, text, text, text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_whatsapp_outbound(uuid, uuid, text, text, text, jsonb, text, text) TO service_role;

-- Make the new RPCs visible to PostgREST immediately, then return their exact
-- deployed signatures as confirmation in the SQL Editor results pane.
NOTIFY pgrst, 'reload schema';

SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  p.prosecdef AS security_definer
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('ingest_whatsapp_message', 'record_whatsapp_outbound')
ORDER BY p.proname;
