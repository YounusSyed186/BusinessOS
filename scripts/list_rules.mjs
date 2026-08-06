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
  const { data: rules } = await supabase.from('ai_rules').select('*').eq('is_active', true);
  console.log("=== ACTIVE RULES ===");
  rules.forEach(r => {
    console.log(`[${r.category}] ${r.name} (${r.rule_key}, priority ${r.priority}, ${r.enforcement_level}):`);
    console.log(`  "${r.instruction}"`);
  });
}

run().catch(console.error);
