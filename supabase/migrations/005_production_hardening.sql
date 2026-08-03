-- Safe constraints and indexes used by API filters.
CREATE INDEX IF NOT EXISTS idx_customers_user_created
  ON customers(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_user_status_updated
  ON conversations(user_id, status, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user_status_created
  ON leads(user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_user_date
  ON appointments(user_id, appointment_date, start_time);

-- Private object storage for user-scoped knowledge uploads.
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

DROP POLICY IF EXISTS "Users manage own knowledge files" ON storage.objects;
CREATE POLICY "Users manage own knowledge files"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'knowledge-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'knowledge-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);
