import { buildCustomerContactUpdate, contactValueAppearsInMessage, extractCustomerContact, normalizeCustomerEmail } from '@/lib/services/ai/customer-contact.service'

describe('customer contact capture', () => {
  test.each([
    ['Rahul', 'Rahul'],
    ['My name is Rahul Sharma', 'Rahul Sharma'],
    ['मेरा नाम राहुल है', 'मेरा नाम राहुल है'],
  ])('extracts a name while awaiting an answer: %s', (message, name) => {
    expect(extractCustomerContact(message, { awaitingName: true }).name).toBe(name)
  })

  test('extracts a combined name and normalized email', () => {
    expect(extractCustomerContact("I'm Rahul and my email is Rahul@Example.COM")).toMatchObject({
      name: 'Rahul',
      email: 'rahul@example.com',
    })
  })

  test('recognizes explicit corrections', () => {
    expect(extractCustomerContact('Actually, use Rahul Sharma and change my email to new@example.com')).toMatchObject({
      name: 'Rahul Sharma',
      email: 'new@example.com',
      nameCorrection: true,
      emailCorrection: true,
    })
  })

  test('rejects malformed email addresses and non-name sentences', () => {
    expect(normalizeCustomerEmail('not-an-email')).toBeUndefined()
    expect(extractCustomerContact('I need a website next month', { awaitingName: true }).name).toBeUndefined()
    expect(extractCustomerContact('I am interested in SEO').name).toBeUndefined()
  })

  test('accepts model contact values only when they appear in the inbound message', () => {
    expect(contactValueAppearsInMessage('Rahul', 'My name is Rahul')).toBe(true)
    expect(contactValueAppearsInMessage('Made Up', 'Please share your prices')).toBe(false)
  })

  test('fills blanks but protects existing values without correction language', () => {
    const fill = buildCustomerContactUpdate({}, { name: 'Rahul', email: 'rahul@example.com' })
    expect(fill).toMatchObject({ updateName: true, updateEmail: true })
    const protect = buildCustomerContactUpdate({ name: 'Asha', email: 'asha@example.com' }, { name: 'Rahul', email: 'rahul@example.com' })
    expect(protect).toMatchObject({ updateName: false, updateEmail: false, values: {} })
  })

  test('overwrites existing values only for an explicit correction', () => {
    const update = buildCustomerContactUpdate(
      { name: 'Asha', email: 'asha@example.com' },
      { name: 'Rahul', email: 'rahul@example.com', nameCorrection: true, emailCorrection: true },
    )
    expect(update).toMatchObject({ updateName: true, updateEmail: true })
  })
})
