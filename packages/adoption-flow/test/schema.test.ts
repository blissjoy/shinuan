// SHINUAN-VS-CORE-01｜FIXTURE-CORE 載入 Schema 驗證測試（派工包 §3 第 5 點；AC-7）。
import { describe, expect, it } from 'vitest';
import { formatSchemaIssues, loadFixtureCoreDataSource, parseFixtureCore, stableStringify } from '../src/index';
import { cloneFixture, readFixtureText } from './support';

type Mutator = (f: Record<string, any>) => void;

function issuesOf(mutate: Mutator): string {
  const f = cloneFixture();
  mutate(f);
  const parsed = parseFixtureCore(f);
  expect(parsed.ok).toBe(false);
  return parsed.ok ? '' : formatSchemaIssues(parsed.issues);
}

describe('FIXTURE-CORE Schema', () => {
  it('已提交之夾具通過驗證', () => {
    const parsed = parseFixtureCore(cloneFixture());
    expect(parsed.ok).toBe(true);
  });

  it('非物件輸入回明確錯誤（不丟例外）', () => {
    for (const bad of [null, undefined, 1, 'x', []] as unknown[]) {
      const parsed = parseFixtureCore(bad);
      expect(parsed.ok).toBe(false);
    }
  });

  it('父母 ID 缺漏、空字串或與 litter 不一致', () => {
    expect(issuesOf((f) => (f['entries'][0].fatherParentId = ''))).toContain('$.entries[0].fatherParentId');
    expect(issuesOf((f) => delete f['entries'][2].motherParentId)).toContain('$.entries[2].motherParentId');
    expect(issuesOf((f) => (f['entries'][1].litter.fatherParentId = 'other'))).toContain('$.entries[1].litter.fatherParentId');
  });

  it('胎數必須為 3～5 且與 kittens 數量一致', () => {
    expect(issuesOf((f) => (f['entries'][0].litter.litterSize = 2))).toContain('litterSize must be an integer within 3..5');
    expect(issuesOf((f) => (f['entries'][0].litter.litterSize = 6))).toContain('litterSize');
    expect(issuesOf((f) => (f['entries'][0].litter.kittens = f['entries'][0].litter.kittens.slice(0, 2)))).toContain('3..5 items');
    const fiveEntry = cloneFixture()['entries'].findIndex((e: any) => e.litter.litterSize === 3);
    expect(issuesOf((f) => (f['entries'][fiveEntry].litter.litterSize = 4))).toContain('must equal litterSize');
  });

  it('每隻小貓之外觀欄位缺漏或型別錯誤', () => {
    expect(issuesOf((f) => delete f['entries'][0].litter.kittens[0].genetics.appearance.head)).toContain(
      'kittens[0].genetics.appearance.head',
    );
    expect(issuesOf((f) => (f['entries'][3].litter.kittens[1].genetics.appearance.coatPattern = 5))).toContain('coatPattern');
    expect(issuesOf((f) => delete f['entries'][0].litter.kittens[0].genetics.appearance.colorParams)).toContain('colorParams');
    expect(issuesOf((f) => delete f['entries'][0].litter.kittens[0].genetics)).toContain('kittens[0].genetics: genetics must be an object');
    expect(issuesOf((f) => (f['entries'][0].litter.kittens[0].kittenIndex = 9))).toContain('kittenIndex');
    expect(issuesOf((f) => (f['entries'][0].litter.kittens[0].hasHiddenQuirks = 'yes'))).toContain('hasHiddenQuirks');
  });

  describe('完整 AdoptionLitter／AdoptionKittenPreview 契約（R1）', () => {
    const K = (f: Record<string, any>): Record<string, any> => f['entries'][0].litter.kittens[0];

    it('basePersonality：缺漏、非物件、欄位缺漏、非數字、超出 0..100', () => {
      expect(issuesOf((f) => delete K(f).basePersonality)).toContain('kittens[0].basePersonality: basePersonality must be an object');
      expect(issuesOf((f) => (K(f).basePersonality = 'x'))).toContain('basePersonality');
      expect(issuesOf((f) => delete K(f).basePersonality.tsundere)).toContain('basePersonality.tsundere');
      expect(issuesOf((f) => (K(f).basePersonality.affection = '70'))).toContain('basePersonality.affection');
      expect(issuesOf((f) => (K(f).basePersonality.laziness = 101))).toContain('basePersonality.laziness');
      expect(issuesOf((f) => (K(f).basePersonality.curiosity = -1))).toContain('basePersonality.curiosity');
      expect(issuesOf((f) => (K(f).basePersonality.curiosity = Number.NaN))).toContain('basePersonality.curiosity');
    });

    it('geneticsSummaryTags：非陣列或元素非字串', () => {
      expect(issuesOf((f) => (K(f).geneticsSummaryTags = 'tag'))).toContain('geneticsSummaryTags: must be an array');
      expect(issuesOf((f) => (K(f).geneticsSummaryTags = ['ok', 5]))).toContain('geneticsSummaryTags[1]');
      expect(issuesOf((f) => (K(f).geneticsSummaryTags = [null]))).toContain('geneticsSummaryTags[0]');
    });

    it('性別 gender：缺漏或非法值', () => {
      expect(issuesOf((f) => delete K(f).genetics.gender)).toContain('genetics.gender');
      expect(issuesOf((f) => (K(f).genetics.gender = 'other'))).toContain('genetics.gender');
    });

    it('genetics 中繼欄位：seed、版本、品種、父母 PetId', () => {
      for (const key of ['seed', 'prngAlgorithmVersion', 'geneticsVersion', 'rulesVersion']) {
        expect(issuesOf((f) => delete K(f).genetics[key])).toContain(`genetics.${key}`);
      }
      expect(issuesOf((f) => (K(f).genetics.fatherBreed = 'dog'))).toContain('genetics.fatherBreed');
      expect(issuesOf((f) => delete K(f).genetics.motherBreed)).toContain('genetics.motherBreed');
      expect(issuesOf((f) => (K(f).genetics.fatherPetId = 5))).toContain('genetics.fatherPetId');
      expect(issuesOf((f) => delete K(f).genetics.motherPetId)).toContain('genetics.motherPetId');
    });

    it('coatGenotype 與 coatLength：缺漏、等位基因非法、長度錯誤、irisPigment 非法', () => {
      expect(issuesOf((f) => delete K(f).genetics.coatGenotype)).toContain('genetics.coatGenotype');
      expect(issuesOf((f) => (K(f).genetics.coatGenotype.orange = ['X']))).toContain('coatGenotype.orange');
      expect(issuesOf((f) => (K(f).genetics.coatGenotype.orange = []))).toContain('coatGenotype.orange');
      expect(issuesOf((f) => (K(f).genetics.coatGenotype.black = ['B']))).toContain('coatGenotype.black');
      expect(issuesOf((f) => (K(f).genetics.coatGenotype.dilute = ['D', 'z']))).toContain('coatGenotype.dilute');
      expect(issuesOf((f) => delete K(f).genetics.coatGenotype.coatLength)).toContain('coatGenotype.coatLength');
      expect(issuesOf((f) => (K(f).genetics.coatGenotype.irisPigment = 3))).toContain('coatGenotype.irisPigment');
      expect(issuesOf((f) => (K(f).genetics.coatLength = 'medium'))).toContain('genetics.coatLength');
    });

    it('noseColor／pawPadColor：缺漏、欄位錯誤', () => {
      expect(issuesOf((f) => delete K(f).genetics.noseColor)).toContain('genetics.noseColor');
      expect(issuesOf((f) => (K(f).genetics.noseColor.hex = 7))).toContain('noseColor.hex');
      expect(issuesOf((f) => delete K(f).genetics.pawPadColor.id)).toContain('pawPadColor.id');
      expect(issuesOf((f) => (K(f).genetics.pawPadColor.secondaryHex = 3))).toContain('pawPadColor.secondaryHex');
    });

    it('easterEggs：非陣列或含未知彩蛋', () => {
      expect(issuesOf((f) => (K(f).genetics.easterEggs = 'x'))).toContain('genetics.easterEggs');
      expect(issuesOf((f) => (K(f).genetics.easterEggs = ['unknown_egg']))).toContain('genetics.easterEggs[0]');
    });

    it('appearance 七層枚舉值與 colorParams 型別／範圍', () => {
      expect(issuesOf((f) => (K(f).genetics.appearance.head = 'no_such_head'))).toContain('appearance.head');
      expect(issuesOf((f) => (K(f).genetics.appearance.pupilColor = ''))).toContain('appearance.pupilColor');
      expect(issuesOf((f) => (K(f).genetics.appearance.colorParams.secondaryHex = 1))).toContain('colorParams.secondaryHex');
      expect(issuesOf((f) => delete K(f).genetics.appearance.colorParams.primaryHex)).toContain('colorParams.primaryHex');
      expect(issuesOf((f) => (K(f).genetics.appearance.colorParams.lightnessDelta = 0.5))).toContain('colorParams.lightnessDelta');
      expect(issuesOf((f) => (K(f).genetics.appearance.colorParams.saturationDelta = 'x'))).toContain('colorParams.saturationDelta');
    });

    it('同胎 kittenId 必須唯一', () => {
      expect(issuesOf((f) => (f['entries'][0].litter.kittens[1].kittenId = K(f).kittenId))).toContain('unique');
    });

    it('已提交夾具全部 81 隻小貓皆通過完整驗證（無假陽性）', () => {
      expect(parseFixtureCore(cloneFixture()).ok).toBe(true);
    });
  });

  it('暫代警告：代碼、欄位與長度錯誤', () => {
    // 美術部位補齊後真實夾具已無警告；改為對 clone 注入一筆合成警告（斷言強度不變）。
    const idx = 0;
    const kIdx = 0;
    const inject = (f: Record<string, any>): void => {
      f['entries'][idx].kittenWarnings[kIdx].warnings = [
        { code: 'pattern_mask_missing', field: 'coatPattern', requested: 'calico', fallback: 'solid', message: 'synthetic' },
      ];
    };
    expect(issuesOf((f) => (inject(f), (f['entries'][idx].kittenWarnings[kIdx].warnings[0].code = 'made_up')))).toContain('.code');
    expect(issuesOf((f) => (inject(f), delete f['entries'][idx].kittenWarnings[kIdx].warnings[0].fallback))).toContain('.fallback');
    expect(issuesOf((f) => (inject(f), delete f['entries'][idx].kittenWarnings[kIdx].warnings[0].requested))).toContain('.requested');
    expect(issuesOf((f) => f['entries'][0].kittenWarnings.pop())).toContain('length must equal kittens length');
    expect(issuesOf((f) => (f['entries'][0].kittenWarnings[0].kittenId = 'zzz'))).toContain('kittenWarnings[0].kittenId');
    expect(issuesOf((f) => delete f['entries'][0].kittenWarnings)).toContain('kittenWarnings');
  });

  it('中繼資料缺漏、雜湊格式錯誤、seedCount 不符', () => {
    expect(issuesOf((f) => delete f['metadata'].prngAlgorithmVersion)).toContain('$.metadata.prngAlgorithmVersion');
    expect(issuesOf((f) => delete f['metadata'].toolVersion)).toContain('$.metadata.toolVersion');
    expect(issuesOf((f) => (f['metadata'].configSha256 = {}))).toContain('configSha256');
    expect(issuesOf((f) => (f['metadata'].configSha256['breeds.v1.json'] = 'ABC'))).toContain('64-hex');
    expect(issuesOf((f) => (f['metadata'].seedCount = 19))).toContain('seedCount');
    expect(issuesOf((f) => delete f['metadata'])).toContain('$.metadata');
  });

  it('根層欄位：schemaVersion、dataSource、重複 seed、配對機率合計', () => {
    expect(issuesOf((f) => (f['schemaVersion'] = 2))).toContain('$.schemaVersion');
    expect(issuesOf((f) => (f['dataSource'] = 'CORE-SIM'))).toContain('$.dataSource');
    expect(issuesOf((f) => (f['entries'][1].seed = f['entries'][0].seed))).toContain('duplicate seed');
    expect(issuesOf((f) => (f['entries'][0].pairingPreview.surprisePct = 1))).toContain('sum to 100');
    expect(issuesOf((f) => (f['entries'] = 'x'))).toContain('$.entries');
  });

  it('載入器遇 Schema 錯誤丟出含明確路徑的錯誤訊息', () => {
    const f = cloneFixture();
    f['entries'][0].litter.litterSize = 9;
    expect(() => loadFixtureCoreDataSource(f)).toThrow(/FIXTURE-CORE schema validation failed[\s\S]*litterSize/);
  });
});

describe('固定排序 JSON', () => {
  it('已提交檔案即為 stableStringify 之 fixpoint（鍵排序、LF、結尾單一換行）', () => {
    const text = readFixtureText();
    expect(stableStringify(JSON.parse(text))).toBe(text);
    expect(text.includes('\r')).toBe(false);
    expect(text.endsWith('}\n')).toBe(true);
  });

  it('鍵順序不影響輸出，陣列保序', () => {
    expect(stableStringify({ b: 1, a: [2, 1], c: { z: 1, y: 2 } })).toBe(stableStringify({ c: { y: 2, z: 1 }, a: [2, 1], b: 1 }));
  });
});
