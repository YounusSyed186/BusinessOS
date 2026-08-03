import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { metaIntegrationConfigSchema, twilioIntegrationConfigSchema } from '@/lib/utils/validation'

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
      .eq('user_id', user.id)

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
    if (provider === 'meta') {
      metaIntegrationConfigSchema.parse(config)
    } else if (provider === 'twilio') {
      twilioIntegrationConfigSchema.parse(config)
    } else {
      return NextResponse.json({ success: false, error: 'Invalid provider' }, { status: 400 })
    }

    // Upsert integration
    const { data: integration, error } = await supabase
      .from('integrations')
      .upsert({
        user_id: user.id,
        provider,
        config,
        is_enabled,
        // Saved credentials are not proof of provider connectivity.
        is_connected: false,
        updated_at: new Date().toISOString(),
      })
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
