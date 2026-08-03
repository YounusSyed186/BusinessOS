import { LeadService } from '@/lib/services/lead.service'

describe('LeadService', () => {
  let leadService: LeadService

  beforeEach(() => {
    leadService = new LeadService()
  })

  describe('extractLeadFromAIResponse', () => {
    it('should return null when should_create_lead is false', () => {
      const aiResponse = {
        should_create_lead: false,
        intent: 'general',
      }

      const result = leadService.extractLeadFromAIResponse(aiResponse, 'customer-123', 'conv-123')
      expect(result).toBeNull()
    })

    it('should return lead data when should_create_lead is true', () => {
      const aiResponse = {
        should_create_lead: true,
        intent: 'lead_inquiry',
        collected_customer_data: {
          name: 'John Doe',
        },
      }

      const result = leadService.extractLeadFromAIResponse(aiResponse, 'customer-123', 'conv-123')
      expect(result).not.toBeNull()
      expect(result?.customerId).toBe('customer-123')
      expect(result?.conversationId).toBe('conv-123')
    })
  })

  describe('calculateLeadScore', () => {
    it('should return 0 for empty lead data', () => {
      // Access private method through type assertion for testing
      const score = (leadService as any).calculateLeadScore({
        customerId: 'test',
        conversationId: 'test',
      })
      expect(score).toBe(0)
    })

    it('should calculate score based on available information', () => {
      const score = (leadService as any).calculateLeadScore({
        customerId: 'test',
        conversationId: 'test',
        requirement: 'Need a website',
        budget: '$5000',
        timeline: '1 month',
        notes: 'Urgent project',
      })
      expect(score).toBeGreaterThan(0)
      expect(score).toBeLessThanOrEqual(100)
    })
  })
})
