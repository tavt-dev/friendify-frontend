// A shared broadcast cannot carry a viewer-specific `me` flag. Resolve it from the sender.
export const normalizeConversation = (item, currentUserId) => {
  if (!item) return null;
  const participants = item.participants || [];
  const other = participants.find(p => p.userId && String(p.userId) !== String(currentUserId));
  return {
    id: item.id || item.conversationId || item._id,
    conversationName: item.conversationName || `${other?.firstName || ''} ${other?.lastName || ''}`.trim() || other?.username || 'Unknown',
    conversationAvatar: item.conversationAvatar || other?.avatar || null,
    typeConversation: item.typeConversation || item.type || 'DIRECT',
    participants,
    modifiedDate: item.modifiedDate || item.updatedAt || item.lastTimestamp || new Date().toISOString(),
    createdDate: item.createdDate || item.createdAt || new Date().toISOString(),
    unread: item.unreadCount || item.unread || 0,
    lastMessage: item.lastMessage || item.lastMessageText || '',
    lastTimestamp: item.lastTimestamp || item.lastMessageDate || item.modifiedDate || new Date().toISOString(),
    participantId: other?.userId || item.participantId || null,
  };
};

export const normalizeMessage = (item, currentUserId) => {
  if (!item) return null;
  const sender = item.sender || {};
  const senderId = sender.userId || sender.id || item.senderId || item.userId;
  const me = currentUserId && senderId ? String(senderId) === String(currentUserId) : item.me === true;
  return {
    id: item.id || item._id || `m-${Date.now()}-${Math.random()}`,
    conversationId: item.conversationId || null,
    message: item.message ?? item.content ?? item.text ?? '',
    createdDate: item.createdDate ?? item.timestamp ?? item.createdAt ?? new Date().toISOString(),
    eventType: item.eventType || 'CREATED',
    me,
    sender: senderId ? {
      ...sender, id: senderId, userId: senderId,
      avatar: sender.avatar || item.senderAvatar || item.avatar || null,
      name: `${sender.firstName || ''} ${sender.lastName || ''}`.trim() || sender.username || item.senderName || null,
    } : null,
    pending: me && !!item.pending,
    failed: me && !!item.failed,
  };
};

// Replace only the matching optimistic send; fast consecutive sends remain independent.
export const mergeChatMessage = (messages, incoming) => {
  if (incoming.eventType === 'DELETED') return messages.filter(message => message.id !== incoming.id);
  const serverMessage = { ...incoming, pending: false, failed: false };
  const existing = messages.findIndex(message => message.id === incoming.id);
  const pending = incoming.me
    ? messages.findIndex(message => message.me && message.pending && message.message === incoming.message)
    : -1;
  const result = [...messages];
  if (existing >= 0) result[existing] = serverMessage;
  else if (pending >= 0) result[pending] = serverMessage;
  else result.push(serverMessage);
  return result.sort((a, b) => new Date(a.createdDate) - new Date(b.createdDate));
};

// A slow history response must replay events received while the request was in flight.
export const reconcileMessageSnapshot = (snapshot, previous, liveEvents) => {
  let messages = previous.filter(message => message.pending || message.failed);
  for (const message of [...snapshot, ...liveEvents]) messages = mergeChatMessage(messages, message);
  return messages;
};
