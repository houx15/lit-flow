import { Article, Project, Writing } from "./types";
import { articleToRaw } from "./utils/parsers";

// --- PROJECT 1 DATA ---

const P1_ID = 'p1';
const P1_PROJECT: Project = {
  id: P1_ID,
  name: 'Social Media & Gender',
  description: 'A review of literature concerning gender differences in social media usage.'
};

const P1_TAG_TREE = `- Gender Differences
  - Content Preferences
    - Entertainment vs News
    - Topic Selection
  - Behavioral Patterns
- Platform Effects
  - Algorithm Amplification
  - Echo Chambers
- Methodology`;

const P1_NOTE_1 = {
  id: 'n1',
  content: 'This study suggests that female users are more likely to engage with visual content on platforms like Instagram, whereas male users dominate text-heavy discussions on Reddit.',
  tags: ['Gender Differences', 'Content Preferences'],
  articleId: 'a1'
};

const P1_NOTE_2 = {
  id: 'n2',
  content: 'Algorithm bias tends to reinforce existing gender stereotypes by showing beauty content primarily to women.',
  tags: ['Platform Effects', 'Algorithm Amplification'],
  articleId: 'a1'
};

const P1_NOTE_3 = {
  id: 'n3',
  content: 'Large scale survey (N=5000) across 3 countries.',
  tags: ['Methodology'],
  articleId: 'a1'
};

const P1_ARTICLE_1: Article = {
  id: 'a1',
  title: 'Gender Dynamics in Digital Spaces',
  url: 'https://doi.org/10.1234/ex',
  authors: ['Smith, J.', 'Doe, A.'],
  year: '2023',
  journal: 'Journal of Digital Soc',
  notes: [P1_NOTE_1, P1_NOTE_2, P1_NOTE_3]
};
P1_ARTICLE_1.rawContent = articleToRaw(P1_ARTICLE_1);

const P1_WRITING: Writing = {
  id: 'w1',
  content: `## Introduction

Recent studies have highlighted significant differences in how different genders utilize social media platforms...`
};


// --- PROJECT 2 DATA ---

const P2_ID = 'p2';
const P2_PROJECT: Project = {
  id: P2_ID,
  name: 'AI in Healthcare',
  description: 'Exploring the impact of LLMs on diagnostic accuracy.'
};

const P2_TAG_TREE = `- Diagnostics
  - Image Recognition
  - Symptom Analysis
- Ethics
  - Privacy
  - Bias in Training Data
- Clinical Adoption`;

const P2_NOTE_1 = {
  id: 'p2n1',
  content: 'Radiologists assisted by AI showed a 15% increase in nodule detection accuracy compared to the control group.',
  tags: ['Diagnostics', 'Image Recognition'],
  articleId: 'p2a1'
};

const P2_ARTICLE_1: Article = {
  id: 'p2a1',
  title: 'Deep Learning in Radiology',
  url: 'https://doi.org/10.5678/ai',
  authors: ['Chen, L.', 'Kumar, R.'],
  year: '2024',
  journal: 'Nature Medicine',
  notes: [P2_NOTE_1]
};
P2_ARTICLE_1.rawContent = articleToRaw(P2_ARTICLE_1);

const P2_WRITING: Writing = {
  id: 'w2',
  content: `## Abstract

Artificial Intelligence is rapidly transforming modern healthcare...`
};

// --- DATA STORE ---

export const PROJECTS_LIST: Project[] = [P1_PROJECT, P2_PROJECT];

export const DATA_STORE: Record<string, {
    project: Project,
    tags: string,
    articles: Article[],
    writing: Writing
}> = {
    [P1_ID]: {
        project: P1_PROJECT,
        tags: P1_TAG_TREE,
        articles: [P1_ARTICLE_1],
        writing: P1_WRITING
    },
    [P2_ID]: {
        project: P2_PROJECT,
        tags: P2_TAG_TREE,
        articles: [P2_ARTICLE_1],
        writing: P2_WRITING
    }
};

export const INITIAL_PROJECT_ID = P1_ID;
