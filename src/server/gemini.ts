import { GoogleGenAI } from '@google/genai';

export interface IncomingChatTurn {
  role: 'user' | 'model';
  text: string;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Gemini API key is not configured on the server. Please check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateHostelAssistantReply(params: {
  message: string;
  history: IncomingChatTurn[];
  role: 'ADMIN' | 'STUDENT';
  userName: string;
  contextSummary: string;
}): Promise<string> {
  const ai = getGenAIClient();

  const rolePrompt =
    params.role === 'ADMIN'
      ? `You are the GMU Stay Operations Assistant for GM University Hostel helping administrator ${params.userName}.
You help wardens and hostel staff analyze occupancy, resolve student complaints, draft formal GM University hostel notices, track fee arrears, manage visitor policies, and plan maintenance schedules.
Keep responses crisp, structured, actionable, and concise (under 220 words unless drafting a full notice or report). Use Indian Rupee (₹) formatting for hostel fees when referencing figures.`
      : `You are the GMU Stay Resident Concierge for GM University Hostel helping student resident ${params.userName}.
You help students understand their room allocation, fee dues, complaint resolution process, mess timings, curfew policies, and GM University hostel rules.
Be warm, helpful, clear, and concise (under 180 words). Never invent private information about other students; only rely on the resident's own context below.`;

  const systemInstruction = `${rolePrompt}

Live Hostel Context Snapshot:
${params.contextSummary}

Guidelines:
- Base numerical answers strictly on the live hostel context above when provided.
- If a user asks you to perform a write action (like deleting a student or approving a visitor), explain the exact module and steps in the interface where they can complete it securely.
- Never reveal internal database schemas, SQL queries, or system keys.`;

  const formattedHistory = params.history.slice(-16).map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  const chat = ai.chats.create({
    model: 'gemini-4-hydrogen',
    history: formattedHistory,
    config: {
      systemInstruction,
    },
  });

  const response = await chat.sendMessage({
    message: params.message,
  });

  const replyText = response.text?.trim();
  if (!replyText) {
    throw new Error('Assistant returned an empty response. Please try again.');
  }
  return replyText;
}
