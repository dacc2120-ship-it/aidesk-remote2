import { GoogleGenAI } from "@google/genai";
import { GEMINI_MODEL } from "../constants";

let aiClient: GoogleGenAI | null = null;

const getAiClient = () => {
  if (!aiClient) {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.error("API_KEY is missing from environment variables.");
      throw new Error("API Key missing");
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
};

export const analyzeScreen = async (
  base64Image: string, 
  prompt: string = "Analyze this screen. Identify any error messages, unusual patterns, or provide a summary of what is being shown. If it looks like a technical issue, suggest potential fixes."
): Promise<string> => {
  try {
    const client = getAiClient();
    
    // Remove data URL prefix if present for clean base64
    const cleanBase64 = base64Image.replace(/^data:image\/(png|jpeg|webp);base64,/, "");

    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: cleanBase64
            }
          },
          {
            text: prompt
          }
        ]
      }
    });

    return response.text || "No analysis could be generated.";
  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    return "Failed to analyze the screen. Please try again.";
  }
};
