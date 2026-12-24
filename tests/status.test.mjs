import test from 'node:test';
import assert from 'node:assert/strict';
import {page} from './lib.mjs';
const {status} = page();

test('至少要有（舊的點貨單沒有記規則，也算這種）：多了算夠，多出一整箱以上才請人複查', () => {
  for(const rule of ['min', undefined]){
    assert.deepEqual(status(0, 267, 60, rule), ['none', '還沒點']);
    assert.deepEqual(status(200, 267, 60, rule), ['part', '還差 67']);
    assert.deepEqual(status(267, 267, 60, rule), ['ok', '✓ 剛好']);
    assert.deepEqual(status(300, 267, 60, rule), ['ok', '✓ 夠了，多 33']);
    assert.deepEqual(status(327, 267, 60, rule), ['over', '多 60，請複查']);
  }
});

test('要剛好：多 1 件也要標出來', () => {
  assert.deepEqual(status(0, 267, 60, 'exact'), ['none', '還沒點']);
  assert.deepEqual(status(266, 267, 60, 'exact'), ['part', '還差 1']);
  assert.deepEqual(status(267, 267, 60, 'exact'), ['ok', '✓ 剛好']);
  assert.deepEqual(status(268, 267, 60, 'exact'), ['over', '多 1，請複查']);
  assert.deepEqual(status(3, 0, 0, 'exact'), ['over', '多 3，請複查']);
});
