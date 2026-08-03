import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { metaIntegrationConfigSchema, twilioIntegrationConfigSchema } from '@/lib/utils/validation'
import { Twilio } from 'twilio'

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { data: integrations, error } = await supabase
      .from('integrations')
      .select('*')

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, data: (integrations || []).map(publicIntegration) })
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { provider, config, is_enabled = false } = body

    if (!provider || !config) {
      return NextResponse.json({ success: false, error: 'Provider and config are required' }, { status: 400 })
    }

    // Validate config based on provider
    let isConnected = false
    if (provider === 'meta') {
      metaIntegrationConfigSchema.parse(config)
    } else if (provider === 'twilio') {
      const twilioConfig = twilioIntegrationConfigSchema.parse(config)
      config.whatsapp_number = twilioConfig.whatsapp_number
      try {
        const client = new Twilio(twilioConfig.account_sid, twilioConfig.auth_token)
        const account = await client.api.v2010.accounts(twilioConfig.account_sid).fetch()
        isConnected = account.status === 'active'
      } catch {
        return NextResponse.json(
          { success: false, error: 'Twilio rejected the Account SID or Auth Token.' },
          { status: 400 }
        )
      }
    } else {
      return NextResponse.json({ success: false, error: 'Invalid provider' }, { status: 400 })
    }

    // Upsert integration
    const { data: integration, error } = await supabase
      .from('integrations')
      .upsert({
        provider,
        config,
        is_enabled,
        is_connected: isConnected,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'provider' })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, data: publicIntegration(integration) })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

function publicIntegration(integration: Record<string, any>) {
  const { credentials: _credentials, config: _config, ...safe } = integration
  return { ...safe, configured: Boolean(_credentials || _config) }
}
