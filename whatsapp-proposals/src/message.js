const MEDIA = {
  ptt: 'voice note',
  audio: 'audio file',
  image: 'image',
  video: 'video',
  document: 'document',
  location: 'location',
  vcard: 'contact card',
  multi_vcard: 'contact cards',
  order: 'catalog order',
  product: 'catalog product',
};

/** One-to-one chats only: no groups, status updates, broadcasts or channels. */
export const isClientChat = (chatId) => /@(c\.us|lid)$/.test(chatId ?? '');

/** Convert a whatsapp-web.js message to the stored form, or null if it has nothing to analyze. */
export function toStored(msg) {
  const media = MEDIA[msg.type];
  if (!media && msg.type !== 'chat') return null;
  // Contact cards and locations put raw data in the body, so only the label is useful.
  const body = ['vcard', 'multi_vcard', 'location'].includes(msg.type) ? '' : (msg.body ?? '').trim();
  const text = [media && `[${media}, open WhatsApp to see it]`, body].filter(Boolean).join(' ');
  return text ? { id: msg.id._serialized, fromMe: msg.fromMe, time: msg.timestamp, text } : null;
}
