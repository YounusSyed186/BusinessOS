# Postman WhatsApp Webhook Testing Guide

This guide explains how to test incoming WhatsApp messages using Postman instead of relying on real Twilio or Meta WhatsApp sandboxes during local development.

---

## 1. Twilio Webhook Testing (`POST /api/webhooks/twilio/whatsapp`)

The Twilio webhook expects a `multipart/form-data` (Form Data) payload and validates the `X-Twilio-Signature` header to ensure requests are authentic.

### Testing Options

You can test either by **bypassing signature validation** in your local code (easiest) or **dynamically calculating the signature** in Postman.

### Option A: Bypass Signature Validation in Development (Recommended)

To run tests without worrying about generating Twilio signatures, modify the validation block in [route.ts](file:///d:/projects/businessOS/src/app/api/webhooks/twilio/whatsapp/route.ts#L42-L45):

```typescript
// Replace lines 42-45:
const isDev = process.env.NODE_ENV === 'development';
if (!isDev && (!authToken || !validateRequest(authToken, signature, publicRequestUrl, payload))) {
  logger.warn('Rejected Twilio webhook with invalid signature', { requestId })
  return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
}
```

### Option B: Automatically Calculate Twilio Signature in Postman

If you want to keep signature verification active, you can use a Postman **Pre-request Script** to calculate the signature dynamically.

1. Create a new **POST** request to your local URL (e.g. `http://localhost:3000/api/webhooks/twilio/whatsapp`).
2. Set the body to `form-data` and add these keys:
   - `From`: `whatsapp:+1234567890` (The customer's simulated number)
   - `To`: `whatsapp:+14155238886` (Your configured Twilio WhatsApp number)
   - `Body`: `So i want to build an e-commerce website for my business` (The message content)
   - `MessageSid`: `SMxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` (A random 34-character SID)
   - `AccountSid`: `ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` (Your Twilio Account SID matching the db integration config)
3. In the **Pre-request Script** tab, paste the following code:

```javascript
const crypto = require('crypto-js');

// Match this with your TWILIO_AUTH_TOKEN in .env
const authToken = pm.environment.get("TWILIO_AUTH_TOKEN") || "0c0f4e971141a63fe6c6264b216d1c8e";

// Get the full URL (must exactly match what's processed by the server)
const url = pm.request.url.toString();

// Gather and sort form parameters alphabetically
const params = pm.request.body.formdata.all();
params.sort((a, b) => a.key.localeCompare(b.key));

// Concatenate parameters
let paramString = "";
params.forEach(param => {
    if (!param.disabled && param.value !== undefined) {
        paramString += param.key + param.value;
    }
});

// Generate signature base: url + paramString
const signatureBase = url + paramString;

// Calculate HMAC-SHA1 and base64 encode
const hash = crypto.HmacSHA1(signatureBase, authToken);
const signature = crypto.enc.Base64.stringify(hash);

// Set the X-Twilio-Signature header
pm.request.headers.upsert({
    key: "X-Twilio-Signature",
    value: signature
});
```

---

## 2. Meta Webhook Testing (`POST /api/webhooks/meta/whatsapp`)

Meta sends payload messages as JSON in the body and verifies authenticity using the `X-Hub-Signature-256` header (HMAC-SHA256 of the raw JSON body using the `META_APP_SECRET` as the key).

### Option A: Bypass Signature Validation in Development (Recommended)

Modify the signature validation in [route.ts](file:///d:/projects/businessOS/src/app/api/webhooks/meta/whatsapp/route.ts#L45-L48):

```typescript
// Replace lines 45-48:
const isDev = process.env.NODE_ENV === 'development';
if (!isDev && (!secret || !signature || !isValidMetaSignature(rawBody, signature, secret))) {
  logger.warn('Rejected Meta webhook with invalid signature', { requestId })
  return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
}
```

### Option B: Calculate Meta Signature in Postman

1. Create a **POST** request to `http://localhost:3000/api/webhooks/meta/whatsapp`.
2. Select **raw** JSON body and add your Meta JSON payload. Example payload:
```json
{
  "object": "whatsapp_business_account",
  "entry": [
    {
      "id": "YOUR_WABA_ID",
      "changes": [
        {
          "value": {
            "messaging_product": "whatsapp",
            "metadata": {
              "display_phone_number": "15550000000",
              "phone_number_id": "YOUR_PHONE_NUMBER_ID"
            },
            "contacts": [
              {
                "profile": {
                  "name": "Younus"
                },
                "wa_id": "1234567890"
              }
            ],
            "messages": [
              {
                "from": "1234567890",
                "id": "wamid.HBgLMTIzNDU2Nzg5MBIdAhgGFzM0NTVB",
                "timestamp": "1784659730",
                "text": {
                  "body": "So i want to build an e-commerce website for my business"
                },
                "type": "text"
              }
            ]
          },
          "field": "messages"
        }
      ]
    }
  ]
}
```
3. In the **Pre-request Script** tab, paste the following code:

```javascript
const crypto = require('crypto-js');

// Match this with your META_APP_SECRET in .env
const appSecret = pm.environment.get("META_APP_SECRET") || "your_meta_app_secret";
const rawBody = pm.request.body.raw;

// Calculate HMAC-SHA256 signature
const hash = crypto.HmacSHA256(rawBody, appSecret);
const signature = "sha256=" + crypto.enc.Hex.stringify(hash);

// Set the X-Hub-Signature-256 header
pm.request.headers.upsert({
    key: "X-Hub-Signature-256",
    value: signature
});
```
