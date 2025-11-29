# Auto Tag Creation Feature

## Overview

When creating or updating articles with notes that reference unknown tags, the system now **automatically creates those tags** as top-level tags and warns the user about the creation.

## How It Works

### User Flow

1. **User writes notes with new tags:**
```
Title: My Article
URL: https://example.com
---
This is my note content.
> New Tag 1
> Existing Tag
> Another New Tag
```

2. **System processes the article:**
   - Parses notes and extracts tag names
   - Checks which tags exist in the database
   - Finds "New Tag 1" and "Another New Tag" don't exist
   - **Automatically creates them** as top-level tags
   - Assigns the new tag IDs to the notes
   - Shows alert to user

3. **User sees notification:**
```
Auto-created new tags: New Tag 1, Another New Tag

These tags have been added as top-level tags in your tag tree.
```

4. **Tags appear in tag tree:**
```
- Existing Tag
  - Subtag
- New Tag 1         ← Auto-created
- Another New Tag   ← Auto-created
```

## Implementation Details

### Backend (`backend/src/routes/articles.ts`)

**Modified `createNotesForArticle()` function:**

```typescript
async function createNotesForArticle(
  db: MongoDBClient,
  projectId: string,
  articleId: string,
  notesRaw: string
): Promise<{ notes: Note[]; warnings: NoteWarning[] }>
```

**Process:**

1. **Parse notes** and extract tag names
2. **First tag resolution pass** - identify unknown tags
3. **Collect all unknown tags** from all notes
4. **Auto-create unknown tags:**
   - Find max `rgt` value in existing tags
   - Create new tags with sequential `lft` and `rgt` values
   - Set `depth = 0` (top-level)
   - Insert into database
5. **Refresh tag map** with newly created tags
6. **Second resolution pass** - now all tags resolve
7. **Return warnings** with list of created tags

**Code snippet:**
```typescript
// Collect all unknown tags
const allUnknownTags = new Set<string>();
resolvedNotes.forEach(note => {
  note.unknown_tags.forEach(tag => allUnknownTags.add(tag));
});

// Auto-create unknown tags as top-level tags
const createdTags: string[] = [];
if (allUnknownTags.size > 0) {
  const now = getCurrentTimestamp();
  const maxRgt = tags.length > 0 ? Math.max(...tags.map(t => t.rgt)) : 0;
  let counter = maxRgt + 1;

  const newTags: Tag[] = [];
  for (const tagName of allUnknownTags) {
    const lft = counter++;
    const rgt = counter++;

    const newTag: Tag = {
      _id: generateId(),
      project_id: projectId,
      name: tagName,
      lft,
      rgt,
      depth: 0, // Top-level tag
      created_at: now,
    };

    newTags.push(newTag);
    createdTags.push(tagName);
  }

  // Insert new tags
  if (newTags.length > 0) {
    await db.insertMany('tags', newTags);
    // Refresh tag map and re-resolve...
  }
}

// Create warning for auto-created tags
if (createdTags.length > 0) {
  warnings.push({
    note_index: -1, // -1 = global warning
    unknown_tags: createdTags,
  });
}
```

### Frontend (`frontend/hooks/useProject.ts`)

**Modified `createArticle()` and `updateArticle()` functions:**

```typescript
// Check for warnings (auto-created tags)
if (res.warnings && res.warnings.length > 0) {
  const autoCreatedWarning = res.warnings.find((w: any) => w.note_index === -1);
  if (autoCreatedWarning && autoCreatedWarning.unknown_tags.length > 0) {
    alert(`Auto-created new tags: ${autoCreatedWarning.unknown_tags.join(', ')}\n\nThese tags have been added as top-level tags in your tag tree.`);
  }
}
```

**User Experience:**
- Alert appears immediately after saving article
- Lists all auto-created tags
- Explains they were added as top-level tags
- User can then manually organize them in the tag tree

## API Response Format

### ArticleResponse with Warnings

```typescript
interface ArticleResponse {
  article: Article;
  notes: Note[];
  warnings: NoteWarning[];
}

interface NoteWarning {
  note_index: number;    // -1 for global warnings
  unknown_tags: string[]; // List of tag names
}
```

**Example Response:**
```json
{
  "article": {
    "_id": "...",
    "title": "My Article",
    // ... other fields
  },
  "notes": [
    {
      "_id": "...",
      "content": "Note content",
      "tag_ids": ["tag1", "tag2"],  // Now includes auto-created tag IDs
      // ... other fields
    }
  ],
  "warnings": [
    {
      "note_index": -1,
      "unknown_tags": ["New Tag 1", "Another New Tag"]
    }
  ]
}
```

## Nested Set Model

**Auto-created tags are appended to the end:**

**Before:**
```
Tag Tree (lft, rgt):
- Existing Tag 1 (1, 4)
  - Subtag A (2, 3)
- Existing Tag 2 (5, 6)
```

**After adding "New Tag":**
```
Tag Tree (lft, rgt):
- Existing Tag 1 (1, 4)
  - Subtag A (2, 3)
- Existing Tag 2 (5, 6)
- New Tag (7, 8)        ← Auto-created, top-level
```

**Algorithm:**
```typescript
const maxRgt = Math.max(...tags.map(t => t.rgt)); // = 6
let counter = maxRgt + 1; // = 7

newTag.lft = counter++;  // = 7
newTag.rgt = counter++;  // = 8
newTag.depth = 0;        // Top-level
```

## Benefits

### For Users
✅ **No blocking** - Unknown tags don't prevent saving
✅ **Automatic** - Don't need to pre-create tags
✅ **Transparent** - Clear notification about what was created
✅ **Flexible** - Can reorganize tags later in the tag tree
✅ **Fast workflow** - Write notes with tags immediately

### For System
✅ **Data integrity** - All tag references are valid
✅ **Consistent** - Nested set model maintained
✅ **Traceable** - Warnings log what was created
✅ **Reversible** - Users can edit/delete tags later

## Example Scenarios

### Scenario 1: New User Onboarding

**User (first article):**
```
My first note about social media.
> Gender Differences
> Platform Effects
```

**System:**
- Creates both tags as top-level
- Warns: "Auto-created new tags: Gender Differences, Platform Effects"
- User can later organize into hierarchy

### Scenario 2: Typo in Tag Name

**User writes:**
```
Content about methodology.
> Methodoology  ← Typo
```

**System:**
- Creates "Methodoology" as new tag
- Warns: "Auto-created new tags: Methodoology"
- User sees warning, realizes typo
- Can fix in tag tree or re-save article with correct spelling

### Scenario 3: Batch Import

**User imports 10 articles with various tags:**
- Some tags exist, some don't
- System auto-creates missing tags
- All articles save successfully
- User gets list of all new tags created
- Can organize them in one session

## User Controls

**After auto-creation, users can:**

1. **Keep as top-level** - Leave them where they are
2. **Move to hierarchy** - Edit tag tree, indent them under parents
3. **Rename** - Fix typos or improve naming
4. **Delete** - Remove if created by mistake
5. **Merge** - Combine similar tags

**Tag tree editor supports all operations:**
```markdown
- Gender Differences
- Platform Effects
- Methodoology        ← Can edit to "Methodology"
```

## Edge Cases Handled

### Multiple Notes with Same Unknown Tag
**Input:**
```
Note 1
> New Tag

---

Note 2
> New Tag
```

**Result:**
- "New Tag" created only once
- Both notes reference the same tag ID
- One warning shown

### Mixed Known and Unknown Tags
**Input:**
```
My note
> Existing Tag
> New Tag
> Another Existing Tag
```

**Result:**
- Existing tags: ID resolved immediately
- New tags: Created and ID assigned
- Warning: Only shows "New Tag"

### Empty Project (No Tags)
**Input:**
First article with tags

**Result:**
- All tags are new
- Creates nested set starting at lft=1
- Warns about all tags created

### Special Characters in Tag Names
**Input:**
```
> Tag with spaces
> Tag-with-dashes
> Tag_with_underscores
```

**Result:**
- All created as-is
- Tag names preserved exactly
- Works in nested set model

## Testing

### Manual Test

1. **Setup:** Create new project or clear all tags
2. **Create article with unknown tags:**
```
Title: Test Article
URL: https://test.com
---
Test note
> Unknown Tag 1
> Unknown Tag 2
```
3. **Save article**
4. **Verify:**
   - Alert appears with tag names
   - Check tag tree - tags appear at top level
   - Notes show correct tags
   - Can edit and re-save without issues

### API Test

```bash
# Create article with unknown tags
curl -X POST http://localhost:8787/api/projects/PROJECT_ID/articles \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Test",
    "url": "https://test.com",
    "authors": [],
    "notes_raw": "Note content\n> New Tag"
  }'

# Expected response
{
  "article": { ... },
  "notes": [ ... ],
  "warnings": [
    {
      "note_index": -1,
      "unknown_tags": ["New Tag"]
    }
  ]
}

# Verify tag was created
curl http://localhost:8787/api/projects/PROJECT_ID/tags

# Should include new tag in markdown
```

## Future Enhancements

Potential improvements:

1. **Tag Suggestions** - Suggest similar existing tags before creating
2. **Batch Organization** - UI to organize multiple auto-created tags at once
3. **Creation History** - Log of when/how tags were created
4. **Smart Placement** - Try to place new tags near related existing tags
5. **Duplicate Detection** - Warn if tag name is very similar to existing
6. **Import Mode** - Bulk create from list during import
7. **Template Tags** - Pre-create common tags for new projects
8. **Merge Assistant** - Help merge duplicate tags

## Summary

✅ **Feature implemented**: Auto-create unknown tags as top-level tags
✅ **Backend**: Automatically creates and assigns tag IDs
✅ **Frontend**: Shows clear warning notification
✅ **Data integrity**: Nested set model maintained
✅ **User experience**: Smooth, non-blocking workflow

Users can now freely write notes with any tags, and the system handles the rest!
