/** 齒輪設定裡的「背景音樂」「音效」兩個開關（D-HL-23）。 */
import { AUDIO_SETTING_LABELS, type AudioController } from '@shinuan/pet-session';
import { useSyncExternalStore } from 'react';
import { pairClass } from '../view-model/ui-tokens';

const CHANNELS = ['bgm', 'sfx'] as const;

export function HomeAudioSwitches({ audio }: { readonly audio: AudioController }): React.JSX.Element {
  const settings = useSyncExternalStore(audio.subscribe, audio.getSettings);
  return (
    <>
      {CHANNELS.map((channel) => (
        <button key={channel} type="button" role="switch" aria-checked={settings[channel]} aria-label={AUDIO_SETTING_LABELS[channel]}
          className={`btn btn-secondary ${pairClass('button.secondary')}`} onClick={() => void audio.setEnabled(channel, !settings[channel])} data-testid={`switch-audio-${channel}`}>
          {AUDIO_SETTING_LABELS[channel]}：{settings[channel] ? '開' : '關'}
        </button>
      ))}
    </>
  );
}
