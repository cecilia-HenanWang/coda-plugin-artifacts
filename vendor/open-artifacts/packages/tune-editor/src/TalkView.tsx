// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/** 批注画出来的部分：全部批注，和开着的那一条的卡片。都是 editor-kit 的。 */
import { AllComments } from '@openartifactsai/editor-kit/react';
import { Toaster, TooltipProvider } from '@openartifactsai/ui';
import type { ReactNode } from 'react';
import { aboutOf } from './anchors.ts';
import type { Talk } from './talk.ts';

const WORDS = { whole: '整份参数', say: '对整份参数说一句' };

export function TalkView({ talk: { comments, layout } }: { talk: Talk }): ReactNode {
  const agent = layout((s) => s.agent);
  return (
    <TooltipProvider>
      <AllComments comments={comments} agent={agent} top={8} bottom="calc(12px + env(safe-area-inset-bottom, 0px))" words={WORDS} note={aboutOf} />
      <Toaster />
    </TooltipProvider>
  );
}
