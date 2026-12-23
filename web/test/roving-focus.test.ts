import assert from 'node:assert/strict';
import test from 'node:test';
import { rovingIndex } from '../src/lib/rovingFocus.ts';

test('horizontal axis responds to ArrowLeft/ArrowRight and ignores vertical arrows', () => {
  assert.equal(rovingIndex(4, 1, 'ArrowRight', 'x'), 2);
  assert.equal(rovingIndex(4, 1, 'ArrowLeft', 'x'), 0);
  assert.equal(rovingIndex(4, 1, 'ArrowDown', 'x'), null);
  assert.equal(rovingIndex(4, 1, 'ArrowUp', 'x'), null);
});

test('vertical axis responds to ArrowUp/ArrowDown and ignores horizontal arrows', () => {
  assert.equal(rovingIndex(4, 2, 'ArrowDown', 'y'), 3);
  assert.equal(rovingIndex(4, 2, 'ArrowUp', 'y'), 1);
  assert.equal(rovingIndex(4, 2, 'ArrowLeft', 'y'), null);
  assert.equal(rovingIndex(4, 2, 'ArrowRight', 'y'), null);
});

test('Home and End jump to first and last items on either axis', () => {
  assert.equal(rovingIndex(5, 3, 'Home', 'x'), 0);
  assert.equal(rovingIndex(5, 1, 'End', 'x'), 4);
  assert.equal(rovingIndex(5, 3, 'Home', 'y'), 0);
  assert.equal(rovingIndex(5, 1, 'End', 'y'), 4);
});

test('stops at either end without wrapping around', () => {
  assert.equal(rovingIndex(3, 0, 'ArrowLeft', 'x'), 0);
  assert.equal(rovingIndex(3, 2, 'ArrowRight', 'x'), 2);
  assert.equal(rovingIndex(3, 0, 'ArrowUp', 'y'), 0);
  assert.equal(rovingIndex(3, 2, 'ArrowDown', 'y'), 2);
});

test('entering from current = -1 moves forward to first item and backward to last', () => {
  assert.equal(rovingIndex(3, -1, 'ArrowRight', 'x'), 0);
  assert.equal(rovingIndex(3, -1, 'ArrowDown', 'y'), 0);
  assert.equal(rovingIndex(3, -1, 'ArrowLeft', 'x'), 2);
  assert.equal(rovingIndex(3, -1, 'ArrowUp', 'y'), 2);
  assert.equal(rovingIndex(3, -1, 'Home', 'y'), 0);
  assert.equal(rovingIndex(3, -1, 'End', 'y'), 2);
});

test('empty list and unrelated keys return null', () => {
  assert.equal(rovingIndex(0, 0, 'ArrowDown', 'y'), null);
  assert.equal(rovingIndex(0, -1, 'Home', 'x'), null);
  assert.equal(rovingIndex(-2, 0, 'End', 'y'), null);
  assert.equal(rovingIndex(3, 1, 'Enter', 'x'), null);
  assert.equal(rovingIndex(3, 1, ' ', 'y'), null);
  assert.equal(rovingIndex(3, 1, 'Tab', 'x'), null);
  assert.equal(rovingIndex(3, 1, 'a', 'y'), null);
});
