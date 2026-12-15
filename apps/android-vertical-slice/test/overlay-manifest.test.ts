import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const manifest = readFileSync(join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
const overlayDir = join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay');
const service = readFileSync(join(overlayDir, 'CatOverlayService.kt'), 'utf8');

describe('AndroidManifest 紅線靜態斷言（#248 AC-1）', () => {
  it.each(['SYSTEM_ALERT_WINDOW', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'POST_NOTIFICATIONS'])('宣告 android.permission.%s', (p) => {
    expect(manifest).toMatch(new RegExp(`<uses-permission[^>]*android:name="android\\.permission\\.${p}"`));
  });

  it('宣告 CatOverlayService（specialUse 前景服務、不匯出）', () => {
    const m = /<service\b[^>]*CatOverlayService[^>]*>/s.exec(manifest);
    expect(m).not.toBeNull();
    expect(m![0]).toContain('foregroundServiceType="specialUse"');
    expect(m![0]).toContain('android:exported="false"');
  });

  it.each(['BIND_ACCESSIBILITY_SERVICE', 'AccessibilityService', 'RECEIVE_BOOT_COMPLETED', 'largeHeap'])('不得出現 %s', (word) => {
    expect(manifest).not.toContain(word);
  });
});

describe('懸浮窗 WindowManager 紅線（AC-6）', () => {
  it('含 FLAG_NOT_FOCUSABLE、不含 FLAG_NOT_TOUCHABLE（不含註解外使用）', () => {
    expect(service).toContain('FLAG_NOT_FOCUSABLE');
    const code = service.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toContain('FLAG_NOT_TOUCHABLE');
  });
});
