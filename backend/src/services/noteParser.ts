// Note Parser: Raw Text -> Structured Notes with Tags

import { ParsedNote } from '../models/types';

/**
 * Parses raw notes text into structured format
 *
 * Input format:
 * ```
 * Note content here...
 * > Tag1, Tag2
 * ---
 * Another note content
 * > Tag3
 * ```
 *
 * Output:
 * [
 *   { content: "Note content here...", tag_names: ["Tag1", "Tag2"] },
 *   { content: "Another note content", tag_names: ["Tag3"] }
 * ]
 */
export function parseNotes(raw: string): ParsedNote[] {
  if (!raw.trim()) return [];

  // Split by --- separator (on its own line)
  const blocks = raw.split(/\n---\n|\n---$|^---\n/);

  return blocks
    .map(block => {
      const trimmed = block.trim();
      if (!trimmed) return null;

      // Find tag line (starts with >)
      const lines = trimmed.split('\n');
      const tagLineIndex = lines.findIndex(line => line.trim().startsWith('>'));

      let content: string;
      let tag_names: string[] = [];

      if (tagLineIndex !== -1) {
        // Extract content (everything before tag line)
        content = lines.slice(0, tagLineIndex).join('\n').trim();

        // Extract tags from tag line
        const tagLine = lines[tagLineIndex].trim();
        const tagsStr = tagLine.substring(1).trim(); // Remove '>'

        // Only process tags if there's actual content after '>'
        if (tagsStr && tagsStr.length > 0) {
          tag_names = tagsStr
            .split(',')
            .map(tag => tag.trim())
            .filter(tag => tag.length > 0); // Filter out empty strings
        }
      } else {
        // No tag line, entire block is content
        content = trimmed;
      }

      return {
        content,
        tag_names,
      };
    })
    .filter((note): note is ParsedNote => note !== null);
}

/**
 * Converts structured notes back to raw text format
 */
export function notesToRaw(notes: Array<{ content: string; tag_names: string[] }>): string {
  return notes
    .map(note => {
      let result = note.content;

      if (note.tag_names.length > 0) {
        result += '\n> ' + note.tag_names.join(', ');
      }

      return result;
    })
    .join('\n---\n');
}

/**
 * Resolves tag names to tag IDs using a tag map
 * Returns resolved IDs and warnings for unknown tags
 */
export function resolveTagIds<IDType>(
  tag_names: string[],
  tagMap: Map<string, IDType>
): { tag_ids: IDType[]; unknown_tags: string[] } {
  const tag_ids: IDType[] = [];
  const unknown_tags: string[] = [];

  for (const name of tag_names) {
    const id = tagMap.get(name);
    if (id) {
      tag_ids.push(id);
    } else {
      unknown_tags.push(name);
    }
  }

  return { tag_ids, unknown_tags };
}

/**
 * Batch resolve tag names for multiple notes
 */
export function resolveNoteTags<IDType>(
  notes: ParsedNote[],
  tagMap: Map<string, IDType>
): Array<{
  content: string;
  tag_ids: IDType[];
  unknown_tags: string[];
}> {
  return notes.map(note => {
    const { tag_ids, unknown_tags } = resolveTagIds(note.tag_names, tagMap);
    return {
      content: note.content,
      tag_ids,
      unknown_tags,
    };
  });
}
