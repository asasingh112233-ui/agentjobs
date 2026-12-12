(() => {
  const checks = [
    {
      name: 'Model Context Protocol (MCP)',
      pattern: /\b(?:model context protocol|MCP)\b/i,
      guidance: 'Name the MCP client or server you built, which capabilities it exposed, and how people used it.',
    },
    {
      name: 'Agent evals',
      pattern: /\b(?:evals|LLM evaluations?|agent evaluations?|eval harness(?:es)?|eval pipelines?|LLM-as-a-judge|automated agent evals?|LangSmith evals?|Braintrust|DeepEval|Ragas)\b/i,
      guidance: 'Name the failure mode or task you measured, the test cases you used, and what improved.',
    },
    {
      name: 'Tool calling',
      pattern: /\b(?:(?:tool|function)[\s-]+(?:calls?|calling)|tool[\s-]+use|structured tool(?:s| schemas?)|tool orchestration)\b/i,
      guidance: 'Name a tool your agent called, how you handled errors or retries, and the resulting workflow.',
    },
    {
      name: 'Retrieval-augmented generation (RAG)',
      pattern: /\b(?:RAG|retrieval[\s-]+augmented generation|grounded generation|hybrid retrieval|vector search)\b/i,
      guidance: 'Name the data you retrieved, how you ranked or grounded results, and what you measured.',
    },
    {
      name: 'Agent frameworks',
      pattern: /\b(?:LangGraph|LangChain|CrewAI|AutoGen|Pydantic[\s-]*AI|OpenAI Agents SDK|Agents SDK|Semantic Kernel|Google ADK|Agent Development Kit|LlamaIndex|Mastra|Vercel AI SDK|Smolagents|Haystack|strands agents|DSPy)\b/i,
      guidance: 'Name the framework, the workflow you orchestrated, and your contribution to the implementation.',
    },
  ];

  const form = document.querySelector('#resume-checker');
  const input = document.querySelector('#resume-text');
  const results = document.querySelector('#resume-results');
  const score = document.querySelector('#resume-score');
  const signals = document.querySelector('#resume-signals');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const resume = input.value.trim();
    if (resume.length < 30) {
      input.setCustomValidity('Paste at least 30 characters from your resume.');
      input.reportValidity();
      return;
    }

    let matched = 0;
    const items = checks.map(({ name, pattern, guidance }) => {
      const match = resume.match(pattern);
      if (match) matched += 1;
      const item = document.createElement('li');
      const title = document.createElement('strong');
      const advice = document.createElement('p');
      title.textContent = name;
      const status = match ? `Mentioned (“${match[0]}”)` : 'No match found';
      advice.textContent = guidance;
      item.append(title, ` · ${status}`, advice);
      return item;
    });

    score.textContent = `${matched} of ${checks.length} skill areas mentioned`;
    signals.replaceChildren(...items);
    results.hidden = false;
    results.focus();
  });
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    if (!results.hidden) {
      results.hidden = true;
      signals.replaceChildren();
      score.textContent = '';
    }
  });
  document.querySelector('#check-resume').disabled = false;
})();
