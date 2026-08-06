import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import { GoogleGenerativeAI } from '@google/generative-ai';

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

const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) {
  console.error("Missing GEMINI_API_KEY");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(geminiKey);
const model = genAI.getGenerativeModel({ model: process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004' });

const query = "So i want to build an e-commerce website for my business";
const businessId = "841d63bd-0149-4ac6-8292-7ae14f27760b";

async function run() {
  console.log("Generating query embedding for:", query);
  const result = await model.embedContent({
    content: { role: 'user', parts: [{ text: query }] },
    outputDimensionality: 768
  });
  const embedding = result.embedding.values;

  console.log("Running match_business_knowledge with threshold 0...");
  const { data, error } = await supabase.rpc('match_business_knowledge', {
    query_embedding: embedding,
    match_business_id: businessId,
    match_threshold: 0,
    match_count: 5
  });

  if (error) {
    console.error("Error from RPC:", error);
  } else {
    console.log("Matches found:", data.length);
    data.forEach((r, idx) => {
      console.log(`[#${idx + 1}] Title: "${r.title}" | Type: ${r.source_type} | Similarity: ${r.similarity}`);
    });
  }
}

run().catch(console.error);
