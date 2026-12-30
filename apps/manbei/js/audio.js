(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e2) {}
    }
    return ctx;
  }

  function tone(freq, startOffset, duration, type, peakGain, endFreq) {
    var c = ensureCtx();
    if (!c) return;
    try {
      var now = c.currentTime + (startOffset || 0);
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peakGain || 0.12, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (e) {}
  }

  var MBAudio = {
    setEnabled: function (flag) {
      enabled = !!flag;
    },
    isEnabled: function () {
      return enabled;
    },
    playSelect: function () {
      // 清脆玻璃杯轻碰声
      tone(1046, 0, 0.08, 'sine', 0.09, 1318);
      tone(2093, 0.01, 0.06, 'triangle', 0.04, 2400);
    },
    playCancel: function () {
      tone(587, 0, 0.07, 'sine', 0.06, 440);
    },
    playPour: function (count) {
      // 丝滑倒水气泡滑音
      var steps = Math.max(1, Math.min(4, count || 1));
      var i;
      for (i = 0; i < steps; i += 1) {
        var base = 420 + i * 75;
        tone(base, i * 0.065, 0.11, 'sine', 0.085, base + 190);
        tone(base * 1.5, i * 0.065 + 0.025, 0.06, 'triangle', 0.03, base * 1.8);
      }
    },
    playCupDone: function () {
      // 凑满一杯的温柔风铃和弦
      tone(523.25, 0.00, 0.22, 'sine', 0.10);
      tone(659.25, 0.07, 0.24, 'sine', 0.10);
      tone(783.99, 0.14, 0.26, 'sine', 0.11);
      tone(1046.5, 0.21, 0.36, 'triangle', 0.12);
    },
    playWin: function () {
      // 满杯大吉出杯礼乐
      var notes = [523.25, 659.25, 783.99, 880.0, 1046.5, 1318.5];
      var i;
      for (i = 0; i < notes.length; i += 1) {
        tone(notes[i], i * 0.08, 0.38, i % 2 === 0 ? 'sine' : 'triangle', 0.10);
      }
    },
    playInvalid: function () {
      tone(240, 0, 0.09, 'triangle', 0.07, 190);
    }
  };

  global.MBAudio = MBAudio;
}(window));
