import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// Simple manual .env parser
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

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing Supabase configuration");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function run() {
  const { data: business } = await supabase
    .from('business_details')
    .select('id, business_name')
    .maybeSingle();
  console.log("business_details table id:", business?.id, "name:", business?.business_name);

  const { data: emb } = await supabase
    .from('business_knowledge_embeddings')
    .select('business_id, id, title')
    .limit(3);
  
  console.log("Sample embeddings from business_knowledge_embeddings:");
  emb?.forEach(e => {
    console.log(`- [Emb ID: ${e.id}] title: "${e.title}" | business_id: "${e.business_id}"`);
  });
}

run().catch(console.error);
