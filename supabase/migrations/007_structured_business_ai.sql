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
