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
