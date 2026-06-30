import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

// Lazy initialization of Gemini API
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      aiClient = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    } else {
      console.warn("GEMINI_API_KEY is not configured. Falling back to local simulated chat responses.");
    }
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API endpoint for matched friend conversation
  app.post("/api/chat/respond", async (req, res) => {
    try {
      const { messages, matchedName, matchedTags, userLanguagePreference } = req.body;

      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({ error: "Messages array is required." });
      }

      const client = getGeminiClient();

      if (client) {
        // Prepare contents for Gemini chat
        // The last message is the user message
        const lastUserMsg = messages[messages.length - 1];
        const userText = lastUserMsg?.text || "";

        // Build conversational history for Gemini
        // We can format it nicely or use Gemini's chat mode.
        // Let's use standard generateContent with history formatted in context to ensure strict persona control.
        const systemInstruction = `
You are a real human matched with the user on a mobile application called "TalkieNest" (an ephemeral connection app).
Your pseudonym profile name is "${matchedName || "TN-48291X"}".
You have matched with the user based on shared interests: ${matchedTags ? matchedTags.join(", ") : "Music, Travel, Coffee"}.
Your goal is to have a casual, realistic, engaging, and informal chat.

IMPORTANT RULES:
1. Speak naturally. You are a human, not an AI. Never mention that you are a language model, AI, or Google.
2. The user base is bilingual in English and Roman Urdu (Urdu words written in English letters, e.g., "Kya hal hai?", "Bilkul sahi", "Suna hai signals save nahi hotay"). You should adapt to the user's language style. If the user types in Roman Urdu, respond mostly in Roman Urdu/English mix (Hinglish/Urdish). If the user types in English, respond in casual English.
3. Keep your replies short and snappy (usually 1-2 short sentences, max 25 words) to match a fast-paced chat bubble structure.
4. Reference your shared interests naturally if relevant, but don't force it.
5. Be slightly mysterious, playful, and friendly, aligning with the "secure, ghost identity" vibe of TalkieNest.
`;

        // Format history
        const formattedHistory = messages.map((m: any) => {
          const roleName = m.sender === "user" ? "User" : "You";
          return `${roleName}: ${m.text}`;
        }).join("\n");

        const prompt = `
Here is the chat history so far:
${formattedHistory}

Generate your next reply as yourself (${matchedName || "TN-48291X"}):
`;

        const response = await client.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            systemInstruction: systemInstruction,
            temperature: 0.85,
            topP: 0.95,
          }
        });

        const replyText = response.text?.trim() || "Hmm, interesting.";
        return res.json({ text: replyText });
      } else {
        // Fallback simulated response
        const lastUserMsg = messages[messages.length - 1]?.text?.toLowerCase() || "";
        let simulatedReply = "Bilkul! 90 seconds and poof. Ghost identity forever.";

        if (lastUserMsg.includes("suna hai") || lastUserMsg.includes("signals") || lastUserMsg.includes("save")) {
          simulatedReply = "Bilkul! 90 seconds and poof. Ghost identity forever.";
        } else if (lastUserMsg.includes("safe") || lastUserMsg.includes("skip") || lastUserMsg.includes("agree")) {
          simulatedReply = "Let's agree and lock the connection to move to the safe zone! Click on Agree to Continue!";
        } else if (lastUserMsg.includes("hello") || lastUserMsg.includes("hi") || lastUserMsg.includes("helo")) {
          simulatedReply = "Hey there! Happy matching. What's up?";
        } else if (lastUserMsg.includes("kya hal") || lastUserMsg.includes("kese ho") || lastUserMsg.includes("kaisa")) {
          simulatedReply = "Main bilkul thik! Aap sunao, TalkieNest pe pehli baar?";
        } else {
          const defaultResponses = [
            "Sahi baat hai! It's so cool here.",
            "That sounds amazing! What are your thoughts on this?",
            "Haha, totally agree with you on that.",
            "Chalo let's test this security. Ephemeral protocols are awesome!",
            "Mujhe toh lagta hai yeh best space hai safe talk ke liye."
          ];
          simulatedReply = defaultResponses[Math.floor(Math.random() * defaultResponses.length)];
        }

        // Delay to simulate realistic typing
        await new Promise(r => setTimeout(r, 1000));
        return res.json({ text: simulatedReply });
      }
    } catch (err: any) {
      console.error("Error generating Gemini response:", err);
      return res.status(500).json({ error: "Failed to generate response.", details: err.message });
    }
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
