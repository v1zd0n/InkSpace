import { getPage, getSite, saveOperations, saveSiteOperations } from '../api/pages';
import { createProject, saveFormSettings } from '../api/projects';
import { buildBlocks, pageOperations, paletteOperation, type WizardAnswers } from './buildSite';

/** The API calls creating a site needs (replaced in tests). */
export const siteApi = {
  createProject,
  getSite,
  getPage,
  saveOperations,
  saveSiteOperations,
  saveFormSettings,
};

/**
 * Creates the project and fills it from the answers: the template's page on the home page (as
 * operations, like every change; a blank site keeps its empty page), the chosen palette as a site
 * operation, and the address for the contact form's messages. Returns the new project's id.
 */
export async function createSite(
  answers: WizardAnswers,
  fallbackAbout: string,
  apiCalls: typeof siteApi = siteApi,
  pending: { id?: string; homeId?: string } = {},
): Promise<string> {
  if (!pending.id) {
    const project = await apiCalls.createProject(answers.name.trim());
    pending.id = project.id;
    pending.homeId = project.homePageId;
  }
  const projectId = pending.id;
  const site = await apiCalls.getSite(projectId);
  const homeId = pending.homeId || site.pages[0]?.id;
  if (!homeId) throw new Error('The new project has no home page');
  pending.homeId = homeId;
  const home = await apiCalls.getPage(projectId, homeId);

  const blocks = buildBlocks(answers, fallbackAbout);
  if (blocks.length > 0) {
    await apiCalls.saveOperations(
      projectId,
      homeId,
      home.version,
      pageOperations(home.page, blocks),
    );
  }
  await apiCalls.saveSiteOperations(projectId, site.version, [paletteOperation(answers.palette)]);
  if (answers.contact && answers.purpose !== 'blank') {
    await apiCalls.saveFormSettings(projectId, { recipient: answers.email.trim() });
  }
  return projectId;
}
