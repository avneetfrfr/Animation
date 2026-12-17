import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScenario, DEMO_PROMPTS, QUICK_PROMPTS } from '../src/lib/simulator';

test('fire prompt routes Manager → VFX AI and queues real Luau', () => {
  const scenario = buildScenario('Create a fireball VFX');
  const agents = new Set(scenario.steps.map((s) => s.agent));

  assert.ok(agents.has('manager'), 'manager should open the plan');
  assert.ok(agents.has('vfx'), 'vfx should own the build');
  assert.ok(!agents.has('ui'), 'ui should stay out of a pure VFX request');
  assert.ok(!agents.has('sound'), 'sound should stay out of a pure VFX request');

  assert.equal(scenario.steps[0].type, 'say');
  assert.equal(scenario.steps[0].agent, 'manager');
  const last = scenario.steps[scenario.steps.length - 1];
  assert.equal(last.type, 'say');
  assert.equal(last.agent, 'manager');

  const acts = scenario.steps.filter((s) => s.type === 'act');
  assert.ok(acts.length >= 1, 'at least one Studio action is pushed');
  for (const act of acts) {
    if (act.type !== 'act') continue;
    assert.equal(act.agent, 'vfx');
    assert.ok(act.title.length > 0);
    assert.ok(act.luau.length > 40, 'action carries real Luau source');
  }
});

test('UI prompt routes through UI AI with ScreenGui Luau', () => {
  const scenario = buildScenario('Make a glowing health bar UI');
  const acts = scenario.steps.filter((s) => s.type === 'act');
  assert.ok(acts.length >= 1);
  for (const act of acts) {
    if (act.type !== 'act') continue;
    assert.equal(act.agent, 'ui');
    assert.match(act.luau, /ScreenGui|Frame|TweenService/);
  }
});

test('sound prompt routes through Sound AI with SoundService Luau', () => {
  const scenario = buildScenario('Add coin pickup sound');
  const acts = scenario.steps.filter((s) => s.type === 'act');
  assert.ok(acts.length >= 1);
  for (const act of acts) {
    if (act.type !== 'act') continue;
    assert.equal(act.agent, 'sound');
    assert.match(act.luau, /SoundService|SoundGroup|Sound/);
  }
});

test('multi-domain prompt spreads across every specialist', () => {
  const scenario = buildScenario('Build a glowing health bar UI with fire VFX and a pickup sound');
  const agents = new Set(scenario.steps.filter((s) => s.type === 'act').map((s) => s.agent));
  assert.deepEqual([...agents].sort(), ['sound', 'ui', 'vfx']);
});

test('vague prompt fans out to all three specialists', () => {
  const scenario = buildScenario('Make something cool for my obby');
  const agents = new Set(scenario.steps.filter((s) => s.type === 'act').map((s) => s.agent));
  assert.deepEqual([...agents].sort(), ['sound', 'ui', 'vfx']);
});

test('empty prompt falls back to a default build', () => {
  const scenario = buildScenario('   ');
  assert.ok(scenario.steps.length >= 4);
  assert.equal(scenario.prompt, 'Make a glowing health bar UI');
});

test('preset prompt lists are populated and unique', () => {
  assert.ok(DEMO_PROMPTS.length >= 4);
  assert.ok(QUICK_PROMPTS.length >= 3);
  assert.equal(new Set(DEMO_PROMPTS).size, DEMO_PROMPTS.length);
  assert.ok(QUICK_PROMPTS.includes('Make a glowing health bar UI'));
  assert.ok(QUICK_PROMPTS.includes('Create a fireball VFX'));
  assert.ok(QUICK_PROMPTS.includes('Add coin pickup sound'));
});
