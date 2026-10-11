import { announce } from '@ssb/a11y';
import { useTranslation } from 'react-i18next';

import { listModules, setModule } from '../../api/manage';
import { useProjectData } from '../../projects/loaders';
import { Loaded, Panel } from '../parts';
import { useApiData } from '../useApiData';
import { useEnabledModules } from './useEnabledModules';

/**
 * Feature modules (B9): turn them on or off. A module that brings its own Management panel
 * registers it in the panel slot (registerManagePanel with `moduleId`); its panel appears in the
 * menu while the module is on.
 */
export function ModulesPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const modules = useApiData(`modules:${project.id}`, () => listModules(project.id));
  const setEnabled = useEnabledModules((state) => state.set);

  return (
    <Panel title={t('manage.modules.title')} intro={t('manage.modules.intro')}>
      <Loaded data={modules}>
        {(items) => (
          <ul className="manage-modules">
            {items.map((module) => {
              const id = `module-${module.id}`;
              return (
                <li key={module.id} className="manage-card">
                  <div className="field__switch">
                    <input
                      id={id}
                      type="checkbox"
                      role="switch"
                      className="field__switch-input"
                      checked={module.enabled}
                      aria-describedby={`${id}-text`}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        void setModule(project.id, module.id, enabled).then((next) => {
                          modules.set(next);
                          setEnabled(
                            project.id,
                            next.filter((item) => item.enabled).map((item) => item.id),
                          );
                          announce(
                            t(enabled ? 'manage.modules.on' : 'manage.modules.off', {
                              name: module.name,
                            }),
                          );
                        });
                      }}
                    />
                    <label htmlFor={id} className="field__label">
                      {module.name}
                    </label>
                  </div>
                  <p id={`${id}-text`} className="manage-note">
                    {module.description}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Loaded>
    </Panel>
  );
}
