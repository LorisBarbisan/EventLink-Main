import { storage } from "../../storage";

export type SupportTopic = "feedback" | "contact";

/** What the user sees in Messages: which feedback or message this answers, then the reply. */
export function feedbackReplyMessage(
  feedbackText: string,
  response: string,
  topic: SupportTopic = "feedback"
): string {
  const flat = feedbackText.replace(/\s+/g, " ").trim();
  const quote = flat.length > 120 ? `${flat.slice(0, 117).trimEnd()}…` : flat;
  const about = topic === "contact" ? "About your message" : "About your feedback";
  return quote ? `${about}: “${quote}”\n\n${response.trim()}` : response.trim();
}

/**
 * Post an admin's reply to feedback or a contact message as an in-app message
 * from the admin's account, in that user's support thread — kept apart from
 * broadcasts — so the user can answer in Messages and the admin sees it in
 * the admin dashboard's Messages tab. Only for someone who has an account.
 * Returns the conversation id, or null when nothing was posted. Never throws:
 * the email reply still goes out if this fails.
 */
export async function postFeedbackReplyAsMessage(input: {
  adminId: number;
  feedbackUserId: number | null | undefined;
  feedbackText: string;
  response: string;
  topic?: SupportTopic;
}): Promise<number | null> {
  const { adminId, feedbackUserId, feedbackText, response, topic = "feedback" } = input;
  if (!feedbackUserId || feedbackUserId === adminId) return null;
  try {
    const recipient = await storage.getUser(feedbackUserId);
    if (!recipient || (await storage.isUserDeleted(feedbackUserId))) return null;
    const allowed = await storage.canSendMessageToUser(adminId, feedbackUserId);
    if (!allowed.canSend) return null;

    const conversation = await storage.getOrCreateConversation(adminId, feedbackUserId, "support");
    const message = await storage.sendMessage({
      conversation_id: conversation.id,
      sender_id: adminId,
      content: feedbackReplyMessage(feedbackText, response, topic),
      is_read: false,
      is_system_message: false,
    });

    await storage.createNotification({
      user_id: feedbackUserId,
      type: "new_message",
      title: "New Message",
      message: "You have a new message from EventLink Team",
      related_entity_type: "message",
      related_entity_id: message.id,
      action_url: `/dashboard?tab=messages&conversation=${conversation.id}`,
      metadata: JSON.stringify({ sender_id: adminId, conversation_id: conversation.id }),
    });
    return conversation.id;
  } catch (err) {
    console.error("Posting the support reply as a message failed (email still sent):", err);
    return null;
  }
}
