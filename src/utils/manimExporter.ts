import type { ProductionPlan } from '../types/studio';

export function buildManimPythonScript(plan: ProductionPlan): string {
  const safeTitle = plan.projectTitle.replace(/"/g, '\\"');
  const lines: string[] = [
    '# Cutline Studio — Manim Community Edition (ManimCommunity/manim) Export',
    '# Install locally: pip install manim',
    '# Render preview:  manim -pql scene.py CutlineScene',
    '# Render 1080p60:  manim -pqh scene.py CutlineScene',
    'from manim import *',
    '',
    'class CutlineScene(Scene):',
    '    def construct(self):',
    `        self.camera.background_color = "${plan.beats[0]?.bgHex || '#0B0D11'}"`,
    `        title = Text("${safeTitle}", font_size=36, weight=BOLD)`,
    `        subtitle = Text("${plan.carriedThroughMotif.replace(/"/g, '\\"')}", font_size=20, color=GRAY_B).next_to(title, DOWN)`,
    '        self.play(Write(title), FadeIn(subtitle, shift=UP * 0.2))',
    '        self.wait(1.0)',
    '        self.play(FadeOut(title), FadeOut(subtitle))',
    '',
    '        axes = Axes(x_range=[0, 10, 2], y_range=[-2, 2, 1], x_length=7, y_length=3.4).to_edge(DOWN, buff=0.6)',
    '        axes_labels = axes.get_axis_labels(x_label="t", y_label="y(t)")',
    '',
  ];

  plan.beats.forEach((beat, idx) => {
    const cleanHead = (beat.onScreenText || beat.title).replace(/"/g, '\\"');
    const cleanFocus = beat.visualFocus.replace(/"/g, '\\"');
    const accent = beat.accentHex || '#3B82F6';
    const waitTime = Math.max(0.5, Number((beat.durationSec - 1.4).toFixed(1)));
    const freq = (0.7 + idx * 0.25).toFixed(2);

    lines.push(`        # Beat ${beat.index}: ${beat.title}`);
    lines.push(`        kicker_${idx} = Text("${beat.kicker.replace(/"/g, '\\"')}", font_size=18, color="${accent}").to_edge(UP, buff=0.5).to_edge(LEFT, buff=0.8)`);
    lines.push(`        head_${idx} = Text("${cleanHead}", font_size=34, weight=BOLD).next_to(kicker_${idx}, DOWN, aligned_edge=LEFT)`);
    lines.push(`        note_${idx} = Text("${cleanFocus.slice(0, 68)}", font_size=18, color=GRAY_B).next_to(head_${idx}, DOWN, aligned_edge=LEFT)`);
    lines.push(`        curve_${idx} = axes.plot(lambda x: np.sin(${freq} * x) * np.exp(-0.12 * x) * 1.4, color="${accent}")`);
    lines.push(`        self.play(FadeIn(kicker_${idx}), Write(head_${idx}), FadeIn(note_${idx}), Create(axes), Create(curve_${idx}))`);
    lines.push(`        self.wait(${waitTime})`);
    lines.push(`        self.play(FadeOut(kicker_${idx}), FadeOut(head_${idx}), FadeOut(note_${idx}), FadeOut(curve_${idx}))`);
    lines.push('');
  });

  lines.push('        self.play(FadeOut(axes))');
  return lines.join('\n');
}
