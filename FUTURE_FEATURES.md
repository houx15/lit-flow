# Future Features Roadmap

**Last Updated:** 2025-11-30

This document outlines the planned future iterations and features for LitFlow.

## 1. Frontend AI Services
-   **Goal**: Reduce deployment complexity and cost by leveraging client-side compute.
-   **Implementation**: Integrate WebLLM or similar libraries to run lightweight AI models (e.g., Llama 3 8B, Phi-3) directly in the browser.
-   **Use Case**: Simple text polishing, keyword extraction, and other tasks that don't require sending data to a backend.

## 2. Multilingual Project Support & AI Prompt Localization
-   **Goal**: Allow users to switch between Chinese/English project languages.
-   **Implementation**:
    -   Add a "Language" option (English / Chinese) in Project Settings.
    -   Backend/frontend AI prompts will dynamically adjust based on this setting. For example, in Chinese mode, the AI Draft prompt would explicitly request "Use Chinese language for the output."

## 3. Frontend Customizable AI Prompts
-   **Goal**: Provide users with greater flexibility to tailor the AI's style and output.
-   **Implementation**:
    -   Add a "Custom Prompts" section in "Settings".
    -   Allow users to modify the system prompt templates for features like "Polish", "Expand", "Summarize", and "Compose".

## 4. Structured AI Draft (Tree-structured Context)
-   **Goal**: Enable the AI to understand the hierarchical relationship between notes when generating drafts.
-   **Current Status**: Notes are currently flattened from the selected tag and all its sub-tags before being sent to the AI.
-   **Improvement**: Preserve the hierarchical structure of tags in the prompt sent to the AI. For example:
    ```text
    - Method
      - Note 1...
      - Note 2...
    - Results
      - Note 3...
    ```
    This will help the AI to better organize the logical flow of the generated paragraph.

## 5. Writing Preview (Markdown Preview)
-   **Goal**: Provide a "What You See Is What You Get" (WYSIWYG) experience for writing.
-   **Implementation**:
    -   Add a "Preview" toggle button or a split-pane view.
    -   Render Markdown content as HTML, with support for mathematical formulas (KaTeX) and formatted citations.

## 6. Auto-save Mechanism
-   **Goal**: Prevent data loss during writing.
-   **Implementation**:
    -   **Timed Save**: Automatically call the save API every 30 seconds after detecting content changes.
    -   **On Leave Save**: Trigger a save when the component unmounts (`useEffect` cleanup) or the page is closed (`beforeunload` event).
    -   Display "Saving..." -> "Saved" status in the UI.

## 7. LaTeX Export with Overleaf Integration
-   **Goal**: Facilitate academic paper publishing.
-   **Implementation**:
    -   Add an "Export" button.
    -   **AI Conversion**: Utilize AI to convert Markdown content (including citations) into standard LaTeX format.
    -   **One-click Copy**: Provide a "Copy to Clipboard" feature for easy pasting into Overleaf.
