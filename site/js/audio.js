(function (global) {
  'use strict';

  const XmasStudio = (global.XmasStudio = global.XmasStudio || {});

  const TRACKS = [
    {
      id: 'jingle',
      name: '铃儿响叮当',
      tempoMs: 285,
      notes: [
        [659.25, 1], [659.25, 1], [659.25, 2],
        [659.25, 1], [659.25, 1], [659.25, 2],
        [659.25, 1], [783.99, 1], [523.25, 1.5], [587.33, 0.5], [659.25, 3], [0, 1],
        [698.46, 1], [698.46, 1], [698.46, 1.5], [698.46, 0.5],
        [698.46, 1], [659.25, 1], [659.25, 1], [659.25, 0.5], [659.25, 0.5],
        [659.25, 1], [587.33, 1], [587.33, 1], [659.25, 1], [587.33, 2], [783.99, 2],
        [659.25, 1], [659.25, 1], [659.25, 2],
        [659.25, 1], [659.25, 1], [659.25, 2],
        [659.25, 1], [783.99, 1], [523.25, 1.5], [587.33, 0.5], [659.25, 3], [0, 1],
        [698.46, 1], [698.46, 1], [698.46, 1.5], [698.46, 0.5],
        [698.46, 1], [659.25, 1], [659.25, 1], [659.25, 0.5], [659.25, 0.5],
        [783.99, 1], [783.99, 1], [698.46, 1], [587.33, 1], [523.25, 3], [0, 1.5]
      ]
    },
    {
      id: 'silent_night',
      name: '平安夜',
      tempoMs: 410,
      notes: [
        [392.0, 1.5], [440.0, 0.5], [392.0, 1], [329.63, 3],
        [392.0, 1.5], [440.0, 0.5], [392.0, 1], [329.63, 3],
        [587.33, 2], [587.33, 1], [493.88, 3],
        [523.25, 2], [523.25, 1], [392.0, 3],
        [440.0, 2], [440.0, 1], [523.25, 1.5], [493.88, 0.5], [440.0, 1],
        [392.0, 1.5], [440.0, 0.5], [392.0, 1], [329.63, 3],
        [440.0, 2], [440.0, 1], [523.25, 1.5], [493.88, 0.5], [440.0, 1],
        [392.0, 1.5], [440.0, 0.5], [392.0, 1], [329.63, 3],
        [587.33, 2], [587.33, 1], [698.46, 1.5], [587.33, 0.5], [493.88, 1],
        [523.25, 3], [659.25, 3],
        [523.25, 1], [392.0, 1], [329.63, 1], [392.0, 1.5], [349.23, 0.5], [293.66, 1],
        [261.63, 4], [0, 1.5]
      ]
    },
    {
      id: 'we_wish',
      name: '祝你圣诞快乐',
      tempoMs: 300,
      notes: [
        [392.0, 1], [523.25, 1], [523.25, 0.5], [587.33, 0.5], [523.25, 0.5], [493.88, 0.5],
        [440.0, 1], [440.0, 1], [440.0, 1],
        [587.33, 1], [587.33, 0.5], [659.25, 0.5], [587.33, 0.5], [523.25, 0.5],
        [493.88, 1], [392.0, 1], [392.0, 1],
        [659.25, 1], [659.25, 0.5], [698.46, 0.5], [659.25, 0.5], [587.33, 0.5],
        [523.25, 1], [440.0, 1], [392.0, 0.5], [392.0, 0.5],
        [440.0, 1], [587.33, 1], [493.88, 1], [523.25, 2], [0, 0.5],
        [392.0, 1], [523.25, 1], [523.25, 1], [523.25, 1], [493.88, 2],
        [493.88, 1], [523.25, 1], [493.88, 1], [440.0, 1], [392.0, 2],
        [587.33, 1], [659.25, 1], [587.33, 1], [523.25, 1], [783.99, 1], [392.0, 1],
        [392.0, 0.5], [392.0, 0.5], [440.0, 1], [587.33, 1], [493.88, 1], [523.25, 3], [0, 1.5]
      ]
    }
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.sfxEnabled = true;
      this.musicPlaying = false;
      this.musicTimer = null;
      this.currentTrackId = 'jingle';
      this.noteIndex = 0;
    }

    getTracks() {
      return TRACKS;
    }

    getCurrentTrack() {
      return TRACKS.find((t) => t.id === this.currentTrackId) || TRACKS[0];
    }

    setTrack(trackId) {
      if (this.currentTrackId === trackId) return;
      this.currentTrackId = trackId;
      this.noteIndex = 0;
      if (this.musicPlaying) {
        this.stopMusic();
        this.startMusic();
      }
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playBellNote(freq, duration = 0.72, volume = 0.1, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx || !freq) return;
      const now = ctx.currentTime + delay;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      const gain = ctx.createGain();
      const gain2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, now);

      // Music-box metallic tine harmonics
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.0, now);

      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3.01, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      gain2.gain.setValueAtTime(0.0001, now);
      gain2.gain.exponentialRampToValueAtTime(volume * 0.22, now + 0.008);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.42);

      osc1.connect(gain);
      osc2.connect(gain2);
      osc3.connect(gain2);
      gain.connect(ctx.destination);
      gain2.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      osc1.stop(now + duration + 0.05);
      osc2.stop(now + duration + 0.05);
      osc3.stop(now + duration + 0.05);
    }

    playPlaceChime() {
      if (!this.sfxEnabled) return;
      const notes = [783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const base = notes[Math.floor(Math.random() * notes.length)];
      this.playBellNote(base, 0.55, 0.085, 0);
      this.playBellNote(base * 1.5, 0.38, 0.04, 0.045);
    }

    playMagicShimmer() {
      if (!this.sfxEnabled) return;
      const arpeggio = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      arpeggio.forEach((f, idx) => {
        this.playBellNote(f, 0.7, 0.06, idx * 0.05);
      });
    }

    playLightCascade(turningOn = true) {
      if (!this.sfxEnabled) return;
      const seq = turningOn
        ? [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98]
        : [1046.5, 783.99, 523.25, 392];
      seq.forEach((f, idx) => {
        this.playBellNote(f, 0.65, 0.065, idx * 0.055);
      });
    }

    playShakeBells() {
      if (!this.sfxEnabled) return;
      const chimes = [1318.5, 1567.98, 1760, 2093, 1480, 1975.5];
      chimes.forEach((f, idx) => {
        this.playBellNote(f, 0.35, 0.048, idx * 0.045 + Math.random() * 0.02);
      });
    }

    playWishStar() {
      if (!this.sfxEnabled) return;
      const notes = [1046.5, 1318.5, 1567.98, 2093.0];
      notes.forEach((f, i) => this.playBellNote(f, 0.85, 0.055, i * 0.065));
    }

    playSoftPop() {
      if (!this.sfxEnabled) return;
      this.playBellNote(460, 0.14, 0.055, 0);
    }

    toggleMusic() {
      if (this.musicPlaying) {
        this.stopMusic();
        return false;
      }
      this.startMusic();
      return true;
    }

    startMusic() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.musicPlaying = true;
      const scheduleNext = () => {
        if (!this.musicPlaying) return;
        const track = this.getCurrentTrack();
        const [freq, beats] = track.notes[this.noteIndex % track.notes.length];
        this.noteIndex = (this.noteIndex + 1) % track.notes.length;
        const beatMs = track.tempoMs;
        if (freq > 0) {
          this.playBellNote(freq, Math.max(0.65, (beats * beatMs) / 620), 0.072, 0);
          if (this.noteIndex % 3 === 1) {
            this.playBellNote(freq * 0.5, 1.05, 0.028, 0);
          }
        }
        this.musicTimer = setTimeout(scheduleNext, beats * beatMs);
      };
      scheduleNext();
    }

    stopMusic() {
      this.musicPlaying = false;
      if (this.musicTimer) {
        clearTimeout(this.musicTimer);
        this.musicTimer = null;
      }
    }
  }

  XmasStudio.sound = new SoundEngine();
})(window);
