import type { UiStrings } from './types.js';

export const es: UiStrings = {
  openChat: 'Pregunta a la IA sobre {name}',
  openChatGeneric: 'Pregunta a la IA',
  closeChat: 'Cerrar chat',
  title: 'Pregunta sobre {name}',
  greeting:
    'Hola, soy el asistente de IA de {name}. Pregúntame por su experiencia, proyectos o habilidades. Solo uso lo publicado en esta web.',
  suggestionsLabel: 'Preguntas sugeridas',
  inputLabel: 'Tu pregunta',
  inputPlaceholder: 'Escribe tu pregunta…',
  send: 'Enviar',
  newConversation: 'Empezar una conversación nueva',
  contact: 'Contactar con {name}',
  typing: 'El asistente está escribiendo…',
  disclaimer: 'Respuestas generadas por IA. Pueden contener errores.',
  charsLeft: 'Quedan {count} caracteres',
  retry: 'Reintentar',
  truncated: 'La respuesta se ha acortado. Pide más detalle si lo necesitas.',
  you: 'Tú',
  assistant: 'Asistente',
  errors: {
    offline: 'Parece que no tienes conexión. Compruébala y vuelve a intentarlo.',
    network: 'No se ha podido contactar con el asistente. Vuelve a intentarlo.',
    rateLimited: 'Has enviado muchos mensajes. Vuelve a intentarlo dentro de {minutes} min.',
    unavailable: 'El asistente no está disponible en este momento. Inténtalo de nuevo en un rato.',
    generic: 'Algo ha fallado. Vuelve a intentarlo.',
    config: 'No se ha podido cargar el asistente. Inténtalo más tarde.',
  },
};
