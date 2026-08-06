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
  const { data: hours } = await supabase.from('business_hours').select('*');
  console.log("=== BUSINESS HOURS ===");
  console.log(JSON.stringify(hours, null, 2));

  const { data: closures } = await supabase.from('business_closures').select('*');
  console.log("=== BUSINESS CLOSURES ===");
  console.log(JSON.stringify(closures, null, 2));
}

run().catch(console.error);
