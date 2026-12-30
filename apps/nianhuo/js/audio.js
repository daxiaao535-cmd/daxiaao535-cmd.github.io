(function (global) {
  'use strict';

  var ctx = null;
  var muted = false;

  function ensureCtx() {
    if (muted) return null;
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
      try {
        ctx.resume();
      } catch (e) {}
    }
    return ctx;
  }

  function playTone(freq, endFreq, duration, type, volume, delay) {
    var ac = ensureCtx();
    if (!ac) return;
    var start = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume || 0.16, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function playNoiseBurst(duration, volume, delay, filterFreq) {
    var ac = ensureCtx();
    if (!ac) return;
    var start = ac.currentTime + (delay || 0);
    var sampleRate = ac.sampleRate || 44100;
    var frameCount = Math.max(1, Math.floor(sampleRate * duration));
    var buffer = ac.createBuffer(1, frameCount, sampleRate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < frameCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (frameCount * 0.35));
    }
    var src = ac.createBufferSource();
    src.buffer = buffer;

    var filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 900, start);
    filter.Q.setValueAtTime(1.2, start);

    var gain = ac.createGain();
    gain.gain.setValueAtTime(volume || 0.14, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  var PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

  var NHAudio = {
    unlock: function () {
      ensureCtx();
    },
    setMuted: function (flag) {
      muted = !!flag;
    },
    isMuted: function () {
      return muted;
    },
    pickup: function () {
      playTone(320, 490, 0.075, 'sine', 0.12, 0);
    },
    rotate: function () {
      playTone(540, 720, 0.055, 'triangle', 0.11, 0);
      playNoiseBurst(0.03, 0.06, 0, 2200);
    },
    snap: function (filledCount) {
      // 厚实木盒归位声 + 上扬五声音阶
      playTone(170, 95, 0.085, 'triangle', 0.18, 0);
      playNoiseBurst(0.045, 0.09, 0, 620);
      var note = PENTATONIC[(filledCount || 0) % PENTATONIC.length];
      playTone(note, note * 1.01, 0.17, 'sine', 0.13, 0.02);
    },
    remove: function () {
      playTone(420, 260, 0.075, 'sine', 0.1, 0);
    },
    invalid: function () {
      playTone(185, 125, 0.11, 'sawtooth', 0.07, 0);
    },
    hint: function () {
      playTone(659.25, 659.25, 0.12, 'sine', 0.12, 0);
      playTone(880.0, 880.0, 0.16, 'sine', 0.13, 0.09);
      playTone(1046.5, 1046.5, 0.22, 'triangle', 0.14, 0.18);
    },
    win: function () {
      // 后备箱砰地关严 + 喜庆国风五声凯旋 + 烟花绽放
      playTone(140, 58, 0.16, 'triangle', 0.24, 0);
      playNoiseBurst(0.12, 0.18, 0, 320);
      var notes = [523.25, 659.25, 783.99, 880.0, 1046.5];
      var i;
      for (i = 0; i < notes.length; i += 1) {
        playTone(notes[i], notes[i], 0.22, 'triangle', 0.14, 0.14 + i * 0.085);
      }
      playNoiseBurst(0.14, 0.1, 0.56, 2600);
      playNoiseBurst(0.12, 0.08, 0.72, 3200);
    }
  };

  global.NHAudio = NHAudio;
}(window));
