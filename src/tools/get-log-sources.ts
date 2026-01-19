import { AM_LOG_SOURCES, LOG_SOURCE_DESCRIPTIONS, FILTER_SYNTAX_REFERENCE } from '../types.js';

export async function getLogSources(): Promise<string> {
  const sources = AM_LOG_SOURCES.map((source) => ({
    name: source,
    ...LOG_SOURCE_DESCRIPTIONS[source],
  }));

  return JSON.stringify({
    filterSyntax: FILTER_SYNTAX_REFERENCE,
    sources,
    usage: 'Use the search_logs tool with a source name and time range. Optionally add a filter expression.',
  }, null, 2);
}
