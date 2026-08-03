-- Apply once to an existing shared-workspace database.
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS human_takeover_until timestamptz;

-- Existing human conversations have no deadline and should resume on their
-- next inbound message. New conversations already default to AI mode.
