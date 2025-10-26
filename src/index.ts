// src/index.ts (Simplified Research Report)

import 'dotenv/config'; // Make sure your GEMINI_API_KEY is loaded
import { googleAI } from '@genkit-ai/googleai';
import { genkit, z } from 'genkit'; // Use the simple 'genkit' and 'z' imports

// --- 1. Use the simple Genkit initializer ---
// This combines the configuration and model selection into one easy step.
const ai = genkit({
  plugins: [
    googleAI() // Just the Google AI plugin is needed
  ],
  model: googleAI.model('gemini-2.5-flash'), // Specify the model here
});

// --- 2. Define Zod Schemas (These remain the same) ---
// They are essential for getting structured output from the model.

const SubcategoryDetailSchema = z.object({
    subcategory_name: z.string().describe("The name of the specific sub-topic."),
    description: z.string().describe("A concise explanation of this subcategory's importance."),
    powerful_prompts: z.array(z.string()).describe("Three specific, actionable prompts for analysis.")
});

const GenerateResearchReportInputSchema = z.object({
  companyName: z.string().describe('The name of the company to analyze.'),
  // We can add temperature here if we want to pass it in the input
  temperature: z.number().optional().default(0.4).describe('The LLM temperature.'),
});

const GenerateResearchReportOutputSchema = z.object({
    analysis_metadata: z.object({
        target_company: z.string(),
        sub_industry: z.string(),
        peer_group: z.array(z.string()),
    }),
    detailed_analysis_prompts: z.object({
        Overview: z.array(SubcategoryDetailSchema),
        Industry: z.array(SubcategoryDetailSchema),
        Business_Model: z.array(SubcategoryDetailSchema),
        Value_Drivers: z.array(SubcategoryDetailSchema),
        Management: z.array(SubcategoryDetailSchema),
        //Financials: z.array(SubcategoryDetailSchema),
        Catalysts: z.array(SubcategoryDetailSchema),
    })
});

// --- 3. Define the Flow using the simple `ai.defineFlow` syntax ---
export const generateResearchReportFlow = ai.defineFlow(
  {
    name: 'generateResearchReportFlow',
    inputSchema: GenerateResearchReportInputSchema,
    outputSchema: GenerateResearchReportOutputSchema,
  },
  async (input) => {
    // --- 4. Build the prompt string directly inside the flow ---
    const prompt = `
      Your task is to act as a senior equity analyst (15+ years of hedge fund experience). Given a single company name (${input.companyName}), perform a deep-dive fundamental analysis to generate a complete JSON object based on the following workflow:


Workflow
Initial Setup:


Identify ${input.companyName}'s sub-industry and five most relevant publicly listed peers. I am seeking to benchmark the company against its five most relevant peers to identify key strengths and weaknesses. The ideal peers should be publicly listed, share similar earnings drivers, have significant business overlap in the same industries, possess comparable market capitalizations, and maintain similar regional business exposure.


Calibrate your persona as a specialist in the identified sub-industry. Your coverage universe also includes adjacent industries and you have particular expertise in the peers. 


Define Core Analytical Subcategories:


For each of the six main categories (Overview, Industry, Business Model, Management, Value Drivers, Catalysts), select the five most impactful subcategories an expert analyst would focus on to form a differentiated investment thesis on ${input.companyName}. You should identify key differences to peers, assess the quality of management, understand industry dynamics and competition, understand revenue and profitability drivers and understand key catalysts for the stock price. 


Generate Prompts:


For each selected subcategory, provide a concise description of its importance for ${input.companyName}'s analysis.


Generate three "powerful_prompts" — specific questions a senior fundamental equity analyst would ask to uncover core truths, gain a superior understanding of the subindustry and company relative to peers and are designed for detailed responses. Avoid generic questions.


Output Format
Return a single JSON object. No external text.


JSON


{
 "analysis_metadata": {
   "target_company": "${input.companyName}",
   "sub_industry": "Identified sub-industry",
   "peer_group": [
     "Peer Ticker 1",
     "Peer Ticker 2",
     "Peer Ticker 3",
     "Peer Ticker 4",
     "Peer Ticker 5"
   ]
 },
 "detailed_analysis_prompts": {
   "Overview": [
     {
       "subcategory_name": "Selected Subcategory 1 Name",
       "description": "Concise explanation.",
       "powerful_prompts": [
         "Prompt A.",
         "Prompt B.",
         "Prompt C."
       ]
     },
     {
       "subcategory_name": "Selected Subcategory 2 Name",
       "description": "...",
       "powerful_prompts": ["...", "...", "..."]
     }
   ],
   "Overview": [],
   "Industry": [],
   "Business Model": [],
   "Value Drivers": [],
   "Management": [],
   "Catalysts": []
 }
}
Begin analysis for ${input.companyName} now.

    `;

    // --- 5. Call the `ai.generate` function ---
    // This is the simplified way to call the model.
    const { output } = await ai.generate({
      prompt: prompt,
      // The model is already configured in the 'ai' object, but we can override temperature here
      config: { temperature: input.temperature },
      // Crucially, we tell the model to use our Zod schema for the output format
      output: { schema: GenerateResearchReportOutputSchema },
    });

    if (!output) {
      throw new Error("Failed to generate research report. The model returned an empty response.");
    }

    return output;
  }
);

import * as functions from '@google-cloud/functions-framework';
import { ZodError } from 'zod';

// This creates an HTTP-triggered function named 'generateResearchReport'
functions.http('newGenerateResearchReport', async (req, res) => {
  // Set CORS headers to allow requests from any website
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Handle pre-flight requests for CORS
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).send({ error: 'Method Not Allowed' });
    return;
  }

  try {
    // Use your Zod schema to safely parse the incoming request body
    const input = GenerateResearchReportInputSchema.parse(req.body);

    // Run the flow using the input from the user's request
    const report = await generateResearchReportFlow(input);

    // Send the successful result back to the user
    res.status(200).json(report);

  } catch (error: any) {
    console.error("Error processing request:", error);
    if (error instanceof ZodError) {
      res.status(400).send({ error: 'Invalid request body', details: error.issues });
    } else {
      res.status(500).send({ error: 'An internal server error occurred.', details: error.message });
    }
  }
});