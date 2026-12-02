import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NoResultsNotice from '../NoResultsNotice';

const noop = () => {};
const render = (props: Partial<React.ComponentProps<typeof NoResultsNotice>>) =>
  renderToStaticMarkup(
    <NoResultsNotice query="" canClearSearch={false} canShowAllRegions={false} onClearSearch={noop} onShowAllRegions={noop} {...props} />,
  );

describe('NoResultsNotice', () => {
  it('always says that nothing was found', () => {
    expect(render({})).toContain('search.no_results_title');
  });

  it('offers to clear the search only when there is a search', () => {
    expect(render({ query: 'xyz', canClearSearch: true })).toContain('search.clear_search');
    expect(render({})).not.toContain('search.clear_search');
  });

  it('offers all regions only when a region is selected', () => {
    expect(render({ canShowAllRegions: true })).toContain('search.all_regions');
    expect(render({ canShowAllRegions: false })).not.toContain('search.all_regions');
  });

  it('uses the plain hint when the cause is the region or a filter, not a typed word', () => {
    expect(render({ query: '' })).toContain('search.no_results_hint_plain');
    expect(render({ query: 'xyz', canClearSearch: true })).toContain('search.no_results_hint');
  });
});
