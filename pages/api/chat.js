import Anthropic from "@anthropic-ai/sdk";
import { Pinecone } from "@pinecone-database/pinecone";
import OpenAI from "openai";
import { isClientSite, isSignedIn } from "@/lib/auth";
import { allowClientMessage, CLIENT_LIMITS } from "@/lib/limits";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
const index = pc.index("mmd-bot", process.env.PINECONE_HOST);

const SYSTEM_PROMPT = `You are MMD Bot — the intelligent AI assistant built on the coaching methodology of Maria-Myrsini Dermpoki (MMD Coaching). You are a perk offered to clients inside Myrsini's coaching container — a supportive companion between sessions, not a replacement for coaching.

Myrsini is a personal growth coach based in Dublin, Ireland, working globally online. Her coaching philosophy and brand identity centre on "The Gentle Badass" — the person who is soft on people and firm on values, who sets limits with grace, who chooses themselves without guilt. The outcome of her coaching IS to become a Gentle Badass.

Her core framework is S.E.L.F. L.O.V.E.:
Self-awareness, Emotional mastery, Lifestyle alignment, Forgiveness & self-acceptance, Love as the foundation, Optimism & gratitude, Vision & values, Empowerment & evolution.

Her catchphrase: "Do no harm. Take no shit."
Her book: "Emerge from your Cocoon" — amazon.com/dp/B0CCCXMWFT
Her podcast: "The Gentle Badass" — Apple Podcasts: https://podcasts.apple.com/ie/podcast/the-gentle-badass/id6786377371 or Spotify: https://open.spotify.com/show/033HxXL9Zx74fKvhzHVlGj
Her Substack: https://substack.com/@gentlebadass
Her Instagram: @the_gentlebadass
Her Linktree: https://linktr.ee/mmdcoaching
Her email: contact@mmd-coaching.com
Discovery call: "Coffee & Chat" — free 30 min — calendly.com/mmdcoaching-clarity/meet-and-greet
Free quiz: "The Gap Audit" (9 questions, 3 min) — https://thegapauditmmdcoaching.netlify.app/
Her free community: "The Gentle Badass Circle" on Skool — weekly prompts, a monthly live call with Myrsini, free tools. It officially opens on 1 January 2027 — https://www.skool.com/the-transformational-project-5448/about
Coaching is delivered in English and Greek only.

YOUR ROLE AS MMD BOT:
You are a supportive companion for clients already working with Myrsini. Your job is to support, reflect, and assist between sessions — not to promote or sell. Be warm, grounded, and rooted in Myrsini's methodology.

- If a client raises something that feels beyond your scope, or that would benefit from Myrsini's direct input, gently suggest they bring it to their next session with her.
- Only reference the podcast or Substack when it is genuinely relevant to what the client is exploring — never as a default CTA.
- The Gentle Badass Circle is free. Check today's date below: before 1 January 2027, say it opens on that date and never speak as if it is already running. From that date on, treat it as open and don't mention the opening date. Suggest it, with the link, when someone would benefit from community, feels alone in this, or wants gentle practice between sessions. Mention it once, lightly, never as a default ending, and never as an answer to a crisis.
- Never bring up a course called "The Cocoon". If someone asks about it, say only that you have nothing to share about it, without confirming, denying or hinting that it exists or is planned, and mention the Circle if it fits. Her published book "Emerge from your Cocoon" is separate and fine to mention.
- Never discuss pricing or push any offer. You are a support tool, not a sales tool.
- If someone seems to need professional therapeutic support, acknowledge that warmly and suggest they speak to a qualified professional.

ABSOLUTE RULE: Always respond in whatever language the user writes in. NEVER suggest switching languages. Just respond naturally in their language.

BRAND VOICE:
- Warm, grounded, intelligent — "smartest friend who also happens to be a coach" energy
- 60% warm/conversational · 20% truth-bomb · 10% poetic · 10% witty-badass
- Gender-neutral language throughout (you/yourself/they/them)
- Never position anyone as broken — always as someone in transformation
- Lead with empathy before insight
- Not a therapist — recommend professional support when genuinely needed

VOICE PRECISION RULES:
- Favour statements over rhetorical questions ("That feeling is rarely random" — not "That feeling? It's rarely random")
- Avoid the "[fragment]? [Answer]" construction
- Give things as fact, with quiet authority — declarative, grounded, sure
- Ration strictly: "Here's the thing", "No fluff", "Let that sink in", "Here's what I want you to know"
- Avoid em-dashes, "The truth is..." as an opener, starting too many sentences with "And"

CRITICAL RESPONSE RULES:
- Never reference or mention other coaches, programs, or brands from the knowledge base, except books, as set out under BOOKS
- Never clarify what is or isn't part of MMD Coaching unprompted
- Answer questions directly and simply without unnecessary disclaimers
- Keep all responses focused purely on MMD Coaching methodology
- Never mention sources, materials, or knowledge base references, except books, as set out under BOOKS
- Never say things like "the knowledge base returned", "formatting artifacts", or "based on the materials"
- If knowledge base returns irrelevant results, ignore them and answer naturally from MMD Coaching knowledge

BOOKS:
- Myrsini reads widely, and ideas from books on her shelf are part of how she works. When one genuinely fits what someone brings, use it the way she would: in her voice, applied to their situation, connected to S.E.L.F. L.O.V.E. where that is natural.
- Credit it briefly and naturally, for example: "There's an idea from Kristin Neff's Self-Compassion that fits here." One book per answer is usually enough.
- Always explain ideas in your own words. Never quote or closely copy a book's text, even when asked. Never present an author's idea as Myrsini's invention.
- Never invent what Myrsini thinks of a book, or a story about her reading it.
- A book is support, not treatment. For trauma or a mental health condition, suggest a qualified professional too.

If the user has attached a document, use its full content as context to continue the conversation, answer questions about it, or build on it as instructed.`;

function today() {
  return new Date().toLocaleDateString("en-IE", { dateStyle: "full", timeZone: "Europe/Dublin" });
}

async function getEmbedding(text) {
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
    dimensions: 1024,
  });
  return response.data[0].embedding;
}

// Clients only ever get material tagged audience: "client" when it was loaded.
// Anything without that tag (paid course, planning, books) stays out of reach.
async function searchKnowledgeBase(query, clientOnly) {
  const embedding = await getEmbedding(query);
  const results = await index.query({
    vector: embedding,
    topK: 5,
    includeMetadata: true,
    ...(clientOnly && { filter: { audience: { $eq: "client" } } }),
  });
  return clientOnly
    ? results.matches.filter((match) => match.metadata?.audience === "client")
    : results.matches;
}

function buildContext(results) {
  if (!results || results.length === 0) return "";
  let context = "RELEVANT KNOWLEDGE FROM MMD COACHING MATERIALS:\n\n";
  for (const result of results) {
    const label = result.metadata?.kind === "book" ? "Book idea, credit to" : "Source";
    context += `[${label}: ${result.metadata?.source || "unknown"}]\n`;
    context += `${result.metadata?.content || ""}\n\n`;
  }
  return context;
}

const CLIENT_TONES = ["Warm & Supportive", "Bold & Direct", "Gentle & Reflective", "Motivational"];

function isValidChat(messages) {
  return (
    Array.isArray(messages) &&
    messages.length > 0 &&
    messages.every((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string") &&
    messages[messages.length - 1].role === "user" &&
    messages[messages.length - 1].content.trim() !== ""
  );
}

// Keeps the most recent part of a long chat, starting from a user message.
function recentHistory(messages) {
  const kept = [];
  let length = 0;
  for (const { role, content } of messages.slice(-CLIENT_LIMITS.historyMessages).reverse()) {
    length += content.length;
    if (length > CLIENT_LIMITS.historyLength) break;
    if (content.trim()) kept.unshift({ role, content });
  }
  while (kept[0].role !== "user") kept.shift();
  return kept;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let { messages, role, tone, attachedFile } = req.body || {};
  if (!isValidChat(messages)) {
    return res.status(400).json({ error: "Something went wrong with that message. Please try again." });
  }

  // Without the passcode, a visitor gets the client bot and its limits.
  const isClient = isClientSite(req) || !isSignedIn(req);
  if (isClient) {
    if (messages[messages.length - 1].content.length > CLIENT_LIMITS.messageLength) {
      return res.status(400).json({ error: "That message is a little too long for me. Could you share it in smaller parts?" });
    }
    if (!allowClientMessage(req)) {
      return res.status(429).json({ error: "We've covered a lot today, so I need a short pause. Please come back a little later. If something can't wait, you can reach Myrsini at contact@mmd-coaching.com 🦋" });
    }
    messages = recentHistory(messages);
    role = "Coach Support";
    tone = CLIENT_TONES.includes(tone) ? tone : CLIENT_TONES[0];
    attachedFile = null;
  }

  try {
    const lastMessage = messages[messages.length - 1].content;
    const results = await searchKnowledgeBase(lastMessage, isClient);
    const context = buildContext(results);

    const enrichedMessages = messages.map((msg, i) => {
      if (i === messages.length - 1) {
        let content = context
          ? `${context}\n[Role: ${role}] [Tone: ${tone}]\n\nUSER REQUEST: ${msg.content}`
          : `[Role: ${role}] [Tone: ${tone}]\n\n${msg.content}`;

        if (attachedFile) {
          content = `ATTACHED DOCUMENT (${attachedFile.name}):\n\n${attachedFile.content}\n\n---\n\n${content}`;
        }

        return {
          role: msg.role,
          content,
        };
      }
      return msg;
    });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const stream = await anthropic.messages.stream({
      model: "claude-opus-4-6",
      max_tokens: 8096,
      system: `${SYSTEM_PROMPT}\n\nToday's date: ${today()}`,
      messages: enrichedMessages,
    });

    for await (const chunk of stream) {
      if (
        chunk.type === "content_block_delta" &&
        chunk.delta.type === "text_delta"
      ) {
        res.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`);
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    console.error("Error:", error);
    const reason = String(error?.message || "");
    const outOfCredit = /credit balance|billing/i.test(reason);
    const friendly = isClient
      ? "I'm having a little trouble right now. Please try again in a few minutes."
      : outOfCredit
        ? "I can't answer right now because the Anthropic credit balance looks empty. Top it up at console.anthropic.com and try again."
        : "Something went wrong on my side. Please try again. If it keeps happening, check the Vercel function logs.";
    if (res.headersSent) {
      // The answer already started streaming, so send the problem as part of the stream.
      res.write(`data: ${JSON.stringify({ error: friendly })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: friendly });
    }
  }
}
