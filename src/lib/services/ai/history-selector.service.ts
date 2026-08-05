export interface PromptMessage { role:'user'|'assistant'; content:string }
export const estimateTokens=(text:string)=>Math.ceil(text.length/3.5)
const duplicateFallback=/having trouble retrieving|connect you with the team|could not complete that request/i
export function selectHistoryWithinBudget(messages:PromptMessage[],maxTokens:number,currentMessage?:string):PromptMessage[]{
  const clean=messages.filter(m=>m.content?.trim()&&!duplicateFallback.test(m.content)&&!/^\s*\{.*(?:queue|delivery|tool_payload).*\}\s*$/i.test(m.content)).map(m=>({...m,content:m.content.trim().slice(0,2400)}))
  const selected:PromptMessage[]=[];let used=0
  for(const message of [...clean].reverse()){
    if(currentMessage&&message.role==='user'&&message.content===currentMessage)continue
    const tokens=estimateTokens(message.content)+4
    if(used+tokens>maxTokens)continue
    selected.unshift(message);used+=tokens
  }
  if(currentMessage)selected.push({role:'user',content:currentMessage.slice(0,4000)})
  return selected
}

