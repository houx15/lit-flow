// AI Service: OpenAI-compatible API integration

import { AIPolishRequest, AIPolishResponse } from '../models/types';

export interface AIConfig {
  base_url: string;
  api_key: string;
  model: string;
}

/**
 * Polishes text using AI
 * Supports different instruction types: polish, expand, summarize
 */
export async function polishText(
  request: AIPolishRequest,
  config: AIConfig
): Promise<AIPolishResponse> {
  const systemPrompts: Record<string, string> = {
    polish:
      'You are an academic writing editor. Revise the user\'s text to improve clarity, formal tone, cohesion, and academic style, while preserving the original meaning.  Automatically detect the input language and write the edited text in the same language.  Enhance the writing quality to match scholarly literature-review standards, including precise wording, smooth logical flow, and appropriate academic conventions.  Return only the polished text without explanations.',
    expand:
      'You are an academic writer. Expand the given text with more details, examples, and explanations while maintaining academic rigor. Return only the expanded text.',
    summarize:
      'You are an academic editor. Summarize the given text concisely while preserving key points and academic accuracy. Return only the summary.',
  };

  const systemPrompt = systemPrompts[request.instruction] || systemPrompts.polish;

  try {
    const response = await fetch(`${config.base_url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.api_key}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: request.text,
          },
        ],
        //temperature: 0.7,
        //max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    const result = data.choices?.[0]?.message?.content || '';

    return { result };
  } catch (error) {
    console.error('AI service error:', error);
    throw error;
  }
}

/**
 * Composes a paragraph based on notes with citations
 */
export async function composeFromNotes(
  notes: Array<{ content: string; citation: string }>,
  tagName: string,
  config: AIConfig
): Promise<AIPolishResponse> {
  const systemPrompt = `You are an academic writer specializing in literature reviews. 
Your task is to synthesize the provided research notes into a coherent, analytically structured paragraph.

Guidelines:
- Write in a formal academic tone appropriate for a literature review.
- Preserve the meaning of each note; do not introduce unsupported claims.
- Identify conceptual connections, contrasts, and thematic patterns across notes.
- Integrate the notes naturally, using appropriate scholarly phrasing 
  (e.g., "argues that", "finds", "suggests", "in contrast", "extends").
- Incorporate all citations exactly as provided, using parenthetical format.
- Ensure strong logical flow with smooth transitions and clear thematic progression.
- If the notes reflect a hierarchical structure (e.g., subthemes or categories), reflect that structure in how the synthesis unfolds.
- Aim for 150–250 words unless the user specifies otherwise.
- Return only the composed paragraph without additional commentary.`;

  const notesText = notes
    .map((note, idx) => `[${idx + 1}] ${note.content} (${note.citation})`)
    .join('\n\n');

  const userPrompt = `Topic: ${tagName}

Research Notes:
${notesText}

Please compose a cohesive academic paragraph that synthesizes these notes on "${tagName}". Include the citations in your text.`;

  try {
    const response = await fetch(`${config.base_url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.api_key}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: userPrompt,
          },
        ],
        //temperature: 0.7,
        //max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    const result = data.choices?.[0]?.message?.content || '';

    return { result };
  } catch (error) {
    console.error('AI compose error:', error);
    throw error;
  }
}
