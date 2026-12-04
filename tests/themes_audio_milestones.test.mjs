import test from 'node:test';
import assert from 'node:assert/strict';
import { HAUNTED_THEMES, validateInlineSvg } from '../src/lib/fun-themes.ts';
import { HauntedSoundEngine } from '../src/lib/fun-sound.ts';
import { checkMilestoneCrossing, MILESTONES } from '../src/lib/fun-easter-eggs.ts';

function createMockAudioContext() {
  const createdNodes = [];
  const disconnectedNodes = new Set();

  function makeParam() {
    return {
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
    };
  }

  function makeNode(extra = {}) {
    const node = {
      connect(dest) {
        return dest;
      },
      disconnect() {
        disconnectedNodes.add(node);
      },
      ...extra,
    };
    createdNodes.push(node);
    return node;
  }

  const ctx = {
    currentTime: 10,
    sampleRate: 44100,
    state: 'suspended',
    destination: makeNode(),
    async resume() {
      ctx.state = 'running';
    },
    async close() {
      ctx.state = 'closed';
    },
    createGain() {
      return makeNode({ gain: makeParam() });
    },
    createOscillator() {
      const osc = makeNode({
        type: 'sine',
        frequency: makeParam(),
        detune: makeParam(),
        onended: null,
        start() {},
        stop() {
          if (typeof osc.onended === 'function') osc.onended();
        },
      });
      return osc;
    },
    createBiquadFilter() {
      return makeNode({ type: 'lowpass', frequency: makeParam(), Q: makeParam() });
    },
    createDelay() {
      return makeNode({ delayTime: makeParam() });
    },
    createBuffer(_ch, len) {
      const arr = new Float32Array(len);
      return { getChannelData: () => arr };
    },
    createBufferSource() {
      const src = makeNode({
        buffer: null,
        loop: false,
        onended: null,
        start() {},
        stop() {
          if (typeof src.onended === 'function') src.onended();
        },
      });
      return src;
    },
    _stats: { createdNodes, disconnectedNodes },
  };

  return ctx;
}

test('fun-themes: 4 flagship themes have valid bilingual metadata, unique behaviours, and safe inline SVGs', () => {
  assert.equal(HAUNTED_THEMES.length, 4);
  const behaviours = new Set();
  for (const theme of HAUNTED_THEMES) {
    assert.ok(theme.id.length > 0);
    assert.ok(theme.name.en && theme.name.zh);
    assert.ok(theme.floatTexts.en.length >= 4 && theme.floatTexts.zh.length >= 4);
    assert.equal(validateInlineSvg(theme.svgFallback), true);
    behaviours.add(theme.behaviour);
  }
  assert.equal(behaviours.size, 4);
  assert.equal(validateInlineSvg('<svg><script>alert(1)</script></svg>'), false);
  assert.equal(validateInlineSvg('<svg onclick="x()"></svg>'), false);
});

test('fun-sound: synthesizes all 8 theme sound recipes plus milestone and cooldown without external audio', () => {
  const mockCtx = createMockAudioContext();
  const engine = new HauntedSoundEngine(() => mockCtx);

  for (const theme of HAUNTED_THEMES) {
    assert.equal(engine.playThemeClick(theme.soundProfile, 1, 0), true);
    assert.equal(engine.playThemeClick(theme.soundProfile, 12, 1), true);
  }
  assert.equal(engine.playMilestoneChime(666), true);
  assert.equal(engine.playCooldownBuzz(), true);

  // Master + destination remain connected; all temporary nodes should disconnect on stop
  assert.ok(mockCtx._stats.createdNodes.length > 20);
  assert.ok(mockCtx._stats.disconnectedNodes.size >= mockCtx._stats.createdNodes.length - 2);

  engine.setMuted(true);
  assert.equal(engine.playThemeClick('ghost-cat', 1, 0), false);
  engine.dispose();
});

test('fun-easter-eggs: milestone crossing triggers accurately and picks highest crossed value', () => {
  assert.deepEqual([...MILESTONES], [520, 666, 888, 1314, 9999]);
  assert.equal(checkMilestoneCrossing(0, 0), null);
  assert.equal(checkMilestoneCrossing(519, 519), null);
  assert.equal(checkMilestoneCrossing(519, 520), 520);
  assert.equal(checkMilestoneCrossing(665, 666), 666);
  assert.equal(checkMilestoneCrossing(500, 900), 888);
  assert.equal(checkMilestoneCrossing(666, 667), null);
  assert.equal(checkMilestoneCrossing(9998, 9999), 9999);
});
