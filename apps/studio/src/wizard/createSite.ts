import { uploadMedia } from '../api/blog';
import { getPage, getSite, saveOperations, saveSiteOperations } from '../api/pages';
import { createProject, saveFormSettings } from '../api/projects';
import {
  artIds,
  buildBlocks,
  pageOperations,
  themeOperation,
  type WizardAnswers,
  withArt,
} from './buildSite';
import { templateArtFile } from './templateArt';

/** The API calls creating a site needs (replaced in tests). */
export const siteApi = {
  createProject,
  getSite,
  getPage,
  saveOperations,
  saveSiteOperations,
  saveFormSettings,
  uploadMedia,
  templateArtFile,
};

/**
 * Each template picture the page uses, copied into the project's media (one by one), by id. A
 * picture that fails is left out: the site is made without it, and it can be added in the editor.
 */
async function uploadArt(
  projectId: string,
  ids: readonly string[],
  apiCalls: typeof siteApi,
): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const id of ids) {
    try {
      const file = await apiCalls.templateArtFile(id);
      const media = await apiCalls.uploadMedia(projectId, file, `${id}.webp`);
      urls.set(id, media.url);
    } catch {
      // Left out (see above).
    }
  }
  return urls;
}

/**
 * Creates the project and fills it from the answers: the template's pictures in its media, the
 * template's page on the home page (as operations, like every change; a blank site keeps its
 * empty page), the template's theme as a site operation, and the address for the contact form's
 * messages. Returns the new project's id.
 */
export async function createSite(
  answers: WizardAnswers,
  fallbackAbout: string,
  apiCalls: typeof siteApi = siteApi,
): Promise<string> {
  const project = await apiCalls.createProject(answers.name.trim());
  const site = await apiCalls.getSite(project.id);
  const homeId = project.homePageId || site.pages[0]?.id;
  if (!homeId) throw new Error('The new project has no home page');
  const home = await apiCalls.getPage(project.id, homeId);

  const built = buildBlocks(answers, fallbackAbout);
  const urls = await uploadArt(project.id, artIds(built), apiCalls);
  const blocks = withArt(built, (id) => urls.get(id));
  if (blocks.length > 0) {
    await apiCalls.saveOperations(
      project.id,
      homeId,
      home.version,
      pageOperations(home.page, blocks),
    );
  }
  await apiCalls.saveSiteOperations(project.id, site.version, [themeOperation(answers)]);
  if (answers.contact && answers.purpose !== 'blank') {
    await apiCalls.saveFormSettings(project.id, { recipient: answers.email.trim() });
  }
  return project.id;
}
