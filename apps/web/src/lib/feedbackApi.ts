import { authenticatedGraphqlRequest, readSession } from "./authApi";
import { queryCache } from "./queryCache";

export const feedbackStatuses = {
  NEW: "Новое",
  IN_PROGRESS: "В работе",
  CLOSED: "Закрыто",
} as const;

export type FeedbackKind = "PROBLEM" | "SUGGESTION";
export type FeedbackStatus = keyof typeof feedbackStatuses;

export type FeedbackPhoto = { id: number; name: string };
export type Feedback = {
  id: number;
  kind: FeedbackKind;
  subject: string;
  message: string;
  author: {
    name: string;
    login: string;
    role: string;
    avatarSeed: string | null;
    avatarUrl: string | null;
  };
  createdAt: string;
  status: FeedbackStatus;
  revision: number;
  reply: string | null;
  attachments: FeedbackPhoto[];
};

export type FeedbackPage = {
  items: Feedback[];
  nextCursor: number | null;
  counts?: { new: number; inProgress: number; closed: number } | null;
};

export type FeedbackFilters = {
  kind?: FeedbackKind;
  status?: FeedbackStatus;
  search?: string;
};

const fields = `
  id kind subject message createdAt status revision reply
  author { name login role avatarSeed avatarUrl }
  attachments { id name }
`;

function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.onerror = () =>
      reject(new Error(`Не удалось прочитать ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const feedbackApi = {
  async myList(beforeId: number | null) {
    const result = await authenticatedGraphqlRequest<{
      myFeedbackPage: FeedbackPage;
    }>(
      `query MyFeedbackPage($beforeId: Int) {
        myFeedbackPage(beforeId: $beforeId) { nextCursor items { ${fields} } }
      }`,
      { beforeId },
    );
    return result.myFeedbackPage;
  },

  async adminList(filters: FeedbackFilters, beforeId: number | null) {
    const result = await authenticatedGraphqlRequest<{
      adminFeedbackPage: FeedbackPage;
    }>(
      `query AdminFeedbackPage($beforeId: Int, $kind: FeedbackKind, $status: FeedbackStatus, $search: String) {
        adminFeedbackPage(beforeId: $beforeId, kind: $kind, status: $status, search: $search) {
          nextCursor counts { new inProgress closed } items { ${fields} }
        }
      }`,
      { ...filters, beforeId },
    );
    return result.adminFeedbackPage;
  },

  async detail(id: number, scope: "my" | "admin") {
    const field = scope === "my" ? "myFeedback" : "adminFeedback";
    const result = await authenticatedGraphqlRequest<{ item: Feedback }>(
      `query FeedbackDetail($id: Int!) { item: ${field}(id: $id) { ${fields} } }`,
      { id },
    );
    return result.item;
  },

  async create(
    requestId: string,
    kind: FeedbackKind,
    subject: string,
    message: string,
    files: File[],
    onPhotoUploaded: (count: number) => void,
  ) {
    const session = readSession();
    function requireSameSession() {
      const current = readSession();
      if (!current.signedIn || current.sessionId !== session.sessionId)
        throw new Error("Сессия изменилась. Войдите снова");
    }

    const concurrency = Math.min(3, files.length);
    let nextIndex = 0;
    let completed = 0;
    let aborted = false;
    async function uploadWorker() {
      while (!aborted && nextIndex < files.length) {
        const position = nextIndex++;
        const file = files[position];
        try {
          requireSameSession();
          const imageBase64 = await readPhoto(file);
          if (aborted) return;
          requireSameSession();
          await authenticatedGraphqlRequest(
            `mutation UploadFeedbackPhoto($requestId: UUID!, $position: Int!, $name: String!, $imageBase64: String!) {
              uploadFeedbackPhoto(requestId: $requestId, position: $position, name: $name, imageBase64: $imageBase64)
            }`,
            { requestId, position, name: file.name, imageBase64 },
          );
          if (aborted) return;
          completed += 1;
          onPhotoUploaded(completed);
        } catch (error) {
          aborted = true;
          throw error;
        }
      }
    }
    if (concurrency > 0) {
      await Promise.all(
        Array.from({ length: concurrency }, () => uploadWorker()),
      );
    }
    requireSameSession();
    const result = await authenticatedGraphqlRequest<{
      createFeedback: Feedback;
    }>(
      `mutation CreateFeedback($requestId: UUID!, $kind: FeedbackKind!, $subject: String!, $message: String!, $photoCount: Int!) {
        createFeedback(requestId: $requestId, kind: $kind, subject: $subject, message: $message, photoCount: $photoCount) { ${fields} }
      }`,
      { requestId, kind, subject, message, photoCount: files.length },
    );
    queryCache.invalidate("dashboard:");
    return result.createFeedback;
  },

  async update(
    id: number,
    revision: number,
    status: FeedbackStatus,
    reply: string,
  ) {
    const result = await authenticatedGraphqlRequest<{
      updateFeedback: Feedback;
    }>(
      `mutation UpdateFeedback($id: Int!, $revision: Int!, $status: FeedbackStatus!, $reply: String) {
        updateFeedback(id: $id, revision: $revision, status: $status, reply: $reply) { ${fields} }
      }`,
      { id, revision, status, reply },
    );
    queryCache.invalidate("dashboard:");
    return result.updateFeedback;
  },

  async photo(id: number) {
    const result = await authenticatedGraphqlRequest<{ feedbackPhoto: string }>(
      "query FeedbackPhoto($id: Int!) { feedbackPhoto(id: $id) }",
      { id },
    );
    return `data:image/webp;base64,${result.feedbackPhoto}`;
  },
};
