/* Records the role a visitor opened on a static job page for the recently-viewed
   rail on /saved. Metadata comes from the page's <main data-job-*> attributes. */
(function () {
  var main = document.querySelector('main[data-job-id]');
  if (!main) return;
  var api = window.AgentJobsRecentlyViewed;
  if (!api || typeof api.recordView !== 'function') return;
  var id = main.getAttribute('data-job-id') || '';
  if (!id) return;
  try {
    api.recordView(window.localStorage, {
      id: id,
      title: main.getAttribute('data-job-title') || '',
      company: main.getAttribute('data-job-company') || ''
    });
  } catch (e) {}
})();
