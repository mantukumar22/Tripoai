import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY_TRIPO || process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return NextResponse.json(
      {
        available: false,
        message:
          'AI travel suggestions are currently unavailable (no Gemini API key configured). You can continue planning your route and splitting expenses seamlessly.',
      },
      { status: 200 }
    );
  }

  let body: {
    stopName?: string;
    nextStopName?: string | null;
    modeToNext?: string | null;
    notes?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { available: false, message: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const stopName = (body.stopName || '').trim();
  if (!stopName) {
    return NextResponse.json(
      { available: false, message: 'Stop name is required.' },
      { status: 400 }
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const nextContext = body.nextStopName
      ? `The group travels next to ${body.nextStopName}${
          body.modeToNext ? ` via ${body.modeToNext}` : ''
        }.`
      : 'This is the final destination of the trip.';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Provide practical, concise group travel suggestions for ${stopName}. ${nextContext} ${
        body.notes ? `Group notes: ${body.notes}.` : ''
      } Do NOT include any budget math or expense splitting calculations.`,
      config: {
        systemInstruction:
          'You are a knowledgeable travel curator. Return concise, practical recommendations for places to visit, authentic local dishes, and transit timing.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            stopName: { type: Type.STRING },
            placesToVisit: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  why: { type: Type.STRING },
                },
                required: ['name', 'why'],
              },
            },
            localFood: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dish: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['dish', 'note'],
              },
            },
            travelTips: { type: Type.STRING },
            estimatedTransitNote: { type: Type.STRING },
          },
          required: [
            'stopName',
            'placesToVisit',
            'localFood',
            'travelTips',
            'estimatedTransitNote',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        {
          available: false,
          message: 'Could not generate suggestions right now. Please try again later.',
        },
        { status: 200 }
      );
    }

    const parsed = JSON.parse(rawText);
    return NextResponse.json({ available: true, suggestion: parsed });
  } catch (error) {
    console.error('Gemini /api/suggest error:', error);
    return NextResponse.json(
      {
        available: false,
        message:
          'AI suggestions are temporarily unavailable. Your route and expense tools continue working normally.',
      },
      { status: 200 }
    );
  }
}
