/**
 * Logger utility for BusinessOS AI
 * Provides structured logging with context for debugging
 */

import { normalizeError } from './error'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

interface LogContext {
  userId?: string
  conversationId?: string
  customerId?: string
  messageId?: string
  [key: string]: any
}

class Logger {
  private isDevelopment = process.env.NODE_ENV === 'development'
  private isDebug = process.env.DEBUG === 'true'

  private formatMessage(level: LogLevel, message: string, context?: LogContext): void {
    const timestamp = new Date().toISOString()
    // In production, only log errors and warnings
    if (!this.isDevelopment && !this.isDebug && level === 'debug') {
      return
    }

    // Never log sensitive data
    const sanitizedMessage = this.sanitize(message)
    const sanitizedContext = context ? this.sanitizeContext(context) : {}

    switch (level) {
      case 'debug':
        console.debug(`[${timestamp}] [DEBUG] ${sanitizedMessage}`, sanitizedContext)
        break
      case 'info':
        console.info(`[${timestamp}] [INFO] ${sanitizedMessage}`, sanitizedContext)
        break
      case 'warn':
        console.warn(`[${timestamp}] [WARN] ${sanitizedMessage}`, sanitizedContext)
        break
      case 'error':
        console.error(`[${timestamp}] [ERROR] ${sanitizedMessage}`, sanitizedContext)
        break
    }
  }

  private sanitize(data: any): any {
    if (typeof data !== 'string') {
      return data
    }

    // Remove sensitive information from strings
    return data
      .replace(/password[=:]\s*[^\s,}]+/gi, 'password=***')
      .replace(/token[=:]\s*[^\s,}]+/gi, 'token=***')
      .replace(/key[=:]\s*[^\s,}]+/gi, 'key=***')
      .replace(/secret[=:]\s*[^\s,}]+/gi, 'secret=***')
  }

  private sanitizeContext(context: LogContext): LogContext {
    const sensitiveFields = ['password', 'token', 'secret', 'apiKey', 'authToken', 'accessToken']
    const sanitized: LogContext = {}

    for (const [key, value] of Object.entries(context)) {
      const safeUsageMetric = typeof value === 'number' && /^(estimatedInputTokenCount|inputTokens|outputTokens|totalTokens)$/i.test(key)
      if (!safeUsageMetric && sensitiveFields.some(field => key.toLowerCase().includes(field))) {
        sanitized[key] = '***'
      } else if (typeof value === 'string') {
        sanitized[key] = this.sanitize(value)
      } else {
        sanitized[key] = value
      }
    }

    return sanitized
  }

  debug(message: string, context?: LogContext) {
    this.formatMessage('debug', message, context)
  }

  info(message: string, context?: LogContext) {
    this.formatMessage('info', message, context)
  }

  warn(message: string, context?: LogContext) {
    this.formatMessage('warn', message, context)
  }

  error(message: string, error?: Error | unknown, context?: LogContext) {
    const errorContext = { ...context }
    
    if (error instanceof Error) {
      errorContext.errorMessage = error.message
      errorContext.errorStack = this.isDevelopment ? error.stack : undefined
      errorContext.errorName = error.name
    } else if (error) {
      errorContext.error = normalizeError(error)
    }

    this.formatMessage('error', message, errorContext)
  }

  // Specialized loggers for different parts of the application

  auth(message: string, userId?: string, context?: LogContext) {
    this.info(message, { ...context, userId, module: 'auth' })
  }

  api(message: string, endpoint: string, context?: LogContext) {
    this.info(message, { ...context, endpoint, module: 'api' })
  }

  webhook(message: string, provider: string, context?: LogContext) {
    this.info(message, { ...context, provider, module: 'webhook' })
  }

  ai(message: string, context?: LogContext) {
    this.info(message, { ...context, module: 'ai' })
  }

  database(message: string, operation: string, context?: LogContext) {
    this.debug(message, { ...context, operation, module: 'database' })
  }

  whatsapp(message: string, provider: string, context?: LogContext) {
    this.info(message, { ...context, provider, module: 'whatsapp' })
  }
}

export const logger = new Logger()

// Helper function to log API requests
export const logApiRequest = (method: string, path: string, userId?: string) => {
  logger.api(`${method} ${path}`, path, { method, userId })
}

// Helper function to log errors with full context
export const logError = (message: string, error: Error | unknown, context?: LogContext) => {
  logger.error(message, error, context)
}

// Helper function to create a child logger with preset context
export const createChildLogger = (context: LogContext) => {
  return {
    debug: (message: string) => logger.debug(message, context),
    info: (message: string) => logger.info(message, context),
    warn: (message: string) => logger.warn(message, context),
    error: (message: string, error?: Error | unknown) => logger.error(message, error, context),
  }
}
