import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskScore, rankMetric, workloadValue, higherPair } from '../ranking.ts';

test('task ranking requires the selected benchmark', () => {
  const row = { score: 93, co: null, re: 74 };
  assert.equal(taskScore(row, 'Coding'), null);
  assert.equal(taskScore(row, 'Reasoning'), 74);
  assert.equal(taskScore(row, 'ALL'), 93);
});

test('unreported measurements stay last in either sort direction', () => {
  const values = [0, null, 9, null];
  assert.deepEqual([...values].sort((a,b) => rankMetric(a,b,1)), [0,9,null,null]);
  assert.deepEqual([...values].sort((a,b) => rankMetric(a,b,-1)), [9,0,null,null]);
});

test('ties and incomplete comparisons have no winner', () => {
  for (const pair of [[0,0],[80,80],[null,90],[78,null],[null,null]]) {
    assert.equal(higherPair(pair[0],pair[1],'A','B'), null);
  }
  assert.equal(higherPair(0,1,'A','B'), 'B');
});

test('reference workload prices both directions without fabricating free or missing ratios', () => {
  assert.equal(workloadValue(90,1,2),20);
  assert.equal(workloadValue(90,10,1),90 / 35.5);
  assert.equal(workloadValue(90,null,1),null);
  assert.equal(workloadValue(90,0,0),null);
  assert.equal(workloadValue(null,1,2),null);
});
