import { describe, expect, it } from 'vitest';

import { standInGitHubToken, standInTokenScopes } from './githubStandIn';

describe('the stand-in GitHub token', () => {
  it('carries the scopes it was asked with', () => {
    const token = standInGitHubToken('public_repo, read:user', 'a-b-c');
    expect(token).toBe('gho_standin_public_repo+read:user.abc');
    expect(standInTokenScopes(token)).toEqual(['public_repo', 'read:user']);
    expect(standInTokenScopes(standInGitHubToken(''))).toEqual([]);
  });

  it('refuses anything that is not one', () => {
    expect(standInTokenScopes('ghp_real')).toBeNull();
    expect(standInTokenScopes('gho_standin_repo')).toBeNull();
  });
});
