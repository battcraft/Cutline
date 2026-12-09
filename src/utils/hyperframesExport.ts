import { SKILLS_CATALOG } from '../data/skillsCatalog';
import type { ProductionPlan } from '../types/studio';

export function buildHyperFramesHtml(plan: ProductionPlan): string {
  const dims =
    plan.aspectRatio === '9:16'
      ? { w: 720, h: 1280 }
      : plan.aspectRatio === '1:1'
        ? { w: 960, h: 960 }
        : { w: 1280, h: 720 };

  const serializedPlan = JSON.stringify(plan, null, 2);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(plan.projectTitle)} — HyperFrames Composition</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0b0d11;
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding: 24px;
    }
    canvas {
      max-width: 100%;
      max-height: 80vh;
      border: 1px solid #262b36;
      background: #0b0d11;
    }
    .controls {
      display: flex;
      gap: 12px;
      align-items: center;
      font-size: 13px;
      color: #94a3b8;
    }
    button {
      background: #2563eb;
      color: #fff;
      border: none;
      padding: 8px 16px;
      border-radius: 6px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <canvas id="stage" width="${dims.w}" height="${dims.h}"></canvas>
  <div class="controls">
    <button id="toggle">Pause</button>
    <button id="reverse">Reverse</button>
    <span id="timecode">00:00.0</span>
  </div>
  <script>
    const PLAN = ${serializedPlan};
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    const total = PLAN.beats.reduce((s, b) => s + b.durationSec, 0) || 1;
    let time = 0, playing = true, reversed = false, last = performance.now();

    document.getElementById('toggle').onclick = (e) => {
      playing = !playing;
      e.target.textContent = playing ? 'Pause' : 'Play';
    };
    document.getElementById('reverse').onclick = (e) => {
      reversed = !reversed;
      e.target.textContent = reversed ? 'Forward' : 'Reverse';
    };

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing) {
        time += reversed ? -dt : dt;
        if (time > total) time = 0;
        if (time < 0) time = total;
      }
      let acc = 0, beat = PLAN.beats[0], localT = 0;
      for (const b of PLAN.beats) {
        if (time >= acc && time <= acc + b.durationSec) {
          beat = b; localT = (time - acc) / Math.max(0.1, b.durationSec); break;
        }
        acc += b.durationSec;
      }
      ctx.fillStyle = beat.bgHex || '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const scale = 1 + Math.sin(localT * Math.PI) * 0.05;
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(scale, scale);
      ctx.fillStyle = beat.accentHex || '#3b82f6';
      ctx.fillRect(-canvas.width * 0.34, -130, 80, 4);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 54px system-ui, sans-serif';
      ctx.fillText(beat.onScreenText || beat.title, -canvas.width * 0.34, -40);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '400 24px system-ui, sans-serif';
      ctx.fillText(beat.kicker + ' — ' + beat.shotRecipe, -canvas.width * 0.34, 24);
      ctx.restore();

      document.getElementById('timecode').textContent = time.toFixed(1) + 's / ' + total.toFixed(1) + 's';
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  </script>
</body>
</html>`;
}

export function buildInstallShellScript(selectedSkillIds: string[], licenseScope: 'personal' | 'commercial'): string {
  const skills = SKILLS_CATALOG.filter((s) => selectedSkillIds.includes(s.id));
  const lines = [
    '#!/usr/bin/env bash',
    '# Cutline Studio — Selected Open-Source Video Skill Bundle',
    `# License context: ${licenseScope}`,
    'set -euo pipefail',
    'mkdir -p ./video-skills && cd ./video-skills',
    '',
  ];

  for (const skill of skills) {
    if (skill.licenseWarning) {
      lines.push(`# WARNING (${skill.name}): ${skill.licenseWarning}`);
    }
    if (skill.verdict === 'skip' || skill.verdict === 'degraded') {
      lines.push(`# BENCHMARK NOTE (${skill.name}): ${skill.benchmarkNote ?? 'Low delta'}`);
    }
    lines.push(`echo "Installing ${skill.name} (${skill.repoSlug})..."`);
    lines.push(`${skill.installCommand} || true`);
    lines.push('');
  }

  return lines.join('\n');
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
