import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';

// Simple manual .env parser
try {
  const envContent = fs.readFileSync('.env', 'utf8');
  envContent.split(/\r?\n/).forEach(line => {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.startsWith('#')) return;
    const delimiterIdx = cleanLine.indexOf('=');
    if (delimiterIdx === -1) return;
    const key = cleanLine.substring(0, delimiterIdx).trim();
    let val = cleanLine.substring(delimiterIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  });
} catch (err) {
  console.warn("Could not read .env file:", err.message);
}

const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) {
  console.error("Missing GEMINI_API_KEY");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(geminiKey);
const model = genAI.getGenerativeModel({ model: process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004' });

const content = `Type: Service
Service: Web Development
Category: Design & Engineering
Summary: Fast, secure, conversion-focused websites and web applications.
Details: Responsive corporate websites, ecommerce experiences, portals, and custom web applications designed for performance, accessibility, SEO, and maintainability.`;

async function run() {
  console.log("Generating embedding for content:", content);
  try {
    const result = await model.embedContent({
      content: { role: 'user', parts: [{ text: content }] },
      outputDimensionality: 768
    });
    console.log("Success! Embedding generated successfully. Dimensionality:", result.embedding.values.length);
  } catch (error) {
    console.error("Error generating embedding:", error);
  }
}

run();
