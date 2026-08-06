UPDATE public.ai_rules
SET
  name = 'Book appointments immediately',
  description = 'Creates appointments without final approval when required details are complete.',
  instruction = 'When appointment details are complete, use the controlled appointment tool to create the appointment immediately. Do not require final booking approval, email verification, or email confirmation. Customer email is optional contact data only and must never block appointment booking.',
  priority = 6,
  enforcement_level = 'mandatory',
  always_apply = true,
  is_active = true,
  applies_to_ai_mode = true,
  updated_at = now()
WHERE rule_key = 'confirm_appointment_before_creation';

INSERT INTO public.ai_rules (
  name,
  rule_key,
  description,
  instruction,
  category,
  priority,
  enforcement_level,
  always_apply,
  is_active,
  applies_to_ai_mode,
  applies_during_human_takeover
)
VALUES (
  'Appointment email is optional',
  'appointment_email_optional_no_confirmation',
  'Prevents invented email verification or confirmation during booking.',
  'For appointment booking, never ask for email to confirm, verify, or send appointment confirmation. If the customer voluntarily shares an email address, store it as optional contact data only. Never say an email will be sent unless a real email-sending tool exists and succeeds.',
  'appointments',
  5,
  'mandatory',
  true,
  true,
  true,
  false
)
ON CONFLICT (rule_key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  instruction = EXCLUDED.instruction,
  category = EXCLUDED.category,
  priority = EXCLUDED.priority,
  enforcement_level = EXCLUDED.enforcement_level,
  always_apply = EXCLUDED.always_apply,
  is_active = EXCLUDED.is_active,
  applies_to_ai_mode = EXCLUDED.applies_to_ai_mode,
  applies_during_human_takeover = EXCLUDED.applies_during_human_takeover,
  updated_at = now();

UPDATE public.ai_rules
SET
  description = 'Clearly handles appointment detail collection and booked responses.',
  instruction = 'For appointment collection, clearly list only missing required details such as date, time, service, phone, or requirement. Do not ask for customer email, final booking approval, email verification, or appointment confirmation. For completed bookings, keep the response concise and do not add a follow-up question unless another action is genuinely needed.',
  is_active = true,
  applies_to_ai_mode = true,
  updated_at = now()
WHERE rule_key = 'response_appointment_structure';
