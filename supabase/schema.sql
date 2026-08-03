-- BusinessOS fresh schema: one shared internal company workspace.
-- Run on a fresh Supabase project. Authentication identifies employees;
-- business records are shared and are never scoped by auth.users.id.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

CREATE TYPE public.employee_role AS ENUM ('admin', 'staff');
CREATE TYPE public.employee_status AS ENUM ('invited', 'active', 'disabled');

CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  display_name text,
  role public.employee_role NOT NULL DEFAULT 'staff',
  status public.employee_status NOT NULL DEFAULT 'invited',
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_active_employee(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees
    WHERE user_id = check_user_id AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees
    WHERE user_id = check_user_id AND status = 'active' AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_employee(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_employee(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  business_name text NOT NULL DEFAULT 'BusinessOS',
  business_description text,
  business_phone text,
  business_email text,
  business_address text,
  website text,
  timezone text NOT NULL DEFAULT 'UTC',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.business_settings (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  ai_enabled boolean NOT NULL DEFAULT true,
  ai_name text NOT NULL DEFAULT 'Sarah',
  ai_personality text NOT NULL DEFAULT 'Friendly, professional, concise',
  ai_language text NOT NULL DEFAULT 'English',
  ai_response_style text NOT NULL DEFAULT 'conversational',
  business_hours_enabled boolean NOT NULL DEFAULT false,
  business_hours_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  auto_handoff_enabled boolean NOT NULL DEFAULT true,
  confidence_threshold double precision NOT NULL DEFAULT 0.70 CHECK (confidence_threshold BETWEEN 0 AND 1),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone_number text NOT NULL UNIQUE,
  name text,
  email text,
  notes text,
  tags text[] NOT NULL DEFAULT '{}',
  lead_status text NOT NULL DEFAULT 'new',
  lead_score integer NOT NULL DEFAULT 0 CHECK (lead_score >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'whatsapp',
  provider text NOT NULL DEFAULT 'meta',
  external_conversation_id text,
  status text NOT NULL DEFAULT 'open',
  handling_mode text NOT NULL DEFAULT 'ai',
  human_takeover_until timestamptz,
  assigned_agent text,
  last_message_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  direction text NOT NULL,
  sender_type text NOT NULL,
  message_type text NOT NULL DEFAULT 'text',
  content text NOT NULL,
  external_message_id text UNIQUE,
  provider text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.conversation_activity (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  activity_type text NOT NULL,
  description text NOT NULL,
  actor_type text NOT NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.knowledge_documents (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  title text NOT NULL,
  source_type text NOT NULL,
  source_url text,
  file_path text,
  status text NOT NULL DEFAULT 'processing',
  error_message text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id uuid NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  content text NOT NULL,
  embedding vector(768),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'new',
  source text NOT NULL DEFAULT 'whatsapp',
  requirement text,
  budget text,
  timeline text,
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  title text NOT NULL,
  appointment_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL DEFAULT 'scheduled',
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE TABLE public.integrations (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider text NOT NULL UNIQUE,
  is_enabled boolean NOT NULL DEFAULT false,
  is_connected boolean NOT NULL DEFAULT false,
  credentials jsonb NOT NULL DEFAULT '{}'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_employees_status_role ON public.employees(status, role);
CREATE INDEX idx_customers_created_at ON public.customers(created_at DESC);
CREATE INDEX idx_conversations_customer_id ON public.conversations(customer_id);
CREATE INDEX idx_conversations_status_updated ON public.conversations(status, last_message_at DESC);
CREATE INDEX idx_messages_conversation_created ON public.messages(conversation_id, created_at);
CREATE INDEX idx_messages_customer_id ON public.messages(customer_id);
CREATE INDEX idx_activity_conversation_created ON public.conversation_activity(conversation_id, created_at DESC);
CREATE INDEX idx_knowledge_documents_status ON public.knowledge_documents(status);
CREATE INDEX idx_knowledge_chunks_document_id ON public.knowledge_chunks(document_id);
CREATE INDEX idx_knowledge_chunks_embedding ON public.knowledge_chunks
  USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX idx_leads_status_created ON public.leads(status, created_at DESC);
CREATE INDEX idx_leads_customer_id ON public.leads(customer_id);
CREATE INDEX idx_appointments_date_time ON public.appointments(appointment_date, start_time);
CREATE INDEX idx_appointments_customer_id ON public.appointments(customer_id);

CREATE OR REPLACE FUNCTION public.set_row_audit_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  NEW.updated_by = COALESCE(auth.uid(), NEW.updated_by);
  RETURN NEW;
END;
$$;

CREATE TRIGGER employees_audit BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER profiles_audit BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER business_settings_audit BEFORE UPDATE ON public.business_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER customers_audit BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER conversations_audit BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER knowledge_documents_audit BEFORE UPDATE ON public.knowledge_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER leads_audit BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER appointments_audit BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();
CREATE TRIGGER integrations_audit BEFORE UPDATE ON public.integrations
  FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields();

-- Global vector search. RLS still determines whether the caller can read chunks.
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
  query_embedding vector(768),
  match_threshold double precision,
  match_count integer
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  content text,
  similarity double precision,
  document_title text,
  metadata jsonb
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    kc.id,
    kc.document_id,
    kc.content,
    1 - (kc.embedding <=> query_embedding) AS similarity,
    kd.title AS document_title,
    kc.metadata
  FROM public.knowledge_chunks AS kc
  JOIN public.knowledge_documents AS kd ON kd.id = kc.document_id
  WHERE kd.status IN ('ready', 'completed')
    AND 1 - (kc.embedding <=> query_embedding) > match_threshold
  ORDER BY kc.embedding <=> query_embedding
  LIMIT GREATEST(0, LEAST(match_count, 100));
$$;

REVOKE ALL ON FUNCTION public.match_knowledge_chunks(vector, double precision, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks(vector, double precision, integer)
  TO authenticated, service_role;

-- Atomic webhook ingestion keeps Twilio retries idempotent and minimizes API round trips.
CREATE OR REPLACE FUNCTION public.ingest_whatsapp_message(
  p_phone_number text,
  p_external_message_id text,
  p_provider text,
  p_message_type text,
  p_content text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS TABLE (customer jsonb, conversation jsonb, is_duplicate boolean, resumed_ai boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  INSERT INTO public.customers (phone_number)
  VALUES (v_phone)
  ON CONFLICT (phone_number) DO UPDATE SET phone_number = EXCLUDED.phone_number
  RETURNING * INTO v_customer;

  -- Serialize conversation creation for this customer/provider pair.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_customer.id::text || ':' || p_provider, 0));
  SELECT * INTO v_conversation
  FROM public.conversations
  WHERE customer_id = v_customer.id AND provider = p_provider AND status = 'open'
  ORDER BY created_at DESC LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.conversations (customer_id, channel, provider, status, handling_mode)
    VALUES (v_customer.id, 'whatsapp', p_provider, 'open', 'ai')
    RETURNING * INTO v_conversation;
    INSERT INTO public.conversation_activity
      (conversation_id, activity_type, description, actor_type)
    VALUES (v_conversation.id, 'conversation_created', 'New conversation started', 'system');
  END IF;

  IF EXISTS (SELECT 1 FROM public.messages WHERE external_message_id = p_external_message_id) THEN
    v_duplicate := true;
    RETURN QUERY SELECT to_jsonb(v_customer), to_jsonb(v_conversation), v_duplicate, v_resumed;
    RETURN;
  END IF;

  IF v_conversation.handling_mode = 'human'
     AND (v_conversation.human_takeover_until IS NULL OR v_conversation.human_takeover_until <= v_now) THEN
    UPDATE public.conversations
    SET handling_mode = 'ai', human_takeover_until = NULL
    WHERE id = v_conversation.id RETURNING * INTO v_conversation;
    v_resumed := true;
    INSERT INTO public.conversation_activity
      (conversation_id, activity_type, description, actor_type)
    VALUES (v_conversation.id, 'assigned_to_ai', 'AI resumed after the human takeover timeout', 'system');
  END IF;

  INSERT INTO public.messages
    (conversation_id, customer_id, direction, sender_type, message_type, content,
     external_message_id, provider, metadata)
  VALUES
    (v_conversation.id, v_customer.id, 'inbound', 'customer', p_message_type, p_content,
     p_external_message_id, p_provider, COALESCE(p_metadata, '{}'::jsonb));

  UPDATE public.conversations SET last_message_at = v_now
  WHERE id = v_conversation.id RETURNING * INTO v_conversation;
  INSERT INTO public.conversation_activity
    (conversation_id, activity_type, description, actor_type)
  VALUES (v_conversation.id, 'message_received', 'Customer sent a ' || p_message_type || ' message', 'customer');

  RETURN QUERY SELECT to_jsonb(v_customer), to_jsonb(v_conversation), v_duplicate, v_resumed;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_whatsapp_outbound(
  p_conversation_id uuid,
  p_customer_id uuid,
  p_external_message_id text,
  p_provider text,
  p_content text,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_sender_type text DEFAULT 'ai',
  p_message_type text DEFAULT 'text'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_message public.messages%ROWTYPE;
BEGIN
  SELECT * INTO v_message FROM public.messages
  WHERE external_message_id = p_external_message_id;
  IF FOUND THEN RETURN to_jsonb(v_message); END IF;

  INSERT INTO public.messages
    (conversation_id, customer_id, direction, sender_type, message_type, content,
     external_message_id, provider, metadata)
  VALUES
    (p_conversation_id, p_customer_id, 'outbound', p_sender_type, p_message_type, p_content,
     p_external_message_id, p_provider, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING * INTO v_message;
  UPDATE public.conversations SET last_message_at = v_message.created_at WHERE id = p_conversation_id;
  INSERT INTO public.conversation_activity
    (conversation_id, activity_type, description, actor_type)
  VALUES (p_conversation_id, 'message_sent',
          CASE WHEN p_sender_type = 'ai' THEN 'AI sent a message' ELSE 'Human sent a message' END,
          p_sender_type);
  RETURN to_jsonb(v_message);
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_whatsapp_message(text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_whatsapp_outbound(uuid, uuid, text, text, text, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_whatsapp_message(text, text, text, text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_whatsapp_outbound(uuid, uuid, text, text, text, jsonb, text, text) TO service_role;

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY employees_read ON public.employees FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY employees_admin_insert ON public.employees FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
CREATE POLICY employees_admin_update ON public.employees FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY employees_admin_delete ON public.employees FOR DELETE TO authenticated
  USING (public.is_admin());

CREATE POLICY profiles_employee_read ON public.profiles FOR SELECT TO authenticated
  USING (public.is_active_employee());
CREATE POLICY profiles_admin_write ON public.profiles FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY settings_employee_read ON public.business_settings FOR SELECT TO authenticated
  USING (public.is_active_employee());
CREATE POLICY settings_admin_write ON public.business_settings FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Active staff and admins share all operational and knowledge data.
CREATE POLICY customers_employee_all ON public.customers FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY conversations_employee_all ON public.conversations FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY messages_employee_all ON public.messages FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY activity_employee_all ON public.conversation_activity FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY knowledge_documents_employee_all ON public.knowledge_documents FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY knowledge_chunks_employee_all ON public.knowledge_chunks FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY leads_employee_all ON public.leads FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY appointments_employee_all ON public.appointments FOR ALL TO authenticated
  USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());

CREATE POLICY integrations_admin_all ON public.integrations FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.profiles (business_name) VALUES ('BusinessOS');
INSERT INTO public.business_settings DEFAULT VALUES;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'knowledge-documents',
  'knowledge-documents',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY knowledge_files_employee_read
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'knowledge-documents' AND public.is_active_employee());

CREATE POLICY knowledge_files_employee_insert
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'knowledge-documents' AND public.is_active_employee());

CREATE POLICY knowledge_files_employee_update
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'knowledge-documents' AND public.is_active_employee())
WITH CHECK (bucket_id = 'knowledge-documents' AND public.is_active_employee());

CREATE POLICY knowledge_files_employee_delete
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'knowledge-documents' AND public.is_active_employee());

-- Supabase API roles need object privileges before row-level policies are evaluated.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

-- Bootstrap the first administrator after creating the user in Supabase Auth:
-- INSERT INTO public.employees (user_id, email, display_name, role, status)
-- SELECT id, email, 'Administrator', 'admin', 'active'
-- FROM auth.users WHERE email = 'admin@your-company.com';
