# AI Services Implementation

## Overview

LitFlow now has two fully functional AI services in the Writing Mode:

1. **Polish Text** - Improves the writing quality of selected text or entire document
2. **Compose from Tag** - Generates an academic paragraph based on notes under a specific tag

## Architecture

### Backend Implementation

#### 1. AI Service (`backend/src/services/aiService.ts`)

**Two main functions:**

```typescript
// Polishes text with various instructions
polishText(request: AIPolishRequest, config: AIConfig): Promise<AIPolishResponse>

// Composes paragraph from notes
composeFromNotes(
  notes: Array<{ content: string; citation: string }>,
  tagName: string,
  config: AIConfig
): Promise<AIPolishResponse>
```

**Features:**
- OpenAI-compatible API support
- Multiple polish modes: `polish`, `expand`, `summarize`
- Academic tone optimization
- Citation handling for compose function
- Error handling and logging

#### 2. AI Routes (`backend/src/routes/ai.ts`)

**Two API endpoints:**

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/ai/polish` | POST | Polish text with AI |
| `/api/ai/compose` | POST | Compose paragraph from tag notes |

**Polish Endpoint:**
```json
// Request
{
  "text": "The text to polish...",
  "instruction": "polish" // or "expand" or "summarize"
}

// Response
{
  "result": "The polished text..."
}
```

**Compose Endpoint:**
```json
// Request
{
  "tag_id": "507f1f77bcf86cd799439011",
  "project_id": "507f1f77bcf86cd799439012"
}

// Response
{
  "result": "The composed paragraph...",
  "notes_used": 5
}
```

**Compose Logic:**
1. Receives tag ID and project ID
2. Fetches tag name from database
3. Queries all notes with that tag ID
4. Retrieves article metadata for citations
5. Formats notes with citations
6. Sends to AI with academic writing prompt
7. Returns composed paragraph

### Frontend Implementation

#### 1. API Client (`frontend/utils/api.ts`)

```typescript
export const aiApi = {
  // Polish text with instruction
  polish: async (text: string, instruction: string = 'polish'): Promise<{ result: string }>

  // Compose from tag notes
  compose: async (tagId: string, projectId: string): Promise<{ result: string; notes_used: number }>
}
```

#### 2. WritingPane Component (`frontend/components/WritingPane.tsx`)

**Two AI features integrated:**

**A. AI Polish Button (Top Toolbar)**
- Click to polish selected text or entire document
- Shows loading spinner during processing
- Replaces text with polished version
- Works on selection or full content

**B. AI Compose Button (Per Tag)**
- Bot icon next to each tag with notes
- Click to generate paragraph from tag's notes
- Shows loading spinner per tag
- Inserts composed text at cursor position

**State Management:**
```typescript
const [aiLoading, setAiLoading] = useState<string | null>(null);
// null | 'polish' | 'compose-TagName'
```

**Props Added:**
```typescript
interface WritingPaneProps {
  // ... existing props
  projectId?: string;              // Required for API calls
  tagMapping?: Map<string, string>; // Tag name -> Tag ID mapping
}
```

#### 3. Tag Mapping System

**New Backend Endpoint:**
- `GET /api/projects/:pid/tags/list` - Returns tags with IDs

**Frontend Integration:**
- `useProject` hook fetches tag list with IDs
- Builds `Map<string, string>` (name -> id)
- Passed to WritingPane for compose feature
- Enables frontend to send tag IDs to backend

## UI/UX

### Polish Feature

**Location:** Top right toolbar of writing editor

**Visual States:**
- Default: Purple "AI Polish" button with sparkle icon
- Loading: Spinning loader icon, button disabled
- Success: Text replaced, button returns to default

**Behavior:**
- If text is selected → Polish only selection
- If no selection → Polish entire document
- Alert shown if no text to polish

### Compose Feature

**Location:** Next to each tag in the left sidebar

**Visual States:**
- Default: Purple bot icon (only shown if tag has notes)
- Loading: Spinning loader icon, button disabled
- Success: Paragraph inserted, button returns to default

**Generated Format:**
```markdown
## Tag Name

[AI-generated paragraph with citations]

*(Generated from X notes)*
```

## AI Prompts

### Polish Prompt (System)

```
You are an academic editor. Polish the given text to improve clarity,
grammar, and academic tone. Keep the core meaning and structure intact.
Return only the polished text without explanations.
```

### Compose Prompt (System)

```
You are an academic writer specializing in literature reviews.
Your task is to synthesize research notes into a coherent, well-structured paragraph.

Guidelines:
- Write in an academic tone suitable for a literature review
- Integrate the provided notes naturally, showing relationships and patterns
- Use proper academic phrasing (e.g., "argues that", "suggests", "demonstrates")
- Maintain objectivity while highlighting key insights
- Use the citations provided in parenthetical format
- Create smooth transitions between different points
- Aim for 150-250 words
- Return only the composed paragraph without additional commentary
```

### Compose Prompt (User)

```
Topic: [Tag Name]

Research Notes:
[1] [Note content] (Author, Year)
[2] [Note content] (Author, Year)
...

Please compose a cohesive academic paragraph that synthesizes these notes
on "[Tag Name]". Include the citations in your text.
```

## Configuration

### AI Settings Required

Both features require AI configuration in the backend settings:

```json
{
  "base_url": "https://api.openai.com/v1",
  "api_key": "sk-...",
  "model": "gpt-4"
}
```

**Stored in MongoDB:**
- Collection: `settings`
- Key: `ai_config`
- Value: { base_url, api_key, model }

### Error Handling

**Configuration Errors:**
- Missing AI config → 400 error with message
- Incomplete config → 400 error with guidance
- User sees alert to configure AI settings

**API Errors:**
- OpenAI API failures → 500 error
- Network issues → Caught and alerted
- User-friendly error messages

## Testing

### Manual Testing Steps

**1. Test Polish Feature:**
```bash
# Prerequisites
- Backend running with AI configured
- Frontend connected to backend (VITE_USE_MOCK_DATA=false)

# Steps
1. Go to Writing mode
2. Type some text in the editor
3. Select part of the text
4. Click "AI Polish" button
5. Verify: Loading spinner appears
6. Verify: Selected text is replaced with polished version
7. Try with no selection → entire document should be polished
```

**2. Test Compose Feature:**
```bash
# Prerequisites
- Project with tags created
- Articles with notes tagged

# Steps
1. Go to Writing mode
2. In left sidebar, find a tag with notes
3. Click the bot icon next to the tag
4. Verify: Loading spinner appears on that specific tag
5. Verify: Paragraph is inserted into editor
6. Verify: Format includes heading, content, and note count
7. Check that citations match the notes
```

### API Testing with cURL

**Polish Endpoint:**
```bash
curl -X POST http://localhost:8787/api/ai/polish \
  -H "Content-Type: application/json" \
  -d '{
    "text": "this is text need polish",
    "instruction": "polish"
  }'
```

**Compose Endpoint:**
```bash
curl -X POST http://localhost:8787/api/ai/compose \
  -H "Content-Type: application/json" \
  -d '{
    "tag_id": "your-tag-id",
    "project_id": "your-project-id"
  }'
```

## Files Modified/Created

### Backend
- ✨ `src/services/aiService.ts` - Added `composeFromNotes()` function
- ✨ `src/routes/ai.ts` - Added `/api/ai/compose` endpoint
- ✨ `src/routes/tags.ts` - Added `/api/projects/:pid/tags/list` endpoint
- ✨ `src/models/types.ts` - Added `AIComposeRequest` and `AIComposeResponse` types

### Frontend
- ✨ `utils/api.ts` - Added `compose()` to aiApi, added `tagApi.list()`
- ✨ `components/WritingPane.tsx` - Integrated both AI features with real API calls
- ✨ `hooks/useProject.ts` - Added tagMapping state and fetching logic
- ✨ `App.tsx` - Pass tagMapping to WritingPane

## Features Summary

### ✅ Polish Text
- [x] Backend endpoint `/api/ai/polish`
- [x] Three modes: polish, expand, summarize
- [x] Frontend button with loading state
- [x] Works on selection or full text
- [x] Error handling with user feedback

### ✅ Compose from Tag
- [x] Backend endpoint `/api/ai/compose`
- [x] Fetches notes by tag ID
- [x] Includes citations from articles
- [x] Academic writing prompt
- [x] Frontend bot icon per tag
- [x] Loading state per tag
- [x] Inserts formatted paragraph
- [x] Tag ID mapping system

## Future Enhancements

Potential improvements:

1. **Streaming Responses**: Stream AI output for better UX
2. **Customizable Prompts**: Allow users to customize AI prompts
3. **Multiple AI Providers**: Support Anthropic, Google, etc.
4. **Tone Selection**: Let users choose writing tone
5. **Draft History**: Save multiple AI-generated versions
6. **Batch Compose**: Generate multiple sections at once
7. **AI Suggestions**: Proactive writing suggestions
8. **Citation Formatting**: Support multiple citation styles
9. **Language Support**: Multi-language AI generation
10. **Cost Tracking**: Track AI API usage and costs

## Troubleshooting

### "AI configuration not found"
→ Go to Settings and configure OpenAI API key

### Compose button not showing
→ Ensure:
  1. Tag has at least one note
  2. Frontend connected to backend (not mock mode)
  3. Tag mapping loaded (check console)

### Polish feature not working
→ Check:
  1. Text is written or selected
  2. AI configuration is set
  3. Backend is running
  4. Check browser console for errors

### Generated text quality issues
→ Try:
  1. Using GPT-4 instead of GPT-3.5
  2. Adjusting the prompt in `aiService.ts`
  3. Ensuring notes have clear content
  4. Checking citation format in articles

## Summary

Both AI services are now fully operational:
- **Polish**: Works on selected or full text, improves writing quality
- **Compose**: Generates academic paragraphs from tagged notes with citations

The implementation is production-ready with proper error handling, loading states, and graceful fallbacks for mock mode.
