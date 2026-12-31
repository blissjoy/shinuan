/** 齒輪選單裡的「背景音樂」「音效」兩個開關（D-HL-23）；文字與順序同網頁版。 */
import React, { useSyncExternalStore } from 'react';
import { AUDIO_SETTING_LABELS, type AudioController } from '@shinuan/pet-session';
import { Button } from './ui';

const CHANNELS = ['bgm', 'sfx'] as const;

export function HomeAudioSwitches({ audio }: { readonly audio: AudioController }): React.JSX.Element {
  const settings = useSyncExternalStore(audio.subscribe, audio.getSettings);
  return (
    <>
      {CHANNELS.map((channel) => (
        <Button key={channel} label={`${AUDIO_SETTING_LABELS[channel]}：${settings[channel] ? '開' : '關'}`} accessibilityLabel={AUDIO_SETTING_LABELS[channel]} checked={settings[channel]}
          testID={`switch-audio-${channel}`} variant="secondary" onPress={() => void audio.setEnabled(channel, !settings[channel])} />
      ))}
    </>
  );
}
