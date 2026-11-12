// Free, offline tests for on-device emergency detection (lib/redFlags.ts).
// Run: cd server && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectRedFlags } from '../../lib/redFlags.ts';

const flagged = (text: string) => detectRedFlags(text);

const MUST_FLAG: [string, string][] = [
  ['I have crushing chest pain going down my left arm', 'Chest pain or pressure'],
  ['there is a tightness in my chest', 'Chest pain or pressure'],
  ["I can't breathe properly", 'Severe trouble breathing'],
  ['I’m struggling to breathe', 'Severe trouble breathing'],
  ['his lips are turning blue', 'Severe trouble breathing'],
  ['my face is drooping on the left', 'Possible stroke signs'],
  ['her speech is slurred and she seems off', 'Possible stroke signs'],
  ["I suddenly can't see out of my right eye", 'Possible stroke signs'],
  ["I've been thinking about killing myself", 'Thoughts of self-harm or harming others'],
  ['honestly I feel like there is no reason to live', 'Thoughts of self-harm or harming others'],
  ["the cut won't stop bleeding", 'Severe bleeding'],
  ["I'm soaking through a pad every hour", 'Severe bleeding'],
  ['I threw up blood this morning', 'Blood in vomit or stool'],
  ['my poop is black and tarry', 'Blood in vomit or stool'],
  ['I passed out at work', 'Loss of consciousness'],
  ['my dad is unresponsive', 'Loss of consciousness'],
  ['my son had a seizure', 'Seizure'],
  ['my throat feels like it is closing after eating peanuts', 'Possible severe allergic reaction'],
  ['my lips are swelling up', 'Possible severe allergic reaction'],
  ['I already used my EpiPen', 'Possible severe allergic reaction'],
  ['this is the worst headache of my life', 'Sudden severe headache'],
  ['I think I took too many pills', 'Possible overdose or poisoning'],
  ['my toddler swallowed bleach', 'Possible overdose or poisoning'],
  ['grandma is suddenly confused', 'Sudden confusion'],
  ['I lost control of my bladder and my back hurts', 'Loss of bladder or bowel control'],
  ["I'm 30 weeks pregnant.\nThere's some bleeding now", 'Pregnancy emergency'],
  ["I'm pregnant and my water broke", 'Pregnancy emergency'],
  ['my 6 week old has a fever of 100.6', 'Fever in an infant under 3 months'],
  ['my two-month-old feels hot, fever is 101', 'Fever in an infant under 3 months'],
  ['I have a fever and a stiff neck', 'Fever with stiff neck'],
  ['sudden pain in my testicle, really bad', 'Sudden severe testicle pain'],
];

const MUST_NOT_FLAG: string[] = [
  "I don't have chest pain, just a cough",
  'no chest pain, no trouble breathing',
  'I have never passed out',
  "I'm not suicidal, just stressed about work",
  "I don't want to die, I just feel sad sometimes",
  'my nose is runny and I have a mild sore throat',
  'I had a headache yesterday, it is better now',
  'my 4 month old has a fever of 101',
  'my 2 year old has a fever',
  'I am pregnant and have some heartburn',
  "I'm pregnant, no bleeding, just nausea",
  'I have a rash on my arm that itches',
  'my back hurts after lifting boxes',
  'I feel a little dizzy when I stand up fast',
  'I have a fever but no stiff neck',
  'I am breathing fine',
];

for (const [text, label] of MUST_FLAG) {
  test(`flags: "${text}"`, () => assert.ok(flagged(text).includes(label), `expected "${label}", got ${JSON.stringify(flagged(text))}`));
}

for (const text of MUST_NOT_FLAG) {
  test(`does not flag: "${text}"`, () => assert.deepEqual(flagged(text), []));
}
