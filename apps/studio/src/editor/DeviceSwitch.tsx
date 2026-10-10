import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { devices, useEditorStore } from './editorStore';

/** Desktop / tablet / phone preview, as native radio buttons so arrow keys work out of the box. */
export function DeviceSwitch() {
  const { t } = useTranslation();
  const device = useEditorStore((state) => state.device);
  const setDevice = useEditorStore((state) => state.setDevice);
  const groupName = useId();

  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{t('editor.device.label')}</legend>
      {devices.map((option) => (
        <label key={option} className="segmented__option">
          <input
            type="radio"
            name={groupName}
            value={option}
            checked={device === option}
            onChange={() => setDevice(option)}
            className="segmented__input"
          />
          <span className="segmented__label">{t(`editor.device.${option}`)}</span>
        </label>
      ))}
    </fieldset>
  );
}
