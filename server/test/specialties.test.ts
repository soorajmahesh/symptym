// Free, offline checks that routing, doctors and protocols agree.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SPECIALTIES as APP } from '../../lib/specialties.ts';
import { SPECIALTIES as SERVER } from '../src/specialties.ts';

test('app and server specialty lists match', () => assert.deepEqual([...APP], [...SERVER]));

// For testing there's one placeholder doctor who takes whatever specialty
// triage picks (lib/care.ts pickDoctor). Read as text: mockData uses React
// Native require() for the photo.
const care = readFileSync(new URL('../../lib/care.ts', import.meta.url), 'utf8');

test('the test doctor takes the specialty triage picks', () => {
  assert.match(care, /return \{ \.\.\.testDoctor, specialty \};/);
});

test('protocol "Route to" lines only name allowed specialties', () => {
  const dir = new URL('../src/protocols/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => /^\d\d-/.test(f) && !f.startsWith('00') && !f.startsWith('90'))) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    const line = text.split('\n').find(l => l.startsWith('Route to:'));
    assert.ok(line, `${f} has no Route to line`);
    const named = SERVER.filter(s => line.includes(s));
    assert.ok(named.length > 0, `${f} routes to no known specialty`);
  }
});
