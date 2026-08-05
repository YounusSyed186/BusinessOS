import {classifyProcessingOperation,raceProcessingWork,selectProcessingMessage} from '@/lib/services/ai/processing-operation.service'

describe('intermediate processing messages',()=>{
 test('uses a knowledge-specific status only for actual knowledge work',()=>{expect(classifyProcessingOperation('Explain the cancellation policy',true)).toEqual({type:'knowledge_search',status:'searching_knowledge',mayBeSlow:true});expect(classifyProcessingOperation('Hello',false).mayBeSlow).toBe(false)})
 test('does not announce fast structured lookups',()=>{expect(classifyProcessingOperation('What plans do you have?',false)).toMatchObject({type:'plan_lookup',status:'checking_plans',mayBeSlow:false})})
 test('selects deterministic approved templates without internal terminology',()=>{const message=selectProcessingMessage('searching_knowledge','11111111-1111-4111-8111-111111111111');expect(message).toMatch(/information/i);expect(message).not.toMatch(/embedding|vector|RAG|database|API/i);expect(selectProcessingMessage('searching_knowledge','11111111-1111-4111-8111-111111111111')).toBe(message)})
 test('distinguishes work completed before the delay from genuinely slow work',async()=>{expect(await raceProcessingWork(Promise.resolve('done'),50)).toEqual({completed:true,value:'done'});expect(await raceProcessingWork(new Promise(()=>undefined),1)).toEqual({completed:false})})
})
