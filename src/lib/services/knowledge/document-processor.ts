import pdf from 'pdf-parse'
import mammoth from 'mammoth'
import * as cheerio from 'cheerio'
import { errorMessage, normalizeError } from '@/lib/utils/error'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

export interface ProcessedDocument {
  content: string
  metadata: {
    pageCount?: number
    wordCount: number
    extractedAt: string
  }
}

export class DocumentProcessor {
  /**
   * Extract text from different document types
   */
  static async extractText(
    sourceType: string,
    sourceUrl?: string,
    fileBuffer?: Buffer
  ): Promise<ProcessedDocument> {
    try {
      switch (sourceType) {
        case 'pdf':
          return await this.extractFromPDF(fileBuffer!)
        case 'document':
          return await this.extractFromDocx(fileBuffer!)
        case 'text':
          return await this.extractFromText(fileBuffer!)
        case 'website':
          return await this.extractFromWebsite(sourceUrl!)
        case 'faq':
        case 'manual':
          return await this.extractFromText(fileBuffer!)
        default:
          throw new Error(`Unsupported source type: ${sourceType}`)
      }
    } catch (error) {
      console.error('Error extracting text:', normalizeError(error))
      throw new Error(errorMessage('Document text extraction failed', error), { cause: error })
    }
  }

  /**
   * Extract text from PDF
   */
  private static async extractFromPDF(buffer: Buffer): Promise<ProcessedDocument> {
    const data = await pdf(buffer)
    const content = data.text
    
    return {
      content,
      metadata: {
        pageCount: data.numpages,
        wordCount: content.split(/\s+/).length,
        extractedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * Extract text from DOCX
   */
  private static async extractFromDocx(buffer: Buffer): Promise<ProcessedDocument> {
    const result = await mammoth.extractRawText({ buffer })
    const content = result.value
    
    return {
      content,
      metadata: {
        wordCount: content.split(/\s+/).length,
        extractedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * Extract text from plain text
   */
  private static async extractFromText(buffer: Buffer): Promise<ProcessedDocument> {
    const content = buffer.toString('utf-8')
    
    return {
      content,
      metadata: {
        wordCount: content.split(/\s+/).length,
        extractedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * Extract text from website URL
   */
  private static async extractFromWebsite(url: string): Promise<ProcessedDocument> {
    let currentUrl = new URL(url)
    let response: Response | undefined
    for (let redirects = 0; redirects <= 3; redirects++) {
      await assertPublicHttpUrl(currentUrl)
      response = await fetch(currentUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        headers: { 'User-Agent': 'BusinessOS-Knowledge/1.0' },
      })
      if (![301, 302, 303, 307, 308].includes(response.status)) break
      const location = response.headers.get('location')
      if (!location || redirects === 3) throw new Error('Website redirected too many times')
      currentUrl = new URL(location, currentUrl)
    }

    if (!response?.ok) {
      throw new Error(`Failed to fetch website: ${response?.statusText || 'No response'}`)
    }

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.toLowerCase().includes('text/html')) {
      throw new Error('Website source must return HTML')
    }
    const declaredLength = Number(response.headers.get('content-length') || 0)
    if (declaredLength > 2_000_000) throw new Error('Website response is too large')

    const html = await readBoundedText(response, 2_000_000)
    const $ = cheerio.load(html)
    
    // Remove script and style elements
    $('script, style, nav, footer, header').remove()
    
    // Extract text from body
    const content = $('body').text()
      .replace(/\s+/g, ' ')
      .trim()
    
    return {
      content,
      metadata: {
        wordCount: content.split(/\s+/).length,
        extractedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * Split text into chunks
   */
  static chunkText(
    text: string,
    chunkSize: number = 1000,
    chunkOverlap: number = 200
  ): Array<{ content: string; index: number }> {
    const chunks: Array<{ content: string; index: number }> = []
    
    // Clean the text
    const cleanedText = text
      .replace(/\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    
    // Split into sentences (simple approach)
    const sentences = cleanedText.match(/[^.!?]+[.!?]+/g) || [cleanedText]
    
    let currentChunk = ''
    let chunkIndex = 0
    
    for (const sentence of sentences) {
      const sentenceWithSpace = sentence.trim()
      
      // If adding this sentence would exceed chunk size, save current chunk
      if (currentChunk.length + sentenceWithSpace.length > chunkSize && currentChunk.length > 0) {
        chunks.push({
          content: currentChunk.trim(),
          index: chunkIndex++,
        })
        
        // Start new chunk with overlap
        const words = currentChunk.split(' ')
        const overlapWords = words.slice(-Math.floor(chunkOverlap / 5))
        currentChunk = overlapWords.join(' ') + ' ' + sentenceWithSpace
      } else {
        currentChunk += (currentChunk ? ' ' : '') + sentenceWithSpace
      }
    }
    
    // Add the last chunk
    if (currentChunk.trim()) {
      chunks.push({
        content: currentChunk.trim(),
        index: chunkIndex,
      })
    }
    
    return chunks
  }
}

async function assertPublicHttpUrl(url: URL) {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only public HTTP(S) website URLs are supported')
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw new Error('Private network addresses are not allowed')
  }
  const addresses = isIP(hostname) ? [{ address: hostname }] : await lookup(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error('Private network addresses are not allowed')
  }
}

function isPrivateAddress(address: string) {
  const normalized = address.toLowerCase()
  if (normalized === '::1' || normalized === '::' || normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) return true
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1]
  const ipv4 = mapped || (isIP(normalized) === 4 ? normalized : '')
  if (!ipv4) return false
  const [a, b] = ipv4.split('.').map(Number)
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

async function readBoundedText(response: Response, maxBytes: number) {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new Error('Website response is too large')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
  return new TextDecoder().decode(bytes)
}
