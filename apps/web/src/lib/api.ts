const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
const explicitGraphqlUrl = process.env.NEXT_PUBLIC_GRAPHQL_URL?.trim();

function resolveGraphqlUrl() {
  if (explicitGraphqlUrl) {
    return explicitGraphqlUrl;
  }

  if (!apiBaseUrl) {
    throw new Error(
      "Не задан NEXT_PUBLIC_API_URL или NEXT_PUBLIC_GRAPHQL_URL для GraphQL API",
    );
  }

  return apiBaseUrl.endsWith("/graphql") ? apiBaseUrl : `${apiBaseUrl}/graphql`;
}

const graphqlUrl = resolveGraphqlUrl();

export function getApiResourceUrl(path: string): string {
  return new URL(path, graphqlUrl).href;
}

export function getApiImageUrl(path: string, width?: number): string {
  if (path.startsWith("blob:") || path.startsWith("data:")) {
    return path;
  }
  const url = new URL(path, graphqlUrl);
  if (width && width > 0) {
    url.searchParams.set("w", String(width));
  }
  return url.href;
}

export function getApiImageSrcSet(
  path: string,
  widths: readonly number[],
  fullWidth?: number,
): string {
  if (path.startsWith("blob:") || path.startsWith("data:")) {
    return "";
  }
  const entries = widths.map((w) => `${getApiImageUrl(path, w)} ${w}w`);
  if (fullWidth && fullWidth > 0) {
    entries.push(`${getApiResourceUrl(path)} ${fullWidth}w`);
  }
  return entries.join(", ");
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function graphqlNumericEnumLiteral(
  value: number,
  fallback: number,
): string {
  return Number.isFinite(value) ? String(value) : String(fallback);
}

export function graphqlNamedEnumLiteral(
  value: string | undefined,
  fallback: string,
): string {
  const normalized = value?.trim();
  return normalized ? normalized : fallback;
}

type GraphqlResponse<T> = {
  data?: T;
  errors?: Array<{
    message?: string;
    extensions?: Record<string, unknown>;
  }>;
};

type GraphqlOptions = RequestInit & {
  token?: string;
};

export async function graphqlRequest<TData>(
  query: string,
  variables?: Record<string, unknown>,
  options?: GraphqlOptions,
): Promise<TData> {
  const response = await fetch(graphqlUrl, {
    method: "POST",
    // The refresh token is an HttpOnly cookie of the API. It is sent with every request
    // and read only by the refreshToken mutation; login and logout set and remove it.
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: JSON.stringify({
      query,
      variables: variables ?? {},
    }),
  });

  let payload: GraphqlResponse<TData> | null = null;

  try {
    payload = (await response.json()) as GraphqlResponse<TData>;
  } catch {
    if (!response.ok) {
      throw new ApiError(
        response.status,
        `Ошибка ${response.status}: ${response.statusText}`,
      );
    }

    throw new ApiError(response.status, "GraphQL API вернул некорректный JSON");
  }

  if (!response.ok || payload.errors?.length) {
    const message =
      payload.errors
        ?.map((error) => error.message)
        .filter(Boolean)
        .join("\n") || `Ошибка ${response.status}: ${response.statusText}`;

    throw new ApiError(response.status, message, payload.errors);
  }

  if (!payload.data) {
    throw new ApiError(response.status, "GraphQL API не вернул данные");
  }

  return payload.data;
}
