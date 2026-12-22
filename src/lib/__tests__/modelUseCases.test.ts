import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_USE_CASE_IDS,
  classifyCanonicalUseCases,
  validateUseCaseClassification,
  type CanonicalUseCaseId,
} from '../modelUseCases.ts';

test('P02-02 defines all 15 required normalized use-case categories', () => {
  const expected: CanonicalUseCaseId[] = [
    'general',
    'coding',
    'agents',
    'reasoning',
    'research',
    'writing',
    'translation',
    'support',
    'extraction',
    'classification',
    'summarization',
    'rag',
    'long_context',
    'computer_use',
    'multimodal_understanding',
  ];
  assert.deepEqual([...CANONICAL_USE_CASE_IDS], expected);
});

test('P02-02 preserves explicit verified classifications and leaves unknown records unclassified without inventing suitability', () => {
  const explicit = classifyCanonicalUseCases({
    useCases: ['coding', 'long-context', 'rag'],
    unsupportedUseCases: ['computer_use'],
    bestFor: null,
  });
  assert.equal(explicit.classificationStatus, 'classified');
  assert.deepEqual(explicit.verifiedUseCases, ['coding', 'rag', 'long_context']);
  assert.deepEqual(explicit.unsupportedUseCases, ['computer_use']);
  assert.equal(explicit.byUseCase.coding, 'verified');
  assert.equal(explicit.byUseCase.computer_use, 'unsupported');
  assert.equal(explicit.byUseCase.writing, 'unknown');

  // Empty/missing bestFor MUST stay unknown — never fabricated as general or coding
  const unknown = classifyCanonicalUseCases({ bestFor: null });
  assert.equal(unknown.classificationStatus, 'unknown');
  assert.deepEqual(unknown.verifiedUseCases, []);
  for (const id of CANONICAL_USE_CASE_IDS) {
    assert.equal(unknown.byUseCase[id], 'unknown');
  }
});

test('P02-02 keeps use cases strictly independent of modality, lifecycle, licensing, and model name', () => {
  // Even if a caller passes a model named "SuperCoder-R1-Vision" with modality/license/lifecycle
  // fields on a wider object, classifyCanonicalUseCases only inspects explicit useCases and curated bestFor.
  const inputA = {
    name: 'SuperCoder-R1-Vision-Writer',
    modality: 'image',
    lifecycleStatus: 'Deprecated',
    license: 'Proprietary',
    bestFor: 'Customer support and document extraction with summarization.',
  };
  const inputB = {
    name: 'PlainModel-X',
    modality: 'text',
    lifecycleStatus: 'Active',
    license: 'Apache-2.0',
    bestFor: 'Customer support and document extraction with summarization.',
  };

  const profileA = classifyCanonicalUseCases(inputA);
  const profileB = classifyCanonicalUseCases(inputB);
  assert.deepEqual(profileA, profileB);
  assert.deepEqual(profileA.verifiedUseCases, ['support', 'extraction', 'summarization']);
  assert.equal(profileA.byUseCase.coding, 'unknown');
  assert.equal(profileA.byUseCase.reasoning, 'unknown');
  assert.equal(profileA.byUseCase.writing, 'unknown');
  assert.equal(profileA.byUseCase.multimodal_understanding, 'unknown');
});

test('P02-02 validates unknown IDs, verified/unsupported conflicts, and non-generative contradictions', () => {
  const issues = validateUseCaseClassification({
    slug: 'guard-classifier',
    useCases: ['coding', 'made_up_category'],
    unsupportedUseCases: ['coding'],
    isNonGenerative: true,
  });
  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has('unknown_use_case_id'));
  assert.ok(codes.has('conflicting_use_case_status'));
  assert.ok(codes.has('non_generative_generative_use_case'));
});

test('P02-02 full catalog sweep across src/data/models.json preserves unknowns and has zero hard errors or warnings', () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'models.json'), 'utf8')
  ) as Array<{
    slug: string;
    bestFor?: string | null;
    useCases?: string[] | null;
    unsupportedUseCases?: string[] | null;
    isNonGenerative?: boolean | null;
  }>;
  assert.ok(raw.length >= 323, `expected >=323 catalog models, got ${raw.length}`);

  let classifiedCount = 0;
  let unknownCount = 0;
  let errorCount = 0;
  let warningCount = 0;
  const countsByUseCase = Object.fromEntries(CANONICAL_USE_CASE_IDS.map((id) => [id, 0])) as Record<
    CanonicalUseCaseId,
    number
  >;

  for (const model of raw) {
    const profile = classifyCanonicalUseCases({
      bestFor: model.bestFor,
      useCases: model.useCases ?? null,
      unsupportedUseCases: model.unsupportedUseCases ?? null,
      isNonGenerative: model.isNonGenerative,
    });
    const issues = validateUseCaseClassification(
      { slug: model.slug, bestFor: model.bestFor, isNonGenerative: model.isNonGenerative },
      profile
    );
    errorCount += issues.filter((i) => i.severity === 'error').length;
    warningCount += issues.filter((i) => i.severity === 'warning').length;
    if (profile.classificationStatus === 'classified') {
      classifiedCount += 1;
      for (const id of profile.verifiedUseCases) countsByUseCase[id] += 1;
    } else {
      unknownCount += 1;
    }
  }

  assert.equal(errorCount, 0);
  assert.equal(warningCount, 0);
  assert.equal(classifiedCount + unknownCount, raw.length);
  assert.ok(classifiedCount > 200, `expected >200 classified models from curated bestFor, got ${classifiedCount}`);
  assert.ok(unknownCount > 0, 'models without curated use-case evidence must remain unknown');
  assert.ok(countsByUseCase.coding > 0);
  assert.ok(countsByUseCase.agents > 0);
  assert.ok(countsByUseCase.reasoning > 0);
  assert.ok(countsByUseCase.rag >= 8);
  assert.ok(countsByUseCase.computer_use > 0);
  assert.ok(countsByUseCase.multimodal_understanding > 0);
});
