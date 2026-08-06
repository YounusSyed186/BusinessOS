import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

try {
  const envContent = fs.readFileSync('.env', 'utf8');
  envContent.split(/\r?\n/).forEach(line => {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.startsWith('#')) return;
    const delimiterIdx = cleanLine.indexOf('=');
    if (delimiterIdx === -1) return;
    const key = cleanLine.substring(0, delimiterIdx).trim();
    let val = cleanLine.substring(delimiterIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  });
} catch (err) {
  console.warn("Could not read .env file:", err.message);
}

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const days = [
    { day_of_week: 0, is_open: false, opens_at: null, closes_at: null },
    { day_of_week: 1, is_open: true, opens_at: '09:00:00', closes_at: '17:00:00' },
    { day_of_week: 2, is_open: true, opens_at: '09:00:00', closes_at: '17:00:00' },
    { day_of_week: 3, is_open: true, opens_at: '09:00:00', closes_at: '17:00:00' },
    { day_of_week: 4, is_open: true, opens_at: '09:00:00', closes_at: '17:00:00' },
    { day_of_week: 5, is_open: true, opens_at: '09:00:00', closes_at: '17:00:00' },
    { day_of_week: 6, is_open: false, opens_at: null, closes_at: null },
  ];

  for (const day of days) {
    const { error } = await supabase
      .from('business_hours')
      .upsert(day, { onConflict: 'day_of_week' });
    if (error) {
      console.error(`Error for day ${day.day_of_week}:`, error);
    } else {
      console.log(`Seeded day ${day.day_of_week}`);
    }
  }
}

run().catch(console.error);
