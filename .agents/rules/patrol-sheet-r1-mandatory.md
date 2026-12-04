# Mandatory R1 Patrol Sheet Spec Rule

Whenever generating, editing, debugging, or reviewing patrol inspection sheets (점검장표 PPT — 중부적합 / 경부적합) or their web preview (`app/js/ppt-template-engine.js`, `app/js/ppt-generator.js`, `app/js/sheet-layout.js`, or any PPTX generation script):

1. You MUST unconditionally read `.agents/skills/patrol-sheet-r1-spec/SKILL.md` first before making any code or layout changes.
2. When verifying exact EMU/inch coordinates, margins, cell spans, or typography, also reference `.agents/skills/patrol-sheet-r1-spec/references/r1_exact_spec.json`.
3. Never hardcode guessed coordinates or alter fixed R1 font sizes (`24pt/20pt/18pt/17pt/16pt/14pt/12pt/11pt/10pt`), paragraph spacing (`9pt/3pt/6pt`), or template shape IDs away from the R1 specification.
4. Never modify or overwrite the original template files in `템플릿/`.
