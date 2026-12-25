import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_CALCULATOR_GUIDE_IDS,
  buildCalculatorGuide,
  type GuideModelInput,
} from '../calculatorGuides.ts';

const modelsRaw = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/data/models.json'), 'utf8')
) as GuideModelInput[];

describe('calculatorGuides', () => {
  it('returns complete, valid guides for all 13 calculators using live catalog data', () => {
    assert.equal(ALL_CALCULATOR_GUIDE_IDS.length, 13);
    for (const id of ALL_CALCULATOR_GUIDE_IDS) {
      const g = buildCalculatorGuide(id, modelsRaw);
      assert.equal(g.toolId, id);
      assert.ok(g.heading.length > 10, `${id} heading`);
      assert.ok(g.howToUse.length >= 3, `${id} howToUse`);
      assert.ok(g.formulas.length >= 2, `${id} formulas`);
      assert.ok(g.workedExample.title.length > 5, `${id} workedExample.title`);
      assert.ok(g.workedExample.result.length > 5, `${id} workedExample.result`);
      assert.ok(!/\bNaN\b|\bundefined\b/i.test(JSON.stringify(g)), `${id} contains NaN/undefined`);
      assert.ok(g.interpretation.length >= 2, `${id} interpretation`);
      assert.ok(g.limitations.length >= 2, `${id} limitations`);
      assert.ok(g.relatedLinks.length >= 3, `${id} relatedLinks`);
      for (const lnk of g.relatedLinks) {
        assert.ok(lnk.href.startsWith('/'), `${id} invalid link ${lnk.href}`);
      }
    }
  });
});
