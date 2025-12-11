import { ChatMessage } from '../types';
import { localChatStream } from './localBackend';

export const streamChatResponse = async (
  history: ChatMessage[],
  newMessage: string,
  attachments: { inlineData: { mimeType: string; data: string } }[],
  remoteFileIds: string[] = [], 
  userEmail: string | undefined 
): Promise<ReadableStreamDefaultReader<Uint8Array>> => {
  
  // Transform history for Gemini SDK
  const sdkHistory = history
    .filter(msg => msg.text) // Filter out empty messages
    .map(msg => ({
      role: msg.role,
      parts: [{ text: msg.text }]
    }));

  // Call Local Service directly (Client-Side)
  const stream = await localChatStream(sdkHistory, newMessage, attachments, remoteFileIds);
  
  return stream.getReader();
};