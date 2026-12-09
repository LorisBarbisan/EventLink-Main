import { describe, expect, it, vi, beforeEach } from "vitest";

const getUser = vi.fn();
const isUserDeleted = vi.fn();
const canSendMessageToUser = vi.fn();
const getOrCreateConversation = vi.fn();
const sendMessage = vi.fn();
const createNotification = vi.fn();

vi.mock("server/storage", () => ({
  storage: {
    getUser,
    isUserDeleted,
    canSendMessageToUser,
    getOrCreateConversation,
    sendMessage,
    createNotification,
  },
}));

process.env.SESSION_SECRET ??= "test-secret";
process.env.JWT_SECRET ??= "test-secret";
process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

const { feedbackReplyMessage, postFeedbackReplyAsMessage } = await import(
  "./feedback-message.service"
);

describe("feedbackReplyMessage", () => {
  it("quotes the feedback, then the reply", () => {
    expect(feedbackReplyMessage("The calendar  is\nslow", " Thanks, fixed. ")).toBe(
      "About your feedback: “The calendar is slow”\n\nThanks, fixed."
    );
  });

  it("shortens long feedback", () => {
    const out = feedbackReplyMessage("x".repeat(300), "ok");
    expect(out.startsWith(`About your feedback: “${"x".repeat(117)}…”`)).toBe(true);
  });

  it("is just the reply when there's no feedback text", () => {
    expect(feedbackReplyMessage("  ", "ok")).toBe("ok");
  });
});

describe("postFeedbackReplyAsMessage", () => {
  const input = { adminId: 1, feedbackUserId: 18, feedbackText: "Bug", response: "Fixed" };

  beforeEach(() => {
    for (const f of [
      getUser,
      isUserDeleted,
      canSendMessageToUser,
      getOrCreateConversation,
      sendMessage,
      createNotification,
    ])
      f.mockReset();
    getUser.mockResolvedValue({ id: 18, role: "freelancer" });
    isUserDeleted.mockResolvedValue(false);
    canSendMessageToUser.mockResolvedValue({ canSend: true });
    getOrCreateConversation.mockResolvedValue({ id: 77 });
    sendMessage.mockResolvedValue({ id: 500 });
    createNotification.mockResolvedValue({});
  });

  it("posts the reply in a conversation from the admin and notifies the user", async () => {
    expect(await postFeedbackReplyAsMessage(input)).toBe(77);
    expect(getOrCreateConversation).toHaveBeenCalledWith(1, 18, "support");
    expect(sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ conversation_id: 77, sender_id: 1, is_system_message: false })
    );
    expect(createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 18,
        type: "new_message",
        action_url: "/dashboard?tab=messages&conversation=77",
      })
    );
  });

  it("does nothing for anonymous feedback or the admin's own", async () => {
    expect(await postFeedbackReplyAsMessage({ ...input, feedbackUserId: null })).toBeNull();
    expect(await postFeedbackReplyAsMessage({ ...input, feedbackUserId: 1 })).toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("does nothing for a deleted account or one that can't be messaged", async () => {
    isUserDeleted.mockResolvedValueOnce(true);
    expect(await postFeedbackReplyAsMessage(input)).toBeNull();
    canSendMessageToUser.mockResolvedValueOnce({ canSend: false, error: "blocked" });
    expect(await postFeedbackReplyAsMessage(input)).toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("never throws, so the email reply still goes out", async () => {
    getOrCreateConversation.mockRejectedValueOnce(new Error("db down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await postFeedbackReplyAsMessage(input)).toBeNull();
    spy.mockRestore();
  });
});

describe("support topics", () => {
  it("labels a contact reply as about their message", () => {
    expect(feedbackReplyMessage("Can I change my email?", "Yes", "contact")).toBe(
      "About your message: “Can I change my email?”\n\nYes"
    );
  });
});
