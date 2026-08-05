-- Claim at most one job per conversation and serialize concurrent workers.
CREATE OR REPLACE FUNCTION public.claim_ai_message_jobs(
  p_limit integer DEFAULT 1,
  p_max_attempts integer DEFAULT 5
)
RETURNS SETOF public.ai_message_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH conversation_candidates AS (
    SELECT DISTINCT ON (q.conversation_id)
      q.id,
      q.conversation_id,
      q.created_at
    FROM public.ai_message_jobs q
    WHERE q.attempts < LEAST(GREATEST(p_max_attempts, 1), 20)
      AND q.available_at <= now()
      AND (
        q.status IN ('pending', 'failed', 'reply_sent')
        OR (q.status = 'processing' AND q.claimed_at < now() - interval '5 minutes')
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.ai_message_jobs active
        WHERE active.conversation_id = q.conversation_id
          AND active.status = 'processing'
          AND active.id <> q.id
      )
    ORDER BY q.conversation_id, q.created_at DESC
  ),
  locked_candidates AS (
    SELECT c.id, c.conversation_id, c.created_at
    FROM conversation_candidates c
    WHERE pg_try_advisory_xact_lock(
      hashtextextended(c.conversation_id::text, 0)
    )
    ORDER BY c.created_at
    LIMIT LEAST(GREATEST(p_limit, 1), 3)
  ),
  superseded AS (
    UPDATE public.ai_message_jobs old
    SET
      status = 'superseded',
      superseded_by_job_id = c.id,
      merged_into_job_id = c.id,
      skip_reason = 'newer_conversation_message',
      updated_at = now()
    FROM locked_candidates c
    WHERE old.conversation_id = c.conversation_id
      AND old.id <> c.id
      AND old.status = 'pending'
      AND old.created_at < c.created_at
    RETURNING old.id
  )
  UPDATE public.ai_message_jobs j
  SET
    status = 'processing',
    attempts = j.attempts + 1,
    claimed_at = now(),
    updated_at = now()
  FROM locked_candidates c
  WHERE j.id = c.id
    AND (
      j.status IN ('pending', 'failed', 'reply_sent')
      OR (j.status = 'processing' AND j.claimed_at < now() - interval '5 minutes')
    )
  RETURNING j.*;
END;
$$;
