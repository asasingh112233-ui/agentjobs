// Shared synonym groups for role search. The board (public/app.js) ships this
// same list; parity is asserted by tests/search-synonyms.test.mjs.
export const SYNONYM_GROUPS = [
  ['agent', 'agents', 'agentic'],
  ['llm', 'llms', 'language model', 'language models', 'large language model', 'large language models'],
  ['rag', 'retrieval', 'retrieval augmented', 'retrieval augmented generation'],
  ['eval', 'evals', 'evaluation', 'evaluations'],
  ['mcp', 'model context protocol'],
  ['ml', 'machine learning'],
  ['k8s', 'kubernetes']
];

// Expand query terms into term-groups: each original term becomes a list where
// a haystack match on ANY member counts. "ml engineer" then matches postings
// that only say "machine learning".
export function expandSearchTerms(terms) {
  return (terms || []).map((term) => {
    const group = [term];
    for (const members of SYNONYM_GROUPS) {
      if (members.includes(term)) {
        for (const s of members) if (!group.includes(s)) group.push(s);
      }
    }
    return group;
  });
}
