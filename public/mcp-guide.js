const endpoint = new URL('/mcp', location.origin).href;
const values = {
  url: endpoint,
  claude: `claude mcp add --transport http agentjobs ${endpoint}`,
  cursor: JSON.stringify({ mcpServers: { agentjobs: { url: endpoint } } }, null, 2),
};
for (const snippet of document.querySelectorAll('[data-mcp-value]')) {
  snippet.textContent = values[snippet.dataset.mcpValue];
}
