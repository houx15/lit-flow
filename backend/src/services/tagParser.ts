// Tag Parser: Markdown <-> Tree <-> Nested Set Model

import { TagNode, NestedSetTag } from '../models/types';

/**
 * Parses markdown-formatted tag list into tree structure
 * Input example:
 * - Gender
 *   - Content
 *   - Behavior
 * - Platform
 */
export function parseMarkdown(markdown: string): TagNode[] {
  if (!markdown.trim()) return [];

  const lines = markdown.split('\n').filter(line => line.trim());
  const root: TagNode[] = [];
  const stack: { node: TagNode; indent: number }[] = [];

  for (const line of lines) {
    // Calculate indentation (2 spaces per level)
    const match = line.match(/^(\s*)- (.+)$/);
    if (!match) continue;

    const indent = match[1].length;
    const name = match[2].trim();

    const node: TagNode = {
      name,
      children: [],
    };

    // Determine parent based on indentation
    if (indent === 0) {
      // Root level
      root.push(node);
      stack.length = 0;
      stack.push({ node, indent: 0 });
    } else {
      // Find parent from stack
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }

      if (stack.length > 0) {
        stack[stack.length - 1].node.children.push(node);
        stack.push({ node, indent });
      } else {
        // Invalid indentation, treat as root
        root.push(node);
        stack.push({ node, indent: 0 });
      }
    }
  }

  return root;
}

/**
 * Converts tree structure to Nested Set model
 * Uses pre-order traversal to assign lft/rgt values
 */
export function convertToNestedSet(nodes: TagNode[]): NestedSetTag[] {
  const result: NestedSetTag[] = [];
  let counter = 1;

  function traverse(node: TagNode, depth: number) {
    const lft = counter++;

    // Process children first (pre-order traversal)
    for (const child of node.children) {
      traverse(child, depth + 1);
    }

    const rgt = counter++;

    result.push({
      name: node.name,
      lft,
      rgt,
      depth,
    });
  }

  for (const node of nodes) {
    traverse(node, 0);
  }

  return result;
}

/**
 * Converts Nested Set structure back to tree
 */
export function convertToTree(tags: NestedSetTag[]): TagNode[] {
  if (tags.length === 0) return [];

  // Sort by lft to ensure correct order
  const sorted = [...tags].sort((a, b) => a.lft - b.lft);
  const stack: TagNode[] = [];
  const root: TagNode[] = [];

  for (const tag of sorted) {
    const node: TagNode = {
      name: tag.name,
      children: [],
    };

    // Pop stack until we find the parent
    while (stack.length > 0) {
      const parent = stack[stack.length - 1];
      const parentTag = sorted.find(t => t.name === parent.name);

      if (parentTag && tag.lft > parentTag.lft && tag.rgt < parentTag.rgt) {
        // This node is a child of the top of stack
        parent.children.push(node);
        break;
      } else {
        stack.pop();
      }
    }

    if (stack.length === 0) {
      // Root level node
      root.push(node);
    }

    stack.push(node);
  }

  return root;
}

/**
 * Converts tree structure to markdown format
 */
export function treeToMarkdown(nodes: TagNode[], indent: number = 0): string {
  let result = '';

  for (const node of nodes) {
    const prefix = ' '.repeat(indent);
    result += `${prefix}- ${node.name}\n`;

    if (node.children.length > 0) {
      result += treeToMarkdown(node.children, indent + 2);
    }
  }

  return result;
}

/**
 * Converts Nested Set tags to markdown format
 */
export function nestedSetToMarkdown(tags: NestedSetTag[]): string {
  const tree = convertToTree(tags);
  return treeToMarkdown(tree);
}

/**
 * Complete pipeline: Markdown -> Tree -> Nested Set
 */
export function parseMarkdownToNestedSet(markdown: string): NestedSetTag[] {
  const tree = parseMarkdown(markdown);
  return convertToNestedSet(tree);
}

/**
 * Diff two tag structures and identify changes
 * Returns: { added, deleted, renamed, unchanged }
 */
export interface TagDiff {
  added: string[];
  deleted: string[];
  renamed: Array<{ oldName: string; newName: string }>;
  unchanged: string[];
}

export function diffTags(oldTags: NestedSetTag[], newTags: NestedSetTag[]): TagDiff {
  const oldNames = new Set(oldTags.map(t => t.name));
  const newNames = new Set(newTags.map(t => t.name));

  const added = Array.from(newNames).filter(name => !oldNames.has(name));
  const deleted = Array.from(oldNames).filter(name => !newNames.has(name));
  const unchanged = Array.from(newNames).filter(name => oldNames.has(name));

  // Note: Rename detection would require additional ID tracking
  // For now, a rename appears as delete + add
  const renamed: Array<{ oldName: string; newName: string }> = [];

  return {
    added,
    deleted,
    renamed,
    unchanged,
  };
}
