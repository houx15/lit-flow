# Writing Model Update - Removed Title Field

## Change Summary

Removed the `title` field from the Writing model as it's not needed - each project has one writing draft that doesn't need a separate title.

## What Changed

### Backend

**1. Model (`backend/src/models/types.ts`)**

```typescript
// BEFORE
export interface Writing {
  _id?: string;
  project_id: string;
  title: string;        // ❌ Removed
  content: string;
  created_at: string;
  updated_at: string;
}

// AFTER
export interface Writing {
  _id?: string;
  project_id: string;
  content: string;      // ✅ Only content remains
  created_at: string;
  updated_at: string;
}
```

**2. API Request Type**

```typescript
// BEFORE
export interface UpdateWritingRequest {
  title: string;
  content: string;
}

// AFTER
export interface UpdateWritingRequest {
  content: string;    // ✅ Only content
}
```

**3. API Routes (`backend/src/routes/writing.ts`)**

**GET `/api/projects/:pid/writing`:**
```typescript
// BEFORE
return c.json({
  title: writing.title,
  content: writing.content,
});

// AFTER
return c.json({ writing });  // ✅ Return full object
```

**PUT `/api/projects/:pid/writing`:**
```typescript
// BEFORE - Update
$set: {
  title: body.title,
  content: body.content,
  updated_at: now,
}

// AFTER - Update
$set: {
  content: body.content,    // ✅ No title
  updated_at: now,
}
```

```typescript
// BEFORE - Create
const writing: Writing = {
  _id: generateId(),
  project_id: projectId,
  title: body.title,
  content: body.content,
  created_at: now,
  updated_at: now,
};

// AFTER - Create
const writing: Writing = {
  _id: generateId(),
  project_id: projectId,
  content: body.content,    // ✅ No title
  created_at: now,
  updated_at: now,
};
```

### Frontend

**1. Type Definition (`frontend/types.ts`)**

```typescript
// BEFORE
export interface Writing {
  id: string;
  title: string;      // ❌ Removed
  content: string;
  _id?: string;
  project_id?: string;
}

// AFTER
export interface Writing {
  id: string;
  content: string;    // ✅ Only content
  _id?: string;
  project_id?: string;
}
```

**2. Mock Data (`frontend/constants.ts`)**

```typescript
// BEFORE
const P1_WRITING: Writing = {
  id: 'w1',
  title: 'Literature Review Draft',
  content: `## Introduction...`
};

// AFTER
const P1_WRITING: Writing = {
  id: 'w1',
  content: `## Introduction...`  // ✅ No title
};
```

**3. Data Converter (`frontend/utils/converters.ts`)**

```typescript
// BEFORE
export function convertWriting(backendWriting: BackendWriting | null): Writing {
  if (!backendWriting) {
    return {
      id: 'new',
      title: 'Untitled',
      content: '',
    };
  }

  return {
    id: backendWriting._id,
    _id: backendWriting._id,
    title: backendWriting.title,
    content: backendWriting.content,
    project_id: backendWriting.project_id,
  };
}

// AFTER
export function convertWriting(backendWriting: BackendWriting | null): Writing {
  if (!backendWriting) {
    return {
      id: 'new',
      content: '',        // ✅ No title
    };
  }

  return {
    id: backendWriting._id,
    _id: backendWriting._id,
    content: backendWriting.content,
    project_id: backendWriting.project_id,
  };
}
```

**4. WritingPane Component (`frontend/components/WritingPane.tsx`)**

```typescript
// BEFORE
<div className="flex items-center text-slate-500 text-sm">
    <FileText className="w-4 h-4 mr-2" />
    {writing.title}        // ❌ Dynamic title
</div>

// AFTER
<div className="flex items-center text-slate-500 text-sm">
    <FileText className="w-4 h-4 mr-2" />
    Writing Draft          // ✅ Static label
</div>
```

**5. App Component (`frontend/App.tsx`)**

```typescript
// BEFORE
writing={writing || { id: 'new', title: 'Untitled', content: '' }}

// AFTER
writing={writing || { id: 'new', content: '' }}  // ✅ No title
```

## Database Migration

If you have existing data in MongoDB, you can optionally remove the `title` field:

```javascript
// MongoDB Shell
db.writings.updateMany(
  {},
  { $unset: { title: "" } }
)
```

**Note:** This is optional - the backend will simply ignore the `title` field if it exists.

## API Compatibility

**Breaking Changes:**

❌ **GET `/api/projects/:pid/writing` response changed:**
```json
// OLD
{
  "title": "Literature Review Draft",
  "content": "..."
}

// NEW
{
  "writing": {
    "_id": "...",
    "project_id": "...",
    "content": "...",
    "created_at": "...",
    "updated_at": "..."
  }
}
```

❌ **PUT `/api/projects/:pid/writing` request changed:**
```json
// OLD
{
  "title": "My Title",
  "content": "..."
}

// NEW
{
  "content": "..."
}
```

❌ **PUT response changed:**
```json
// OLD
{
  "title": "My Title",
  "content": "..."
}

// NEW
{
  "writing": {
    "_id": "...",
    "project_id": "...",
    "content": "...",
    "created_at": "...",
    "updated_at": "..."
  }
}
```

## Testing

### Manual Test Steps

1. **Create/Update Writing:**
```bash
curl -X PUT http://localhost:8787/api/projects/PROJECT_ID/writing \
  -H "Content-Type: application/json" \
  -d '{"content": "# My Writing\n\nSome content..."}'
```

2. **Retrieve Writing:**
```bash
curl http://localhost:8787/api/projects/PROJECT_ID/writing
```

Expected response:
```json
{
  "writing": {
    "_id": "...",
    "project_id": "PROJECT_ID",
    "content": "# My Writing\n\nSome content...",
    "created_at": "2025-11-28T...",
    "updated_at": "2025-11-28T..."
  }
}
```

3. **Frontend Test:**
- Open Writing mode
- Should see "Writing Draft" label (not a dynamic title)
- Write content and save
- Refresh page - content should persist
- No title field anywhere in UI

## Rationale

**Why remove title?**

1. **One-to-One Relationship**: Each project has exactly one writing draft
2. **Redundant**: The project name already identifies the writing
3. **Simplified UX**: Users don't need to manage another field
4. **Cleaner Data Model**: Writing is just content storage for the project
5. **Consistent**: Aligns with the PRD - writing is a project's draft area, not a separate document

## Summary

✅ Title field removed from Writing model (backend & frontend)
✅ API responses updated to return full writing object
✅ Frontend displays static "Writing Draft" label
✅ Mock data updated
✅ Data converters updated
✅ Backward compatible (ignores title if present in old data)

The Writing model is now simplified to just store content for each project's writing draft.
