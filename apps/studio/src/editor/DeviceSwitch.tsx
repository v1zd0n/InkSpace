import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { devices, useEditorStore } from './editorStore';
import { DrawnIcon } from '../art/DrawnIcon';

const icons = { desktop: Monitor, tablet: Tablet, phone: Smartphone } as const;

/** Desktop / tablet / phone preview, as native radio buttons so arrow keys work out of the box. */
export function DeviceSwitch() {
  const { t } = useTranslation();
  const device = useEditorStore((state) => state.device);
  const setDevice = useEditorStore((state) => state.setDevice);
  const groupName = useId();

  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{t('editor.device.label')}</legend>
      {devices.map((option) => {
        const Icon = icons[option];
        const label = t(`editor.device.${option}`);
        return (
          <label key={option} className="segmented__option">
            <input
              type="radio"
              name={groupName}
              value={option}
              checked={device === option}
              onChange={() => setDevice(option)}
              className="segmented__input"
            />
            {/* On narrow screens only the icon shows; the name stays for screen readers. */}
            <span className="segmented__label" title={label}>
              <DrawnIcon name={`device-${option}`} icon={Icon} />
              <span className="segmented__text">{label}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
