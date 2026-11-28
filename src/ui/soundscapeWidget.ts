import { SOUNDSCAPE_PRESETS, soundscapes, type SoundscapePreset } from '../core/soundscapes';
import { esc } from '../core/utils';
import { panel } from './helpers';

let rafId: number | null = null;

export function renderSoundscapePanel(): string {
  const active = soundscapes.preset;
  const playing = soundscapes.playing;
  const volPct = Math.round(soundscapes.volume * 100);

  return panel(
    'Procedural ambient soundscapes',
    `<div class="soundscape-deck">
      <div class="soundscape-head">
        <div>
          <span class="meta">Synthesized in real time via Web Audio API · 0 KB audio files</span>
        </div>
        <button type="button" class="button ${playing ? '' : 'primary'}" data-action="sound-toggle">
          ${playing ? '■ Stop audio' : '▶ Play soundscape'}
        </button>
      </div>
      <canvas id="soundscapeCanvas" class="soundscape-canvas" width="520" height="58" aria-label="Live audio waveform visualizer"></canvas>
      <div class="soundscape-presets">
        ${SOUNDSCAPE_PRESETS.map(
          (p) => `<button type="button" class="sound-preset ${active === p.id ? 'selected' : ''}" data-action="sound-preset" data-preset="${p.id}">
            <b>${esc(p.name)}</b>
            <small>${esc(p.subtitle)}</small>
          </button>`
        ).join('')}
      </div>
      <label class="sound-volume">
        <span>Master volume</span>
        <input id="soundVolumeSlider" type="range" min="0" max="100" value="${volPct}" aria-label="Soundscape volume">
        <span id="soundVolumeLabel">${volPct}%</span>
      </label>
    </div>`,
    'Web Audio synthesizer'
  );
}

export function bindSoundscapeWidget(): void {
  const slider = document.getElementById('soundVolumeSlider') as HTMLInputElement | null;
  const label = document.getElementById('soundVolumeLabel');
  if (slider) {
    slider.oninput = () => {
      const pct = Number(slider.value);
      soundscapes.setVolume(pct / 100);
      if (label) label.textContent = `${pct}%`;
    };
  }

  startWaveformLoop();
}

export function handleSoundscapeAction(action: string, el: HTMLElement, onRerender: () => void): boolean {
  if (action === 'sound-toggle') {
    soundscapes.toggle();
    onRerender();
    return true;
  }
  if (action === 'sound-stop') {
    soundscapes.stop();
    onRerender();
    return true;
  }
  if (action === 'sound-preset') {
    const preset = el.dataset.preset as SoundscapePreset | undefined;
    if (preset) {
      soundscapes.setPreset(preset);
      if (!soundscapes.playing) {
        soundscapes.start(preset);
      }
      onRerender();
    }
    return true;
  }
  return false;
}

function startWaveformLoop(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  const canvas = document.getElementById('soundscapeCanvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const draw = () => {
    if (!document.getElementById('soundscapeCanvas')) {
      rafId = null;
      return;
    }

    const styles = getComputedStyle(document.body);
    const accent = styles.getPropertyValue('--accent-2').trim() || '#d1b277';
    const line = styles.getPropertyValue('--line').trim() || 'rgba(255,255,255,0.12)';
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Center baseline
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const data = soundscapes.getWaveformSample();
    if (data && soundscapes.playing) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      const slice = w / data.length;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        const y = h / 2 + v * (h * 0.44);
        const x = i * slice;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      rafId = requestAnimationFrame(draw);
    } else {
      rafId = null;
    }
  };

  draw();
}
