export type AIIntent = 'list_all_services'|'list_all_plans'|'pricing'|'service_details'|'plan_comparison'|'appointment'|'customer_support'|'human_handoff'|'business_information'|'unknown'

const patterns: Array<[AIIntent, RegExp]> = [
  ['human_handoff', /\b(human|agent|representative|real person|speak to (?:someone|a person))\b/i],
  ['appointment', /\b(book|appointment|schedule|available slot|meeting|reschedul)\b/i],
  ['plan_comparison', /\b(compare|comparison|difference between|versus|vs\.? )\b/i],
  ['list_all_services', /\b(all services|what services|services (?:do )?you offer|what do you offer)\b/i],
  ['list_all_plans', /\b(all plans|what plans|plans (?:do )?you offer|packages)\b/i],
  ['pricing', /\b(price|cost|how much|charges|pricing|cheapest|discount)\b/i],
  ['business_information', /\b(hours?|open|closed|location|address|contact|website (?:url|link|address)|your website|about (?:you|the business))\b/i],
  ['customer_support', /\b(help|support|problem|issue|complaint)\b/i],
  ['service_details', /\b(service|plan|package|feature|include|duration)\b/i],
]
export function detectIntent(message:string):AIIntent{return patterns.find(([,pattern])=>pattern.test(message))?.[0]||'unknown'}

