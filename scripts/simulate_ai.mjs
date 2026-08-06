import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import { loadAIContext } from '../src/lib/services/ai/structured-context.service.js';
import { buildDeduplicatedHistory, buildPrompt } from '../src/lib/services/ai/prompt-builder.service.js';
import { AIService } from '../src/lib/services/ai/ai.service.js';
import { detectIntent } from '../src/lib/services/ai/intent-detector.service.js';
import { getAIPipelineConfig } from '../src/lib/services/ai/pipeline-config.js';
import { selectRules, selectResponseStyleRules } from '../src/lib/services/ai/rule-selector.js';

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
const supabase = createClient(supabaseUrl, serviceRoleKey);

async function run() {
  const jobId = '120b2f25-0645-4bf0-927d-7dba816428b5';
  console.log(`Loading context for job ${jobId}...`);
  const { data: job, error: jobErr } = await supabase
    .from('ai_message_jobs')
    .select('*')
    .eq('id', jobId)
    .single();

  if (jobErr) throw jobErr;

  const { data: msg } = await supabase
    .from('messages')
    .select('*')
    .eq('id', job.inbound_message_id)
    .single();

  const structured = await loadAIContext(job.conversation_id, job.customer_id);
  const config = getAIPipelineConfig();
  const detectedIntent = detectIntent(msg.content);

  console.log("Local Regex Detected Intent:", detectedIntent);

  const history = buildDeduplicatedHistory(structured.history, msg, config.AI_HISTORY_MESSAGE_LIMIT);
  const selectedRules = selectRules(structured.rules, detectedIntent, config.AI_RULES_TOKEN_BUDGET);
  const responseStyleRules = selectResponseStyleRules(structured.rules, Math.min(220, config.AI_RULES_TOKEN_BUDGET));

  const promptInput = {
    business: {
      name: structured.business?.business_name || 'Business',
      shortDescription: structured.business?.short_description,
      location: [structured.business?.city, structured.business?.state, structured.business?.country].filter(Boolean).join(', '),
      phone: structured.business?.primary_phone,
      email: structured.business?.primary_email,
      website: structured.business?.website_url,
      workingHours: JSON.stringify(structured.hours),
      bookingEnabled: Boolean(structured.business?.consultation_enabled)
    },
    assistant: {
      name: 'Sarah',
      language: 'English',
      personality: 'Friendly, professional, concise',
      responseStyle: 'conversational'
    },
    customer: {
      name: structured.customer.name,
      preferredName: structured.customer.preferred_name,
      email: structured.customer.email,
      nameVerified: structured.customer.name_verified
    },
    conversation: {
      summary: structured.conversation.conversation_summary,
      intent: structured.conversation.detected_intent,
      unresolvedQuestions: structured.context?.unresolved_questions
    },
    currentMessage: msg.content,
    history,
    retrievedKnowledge: [], // RAG was false
    rules: selectedRules,
    responseStyleRules,
    services: [], // exact services was empty
    plans: [], // exact plans was empty
    appointment: null,
    answerDirectlyAndRequestName: false
  };

  const prepared = buildPrompt(promptInput);
  console.log("\n--- System Prompt ---");
  console.log(prepared.systemPrompt);

  console.log("\n--- Messages ---");
  console.log(JSON.stringify(prepared.messages, null, 2));

  console.log("\nCalling Groq API...");
  const aiService = new AIService();
  
  // Directly do completion call so we can see raw text
  const rawCompletion = await aiService['groq'].chat.completions.create({
    messages: [
      { role: 'system', content: prepared.systemPrompt },
      ...prepared.messages
    ],
    model: aiService.model,
    temperature: 0.3,
    max_tokens: config.AI_MAX_OUTPUT_TOKENS,
    response_format: { type: 'json_object' }
  });

  const rawContent = rawCompletion.choices[0]?.message?.content;
  console.log("\n--- Raw Groq Completion Output ---");
  console.log(rawContent);
  console.log("Usage:", rawCompletion.usage);
  console.log("Finish Reason:", rawCompletion.choices[0]?.finish_reason);
}

run().catch(console.error);
