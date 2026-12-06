/**
 * SHINUAN-BUG-QA-P1-01（Issue #144）：M2-01／M2-02 Fail-Closed 回歸測試（原探針 p1-m2-01／p1-m2-02 轉正）。
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BUILT_IN_DEFAULT_CONFIG,
  loadGameConfig,
  loadPresetParentsConfig,
  mergeCatalogFeed,
  parseCatalogJson,
  validateBreedsConfig,
  validateGameConfig,
} from '../src/index';
import { REPO_CONTENT_DIR, mutable, readContentJson } from './fixtures';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) rmSync(tempDirs.pop() as string, { recursive: true, force: true });
});

describe('M2-01：Hostile Proxy trap 不得逸出例外', () => {
  it.each(['ownKeys', 'getOwnPropertyDescriptor', 'getPrototypeOf'] as const)('validateGameConfig：%s trap 拋錯 → 結構化錯誤', (trap) => {
    const hostile = new Proxy(BUILT_IN_DEFAULT_CONFIG.breeds, {
      [trap]() {
        throw new Error(`probe ${trap} trap`);
      },
    });
    const result = validateGameConfig({ ...BUILT_IN_DEFAULT_CONFIG, breeds: hostile });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.length).toBeGreaterThan(0);
  });

  it('validateBreedsConfig：巢狀 Proxy（ownKeys 拋錯）亦 fail-closed 並指出路徑', () => {
    const input = mutable(readContentJson('genetics/breeds.v1.json'));
    input.breeds[0] = new Proxy(input.breeds[0], {
      ownKeys() {
        throw new Error('nested ownKeys trap');
      },
    });
    const result = validateBreedsConfig(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.code)).toContain('HOSTILE_OBJECT');
  });
});

describe('M2-01：已撤銷 Proxy（revoked）Fail-Closed', () => {
  const revokedOf = <T extends object>(target: T): T => {
    const { proxy, revoke } = Proxy.revocable(target, {});
    revoke();
    return proxy;
  };

  it('validateBreedsConfig：頂層已撤銷物件 Proxy → 結構化錯誤不外拋', () => {
    const result = validateBreedsConfig(revokedOf({}));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.code)).toContain('HOSTILE_OBJECT');
  });

  it('validateBreedsConfig：頂層已撤銷陣列 Proxy → 結構化錯誤不外拋', () => {
    const result = validateBreedsConfig(revokedOf([]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.code)).toContain('HOSTILE_OBJECT');
  });

  it('validateBreedsConfig：巢狀（物件與陣列元素）已撤銷 Proxy → HOSTILE_OBJECT 並含路徑', () => {
    const input = mutable(readContentJson('genetics/breeds.v1.json'));
    input.breeds[0] = revokedOf({});
    input.breeds[1] = revokedOf([]);
    const result = validateBreedsConfig(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const hostile = result.errors.filter((e) => e.code === 'HOSTILE_OBJECT').map((e) => e.path);
      expect(hostile).toContain('$.breeds[0]');
      expect(hostile).toContain('$.breeds[1]');
    }
  });

  it('validateGameConfig：頂層與子設定為已撤銷 Proxy → 結構化錯誤不外拋', () => {
    expect(() => validateGameConfig(revokedOf({}) as never)).not.toThrow();
    const top = validateGameConfig(revokedOf({}) as never);
    expect(top.ok).toBe(false);
    for (const key of ['breeds', 'traits', 'appearanceCompatibility', 'foodCatalog'] as const) {
      const r = validateGameConfig({ ...BUILT_IN_DEFAULT_CONFIG, [key]: revokedOf({}) });
      expect(r.ok).toBe(false);
      const ra = validateGameConfig({ ...BUILT_IN_DEFAULT_CONFIG, [key]: revokedOf([]) });
      expect(ra.ok).toBe(false);
    }
  });
});

const ALL_TRAPS = ['ownKeys', 'getOwnPropertyDescriptor', 'getPrototypeOf', 'get', 'has'] as const;
const hostileProxy = <T extends object>(target: T, traps: readonly (typeof ALL_TRAPS)[number][]): T => {
  const handler: ProxyHandler<T> = {};
  for (const trap of traps) {
    (handler as Record<string, unknown>)[trap] = () => {
      throw new Error(`hostile ${trap} trap`);
    };
  }
  return new Proxy(target, handler);
};
const revoked = <T extends object>(target: T): T => {
  const { proxy, revoke } = Proxy.revocable(target, {});
  revoke();
  return proxy;
};

/** 實際會被驗證器觸及並導致 Fail-Closed 之 trap（get／has 不被快照流程使用，僅要求不外拋）。 */
const FAILING_OBJECT_TRAPS = ['ownKeys', 'getOwnPropertyDescriptor', 'getPrototypeOf'] as const;

describe('M2-01（D2 第 6 點）：validateGameConfig 頂層 hostile Proxy Fail-Closed', () => {
  it.each(ALL_TRAPS)('頂層 Proxy 的 %s trap 拋錯 → 不外拋', (trap) => {
    const hostile = hostileProxy({ ...BUILT_IN_DEFAULT_CONFIG }, [trap]);
    let result: ReturnType<typeof validateGameConfig> | undefined;
    expect(() => {
      result = validateGameConfig(hostile);
    }).not.toThrow();
    expect(result).toBeDefined();
    if ((FAILING_OBJECT_TRAPS as readonly string[]).includes(trap)) {
      expect(result?.ok).toBe(false);
      if (result !== undefined && !result.ok) expect(result.errors.length).toBeGreaterThan(0);
    }
  });

  it('頂層 Proxy 全部 trap 皆拋錯 → 結構化錯誤不外拋', () => {
    const hostile = hostileProxy({ ...BUILT_IN_DEFAULT_CONFIG }, ALL_TRAPS);
    expect(() => validateGameConfig(hostile)).not.toThrow();
    expect(validateGameConfig(hostile).ok).toBe(false);
  });

  it('頂層已撤銷 Proxy → 結構化錯誤不外拋', () => {
    const r = revoked({ ...BUILT_IN_DEFAULT_CONFIG });
    expect(() => validateGameConfig(r)).not.toThrow();
    expect(validateGameConfig(r).ok).toBe(false);
  });

  it('頂層物件僅 getOwnPropertyDescriptor 拋錯（原型合法）→ 含 HOSTILE_OBJECT 之錯誤', () => {
    const hostile = hostileProxy({ ...BUILT_IN_DEFAULT_CONFIG }, ['getOwnPropertyDescriptor']);
    const result = validateGameConfig(hostile);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.code)).toContain('HOSTILE_OBJECT');
  });
});

describe('M2-01（D2 第 6 點）：parseCatalogJson hostile／已撤銷 Proxy Fail-Closed', () => {
  it('已撤銷物件 Proxy → 結構化錯誤不外拋', () => {
    const r = revoked({});
    expect(() => parseCatalogJson(r)).not.toThrow();
    expect(parseCatalogJson(r).ok).toBe(false);
  });

  it('已撤銷陣列 Proxy → 結構化錯誤不外拋', () => {
    const r = revoked([]);
    expect(() => parseCatalogJson(r)).not.toThrow();
    expect(parseCatalogJson(r).ok).toBe(false);
  });

  it.each(ALL_TRAPS)('物件 Proxy 的 %s trap 拋錯 → 不外拋', (trap) => {
    const hostile = hostileProxy({ version: 'v1', items: [] }, [trap]);
    expect(() => parseCatalogJson(hostile)).not.toThrow();
    if ((FAILING_OBJECT_TRAPS as readonly string[]).includes(trap)) expect(parseCatalogJson(hostile).ok).toBe(false);
  });

  it.each(ALL_TRAPS)('陣列 Proxy 的 %s trap 拋錯 → 不外拋；回傳資料不得為原 Proxy', (trap) => {
    const hostile = hostileProxy([] as unknown[], [trap]);
    let result: ReturnType<typeof parseCatalogJson> | undefined;
    expect(() => {
      result = parseCatalogJson(hostile);
    }).not.toThrow();
    if (result?.ok === true) expect(result.data === hostile).toBe(false);
    if (trap === 'getOwnPropertyDescriptor') expect(result?.ok).toBe(false);
  });

  it('巢狀 items 為已撤銷 Proxy → 結構化錯誤不外拋', () => {
    const input = { version: 'v1', items: revoked([]) };
    expect(() => parseCatalogJson(input)).not.toThrow();
    expect(parseCatalogJson(input).ok).toBe(false);
  });

  it('合法輸入不受影響', () => {
    expect(parseCatalogJson({ version: 'v1', items: [] }).ok).toBe(true);
    expect(parseCatalogJson([]).ok).toBe(true);
  });
});

describe('M2-01（D2 第 6 點）：其他公開入口於快照前讀取未信任輸入 Fail-Closed', () => {
  it('mergeCatalogFeed：頂層 hostile／已撤銷 Proxy 不外拋', () => {
    for (const bad of [hostileProxy({}, ALL_TRAPS), revoked({}), ...ALL_TRAPS.map((t) => hostileProxy({}, [t]))]) {
      expect(() => mergeCatalogFeed(bad as never)).not.toThrow();
    }
    expect(mergeCatalogFeed(hostileProxy({}, ALL_TRAPS) as never).ok).toBe(false);
    expect(mergeCatalogFeed(revoked({}) as never).ok).toBe(false);
  });

  it.each(ALL_TRAPS)('loadGameConfig：options 的 %s trap 拋錯 → 不外拋', async (trap) => {
    const options = hostileProxy({ contentDir: REPO_CONTENT_DIR }, [trap]);
    const result = await loadGameConfig(options);
    if (trap === 'get') expect(result.ok).toBe(false);
  });

  it('loadGameConfig：options 全部 trap 拋錯／已撤銷 Proxy → ok:false 且不啟用 Fallback', async () => {
    for (const options of [hostileProxy({ contentDir: REPO_CONTENT_DIR, allowFallback: true }, ALL_TRAPS), revoked({ contentDir: REPO_CONTENT_DIR })]) {
      const result = await loadGameConfig(options);
      expect(result.ok).toBe(false);
    }
  });

  it.each(ALL_TRAPS)('loadPresetParentsConfig：options 的 %s trap 拋錯 → 不外拋', async (trap) => {
    const options = hostileProxy({ contentDir: REPO_CONTENT_DIR }, [trap]);
    const result = await loadPresetParentsConfig(options);
    if (trap === 'get') expect(result.ok).toBe(false);
  });

  it('loadPresetParentsConfig：options 全部 trap 拋錯／已撤銷 Proxy → ok:false', async () => {
    for (const options of [hostileProxy({ contentDir: REPO_CONTENT_DIR }, ALL_TRAPS), revoked({ contentDir: REPO_CONTENT_DIR })]) {
      expect((await loadPresetParentsConfig(options)).ok).toBe(false);
    }
  });

  it('loadPresetParentsConfig：compatibility 為 hostile／已撤銷 Proxy → ok:false 不外拋', async () => {
    const base = { ...BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility };
    for (const compatibility of [hostileProxy(base, ALL_TRAPS), revoked(base)]) {
      const result = await loadPresetParentsConfig({ contentDir: REPO_CONTENT_DIR, compatibility });
      expect(result.ok).toBe(false);
    }
  });
});

describe('M2-02：深層巢狀 JSON 設遞迴深度上限', () => {
  it('validateBreedsConfig：10,000 層未知欄位 → MAX_DEPTH_EXCEEDED 而非 RangeError', () => {
    const input = mutable(readContentJson('genetics/breeds.v1.json'));
    let deep: unknown = 0;
    for (let i = 0; i < 10_000; i += 1) deep = [deep];
    input.deep = deep;
    const result = validateBreedsConfig(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const codes = result.errors.map((e) => e.code);
      expect(codes).toContain('MAX_DEPTH_EXCEEDED');
      expect(codes).toContain('UNKNOWN_FIELD');
    }
  });

  it('loadGameConfig：content 檔含 10,000 層未知欄位 → ok:false（零例外）', async () => {
    const root = mkdtempSync(join(tmpdir(), 'p1-m2-02-'));
    tempDirs.push(root);
    const contentDir = join(root, 'content');
    cpSync(REPO_CONTENT_DIR, contentDir, { recursive: true });
    const breedsPath = join(contentDir, 'genetics', 'breeds.v1.json');
    const text = readFileSync(breedsPath, 'utf8');
    const depth = 10_000;
    const injected = text.trimEnd().replace(/}\s*$/, `, "deep":${'['.repeat(depth)}0${']'.repeat(depth)}}`);
    expect(injected).not.toBe(text);
    writeFileSync(breedsPath, injected);
    const result = await loadGameConfig({ contentDir });
    expect(result.ok).toBe(false);
  });

  it('合法深度（遠小於上限）不受影響', () => {
    expect(validateBreedsConfig(readContentJson('genetics/breeds.v1.json')).ok).toBe(true);
  });
});
