# LitFlow Frontend

The React frontend for the LitFlow literature review system. It provides a dual-pane interface for reading/analyzing text and writing drafts simultaneously.

## Features

- **Dual-Pane Interface**:
    - **Left**: Reading & Note Taking (Article List, Note Cards).
    - **Right**: Writing & Organizing (Tag Tree, Editor).
- **Tag Tree Editor**: Text-based (Markdown) editor to structure your thoughts hierarchically.
- **Smart Note Input**: Parse notes and tags automatically from raw text blocks.
- **AI Assistance**:
    - **Polish**: Improve writing style using LLMs.
    - **Compose**: Generate paragraphs based on notes attached to specific tags.
- **Authentication**: Secure Login/Register pages with JWT session management.

## Project Structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── LoginPage.tsx       # Auth screen
│   │   ├── App.tsx             # Main Layout (Dual Pane)
│   │   ├── ArticleBlock.tsx    # Article + Notes display
│   │   ├── TagTreeEditor.tsx   # Markdown-based tag manager
│   │   ├── WritingPane.tsx     # Draft editor with AI tools
│   │   └── SettingsModal.tsx   # AI Configuration
│   ├── hooks/
│   │   └── useProject.ts       # Main state management (React Query style)
│   ├── utils/
│   │   ├── api.ts              # Fetch wrapper with Auth headers
│   │   ├── auth.ts             # Token management
│   │   ├── converters.ts       # Backend ID (number) <-> Frontend ID (string)
│   │   └── parsers.ts          # Frontend text parsers
│   ├── types.ts                # TypeScript interfaces
│   └── main.tsx                # Entry point
├── .env                        # API URL configuration
├── vite.config.ts              # Vite Build config
└── package.json
```

## Setup & Run

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Configuration

Create a `.env` file (or rely on defaults):

```env
VITE_API_URL=http://localhost:8787
```

### 3. Run Development Server

```bash
npm run dev
```

Access the app at `http://localhost:5173`.

## Key Components

### State Management (`useProject.ts`)
This hook centralizes the application state. It fetches data from the backend API and converts the relational SQL data (flat lists of notes/tags) into the hierarchical structures required by the UI (Tag Trees, Article Lists).

### Data Conversion (`converters.ts`)
The frontend works with `string` IDs (for easier React keys), while the D1 backend uses `number` IDs. This utility layer handles the bidirectional conversion transparently.

### Tag Editor
The Tag Editor treats the hierarchy as a simple Markdown list:
```markdown
- Topic A
  - Subtopic 1
- Topic B
```
This allows for rapid restructuring via simple text editing.

## Building for Production

```bash
npm run build
```
Output will be in `dist/`.

## License

MIT