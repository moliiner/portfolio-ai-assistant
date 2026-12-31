import type { UiStrings } from './types.js';

export const ja: UiStrings = {
  openChat: 'AIに質問する：{name}について',
  openChatGeneric: 'AIに質問する',
  closeChat: 'チャットを閉じる',
  title: '{name}について質問する',
  greeting:
    'こんにちは。{name}のAIアシスタントです。職務経験、プロジェクト、スキルについてご質問ください。このサイトに掲載されている内容だけをもとにお答えします。',
  suggestionsLabel: '質問の例',
  inputLabel: '質問',
  inputPlaceholder: '質問を入力してください',
  send: '送信',
  newConversation: '新しい会話を始める',
  contact: '{name}に連絡する',
  typing: 'アシスタントが入力しています…',
  disclaimer: 'AIによる回答です。誤りを含む場合があります。',
  charsLeft: '残り{count}文字',
  retry: '再試行',
  truncated: '回答を途中で省略しました。詳しく知りたい場合は続けてご質問ください。',
  you: 'あなた',
  assistant: 'アシスタント',
  errors: {
    offline: 'オフラインのようです。接続を確認して、もう一度お試しください。',
    network: 'アシスタントに接続できませんでした。もう一度お試しください。',
    rateLimited:
      '短時間に多くのメッセージが送信されました。{minutes}分後にもう一度お試しください。',
    unavailable: '現在アシスタントを利用できません。しばらくしてからもう一度お試しください。',
    generic: '問題が発生しました。もう一度お試しください。',
    config: 'アシスタントを読み込めませんでした。しばらくしてからもう一度お試しください。',
  },
};
