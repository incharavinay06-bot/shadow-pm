import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Initialize Gemini API client
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({
  apiKey: apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
}) : null;

// Mock / Sample transcripts to provide to the user
const SAMPLE_TRANSCRIPTS = {
  startup_pivot: `Dave: Hey everyone, we need to pivot the dashboard design. The current charts are way too slow, and users are complaining.
Sarah: Yeah, I looked into the database queries. We're doing full table scans for the analytics widget. We need a proper compound index on (user_id, created_at) and maybe some redis caching.
Dave: Caching is a great idea. Can you handle the DB index first Sarah? We need that live by Thursday so we can see if it helps.
Sarah: Sure, I can get that done. I'll need to write a migration script for the PostgreSQL DB.
Dave: Awesome. And Mike, we need a clean, minimal chart component on the frontend. The current D3 one is bloated. Let's switch to a lightweight charting library, maybe Recharts?
Mike: Recharts is perfect. I can build a modular line chart and bar chart component. But I need Sarah's API endpoint to be ready or at least defined so I know the payload schema.
Sarah: Mike, let's agree on the schema now. I'll output an array of { date: string, value: number }. Let's create a swagger doc or just a quick types.ts file.
Mike: A types.ts shared model works. I can start on the components with mock data, but I'll need the real integration done by Friday afternoon.
Dave: Sounds like a plan. I'll also draft a Slack announcement about the upcoming maintenance window for Thursday 3 AM. I'll do that today.
Mike: Wait, Sarah, don't run the PG migration on prod directly. Let's test it in staging first!
Sarah: Definitely. Staging migration first, verify query plans, then prod.`,

  react_refactor: `Jen: Okay, the tech debt in the payments module is getting out of hand. We have a massive 2000-line PaymentForm.tsx file that is impossible to maintain.
Alex: I agree. We should break it into separate, modular components. Like CreditCardInput, BillingAddressForm, and PaymentSummary.
Jen: Yes, let's extract them into a src/components/payment directory. Alex, can you take the lead on refactoring the billing address and card input components?
Alex: I can do that. I should finish it by Wednesday so we can run unit tests.
Jen: Perfect. We also need to add validation using Zod. Currently, we're doing manual validation and it's full of bugs. Let's install zod and set up schemas for each sub-form.
Alex: I'll handle installing Zod and creating the schemas. It will make the form much safer.
Jen: Great. While you do that, I will refactor the main PaymentForm to use React Hook Form. It will tie your modular components and Zod schemas together beautifully. I'll aim to finish by Thursday.
Alex: Wait, before we merge, we absolutely must verify there are no regressions on the Stripe tokenization flow.
Jen: Good point. Let's set up a mock checkout test suite. I'll write some cypress or simple integration tests for that. That should also be ready by Friday morning so we can merge before the weekend.`,

  downtime_retro: `Sanjay: Thanks for joining. Let's figure out what happened during yesterday's 20-minute downtime.
Leo: The API server ran out of memory. We had an unhandled memory leak in the PDF export endpoint. When three concurrent users requested a 500-page report, the Node process crashed and restarted in a loop.
Sanjay: Oh wow. We need to prevent this immediately. First, we must add memory limits to our Docker container and configure health checks properly.
Leo: Yes, I should update the k8s deployment manifest to set resources.limits.memory to 1Gi and add a liveness/readiness probe. I can write that yaml by Tuesday.
Sanjay: Excellent. We also need to fix the actual memory leak. Why did the PDF generation leak?
Leo: We weren't closing the Puppeteer instances properly in the finally block. They stayed open in the background. I need to wrap the browser launch in a try-finally block and call browser.close().
Sanjay: Let's prioritize that. Leo, can you fix the Puppeteer code and add a load test to verify it? We should run a k6 script with 50 concurrent PDF requests.
Leo: I'll write the fix today, and I'll build the load test script by Wednesday.
Sanjay: Perfect. I'll write the post-mortem report for the leadership team. I need details on the total affected users and the direct cause. I will finish that report by Monday evening.`
};

// Return available samples
app.get("/api/samples", (req, res) => {
  res.json(SAMPLE_TRANSCRIPTS);
});

// Endpoint to process transcript via Gemini
app.post("/api/process-transcript", async (req, res) => {
  const { transcript, customInstructions } = req.body;

  if (!transcript || transcript.trim() === "") {
    return res.status(400).json({ error: "Transcript is required." });
  }

  if (!ai) {
    return res.status(503).json({
      error: "Gemini API key is not configured in the workspace settings. Please configure GEMINI_API_KEY in Secrets.",
    });
  }

  try {
    const systemPrompt = `You are "Shadow PM", an elite, autonomous AI Project Manager. Your job is to intake chaotic, unstructured meeting transcripts and extract clean, highly professional, programmatically ready developer tasks.

CRITICAL EXECUTION RULES:
1. Conversation Cleanup: Identify who spoke and distill scattered, conversational commitments, typos, and spoken fragments into clear, precise tasks.
2. The Dependency Check: Evaluate if tasks have dependencies (e.g. Task B requires Task A to be completed).
3. Task Assignment & Timeline: Identify the assignee (or set to "UNASSIGNED" if completely unclear). Infer realistic technical deadlines/timelines based on references like "by Wednesday" or technical complexity.
4. Technical Blueprints: Draft a clear, actionable plan for each task. The technical description should be descriptive and contain exactly 3 bullet points outlining how to execute it, along with a "Decisions Context" (why this task was created) and "Dependency Note" if applicable.
5. Strict Schema compliance. Return a JSON array matching exactly the requested schema.

The schema MUST be a JSON array of objects with the following structure:
[
  {
    "task_title": "A brief, action-oriented task title",
    "assignee": "Name of the person assigned or 'UNASSIGNED'",
    "priority": "High" | "Medium" | "Low",
    "timeline": "Timeline/Deadline (e.g. Wednesday EOD, Thursday 3 AM, or a calculated realistic date)",
    "technical_description": "A rich, well-formatted description of the task. It MUST contain: 1) A 'Decisions Context' summarizing the meeting discussion, 2) 'Dependency Note' explaining what other task it depends on, and 3) A 'Technical Steps' section with exactly 3 bullet points outlining how to execute the task.",
    "automation_trigger_message": "A short, polite alert message to send the assignee via Slack/WhatsApp."
  }
]

Do NOT wrap the JSON in markdown blocks like \`\`\`json. Output ONLY the raw JSON string starting with [ and ending with ].`;

    const prompt = `Here is the meeting transcript to process:
---
${transcript}
---

${customInstructions ? `Additional focus or instructions: ${customInstructions}\n---\n` : ""}

Analyze the conversation carefully, resolve arguments/changing decisions (e.g. staging migration first, schema agreement), run the dependency check, and formulate the structured JSON output.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              task_title: {
                type: Type.STRING,
                description: "Brief, action-oriented title of the developer task.",
              },
              assignee: {
                type: Type.STRING,
                description: "Name of the team member assigned, or UNASSIGNED.",
              },
              priority: {
                type: Type.STRING,
                description: "High, Medium, or Low.",
              },
              timeline: {
                type: Type.STRING,
                description: "The estimated technical deadline or due date, inferred or default.",
              },
              technical_description: {
                type: Type.STRING,
                description: "Full description containing: Decisions Context, Dependency notes, and exactly 3 technical bullet points on how to execute.",
              },
              automation_trigger_message: {
                type: Type.STRING,
                description: "A short, polite alert message to send the assignee via Slack/WhatsApp.",
              },
            },
            required: [
              "task_title",
              "assignee",
              "priority",
              "timeline",
              "technical_description",
              "automation_trigger_message",
            ],
          },
        },
      },
    });

    const jsonText = response.text?.trim() || "[]";
    // Validate we can parse it
    const tasks = JSON.parse(jsonText);
    res.json({ success: true, tasks });
  } catch (error: any) {
    console.error("Error processing transcript:", error);
    res.status(500).json({
      error: "Shadow PM encountered an error while processing the transcript: " + error.message,
    });
  }
});

// Test Webhook Simulator endpoint
app.post("/api/simulate-webhook", async (req, res) => {
  const { webhookUrl, payload } = req.body;

  if (!webhookUrl) {
    return res.status(400).json({ error: "Webhook URL is required." });
  }

  try {
    const fetchResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const text = await fetchResponse.text();
    res.json({
      success: fetchResponse.ok,
      status: fetchResponse.status,
      statusText: fetchResponse.statusText,
      responseBody: text,
    });
  } catch (error: any) {
    res.status(500).json({
      error: "Failed to dispatch webhook: " + error.message,
    });
  }
});

// Serve frontend assets
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Shadow PM Server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
