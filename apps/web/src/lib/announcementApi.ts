import { authenticatedGraphqlRequest, readSession } from "./authApi";

export type Announcement = {
  id: number;
  title: string;
  body: string;
  photoUrl: string | null;
  authorName: string;
  createdAt: string;
};

const fields = "id title body photoUrl authorName createdAt";

export const announcementApi = {
  async list(beforeId?: number) {
    const result = await authenticatedGraphqlRequest<{
      announcements: Announcement[];
    }>(
      `query Announcements($beforeId: Int) {
        announcements(beforeId: $beforeId, take: 21) { ${fields} }
      }`,
      { beforeId: beforeId ?? null },
    );
    return result.announcements;
  },
  async publish(
    title: string,
    body: string,
    requestId: string,
    photo: Blob | null = null,
  ) {
    const { sessionId } = readSession();
    let imageBase64: string | null = null;
    if (photo) {
      if (!photo.size || photo.size > 5 * 1024 * 1024)
        throw new Error("Фото должно быть не больше 5 МБ");
      imageBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Не удалось прочитать фото"));
        reader.onload = () => {
          const result = String(reader.result ?? "");
          const separator = result.indexOf(",");
          if (separator < 0) reject(new Error("Не удалось прочитать фото"));
          else resolve(result.slice(separator + 1));
        };
        reader.readAsDataURL(photo);
      });
    }
    const current = readSession();
    if (current.sessionId !== sessionId || !current.signedIn) {
      const error = new Error(
        "Сессия изменилась. Повторите действие в текущем аккаунте",
      );
      error.name = "SessionChangedError";
      throw error;
    }
    const result = await authenticatedGraphqlRequest<{
      publishAnnouncement: Announcement;
    }>(
      `mutation PublishAnnouncement($title: String!, $body: String!, $requestId: UUID!, $imageBase64: String) {
        publishAnnouncement(title: $title, body: $body, requestId: $requestId, imageBase64: $imageBase64) { ${fields} }
      }`,
      { title, body, requestId, imageBase64 },
    );
    return result.publishAnnouncement;
  },
  async delete(id: number) {
    const result = await authenticatedGraphqlRequest<{
      deleteAnnouncement: boolean;
    }>(
      `mutation DeleteAnnouncement($id: Int!) {
        deleteAnnouncement(id: $id)
      }`,
      { id },
    );
    return result.deleteAnnouncement;
  },
};
