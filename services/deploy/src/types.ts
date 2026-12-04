/** The files of a built site (`buildSite(...).files` of @ssb/build): path with `/` → contents. */
export type SiteFiles = ReadonlyMap<string, string | Uint8Array>;

export interface DeployRequest {
  /** The site's short name: the subdomain, the ZIP's name, a label at the host. */
  site: string;
  files: SiteFiles;
}

export interface DeployResult {
  /** Which adapter put the site online (`zip`, `subdomain`, `netlify`, …). */
  adapter: string;
  /** The host's id of this deploy, or a generated one. */
  id: string;
  /** The public address of the site, ending with `/`; `null` when there is none (ZIP). */
  url: string | null;
  fileCount: number;
  /** A file for people to download instead of an address (ZIP). */
  download?: { fileName: string; bytes: Uint8Array };
}

/** Every hosting adapter has this one method, so the API can publish through any of them. */
export interface DeployAdapter {
  readonly name: string;
  deploy(request: DeployRequest): Promise<DeployResult>;
}

export type DeployErrorCode =
  | 'no_index'
  | 'bad_path'
  | 'bad_site_name'
  | 'host_failed'
  | 'timeout'
  /** The host could not be reached at all. */
  | 'network'
  /** The host refused the token (missing, expired, revoked). */
  | 'unauthorized'
  /** The token is good but may not do this (a missing scope, no access). */
  | 'forbidden'
  /** A repository of that name exists already. */
  | 'name_taken'
  /** Not a name the host allows. */
  | 'bad_repository_name'
  /** The repository (or its branch) is gone, or the token may not see it. */
  | 'repository_missing';

export class DeployError extends Error {
  constructor(
    readonly code: DeployErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DeployError';
  }
}
