// 说明书 docs/tune/ 里的例子（先不随插件发）：参数文件（SKILL.md）和面板的整个入参（references/tweak-panel.md）。
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = fileURLToPath(new URL('../../docs/tune', import.meta.url));
export const skill = await readFile(join(SKILL_DIR, 'SKILL.md'), 'utf8');
export const guide = await readFile(join(SKILL_DIR, 'references', 'tweak-panel.md'), 'utf8');
const firstJson = (text) => JSON.parse(/```json\n([\s\S]*?)\n```/.exec(text)[1]);
export const params = firstJson(skill);
export const panel = firstJson(guide);
