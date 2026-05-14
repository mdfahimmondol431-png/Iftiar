import { GoogleGenAI, Type } from "@google/genai";
import { blobToBase64 } from "../lib/image-utils";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface AIPostSuggestions {
  captions: string[];
  hashtags: string[];
}

export async function getPostSuggestions(file: Blob, fileType: 'image' | 'video'): Promise<AIPostSuggestions> {
  try {
    const base64Data = await blobToBase64(file);
    
    // For videos, the API might take longer or need specific handling if it's too large.
    // However, since we are optimizing it beforehand to a mobile-friendly format, it should be fine.
    
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          inlineData: {
            mimeType: fileType === 'image' ? "image/jpeg" : "video/webm",
            data: base64Data
          }
        },
        {
          text: "Analyze this media and provide 3 creative, short, and engaging captions for a social media post. Also provide 5-8 relevant trending hashtags. Return the results in a structured JSON format."
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            captions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of 3 creative captions"
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of trending hashtags"
            }
          },
          required: ["captions", "hashtags"]
        }
      }
    });

    const result = JSON.parse(response.text);
    return result as AIPostSuggestions;
  } catch (error) {
    console.error("Gemini AI error:", error);
    throw error;
  }
}
