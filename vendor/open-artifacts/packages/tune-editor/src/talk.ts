// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/**
 * 参数文件的批注：都说整份，在右上「批注」里写、里看，清单的行上没有。线程、卡片、草稿、列表都是 editor-kit 的（和白板、文档同一套）。
 * 以前挂在行上的照整份的列，写明说的是哪几个参数（anchors.ts）。画出来在 TalkView.tsx。
 */
import { createComments, createRestorePoints, localDrafts, watchAgentStatus, WHOLE_ARTIFACT, type CommentsController } from '@openartifactsai/editor-kit';
import type { AgentCapability, CommentsCapability, HistoryCapability } from '@openartifactsai/runtime';
import { toast } from '@openartifactsai/ui';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { aboutOf, joinedDrafts } from './anchors.ts';

export interface TalkLayout {
  agent: { available: boolean; name: string; wakesIdle?: boolean };
}

export interface TalkHost {
  scope: string;
  comments: CommentsCapability;
  agent: AgentCapability | null;
  history: HistoryCapability | null;
  useHistoryAvailable(): boolean;
  preview(n: number): Promise<void> | void;
  openPanel(id: string): void;
  /** 点了批注里的链接。 */
  openLink(href: string): void;
}

export interface Talk {
  readonly comments: CommentsController<string>;
  readonly layout: UseBoundStore<StoreApi<TalkLayout>>;
  stop(): void;
}

export function createTalk(host: TalkHost): Talk {
  const layout = create<TalkLayout>()(() => ({ agent: { available: false, name: '助手' } }));
  const restore = createRestorePoints({
    comments: () => host.comments, history: () => host.history, useHistoryAvailable: host.useHistoryAvailable, preview: host.preview, notify: (message) => toast.add(message),
  });
  const drafts = localDrafts(host.scope);
  const comments: CommentsController<string> = createComments<string>({
    notify: (message) => toast.add(message),
    // 只有整份这一处。
    parse: () => WHOLE_ARTIFACT,
    serialize: () => WHOLE_ARTIFACT,
    wholeArtifact: () => WHOLE_ARTIFACT,
    label: () => '整份参数',
    useTitles: () => (thread) => aboutOf(thread) ?? thread.label,
    canComment: () => true,
    canSendToAgent: () => layout.getState().agent.available,
    agentName: () => layout.getState().agent.name,
    agentWakesIdle: () => layout.getState().agent.wakesIdle,
    useThreadItems: (thread) => restore.useItems(thread, () => comments.store.getState().setActive(null)),
    openPanel: host.openPanel,
    openLink: host.openLink,
    noun: '参数文件',
    // 以前写在行上、没发出去的几句，读回来时合成整份的一句。
    draftStore: () => ({ ...drafts, read: () => joinedDrafts(drafts.read()) }),
  });
  void comments.start(host.comments);
  const stops = [
    () => comments.stop(),
    watchAgentStatus(host.agent, ({ available, name, wakesIdle }) => layout.setState({ agent: { available, name, ...(wakesIdle === undefined ? {} : { wakesIdle }) } })),
  ];
  return {
    comments,
    layout,
    stop() {
      restore.reset();
      for (const stop of stops) stop();
    },
  };
}
