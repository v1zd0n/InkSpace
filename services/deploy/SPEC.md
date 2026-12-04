# @ssb/deploy

## Purpose

Puts a built site online. Every hosting adapter has the same small interface, so the API can publish through any of them. Built so far: download as ZIP, our own subdomain, Cloudflare (the sites Worker), Netlify (B8), Vercel (B12) and GitHub Pages. Later: FTP/SFTP.

## Inputs

- `DeployRequest { site, files }`:
  - `site`: the site's short name (the subdomain, the ZIP's name).
  - `files`: `buildSite(...).files` of `@ssb/build`, a map of paths with `/` to text or bytes. It must contain `index.html`.
- Adapter settings, given when the adapter is made:
  - `zipAdapter()`: none.
  - `subdomainAdapter({ root, baseDomain, scheme? })`: the folder the web server serves the subdomains from, and the shared domain (`pekarna` → `https://pekarna.<baseDomain>/`; `scheme: 'http'` for `localhost`, which has no TLS).
  - `cloudflareSitesAdapter({ deployUrl, token, baseDomain, fetch? })`: the sites Worker of `infra/cloudflare/sites`, its `DEPLOY_TOKEN` and the shared domain (`pekarna` → `https://pekarna.<baseDomain>/`). `removeCloudflareSite(options, site)` takes a site off.
  - `netlifyAdapter({ token, siteId, apiUrl?, fetch?, pollMs?, maxPolls? })`: the access token comes from `.env`; `fetch` is injected in tests.
  - `vercelAdapter({ token, project, teamId?, apiUrl?, fetch?, pollMs?, maxPolls? })`: the same for Vercel; `teamId` when the project belongs to a team.
  - `githubPagesAdapter({ token, repository, branch?, pages?, waitForBuild?, apiUrl?, fetch?, pollMs?, maxPolls? })`: a token that may write the repository's contents and Pages (the server's, or per request the signed-in person's OAuth token), the repository as `owner/name`, and the branch the files go to and Pages serves (`gh-pages` by default). `pages: false` only pushes the files (the result's `url` is null); `waitForBuild: false` gives the Pages address without waiting for GitHub's build.
- `publishToNewGitHubRepository({ token, name, private?, description?, homepage?, licence?, pages?, files, prepare?, readme?, message, apiUrl?, fetch? })` ("Създай GitHub репо"): a new repository of the token's owner with the site, a README and a licence on its default branch; gives `{ repository, commit, fileCount, pagesUrl, pagesFailed }`. `createGitHubRepository` makes only the repository; `isValidRepositoryName` checks a name as GitHub does; `turnOnGitHubPages` turns Pages on for a branch.
- `syncGitHubRepository({ token, repository, branch, files, readme?, message })`: brings a branch to the site as it is now with one commit, or none when nothing changed.
- `relativeSite(files, base?)`: the same site with relative addresses, so it works in a folder (project sites of GitHub Pages); `pagesBase(repository)` gives that folder.

## Outputs

```ts
interface DeployAdapter {
  readonly name: string;
  deploy(request: DeployRequest): Promise<DeployResult>;
}
interface DeployResult {
  adapter: string; // 'zip' | 'subdomain' | 'netlify' | 'vercel' | 'github-pages' | …
  id: string; // the host's deploy id, or a generated one
  url: string | null; // the public address ending with '/', null for ZIP
  fileCount: number;
  download?: { fileName: string; bytes: Uint8Array }; // ZIP only
}
```

- Failures are `DeployError` with a `code`: `no_index`, `bad_path`, `bad_site_name`, `host_failed`, `timeout`; for GitHub also `network` (GitHub not reached), `unauthorized` (token refused: missing, expired, revoked), `forbidden` (the token lacks the scope or access), `name_taken` and `bad_repository_name`. A failure after a new repository was made is a `RepositoryCreatedError` (a `DeployError`) that names the repository.
- Helpers: `checkFiles`, `contentType`, `sha1`, `gitBlobSha` (a content's git blob id), `toBytes`, `isValidSubdomain`, `subdomainUrl` (the address of a site before it is deployed, for the build's canonical links).

## Depends on

- fflate (MIT) for ZIP files; Node's `crypto`, `fs` and `fetch`.
- No other workspace package: the files come from `@ssb/build`, but only as a map.

## Rules

- Every adapter first runs `checkFiles`: a site without `index.html` or with a path that could leave its folder (`..`, `.`, empty parts, `\`, `:`, a leading `/`) is refused and nothing is uploaded.
- Subdomain: the name is one DNS label (lower-case letters, digits, inner hyphens, at most 63 characters) and not one of ours (`www`, `api`, `app`, `studio`, `admin`, `mail`, `static`, `cdn`, `forms`, `status`, `deploy`). The new files are written into a fresh folder that then replaces the old one by renaming, so visitors never get a mix, and files of the old version do not stay behind.
- Cloudflare: the whole site is one bundle (`bundleSite`; `unbundleSite` reads it): "ISB1", the header's length (4 bytes, big-endian), a JSON header `{ files: { path: [offset, length, contentType] } }` and the files' bytes. It goes in one `PUT <deployUrl>/sites/<name>` with the token, and the Worker keeps it as one Workers KV value, so a publish is one KV write and visitors never get a mix of two versions. A bundle over 25 MiB (`MAX_BUNDLE_BYTES`, the KV limit) is refused before anything is sent; 401 → `unauthorized`, another failure → `host_failed`, no answer → `network`.
- Netlify: the file digest API. The list of paths with their SHA-1 goes first; only the contents Netlify asks for are uploaded, each content once even if several paths share it; then the deploy is checked until it is `ready` (error → `host_failed`, still not ready after `maxPolls` → `timeout`).
- Vercel: the REST API's file flow. `POST /v13/deployments` with every path, its SHA-1 and size; Vercel answers `400 missing_files` with the contents it lacks; those are uploaded once each to `POST /v2/files` (header `x-vercel-digest`), and the deployment is asked for again. Then `GET /v13/deployments/{id}` until `READY` (`ERROR` or `CANCELED` → `host_failed`, too long → `timeout`). `projectSettings.framework: null` because the files are already built.
- GitHub Pages: GitHub's REST API, without a git program. The branch's last commit is read (none before the first deploy) and the ids of its files; only contents GitHub has not got are uploaded as blobs (the git blob id is worked out first, and GitHub's answer must match it). A tree with exactly the new files (no base tree, so old pages do not stay behind) and `.nojekyll` (the files are already built, and folders starting with `_` must be served) becomes one commit on top of the last one; the branch moves to it without force. Pages is turned on for the branch if it is off. Then `GET /pages/builds/latest` until that commit is `built` (`errored` → `host_failed`, too long → `timeout`). The deploy's id is the commit. Pages on a private repository needs a paid GitHub plan.
- New GitHub repository: `POST /user/repos` with `auto_init: true` (GitHub's git data API cannot write to an empty repository) and `license_template` (GitHub writes LICENSE with the owner's name and the year), public unless asked; a name the owner has already is `name_taken`, a 404 (a token without `public_repo`/`repo`) `forbidden`. The first commit is waited for, Pages is turned on if asked (if GitHub will not, e.g. a private repository on a free plan, `pagesFailed` says so), then the files go on the default branch. Tokens go only in the `authorization` header, never into errors or logs.
- Later pushes (`syncGitHubRepository`): the tree is built on the last one (`base_tree`), so files of people (LICENSE, CNAME, workflows) stay. `.inkspace/files.json` in the repository lists the files InkSpace wrote; one of them the site no longer has is removed. In README.md only the part between `<!-- inkspace:start -->` and `<!-- inkspace:end -->` is written anew; a README without the marks is left alone. Never forced: when the branch moved meanwhile, the commit is made once more on the new last one. A repository that is gone is `repository_missing`.
- No real tokens in the code or the tests; tests use a stand-in for the host API, and no test goes to the internet.

## Done when

- ZIP: unzipping gives back exactly the files.
- Subdomain: the folder has exactly the new files after a second deploy; bad names are refused.
- Vercel: missing contents are uploaded once each and nothing when Vercel has them all; the team id goes with every call; a refused token, a failed deployment and a time-out are reported; a site without `index.html` never reaches Vercel.
- GitHub Pages: the first deploy makes the branch with exactly the files and `.nojekyll`, turns Pages on and waits for the build; the next uploads only new contents, leaves no old page and builds on the last commit; another branch when asked; a refused token, a failed build and a time-out are reported; a site without `index.html` never reaches GitHub; the git blob ids are git's own.
- New GitHub repository: the site's files, README and licence on the default branch on top of the first commit, Pages when asked (and `pagesFailed` when GitHub refuses it), a taken or bad name, a refused token, a missing scope and an unreachable GitHub reported; a site without `index.html` makes no repository.
- Pushes: no commit without changes, only new contents uploaded, pages that are gone removed, files of people and their README text kept, a commit made meanwhile built on, a repository that is gone reported. Relative addresses for every depth, 404.html from the folder.
- Netlify: the calls are the ones the API documents (create with digests, upload the required files, check the state), with the token; host errors and time-outs are reported.

## Out of scope

- Building the files (`services/build`) and loading the site (`services/api`'s publish endpoint).
- Serving the subdomain folders (the web server's configuration), TLS certificates and custom domains.
- Keeping older publications to bring back (the API keeps them).
