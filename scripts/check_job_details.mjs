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

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function run() {
  const jobId = "610b3fd3-7b37-4a1d-b66b-e0d4aa7e0ab6";
  const { data: job } = await supabase.from('ai_message_jobs').select('*').eq('id', jobId).single();
  console.log("=== JOB DETAIL ===");
  console.log(JSON.stringify(job, null, 2));

  const { data: conversation } = await supabase.from('conversations').select('*').eq('id', job.conversation_id).single();
  console.log("=== CONVERSATION ===");
  console.log(JSON.stringify(conversation, null, 2));

  const { data: context } = await supabase.from('conversation_context').select('*').eq('conversation_id', job.conversation_id).maybeSingle();
  console.log("=== CONVERSATION CONTEXT ===");
  console.log(JSON.stringify(context, null, 2));

  const { data: customer } = await supabase.from('customers').select('*').eq('id', job.customer_id).single();
  console.log("=== CUSTOMER ===");
  console.log(JSON.stringify(customer, null, 2));

  const { data: appointments } = await supabase.from('appointments').select('*').eq('conversation_id', job.conversation_id);
  console.log("=== APPOINTMENTS ===");
  console.log(JSON.stringify(appointments, null, 2));
}

run().catch(console.error);
