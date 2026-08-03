-- Demo User Setup Script for BusinessOS AI
-- Run this in your Supabase SQL Editor to create a test user

-- First, create a demo user in Supabase Auth
-- You can do this through the Supabase Dashboard or using the API

-- For manual setup via Supabase Dashboard:
-- 1. Go to Authentication > Users
-- 2. Click "Add User"
-- 3. Enter email: younussyed1011@gmail.com
-- 4. Enter password: test123
-- 5. Click "Create User"

-- Then run this SQL to create the profile and settings for the demo user:

-- Insert profile
INSERT INTO profiles (user_id, business_name, business_description, business_phone, business_email, business_address, website, timezone)
VALUES (
  '009c7a36-664f-493b-8137-03750923eaf6',  -- Replace with the actual user ID from Supabase Auth
  'Demo Business',
  'This is a demo business account for testing BusinessOS AI',
  '+1234567890',
  'younussyed1011@gmail.com',
  '123 Demo Street, Demo City, 12345',
  'https://demobusiness.com',
  'America/New_York'
)
ON CONFLICT (user_id) DO UPDATE SET
  business_name = EXCLUDED.business_name,
  business_description = EXCLUDED.business_description,
  updated_at = NOW();

-- Insert business settings
INSERT INTO business_settings (user_id, ai_enabled, ai_name, ai_personality, ai_language, ai_response_style, business_hours_enabled, business_hours_config, auto_handoff_enabled, confidence_threshold)
VALUES (
  '009c7a36-664f-493b-8137-03750923eaf6',  -- Replace with the actual user ID
  true,
  'Sarah',
  'Friendly, professional, and concise',
  'English',
  'conversational',
  true,
  '{"start": "09:00", "end": "17:00", "days": [1, 2, 3, 4, 5]}',
  true,
  0.7
)
ON CONFLICT (user_id) DO UPDATE SET
  ai_enabled = EXCLUDED.ai_enabled,
  ai_name = EXCLUDED.ai_name,
  updated_at = NOW();

-- Create a sample customer
INSERT INTO customers (user_id, phone_number, name, email, lead_status, lead_score)
VALUES (
  '009c7a36-664f-493b-8137-03750923eaf6',
  '+1987654320',
  'John Doe',
  'john@example.com',
  'new',
  50
)
ON CONFLICT (phone_number) DO NOTHING;

-- Create a sample conversation
INSERT INTO conversations (user_id, customer_id, channel, provider, status, handling_mode)
SELECT 
  '009c7a36-664f-493b-8137-03750923eaf6',
  id,
  'whatsapp',
  'meta',
  'open',
  'ai'
FROM customers 
WHERE phone_number = '+1987654320' AND user_id = '009c7a36-664f-493b-8137-03750923eaf6'
LIMIT 1
ON CONFLICT DO NOTHING;

-- Instructions:
-- 1. Create the user in Supabase Dashboard > Authentication > Users
-- 2. Copy the user ID from the created user
-- 3. Replace 'DEMO_USER_ID_HERE' with the actual user ID in the queries above
-- 4. Run the modified queries in Supabase SQL Editor

-- Test Credentials:
-- Email: younussyed1011@gmail.com
-- Password: test123
