import type { UiStrings } from './types.js';

export const ko: UiStrings = {
  openChat: 'AI에게 질문하기: {name}',
  openChatGeneric: 'AI에게 질문하기',
  closeChat: '채팅 닫기',
  title: '{name}에 대해 질문하기',
  greeting:
    '안녕하세요. {name}의 AI 어시스턴트입니다. 경력, 프로젝트, 기술에 대해 물어보세요. 이 사이트에 공개된 내용으로만 답변해 드립니다.',
  suggestionsLabel: '추천 질문',
  inputLabel: '질문',
  inputPlaceholder: '질문을 입력하세요…',
  send: '보내기',
  newConversation: '새 대화 시작',
  contact: '{name}에게 연락하기',
  typing: '어시스턴트가 입력 중입니다…',
  disclaimer: 'AI가 생성한 답변입니다. 오류가 있을 수 있습니다.',
  charsLeft: '{count}자 남음',
  retry: '다시 시도',
  truncated: '답변이 줄여졌습니다. 더 자세한 내용이 필요하면 물어보세요.',
  you: '나',
  assistant: '어시스턴트',
  errors: {
    offline: '오프라인 상태인 것 같습니다. 연결을 확인한 후 다시 시도해 주세요.',
    network: '어시스턴트에 연결할 수 없습니다. 다시 시도해 주세요.',
    rateLimited: '메시지를 너무 많이 보냈습니다. {minutes}분 후에 다시 시도해 주세요.',
    unavailable: '어시스턴트를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    generic: '문제가 발생했습니다. 다시 시도해 주세요.',
    config: '어시스턴트를 불러올 수 없습니다. 나중에 다시 시도해 주세요.',
  },
};
