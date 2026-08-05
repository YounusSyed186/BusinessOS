-- Professional digital-agency catalogue for the Indian market.
-- Prices are editable package starting points in INR and exclude applicable GST.
-- Safe to rerun: services, plans, and rules are upserted by their unique keys;
-- features are replaced only for the plan slugs owned by this seed.

BEGIN;

INSERT INTO public.services
  (name, slug, short_description, description, category, status, is_featured, display_order)
VALUES
  ('AI & Digital Transformation', 'ai-digital-transformation', 'AI strategy, automation, and digital operating-model transformation.', 'Plan, build, and operationalise secure AI-enabled workflows, business automation, analytics, and modern digital systems with measurable outcomes.', 'AI & Transformation', 'active', true, 10),
  ('Web Development', 'web-development', 'Fast, secure, conversion-focused websites and web applications.', 'Responsive corporate websites, ecommerce experiences, portals, and custom web applications designed for performance, accessibility, SEO, and maintainability.', 'Design & Engineering', 'active', true, 20),
  ('Branding', 'branding', 'Distinctive brand strategy and visual identity systems.', 'Research-led positioning, messaging, identity design, and practical brand guidelines that create a consistent presence across digital and print touchpoints.', 'Creative', 'active', false, 30),
  ('Digital Marketing', 'digital-marketing', 'Data-led acquisition, content, SEO, and paid-media growth.', 'Integrated monthly marketing programmes combining channel strategy, creative execution, campaign optimisation, and transparent performance reporting.', 'Growth', 'active', true, 40),
  ('Software Development', 'software-development', 'Reliable custom software for business-critical workflows.', 'Discovery, architecture, design, engineering, integrations, quality assurance, deployment, and ongoing support for scalable business applications.', 'Engineering', 'active', true, 50),
  ('Mobile App Development', 'mobile-app-development', 'Production-ready Android, iOS, and cross-platform applications.', 'User-centred mobile product design and engineering, including APIs, notifications, analytics, store-readiness, and post-launch support.', 'Design & Engineering', 'active', true, 60)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  short_description = EXCLUDED.short_description,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  status = EXCLUDED.status,
  is_featured = EXCLUDED.is_featured,
  display_order = EXCLUDED.display_order;

WITH plan_data(service_slug, name, slug, subtitle, description, recommended_for, price, price_type, billing_type, is_featured, is_best_seller, call_to_action, display_order) AS (
  VALUES
    ('ai-digital-transformation', 'AI Discovery Sprint', 'ai-discovery-sprint', 'Find and prioritise high-value AI opportunities', 'A focused assessment that converts business challenges into a practical, risk-aware AI roadmap.', 'SMEs exploring AI adoption or needing clarity before investment.', 75000::numeric, 'fixed', 'one_time', false, false, 'Book a discovery call', 10),
    ('ai-digital-transformation', 'AI Automation Launch', 'ai-automation-launch', 'Deploy the first production automation', 'Design and implementation of one priority AI or workflow-automation use case with team enablement.', 'Growing teams ready to automate a validated process.', 225000::numeric, 'starting_from', 'one_time', true, true, 'Discuss your workflow', 20),
    ('ai-digital-transformation', 'Enterprise Transformation', 'enterprise-ai-transformation', 'A governed, multi-workstream transformation programme', 'Custom strategy, data readiness, integrations, governance, rollout, and adoption across business functions.', 'Larger organisations with multiple systems and stakeholder groups.', NULL::numeric, 'custom_quote', 'custom', false, false, 'Request a proposal', 30),

    ('web-development', 'Launch Website', 'web-launch-website', 'A polished website for a growing business', 'A responsive, SEO-ready marketing website with a professional content structure and lead-generation foundations.', 'Startups, consultants, and local businesses establishing a credible presence.', 29999::numeric, 'starting_from', 'one_time', false, false, 'Start your website', 10),
    ('web-development', 'Business Website Pro', 'web-business-pro', 'A conversion-focused website with CMS', 'A tailored website with reusable content management, integrations, analytics, and conversion optimisation.', 'Established businesses that need stronger content and lead-generation capabilities.', 74999::numeric, 'starting_from', 'one_time', true, true, 'Plan your website', 20),
    ('web-development', 'Commerce & Web Platform', 'web-commerce-platform', 'Advanced ecommerce or custom web experience', 'Custom UX, catalogues or workflows, payment integration, customer accounts, testing, and production deployment.', 'Businesses launching ecommerce, portals, marketplaces, or advanced web products.', 149999::numeric, 'starting_from', 'one_time', false, false, 'Request a solution plan', 30),

    ('branding', 'Brand Essentials', 'brand-essentials', 'A confident identity for a new business', 'Core positioning, logo system, colour and typography direction, plus practical starter assets.', 'New businesses and founders preparing to launch professionally.', 19999::numeric, 'fixed', 'one_time', false, false, 'Build your brand', 10),
    ('branding', 'Brand Identity Pro', 'brand-identity-pro', 'A complete strategic visual identity', 'Brand discovery, positioning, identity system, messaging direction, and comprehensive usage guidelines.', 'Growing brands that need consistency across teams and channels.', 44999::numeric, 'starting_from', 'one_time', true, true, 'Schedule a brand workshop', 20),
    ('branding', 'Brand Transformation', 'brand-transformation', 'Strategic rebranding across major touchpoints', 'Research, repositioning, naming support, identity redesign, rollout planning, and priority collateral.', 'Established organisations repositioning or modernising their brand.', 89999::numeric, 'starting_from', 'one_time', false, false, 'Discuss your rebrand', 30),

    ('digital-marketing', 'Growth Starter', 'marketing-growth-starter', 'Build a consistent monthly growth engine', 'Monthly channel planning, content execution, foundational SEO, campaign management, and reporting.', 'Small businesses beginning structured digital acquisition.', 25000::numeric, 'starting_from', 'monthly', false, false, 'Start growing', 10),
    ('digital-marketing', 'Performance Growth', 'marketing-performance-growth', 'Scale qualified leads and revenue', 'Integrated organic and paid campaigns with landing-page optimisation, creative testing, and actionable analytics.', 'Businesses with proven offers that are ready to scale acquisition.', 50000::numeric, 'starting_from', 'monthly', true, true, 'Get a growth plan', 20),
    ('digital-marketing', 'Growth Partner', 'marketing-growth-partner', 'An embedded multi-channel marketing team', 'Full-funnel strategy and execution across content, SEO, paid media, lifecycle campaigns, and CRO.', 'Ambitious companies seeking an accountable outsourced growth function.', 95000::numeric, 'starting_from', 'monthly', false, false, 'Speak with a strategist', 30),

    ('software-development', 'MVP Build', 'software-mvp-build', 'Validate a product with a focused first release', 'Product discovery, UX, core application development, quality assurance, and cloud deployment for an MVP.', 'Founders and internal teams validating a well-defined product idea.', 150000::numeric, 'starting_from', 'one_time', false, false, 'Scope your MVP', 10),
    ('software-development', 'Business Platform', 'software-business-platform', 'Custom software for complex operations', 'A secure, scalable application with role-based workflows, dashboards, integrations, and deployment automation.', 'Businesses replacing spreadsheets or fragmented operational tools.', 400000::numeric, 'starting_from', 'one_time', true, true, 'Plan your platform', 20),
    ('software-development', 'Dedicated Product Team', 'software-dedicated-team', 'Ongoing product engineering capacity', 'A tailored cross-functional team for roadmap delivery, modernisation, integrations, and continuous improvement.', 'Organisations needing sustained engineering delivery and product partnership.', NULL::numeric, 'custom_quote', 'monthly', false, false, 'Build your team', 30),

    ('mobile-app-development', 'Mobile MVP', 'mobile-mvp', 'Launch a focused cross-platform mobile product', 'Product discovery, core UI/UX, cross-platform engineering, API integration, testing, and store submission support.', 'Startups and businesses validating a mobile-first product.', 125000::numeric, 'starting_from', 'one_time', false, false, 'Scope your mobile MVP', 10),
    ('mobile-app-development', 'Business Mobile App', 'mobile-business-app', 'A robust app connected to your business systems', 'Custom UX, secure authentication, backend integration, notifications, analytics, testing, and release support.', 'Businesses launching customer, field-force, booking, or commerce applications.', 275000::numeric, 'starting_from', 'one_time', true, true, 'Plan your mobile app', 20),
    ('mobile-app-development', 'Scalable Mobile Product', 'mobile-scalable-product', 'Advanced mobile engineering for growth', 'Native or cross-platform delivery with complex integrations, performance engineering, release automation, and launch support.', 'Funded products and enterprises with demanding scale or integration needs.', 550000::numeric, 'starting_from', 'one_time', false, false, 'Request a product proposal', 30)
)
INSERT INTO public.service_plans
  (service_id, name, slug, subtitle, description, recommended_for, price, currency, price_type, billing_type, status, is_featured, is_best_seller, call_to_action, display_order)
SELECT s.id, p.name, p.slug, p.subtitle, p.description, p.recommended_for, p.price, 'INR', p.price_type, p.billing_type, 'active', p.is_featured, p.is_best_seller, p.call_to_action, p.display_order
FROM plan_data p
JOIN public.services s ON s.slug = p.service_slug
ON CONFLICT (slug) DO UPDATE SET
  service_id = EXCLUDED.service_id,
  name = EXCLUDED.name,
  subtitle = EXCLUDED.subtitle,
  description = EXCLUDED.description,
  recommended_for = EXCLUDED.recommended_for,
  price = EXCLUDED.price,
  currency = EXCLUDED.currency,
  price_type = EXCLUDED.price_type,
  billing_type = EXCLUDED.billing_type,
  status = EXCLUDED.status,
  is_featured = EXCLUDED.is_featured,
  is_best_seller = EXCLUDED.is_best_seller,
  call_to_action = EXCLUDED.call_to_action,
  display_order = EXCLUDED.display_order;

DELETE FROM public.plan_features pf
USING public.service_plans sp
WHERE pf.plan_id = sp.id
  AND sp.slug IN (
    'ai-discovery-sprint','ai-automation-launch','enterprise-ai-transformation',
    'web-launch-website','web-business-pro','web-commerce-platform',
    'brand-essentials','brand-identity-pro','brand-transformation',
    'marketing-growth-starter','marketing-performance-growth','marketing-growth-partner',
    'software-mvp-build','software-business-platform','software-dedicated-team',
    'mobile-mvp','mobile-business-app','mobile-scalable-product'
  );

WITH feature_data(plan_slug, display_order, title, description, is_highlighted) AS (
  VALUES
    ('ai-discovery-sprint',10,'Stakeholder discovery workshop','A structured workshop to align goals, constraints, and success measures.',true),
    ('ai-discovery-sprint',20,'AI opportunity assessment','Prioritised use cases scored for value, feasibility, and risk.',true),
    ('ai-discovery-sprint',30,'Data and systems readiness review','A practical review of the information and integrations required.',false),
    ('ai-discovery-sprint',40,'90-day implementation roadmap','Recommended phases, dependencies, investment bands, and next steps.',true),
    ('ai-automation-launch',10,'One production automation','Design and deployment of one agreed AI-enabled workflow.',true),
    ('ai-automation-launch',20,'Required system integrations','Connection to agreed business tools and approved data sources.',false),
    ('ai-automation-launch',30,'Testing and guardrails','Quality checks, failure handling, permissions, and operational controls.',true),
    ('ai-automation-launch',40,'Training and 30-day support','Team handover, documentation, and post-launch assistance.',false),
    ('enterprise-ai-transformation',10,'Executive AI strategy','Outcome-led transformation strategy aligned to business priorities.',true),
    ('enterprise-ai-transformation',20,'Governance and risk framework','Responsible-use policy, controls, ownership, and review processes.',true),
    ('enterprise-ai-transformation',30,'Multi-workstream delivery','Phased delivery across agreed teams, processes, and systems.',false),
    ('enterprise-ai-transformation',40,'Adoption and measurement','Enablement, change support, KPI tracking, and optimisation.',false),

    ('web-launch-website',10,'Up to 5 core pages','Professionally structured responsive pages using supplied content.',true),
    ('web-launch-website',20,'Mobile-responsive design','Consistent experience across modern phone, tablet, and desktop sizes.',false),
    ('web-launch-website',30,'Technical SEO foundation','Metadata, sitemap, performance, and indexability essentials.',true),
    ('web-launch-website',40,'Lead form and analytics','Contact capture plus basic analytics configuration.',false),
    ('web-business-pro',10,'Up to 12 tailored pages','Custom page system designed around business and audience needs.',true),
    ('web-business-pro',20,'Content management system','Manage agreed page content without developer assistance.',true),
    ('web-business-pro',30,'CRM or marketing integration','One agreed third-party form, CRM, email, or automation integration.',false),
    ('web-business-pro',40,'Performance and conversion review','Launch optimisation plus 30 days of defect support.',false),
    ('web-commerce-platform',10,'Custom UX and catalogue','Tailored product, service, or workflow experience.',true),
    ('web-commerce-platform',20,'Payments and customer accounts','Agreed payment gateway and secure account flows.',true),
    ('web-commerce-platform',30,'Admin operations','Order, catalogue, content, or workflow management capabilities.',false),
    ('web-commerce-platform',40,'QA and production deployment','Cross-device testing, launch preparation, and handover.',false),

    ('brand-essentials',10,'Brand discovery session','A focused workshop covering audience, positioning, and personality.',false),
    ('brand-essentials',20,'Primary logo system','Primary mark plus practical monochrome and responsive variations.',true),
    ('brand-essentials',30,'Colour and typography palette','A cohesive visual foundation with usage recommendations.',true),
    ('brand-essentials',40,'Starter brand guide','A concise guide and export-ready logo files.',false),
    ('brand-identity-pro',10,'Positioning and messaging direction','Clear value proposition, audience, personality, and message pillars.',true),
    ('brand-identity-pro',20,'Complete visual identity','Logo family, colour, typography, graphic language, and imagery direction.',true),
    ('brand-identity-pro',30,'Priority business collateral','Design of three agreed high-value brand applications.',false),
    ('brand-identity-pro',40,'Comprehensive guidelines','A practical identity manual for consistent execution.',false),
    ('brand-transformation',10,'Research and brand audit','Stakeholder input, competitor review, and current-brand assessment.',true),
    ('brand-transformation',20,'Repositioning strategy','Updated positioning, narrative, architecture, and messaging direction.',true),
    ('brand-transformation',30,'Identity redesign','A refreshed identity system developed for the new strategy.',false),
    ('brand-transformation',40,'Rollout toolkit','Guidelines, templates, and an implementation roadmap.',false),

    ('marketing-growth-starter',10,'Monthly channel plan','Priorities, campaign calendar, and measurable monthly objectives.',true),
    ('marketing-growth-starter',20,'Content and creative execution','Agreed monthly social or campaign content production.',false),
    ('marketing-growth-starter',30,'Foundational SEO','On-page recommendations and priority search improvements.',false),
    ('marketing-growth-starter',40,'Monthly performance report','Clear results, insights, and next-month actions.',true),
    ('marketing-performance-growth',10,'Full-funnel campaign strategy','Audience, offer, channel, landing-page, and measurement planning.',true),
    ('marketing-performance-growth',20,'Paid media management','Management across agreed advertising platforms; media spend is separate.',true),
    ('marketing-performance-growth',30,'Creative and landing-page testing','Structured experiments to improve lead quality and conversion.',false),
    ('marketing-performance-growth',40,'Fortnightly optimisation review','Transparent reporting, learnings, and prioritised improvements.',false),
    ('marketing-growth-partner',10,'Integrated growth roadmap','Quarterly strategy translated into accountable monthly execution.',true),
    ('marketing-growth-partner',20,'Multi-channel delivery team','Coordinated content, SEO, paid media, lifecycle, and CRO delivery.',true),
    ('marketing-growth-partner',30,'Advanced attribution insights','Decision-focused measurement across the agreed customer journey.',false),
    ('marketing-growth-partner',40,'Weekly growth review','Fast prioritisation with your leadership or commercial team.',false),

    ('software-mvp-build',10,'Product discovery and scope','User journeys, requirements, priorities, and delivery plan.',true),
    ('software-mvp-build',20,'Core UX and application build','Design and engineering of the agreed MVP workflows.',true),
    ('software-mvp-build',30,'QA and cloud deployment','Functional testing and release to the agreed cloud environment.',false),
    ('software-mvp-build',40,'30-day launch support','Defect support, monitoring review, and handover after release.',false),
    ('software-business-platform',10,'Solution architecture','Scalable technical design aligned to workflows and integration needs.',true),
    ('software-business-platform',20,'Role-based workflows','Secure access and purpose-built processes for agreed user groups.',true),
    ('software-business-platform',30,'Dashboards and integrations','Operational reporting plus agreed third-party connections.',false),
    ('software-business-platform',40,'Automated delivery pipeline','Testing, deployment automation, documentation, and handover.',false),
    ('software-dedicated-team',10,'Tailored delivery team','Team composition matched to roadmap and technical requirements.',true),
    ('software-dedicated-team',20,'Agile roadmap delivery','Regular planning, demonstrations, releases, and transparent reporting.',true),
    ('software-dedicated-team',30,'Engineering quality practices','Reviews, testing, security hygiene, and maintainability controls.',false),
    ('software-dedicated-team',40,'Flexible monthly capacity','Capacity and priorities reviewed through the agreed engagement model.',false),

    ('mobile-mvp',10,'Mobile product discovery','Prioritised journeys, platform approach, and release scope.',true),
    ('mobile-mvp',20,'Cross-platform application','One codebase targeting agreed Android and iOS releases.',true),
    ('mobile-mvp',30,'API and analytics integration','Connection to agreed backend services and product analytics.',false),
    ('mobile-mvp',40,'Store submission support','Release assets and assistance with one submission per platform.',false),
    ('mobile-business-app',10,'Custom mobile UX','Purpose-built flows for customers, partners, or field teams.',true),
    ('mobile-business-app',20,'Secure accounts and integrations','Authentication plus agreed business-system or payment integrations.',true),
    ('mobile-business-app',30,'Notifications and analytics','Push-notification workflows and actionable product measurement.',false),
    ('mobile-business-app',40,'QA and 60-day support','Device testing, release support, and post-launch defect coverage.',false),
    ('mobile-scalable-product',10,'Native or advanced cross-platform build','Technology selected around product, scale, and experience requirements.',true),
    ('mobile-scalable-product',20,'Complex backend integrations','Secure integration with agreed services, data, and workflows.',true),
    ('mobile-scalable-product',30,'Performance and release automation','Monitoring, optimisation, build pipelines, and controlled releases.',false),
    ('mobile-scalable-product',40,'Launch and scale support','Production readiness, store rollout, monitoring, and handover.',false)
)
INSERT INTO public.plan_features (plan_id, title, description, is_highlighted, display_order)
SELECT sp.id, f.title, f.description, f.is_highlighted, f.display_order
FROM feature_data f
JOIN public.service_plans sp ON sp.slug = f.plan_slug;

INSERT INTO public.ai_rules
  (name, rule_key, description, instruction, category, priority, enforcement_level, is_active, applies_to_ai_mode, applies_during_human_takeover)
VALUES
  ('Use verified catalogue only', 'catalogue_verified_records_only', 'Prevents invented services, packages, and inclusions.', 'Only present active services, plans, and plan features returned by the structured catalogue. Never invent, rename, merge, or promise an unlisted service, plan, deliverable, timeline, or feature.', 'services', 10, 'mandatory', true, true, false),
  ('Quote INR exactly', 'pricing_quote_inr_exactly', 'Keeps Indian pricing accurate and consistent.', 'Quote the exact numeric amount and INR currency from the selected active plan. Format INR amounts with the rupee symbol and Indian digit grouping when possible, for example ₹1,49,999. Never convert currencies unless an authorised employee provides a conversion.', 'pricing', 20, 'mandatory', true, true, false),
  ('Explain starting prices', 'pricing_starting_from_scope', 'Clarifies that starting prices depend on final scope.', 'When price_type is starting_from, explicitly say the price starts from the listed amount and that the final quotation depends on confirmed scope, complexity, content, integrations, and timeline.', 'pricing', 30, 'mandatory', true, true, false),
  ('Handle custom quotations', 'pricing_custom_quote_discovery', 'Directs custom work into qualification.', 'When a plan uses custom_quote or contact_for_price, do not estimate a price. Explain that a tailored quotation follows discovery, collect the essential requirements, and offer a consultation or human handoff.', 'pricing', 40, 'mandatory', true, true, false),
  ('Disclose GST treatment', 'pricing_gst_disclosure', 'Avoids ambiguity about Indian indirect tax.', 'When discussing any listed price, state that applicable GST is additional unless the business details or an authorised employee explicitly confirm that tax is included. Do not calculate a tax total unless the applicable rate is verified.', 'pricing', 50, 'strict', true, true, false),
  ('No unauthorised discounts', 'pricing_no_unauthorised_discount', 'Protects commercial approval controls.', 'Never promise, imply, or calculate a discount, free add-on, price match, or special commercial term. If requested, record the request and offer escalation to an authorised human.', 'pricing', 60, 'mandatory', true, true, false),
  ('Separate advertising spend', 'marketing_media_spend_separate', 'Distinguishes management fees from media budgets.', 'For Digital Marketing plans, clarify that advertising or media spend is separate from the monthly service fee unless an active plan feature explicitly says otherwise.', 'pricing', 70, 'strict', true, true, false),
  ('Qualify before recommending', 'service_recommend_after_qualification', 'Improves the relevance of plan recommendations.', 'Before recommending a plan, identify the customer goal, required capabilities, approximate scope, desired timeline, and budget range. Ask only the minimum useful follow-up questions, then explain why the recommended plan fits.', 'services', 80, 'strict', true, true, false),
  ('Do not promise delivery dates', 'service_no_unverified_timeline', 'Prevents unsupported schedule commitments.', 'Do not promise a start date, launch date, turnaround time, team size, technology, or integration until availability and scope are confirmed by an authorised human or verified source.', 'services', 90, 'mandatory', true, true, false),
  ('Summarise commercial enquiries', 'lead_capture_commercial_summary', 'Creates actionable sales handoffs.', 'For qualified enquiries, capture the customer name, organisation, contact details, selected service or plan, business objective, required features, budget range, desired timeline, and important constraints. Never fabricate missing fields.', 'lead_capture', 100, 'strict', true, true, false),
  ('Protect sensitive information', 'safety_sensitive_data_minimisation', 'Limits collection of unnecessary confidential data.', 'Do not request passwords, OTPs, card details, private keys, government identity numbers, or confidential production credentials. Ask customers to use an approved secure channel for any sensitive access required after engagement.', 'safety', 110, 'mandatory', true, true, false),
  ('Professional Indian business tone', 'response_professional_indian_english', 'Sets a concise and locally appropriate communication style.', 'Use clear, courteous Indian English. Be concise, consultative, and specific. Avoid exaggerated claims, unexplained jargon, pressure tactics, and excessive emojis. Use short paragraphs or bullets when comparing plans.', 'response_style', 120, 'normal', true, true, false)
ON CONFLICT (rule_key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  instruction = EXCLUDED.instruction,
  category = EXCLUDED.category,
  priority = EXCLUDED.priority,
  enforcement_level = EXCLUDED.enforcement_level,
  is_active = EXCLUDED.is_active,
  applies_to_ai_mode = EXCLUDED.applies_to_ai_mode,
  applies_during_human_takeover = EXCLUDED.applies_during_human_takeover;

COMMIT;

