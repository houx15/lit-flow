# LitFlow Project Development Plan

## ⚠️ Architecture Standards & Conflict Resolution
*   **Frontend Framework**: **React + TypeScript** (As per existing `frontend/` code, which will finally be deployed on CloudFare Pages).
*   **Backend Framework**: **Cloudflare Workers (Hono)** (To meet the "Cloudflare Serverless" requirement efficiently). *Note: This replaces the PRD's Python/FastAPI spec to ensure native compatibility and best performance on the Cloudflare platform.*
*   **Database**: **MongoDB Atlas** (Accessed via MongoDB Data API for connectionless serverless compatibility).
*   **Deployment**:
    *   Frontend: **Cloudflare Pages**
    *   Backend: **Cloudflare Workers**

---

## 1. System Architecture

### High-Level Diagram
```mermaid
graph TD
    User[User / Browser] <-->|HTTPS| CF[Cloudflare Network]
    CF -->|Static Assets| Pages[Cloudflare Pages (Frontend)]
    CF -->|API Requests| Worker[Cloudflare Worker (Backend API)]
    
    Worker <-->|HTTP (Data API)| DB[(MongoDB Atlas)]
    Worker <-->|Rest API| AI[OpenAI API]
    Worker <-->|Rest API| CrossRef[Crossref API]
```

### Project Structure (Monorepo Style)
```text
/
├── frontend/           # Existing React App
│   ├── build/          # Output for CF Pages
│   └── ...
├── backend/            # Cloudflare Worker Project
│   ├── src/
│   │   ├── index.ts    # Hono App Entry point
│   │   ├── db.ts       # MongoDB Data API Client
│   │   ├── models/     # TS Interfaces for DB Schemas
│   │   ├── routes/     # Route handlers
│   │   └── services/   # Business Logic (Parsers, Nested Sets)
│   ├── wrangler.toml   # Cloudflare Config
│   └── package.json
└── PRD.md
```

---

## 2. Module Detailed Plans

### Module 1: Core Infrastructure & Projects
**Goal**: Set up the serverless environment and project isolation.

*   **Functionality**:
    *   **DB Connection**: Implement a lightweight HTTP client wrapper for MongoDB Data API (avoids heavy drivers).
    *   **Project CRUD**: Create/List/Update/Delete `Project` documents.
*   **API Endpoints**:
    *   `GET /api/projects`
    *   `POST /api/projects`
    *   `GET /api/projects/:id`
*   **Test Plan**:
    *   *Unit*: Mock DB client, test route handlers return 200 OK.
    *   *Integration*: Create a project, then list it to verify existence.

### Module 2: Tag System (Nested Set Model)
**Goal**: Manage the hierarchical structure of tags efficiently for read-heavy workloads.

*   **Functionality**:
    *   **Markdown Parser**: Convert Markdown list string (from Frontend) into a generic Tree structure.
    *   **Nested Set Converter**: Convert Tree structure into flat DB records with `lft`, `rgt`, and `depth` values.
    *   **Tree Diffing**: When updating the tree:
        1.  Compare new Markdown against current DB state.
        2.  Detect renames (same ID, new Name) vs deletions.
        3.  **Critical**: If a tag is deleted, associated notes become "Uncategorized" (remove the `tag_id` from Note).
*   **API Endpoints**:
    *   `GET /api/projects/:pid/tags` (Returns Markdown)
    *   `PUT /api/projects/:pid/tags` (Accepts Markdown)
*   **Test Plan**:
    *   *Unit*: Feed complex Markdown trees; verify correct `lft`/`rgt` calculation (e.g., Root: 1-10, Child: 2-3).
    *   *Edge Case*: Submit empty string (clear all tags).
    *   *Edge Case*: Rename a tag and ensure ID persists.

### Module 3: Article & Note Processing (The Core)
**Goal**: Handle the "Text-to-Data" pipeline.

*   **Functionality**:
    *   **Raw Parser**:
        1.  Receive `notes_raw` + Metadata from Frontend.
        2.  Split notes by `---`.
        3.  Extract tag names (lines starting with `>`).
    *   **Tag Resolution (Crucial)**:
        1.  Find Tag IDs for extracted names within the Project.
        2.  Return "Warnings" if a tag name in the text doesn't exist in the Tree (User must add it to the tree first, or Backend auto-creates it as a root tag? *Decision: Warning only, strict mode per PRD*).
    *   **Data Persistence**:
        1.  Update `Article` document.
        2.  Delete old `Notes` for this article.
        3.  Insert new `Notes` with resolved `tag_ids`.
*   **API Endpoints**:
    *   `GET /api/projects/:pid/articles` (Returns Articles + Notes)
    *   `POST /api/projects/:pid/articles` (Create)
    *   `PUT /api/articles/:id` (Update)
*   **Test Plan**:
    *   *Unit*: Parse a string with 3 notes; verify 3 objects created.
    *   *Integration*: Send text with tag "Methodology"; verify the stored Note has the correct `ObjectId` for "Methodology".

### Module 4: Writing & AI
**Goal**: Support the output phase.

*   **Functionality**:
    *   **Note Retrieval**: Fetch notes grouped by Tag `lft`/`rgt` order.
    *   **AI Proxy**: Forward requests to OpenAI with system prompt: *"You are an academic editor..."*.
*   **API Endpoints**:
    *   `GET /api/projects/:pid/writing`
    *   `PUT /api/projects/:pid/writing`
    *   `POST /api/ai/polish`
*   **Test Plan**:
    *   *Unit*: Mock OpenAI response; verify JSON structure.

---

## 3. Implementation Roadmap

### Phase 1: Backend Setup (Cloudflare Workers)
1.  Initialize `backend` directory with `npm create cloudflare@latest`.
2.  Install `hono` (Web Framework) and `vitest` (Testing).
3.  Setup `db.ts` generic client for MongoDB Data API.

### Phase 2: Tag Engine
1.  Implement `TagParser.ts` (Logic: Markdown <-> Tree).
2.  Implement `NestedSet.ts` (Logic: Tree <-> Lft/Rgt).
3.  Create `PUT /tags` endpoint.

### Phase 3: Article Engine
1.  Implement `NoteParser.ts` (Logic: Raw Text -> Objects).
2.  Implement `ArticleService.ts` (Orchestration: Parse -> Resolve Tags -> DB Save).
3.  Create CRUD endpoints.

### Phase 4: Frontend Integration
1.  Replace mock `DATA_STORE` in `frontend/constants.ts` with real API calls (`fetch` or `axios`).
2.  Update `App.tsx` to load data on mount.

### Phase 5: Frontend Enhancements (Completed)
**Status**: ✅ All frontend enhancements implemented

The following features have been fully implemented in the frontend (React + TypeScript):

1. **Modal System** - Custom dialogs replacing browser alerts
2. **Tag Management** - Cancel button, conflict detection, two-option resolution
3. **Article Validation** - Required field checking for Title and URL
4. **Batch Processing** - Multi-select notes and bulk add tags
5. **Note-Level Filtering** - Filter by tag shows only matching notes within articles
6. **Save Feedback** - Visual indicators for save success/failure
7. **New Article Workflow** - Auto-edit mode, proper cleanup on cancel
8. **UI/UX Improvements** - Welcome screen, simplified settings, project creation

See `IMPLEMENTED_FEATURES.md` for detailed documentation.

**Backend Requirements**: The backend needs to implement APIs to support these features:
- Batch tag operations: `POST /api/notes/batch-update-tags`
- Note-level filtering: `GET /api/projects/{pid}/articles?tag_id=xxx&filter_level=note`
- Tag conflict detection: `POST /api/projects/{pid}/tags/check-conflicts`
- Bulk tag removal: `POST /api/tags/{tag_id}/remove-from-notes`

---

## 4. Detailed Function Specifications (Backend TypeScript)

### Tag Parser Logic (`services/tagParser.ts`)
```typescript
interface TagNode {
  name: string;
  children: TagNode[];
}

// Converts Markdown to Tree
export function parseMarkdown(md: string): TagNode[] {
  // Stack-based parsing of indentation (2 spaces)
}

// Converts Tree to Nested Set List
export function convertToNestedSet(nodes: TagNode[], projectId: string) {
  let counter = 1;
  const result = [];
  
  function traverse(node, depth) {
    const lft = counter++;
    node.children.forEach(c => traverse(c, depth + 1));
    const rgt = counter++;
    result.push({ name: node.name, lft, rgt, depth, projectId });
  }
  return result;
}
```

### Note Parser Logic (`services/noteParser.ts`)
```typescript
export function parseNotes(raw: string) {
  const blocks = raw.split(/^---$/gm);
  return blocks.map(block => {
    // 1. Find lines starting with ">"
    // 2. Extract content (everything else)
    // 3. Return { content, tagNames: [...] }
  });
}
