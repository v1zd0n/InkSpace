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
): Promise<string> {
  const project = await apiCalls.createProject(answers.name.trim());
  const site = await apiCalls.getSite(project.id);
  const homeId = project.homePageId || site.pages[0]?.id;
  if (!homeId) throw new Error('The new project has no home page');
  const home = await apiCalls.getPage(project.id, homeId);

  const blocks = buildBlocks(answers, fallbackAbout);
  if (blocks.length > 0) {
    await apiCalls.saveOperations(
      project.id,
      homeId,
      home.version,
      pageOperations(home.page, blocks),
    );
  }
  await apiCalls.saveSiteOperations(project.id, site.version, [paletteOperation(answers.palette)]);
  if (answers.contact && answers.purpose !== 'blank') {
    await apiCalls.saveFormSettings(project.id, { recipient: answers.email.trim() });
  }
  return project.id;
}
