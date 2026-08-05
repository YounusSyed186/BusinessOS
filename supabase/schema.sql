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

-- BEGIN synchronized migration 007_structured_business_ai.sql
-- Structured business data, governed AI context, and complete appointments.
CREATE TABLE public.business_details (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  business_name text NOT NULL, legal_name text, tagline text, short_description text, full_description text,
  primary_email text, support_email text, sales_email text, primary_phone text, whatsapp_phone text, website_url text,
  address_line_1 text, address_line_2 text, city text, state text, postal_code text, country text,
  timezone text NOT NULL DEFAULT 'UTC', service_areas text[] NOT NULL DEFAULT '{}',
  consultation_enabled boolean NOT NULL DEFAULT true, consultation_duration_minutes integer NOT NULL DEFAULT 30 CHECK (consultation_duration_minutes > 0),
  consultation_mode text NOT NULL DEFAULT 'online' CHECK (consultation_mode IN ('online','in_person','phone','multiple')),
  default_currency char(3) NOT NULL DEFAULT 'AUD', accepting_new_clients boolean NOT NULL DEFAULT true,
  response_time_text text, minimum_project_budget numeric(12,2) CHECK (minimum_project_budget IS NULL OR minimum_project_budget >= 0),
  logo_url text, favicon_url text, linkedin_url text, instagram_url text, facebook_url text, youtube_url text, x_url text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.business_details (business_name, short_description, primary_phone, primary_email, address_line_1, website_url, timezone)
SELECT business_name, business_description, business_phone, business_email, business_address, website, timezone FROM public.profiles ORDER BY created_at LIMIT 1
ON CONFLICT (singleton) DO NOTHING;
INSERT INTO public.business_details (business_name) SELECT 'Business' WHERE NOT EXISTS (SELECT 1 FROM public.business_details);

CREATE TABLE public.business_hours (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), day_of_week smallint NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
  is_open boolean NOT NULL DEFAULT true, opens_at time, closes_at time,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT is_open OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at))
);
CREATE TABLE public.business_closures (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), closure_date date NOT NULL UNIQUE, title text NOT NULL, description text,
  is_full_day boolean NOT NULL DEFAULT true, opens_at time, closes_at time,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (is_full_day OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at))
);
CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), name text NOT NULL, slug text NOT NULL UNIQUE, short_description text, description text, category text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','inactive','archived')), is_featured boolean NOT NULL DEFAULT false, display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.service_plans (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  name text NOT NULL, slug text NOT NULL UNIQUE, subtitle text, description text, recommended_for text, price numeric(12,2) CHECK (price IS NULL OR price >= 0), currency char(3) NOT NULL DEFAULT 'AUD',
  price_type text NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed','starting_from','custom_quote','contact_for_price')),
  billing_type text NOT NULL DEFAULT 'one_time' CHECK (billing_type IN ('one_time','monthly','quarterly','yearly','custom')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','inactive','archived')), is_featured boolean NOT NULL DEFAULT false, is_best_seller boolean NOT NULL DEFAULT false,
  call_to_action text NOT NULL DEFAULT 'Enquire now', display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.plan_features (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), plan_id uuid NOT NULL REFERENCES public.service_plans(id) ON DELETE CASCADE,
  title text NOT NULL, description text, is_highlighted boolean NOT NULL DEFAULT false, display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ai_rules (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), name text NOT NULL, rule_key text NOT NULL UNIQUE, description text, instruction text NOT NULL,
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('general','identity','business_information','pricing','services','appointments','lead_capture','customer_data','handoff','safety','response_style')),
  priority integer NOT NULL DEFAULT 100, enforcement_level text NOT NULL DEFAULT 'strict' CHECK (enforcement_level IN ('advisory','normal','strict','mandatory')),
  is_active boolean NOT NULL DEFAULT true, applies_to_ai_mode boolean NOT NULL DEFAULT true, applies_during_human_takeover boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.ai_rules (name,rule_key,category,priority,enforcement_level,instruction) VALUES
('Ask for customer name','ask_customer_name','identity',1,'mandatory','When a new conversation begins and the customer name is unknown, politely ask for the customer name before detailed support. Do not repeatedly ask after it is collected or declined.'),
('Never invent business information','no_business_information_guessing','business_information',2,'mandatory','Never guess business details, working hours, availability, prices, plan names or features. Use structured tables; if unavailable, say so and offer human assistance.'),
('Structured data priority','structured_data_priority','business_information',3,'mandatory','Use structured business details, services, plans and features before knowledge retrieval. Knowledge is not the primary source for live business information.'),
('Verified pricing only','verified_pricing_only','pricing',4,'mandatory','Only communicate prices returned from active plan records. Never estimate, discount, calculate or modify a price.'),
('Appointment required fields','appointment_required_fields','appointments',5,'mandatory','Before creating an appointment collect name, service, date, time, timezone where needed, phone and a requirement summary.'),
('Confirm appointment','confirm_appointment_before_creation','appointments',6,'mandatory','Before saving an appointment summarize the service, date, time and customer details and require explicit confirmation.'),
('Respect human takeover','stop_during_human_takeover','handoff',7,'mandatory','In human handling mode do not send AI replies until the conversation returns to AI mode.'),
('No fake certainty','uncertainty_handoff','safety',8,'strict','When information cannot be verified, state that it is unavailable and offer a human handoff.')
ON CONFLICT (rule_key) DO NOTHING;

ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS conversation_summary text, ADD COLUMN IF NOT EXISTS detected_intent text,
  ADD COLUMN IF NOT EXISTS context_version integer NOT NULL DEFAULT 1, ADD COLUMN IF NOT EXISTS last_summarized_message_at timestamptz,
  ADD COLUMN IF NOT EXISTS summary_updated_at timestamptz, ADD COLUMN IF NOT EXISTS customer_name_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_name_collected_at timestamptz;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS preferred_name text, ADD COLUMN IF NOT EXISTS name_source text,
  ADD COLUMN IF NOT EXISTS name_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_name_source_check;
ALTER TABLE public.customers ADD CONSTRAINT customers_name_source_check CHECK (name_source IS NULL OR name_source IN ('customer_provided','employee_entered','provider_profile'));

CREATE TABLE public.conversation_context (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), conversation_id uuid NOT NULL UNIQUE REFERENCES public.conversations(id) ON DELETE CASCADE,
  current_intent text, previous_intents text[] NOT NULL DEFAULT '{}', customer_requirements jsonb NOT NULL DEFAULT '{}', collected_information jsonb NOT NULL DEFAULT '{}',
  missing_information text[] NOT NULL DEFAULT '{}', unresolved_questions text[] NOT NULL DEFAULT '{}', appointment_draft jsonb NOT NULL DEFAULT '{}', lead_draft jsonb NOT NULL DEFAULT '{}',
  summary text, last_processed_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS plan_id uuid REFERENCES public.service_plans(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS customer_phone text, ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS appointment_type text NOT NULL DEFAULT 'consultation', ADD COLUMN IF NOT EXISTS meeting_mode text NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS requested_service_name text, ADD COLUMN IF NOT EXISTS requirement_summary text, ADD COLUMN IF NOT EXISTS timezone text,
  ADD COLUMN IF NOT EXISTS customer_notes text, ADD COLUMN IF NOT EXISTS internal_notes text, ADD COLUMN IF NOT EXISTS chat_summary text,
  ADD COLUMN IF NOT EXISTS ai_generated_summary boolean NOT NULL DEFAULT true, ADD COLUMN IF NOT EXISTS confirmation_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz, ADD COLUMN IF NOT EXISTS cancelled_at timestamptz, ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS assigned_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';
UPDATE public.appointments a SET customer_name=COALESCE(a.customer_name,c.name,'Unknown'), customer_phone=COALESCE(a.customer_phone,c.phone_number),
  requirement_summary=COALESCE(a.requirement_summary,a.notes,'Existing appointment'), timezone=COALESCE(a.timezone,b.timezone,'UTC'),
  status=CASE WHEN a.status='scheduled' THEN 'pending' ELSE a.status END FROM public.customers c CROSS JOIN public.business_details b WHERE a.customer_id=c.id;
ALTER TABLE public.appointments ALTER COLUMN customer_name SET NOT NULL, ALTER COLUMN customer_phone SET NOT NULL, ALTER COLUMN requirement_summary SET NOT NULL, ALTER COLUMN timezone SET NOT NULL;
ALTER TABLE public.appointments ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check CHECK (status IN ('draft','pending','confirmed','rescheduled','completed','cancelled','no_show'));
ALTER TABLE public.appointments ADD CONSTRAINT appointments_type_check CHECK (appointment_type IN ('consultation','discovery_call','project_discussion','support','follow_up','other'));
ALTER TABLE public.appointments ADD CONSTRAINT appointments_mode_check CHECK (meeting_mode IN ('online','phone','in_person'));
ALTER TABLE public.appointments ADD CONSTRAINT appointments_time_check CHECK (end_time > start_time);

CREATE TABLE public.ai_execution_logs (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL, customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  inbound_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL, intent text, confidence double precision CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  applied_rule_ids uuid[] NOT NULL DEFAULT '{}', tools_called jsonb NOT NULL DEFAULT '[]', sources_used text[] NOT NULL DEFAULT '{}', model_name text, latency_ms integer,
  response_status text NOT NULL DEFAULT 'success' CHECK (response_status IN ('success','failed','handoff','skipped')), error_message text, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_services_active_order ON public.services(status,display_order); CREATE INDEX idx_plans_service_active ON public.service_plans(service_id,status,display_order);
CREATE INDEX idx_features_plan_order ON public.plan_features(plan_id,display_order); CREATE INDEX idx_rules_active_priority ON public.ai_rules(is_active,priority);
CREATE INDEX idx_closures_date ON public.business_closures(closure_date); CREATE INDEX idx_appointments_availability ON public.appointments(appointment_date,start_time,end_time,status);
CREATE INDEX idx_ai_logs_conversation_created ON public.ai_execution_logs(conversation_id,created_at DESC);

DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['business_details','business_hours','business_closures','services','service_plans','plan_features','ai_rules','conversation_context'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS %I_updated_at ON public.%I',t,t); EXECUTE format('CREATE TRIGGER %I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_row_audit_fields()',t,t);
END LOOP; END $$;

ALTER TABLE public.business_details ENABLE ROW LEVEL SECURITY; ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY; ALTER TABLE public.business_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY; ALTER TABLE public.service_plans ENABLE ROW LEVEL SECURITY; ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_rules ENABLE ROW LEVEL SECURITY; ALTER TABLE public.conversation_context ENABLE ROW LEVEL SECURITY; ALTER TABLE public.ai_execution_logs ENABLE ROW LEVEL SECURITY;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['business_details','business_hours','business_closures','services','service_plans','plan_features','ai_rules'] LOOP
  EXECUTE format('CREATE POLICY %I_employee_read ON public.%I FOR SELECT TO authenticated USING (public.is_active_employee())',t,t);
  EXECUTE format('CREATE POLICY %I_admin_write ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())',t,t);
END LOOP; END $$;
CREATE POLICY conversation_context_employee_read ON public.conversation_context FOR SELECT TO authenticated USING (public.is_active_employee());
CREATE POLICY conversation_context_employee_write ON public.conversation_context FOR ALL TO authenticated USING (public.is_active_employee()) WITH CHECK (public.is_active_employee());
CREATE POLICY ai_logs_employee_read ON public.ai_execution_logs FOR SELECT TO authenticated USING (public.is_active_employee());

CREATE OR REPLACE FUNCTION public.invalidate_ai_rules_cache() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_notify('ai_rules_changed','reload'); RETURN COALESCE(NEW,OLD); END $$;
CREATE TRIGGER ai_rules_cache_invalidation AFTER INSERT OR UPDATE OR DELETE ON public.ai_rules FOR EACH STATEMENT EXECUTE FUNCTION public.invalidate_ai_rules_cache();
-- END synchronized migration 007_structured_business_ai.sql

-- BEGIN synchronized migration 008_intermediate_processing_messages.sql
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS message_status text NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS operation_id uuid,
  ADD COLUMN IF NOT EXISTS is_intermediate boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS related_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL;
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_message_status_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_message_status_check CHECK (message_status IN ('processing','completed','failed','cancelled'));

CREATE TABLE public.ai_processing_operations (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  inbound_message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  intermediate_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  final_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  operation_type text NOT NULL CHECK (operation_type IN ('ai_generation','knowledge_search','service_lookup','plan_lookup','business_details_lookup','appointment_availability','appointment_creation','summary_generation','integration_request','human_handoff')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','cancelled','timed_out')),
  started_at timestamptz, completed_at timestamptz, duration_ms integer, error_message text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.messages ADD CONSTRAINT messages_operation_id_fkey FOREIGN KEY (operation_id) REFERENCES public.ai_processing_operations(id) ON DELETE SET NULL;
CREATE INDEX idx_messages_operation ON public.messages(operation_id) WHERE operation_id IS NOT NULL;
CREATE INDEX idx_messages_intermediate ON public.messages(conversation_id,created_at) WHERE is_intermediate;
CREATE INDEX idx_ai_operations_conversation_status ON public.ai_processing_operations(conversation_id,status);
CREATE INDEX idx_ai_operations_inbound_message ON public.ai_processing_operations(inbound_message_id);
CREATE UNIQUE INDEX idx_one_active_operation_per_message ON public.ai_processing_operations(inbound_message_id) WHERE status IN ('pending','processing');
ALTER TABLE public.ai_processing_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_operations_employee_read ON public.ai_processing_operations FOR SELECT TO authenticated USING (public.is_active_employee());

INSERT INTO public.ai_rules(name,rule_key,category,priority,enforcement_level,instruction) VALUES
('Accurate progress messaging','accurate_processing_status','response_style',9,'mandatory','Only state that information is being checked when the corresponding backend operation has actually started. Never claim to be searching, checking availability or contacting a team member unless that action is being performed.'),
('One progress response','single_intermediate_response','response_style',10,'mandatory','Send no more than one intermediate processing response for a customer message unless the operation exceeds the configured extended-delay threshold.'),
('Always finish the interaction','processing_requires_final_response','response_style',11,'mandatory','After sending an intermediate processing message, always send either a final answer, an explicit failure response or a human handoff message. Never leave the customer with only a waiting message.'),
('Hide internal processing details','hide_internal_processing_details','safety',12,'mandatory','Do not mention embeddings, vector databases, RAG, Supabase, model providers, prompts, tokens, APIs, internal errors or database queries to the customer.')
ON CONFLICT(rule_key) DO UPDATE SET instruction=EXCLUDED.instruction,priority=EXCLUDED.priority,enforcement_level=EXCLUDED.enforcement_level,is_active=true;
-- END synchronized migration 008_intermediate_processing_messages.sql

-- BEGIN synchronized migration 009_ai_response_formatting.sql
INSERT INTO public.ai_rules (name, rule_key, description, instruction, category, priority, enforcement_level, is_active, applies_to_ai_mode, applies_during_human_takeover) VALUES
('Warm customer success voice', 'response_warm_customer_success_voice', 'Keeps replies professional, warm and approachable.', 'Write like a knowledgeable customer success representative: professional, warm, friendly and natural. Personalize with the customer name only when it is known. Avoid robotic wording.', 'response_style', 100, 'strict', true, true, false),
('Adaptive response structure', 'response_adaptive_structure', 'Makes detailed replies easy to scan without over-formatting short answers.', 'Start with a brief introduction. For detailed answers, use short WhatsApp-compatible emphasized headings, line breaks and bullet points. Keep simple questions, acknowledgements, terminal confirmations and urgent errors concise.', 'response_style', 101, 'strict', true, true, false),
('Restrained helpful emojis', 'response_restrained_emojis', 'Uses emojis as navigation cues rather than decoration.', 'Use relevant emojis sparingly to improve readability, normally no more than one per section. Do not repeat or decorate every sentence with emojis.', 'response_style', 102, 'normal', true, true, false),
('Structured service responses', 'response_service_structure', 'Standardizes answers about services.', 'For a substantive service enquiry, provide a short overview, what is included, key benefits and an optional next step. Only include verified service information.', 'response_style', 103, 'strict', true, true, false),
('Structured pricing responses', 'response_pricing_structure', 'Makes verified plans and prices easy to compare.', 'For pricing enquiries, present active plans clearly with verified prices, included features and intended customer fit. Never invent prices, discounts or plan details.', 'response_style', 104, 'strict', true, true, false),
('Structured appointment responses', 'response_appointment_structure', 'Clearly requests and confirms appointment details.', 'For appointment collection, clearly list the missing date, time, service and requirement details. For review, summarize the collected details before requesting confirmation. Do not add a follow-up question after a completed confirmation unless another action is genuinely needed.', 'response_style', 105, 'strict', true, true, false),
('Structured knowledge responses', 'response_knowledge_structure', 'Summarizes complex information before details.', 'For detailed knowledge answers, provide a short summary first, then organized details and key takeaways. Do not dump raw source text.', 'response_style', 106, 'strict', true, true, false),
('Helpful contextual CTA', 'response_contextual_cta', 'Encourages a useful next step without reopening completed interactions.', 'End with one helpful, context-specific question or next step when the conversation can meaningfully continue. Do not add a CTA to opt-outs, human handoffs, terminal errors or completed actions.', 'response_style', 107, 'normal', true, true, false)
ON CONFLICT (rule_key) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, instruction=EXCLUDED.instruction, category=EXCLUDED.category, priority=EXCLUDED.priority, enforcement_level=EXCLUDED.enforcement_level, applies_to_ai_mode=EXCLUDED.applies_to_ai_mode, applies_during_human_takeover=EXCLUDED.applies_during_human_takeover, updated_at=now();
-- END synchronized migration 009_ai_response_formatting.sql

-- Bootstrap the first administrator after creating the user in Supabase Auth:
-- INSERT INTO public.employees (user_id, email, display_name, role, status)
-- SELECT id, email, 'Administrator', 'admin', 'active'
-- FROM auth.users WHERE email = 'admin@your-company.com';
