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
    // Strip quotes if any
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
  console.log("Checking recent jobs...");
  const { data: jobs, error: jErr } = await supabase
    .from('ai_message_jobs')
    .select('id,conversation_id,inbound_message_id,status,created_at,last_error_code')
    .order('created_at', { ascending: false })
    .limit(5);

  if (jErr) {
    console.error("Error fetching jobs:", jErr);
  } else {
    console.log("Recent Jobs:", JSON.stringify(jobs, null, 2));
    
    for (const job of jobs) {
      const { data: msg } = await supabase
        .from('messages')
        .select('content,sender_type')
        .eq('id', job.inbound_message_id)
        .maybeSingle();
      
      console.log(`Job ${job.id} Status: ${job.status} Error: ${job.last_error_code}`);
      console.log(`  Message content: "${msg?.content}" by ${msg?.sender_type}`);
    }
  }
}

run().catch(console.error);
