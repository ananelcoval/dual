
/* ==================================================
   DUAL
   Hosting Engine — GitHub Provider
   Version 1.2.0
================================================== */

import {
  registerConnectivityProvider,
  unregisterConnectivityProvider,
  verifyProvider,
  runRemoteOperation,
  getConnectionMode,
  CONNECTION_MODES
} from "../../core/connectivity.js";

const API_URL = "https://api.github.com";
const API_VERSION = "2022-11-28";

const connections = new Map();

/* ==================================================
   Errors
================================================== */

export class GitHubProviderError extends Error {

  constructor(message, code, status = 0) {

    super(message);

    this.name = "GitHubProviderError";
    this.code = code;
    this.status = status;

  }

}

function fail(message, code, status = 0) {

  return new GitHubProviderError(
    message,
    code,
    status
  );

}

/* ==================================================
   Validation
================================================== */

function normalizeStorage(storage) {

  const id = String(storage?.id || "").trim();
  const owner = String(storage?.owner || "").trim();
  const repository = String(
    storage?.repository || ""
  ).trim();

  const branch = String(
    storage?.branch || "main"
  ).trim();

  if (!/^[a-z][a-z0-9-]{0,63}$/.test(id)) {

    throw fail(
      "Некорректный ID хранилища.",
      "INVALID_STORAGE_ID"
    );

  }

  if (!/^[a-zA-Z0-9-]+$/.test(owner)) {

    throw fail(
      "Некорректный владелец репозитория.",
      "INVALID_OWNER"
    );

  }

  if (!/^[a-zA-Z0-9_.-]+$/.test(repository)) {

    throw fail(
      "Некорректное имя репозитория.",
      "INVALID_REPOSITORY"
    );

  }

  if (!branch || /[\r\n]/.test(branch)) {

    throw fail(
      "Некорректная ветка.",
      "INVALID_BRANCH"
    );

  }

  if (!["public", "private"].includes(
    storage.visibility
  )) {

    throw fail(
      "Необходимо указать видимость хранилища.",
      "INVALID_VISIBILITY"
    );

  }

  if (!["media", "data"].includes(storage.purpose)) {

    throw fail(
      "Необходимо указать назначение хранилища.",
      "INVALID_PURPOSE"
    );

  }

  return Object.freeze({
    id,
    owner,
    repository,
    branch,
    visibility: storage.visibility,
    purpose: storage.purpose,
    writable: storage.writable === true
  });

}

function normalizePath(path) {

  const value = String(path || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");

  const parts = value.split("/");

  if (
    !value ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value) ||
    parts.some(part =>
      !part ||
      part === "." ||
      part === ".."
    )
  ) {

    throw fail(
      "Некорректный путь к файлу.",
      "INVALID_PATH"
    );

  }

  return value;

}

function encodePath(path) {

  return normalizePath(path)
    .split("/")
    .map(encodeURIComponent)
    .join("/");

}

function validateWritePath(storage, path) {

  const normalized = normalizePath(path);

  if (!storage.writable) {

    throw fail(
      "Запись в хранилище отключена.",
      "STORAGE_READ_ONLY"
    );

  }

  const allowed = storage.purpose === "media"
    ? /^images\/.+\.(png|jpe?g|webp|gif|avif)$/i
    : /^data\/.+\.json$/i;

  if (!allowed.test(normalized)) {

    throw fail(
      "Запись по указанному пути запрещена.",
      "WRITE_PATH_FORBIDDEN"
    );

  }

  return normalized;

}

/* ==================================================
   Encoding
================================================== */

function bytesToBase64(bytes) {

  const chunkSize = 8192;
  let binary = "";

  for (
    let i = 0;
    i < bytes.length;
    i += chunkSize
  ) {

    binary += String.fromCharCode(
      ...bytes.subarray(i, i + chunkSize)
    );

  }

  return btoa(binary);

}

function base64ToBytes(value) {

  const binary = atob(
    value.replace(/\s/g, "")
  );

  return Uint8Array.from(
    binary,
    character => character.charCodeAt(0)
  );

}

/* ==================================================
   Connection access
================================================== */

function requireConnection(storageId) {

  const connection = connections.get(storageId);

  if (!connection) {

    throw fail(
      "Хранилище не подключено.",
      "STORAGE_NOT_CONNECTED"
    );

  }

  return connection;

}

function providerId(storageId) {

  return `hosting.github.${storageId}`;

}

function repositoryURL(storage) {

  return (
    `${API_URL}/repos/` +
    `${encodeURIComponent(storage.owner)}/` +
    encodeURIComponent(storage.repository)
  );

}

/* ==================================================
   HTTP requests
================================================== */

async function request(
  connection,
  endpoint,
  {
    method = "GET",
    body,
    signal,
    accept = "application/vnd.github+json"
  } = {}
) {

  const headers = {
    Authorization: `Bearer ${connection.token}`,
    Accept: accept,
    "X-GitHub-Api-Version": API_VERSION
  };

  if (body !== undefined) {

    headers["Content-Type"] = "application/json";

  }

  let response;

  try {

    response = await fetch(
      `${repositoryURL(connection.storage)}${endpoint}`,
      {
        method,
        headers,
        signal,
        cache: "no-store",
        redirect: "error",
        body: body === undefined
          ? undefined
          : JSON.stringify(body)
      }
    );

  } catch (error) {

    if (signal?.aborted) {

      throw fail(
        "Операция прервана.",
        "REQUEST_ABORTED"
      );

    }

    throw fail(
      "Не удалось связаться с GitHub.",
      "NETWORK_ERROR"
    );

  }

  if (!response.ok) {

    const errors = {
      401: [
        "Токен недействителен или просрочен.",
        "UNAUTHORIZED"
      ],
      403: [
        "Недостаточно прав или ограничен GitHub API.",
        "FORBIDDEN"
      ],
      404: [
        "Ресурс не найден или недоступен.",
        "NOT_FOUND"
      ],
      409: [
        "Обнаружен конфликт версий.",
        "VERSION_CONFLICT"
      ],
      422: [
        "GitHub отклонил операцию.",
        "VALIDATION_FAILED"
      ],
      429: [
        "Превышен лимит запросов.",
        "RATE_LIMIT"
      ]
    };

    const [message, code] =
      errors[response.status] || [
        `Ошибка GitHub: ${response.status}`,
        "GITHUB_ERROR"
      ];

    throw fail(message, code, response.status);

  }

  if (response.status === 204) return null;

  return response.json();

}

/* ==================================================
   Connectivity integration
================================================== */

export function connectGitHubStorage(storage, token) {

  const configuration = normalizeStorage(storage);

  const secret = String(token || "").trim();

  if (!secret) {

    throw fail(
      "Введите токен GitHub.",
      "TOKEN_REQUIRED"
    );

  }

  if (connections.has(configuration.id)) {

    throw fail(
      "Хранилище уже подключено.",
      "DUPLICATE_CONNECTION"
    );

  }

  const connection = {
    storage: configuration,
    token: secret
  };

  registerConnectivityProvider(
    providerId(configuration.id),
    {
      probe: async ({ signal }) => {

        const repository = await request(
          connection,
          "",
          { signal }
        );

        const actualVisibility = repository.private
          ? "private"
          : "public";

        if (
          actualVisibility !== configuration.visibility
        ) {

          throw fail(
            "Видимость репозитория не соответствует настройкам.",
            "VISIBILITY_MISMATCH"
          );

        }

        await request(
          connection,
          `/branches/${encodeURIComponent(
            configuration.branch
          )}`,
          { signal }
        );

        return { available: true };

      }
    }
  );

  connections.set(
    configuration.id,
    connection
  );

  return configuration;

}

export function disconnectGitHubStorage(storageId) {

  if (!connections.has(storageId)) return false;

  unregisterConnectivityProvider(
    providerId(storageId)
  );

  connections.delete(storageId);

  return true;

}

export function getGitHubStorages() {

  return Array.from(
    connections.values(),
    connection => ({
      ...connection.storage
    })
  );

}



/* ==================================================
   Reliable remote operations
================================================== */

const RETRY_LIMIT = 3;

const INTERRUPTED_CODES = new Set([
  "CONNECTIVITY_CONTEXT_CHANGED",
  "CONNECTIVITY_STATE_UNAVAILABLE",
  "PROVIDER_PROBE_ABORTED",
  "PROVIDER_PROBE_TIMEOUT",
  "PROVIDER_NOT_VERIFIED",
  "REQUEST_ABORTED",
  "NETWORK_ERROR",
  "REMOTE_OPERATION_RESULT_UNCERTAIN"
]);

function assertSameConnection(storageId, connection) {

  if (
    connections.get(storageId) !== connection
  ) {

    throw fail(
      "Подключение хранилища изменилось.",
      "STORAGE_CONNECTION_CHANGED"
    );

  }

}

function retryPermitted(error) {

  return (
    navigator.onLine !== false &&
    getConnectionMode() === CONNECTION_MODES.AUTO &&
    (
      INTERRUPTED_CODES.has(error?.code) ||
      error?.status === 502 ||
      error?.status === 503 ||
      error?.status === 504
    )
  );

}

function waitBeforeRetry(attempt) {

  return new Promise(resolve => {

    setTimeout(resolve, 500 * attempt);

  });

}

async function calculateBlobSHA(bytes) {

  const header = new TextEncoder().encode(
    `blob ${bytes.length}\0`
  );

  const content = new Uint8Array(
    header.length + bytes.length
  );

  content.set(header, 0);
  content.set(bytes, header.length);

  const digest = await crypto.subtle.digest(
    "SHA-1",
    content
  );

  return Array.from(
    new Uint8Array(digest),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");

}

export async function verifyGitHubStorage(storageId) {

  const connection = requireConnection(storageId);

  for (
    let attempt = 1;
    attempt <= RETRY_LIMIT;
    attempt++
  ) {

    assertSameConnection(storageId, connection);

    try {

      const state = await verifyProvider(
        providerId(storageId),
        { force: true }
      );

      assertSameConnection(storageId, connection);

      return state;

    } catch (error) {

      if (
        attempt === RETRY_LIMIT ||
        !retryPermitted(error)
      ) {
        throw error;
      }

      await waitBeforeRetry(attempt);

    }

  }

}

/* ==================================================
   Read-only operations
================================================== */

async function remote(storageId, operation) {

  const connection = requireConnection(storageId);

  for (
    let attempt = 1;
    attempt <= RETRY_LIMIT;
    attempt++
  ) {

    assertSameConnection(storageId, connection);

    try {

      const result = await runRemoteOperation(

        providerId(storageId),

        async ({ signal }) => {

          assertSameConnection(
            storageId,
            connection
          );

          return operation(connection, signal);

        }

      );

      assertSameConnection(storageId, connection);

      return result;

    } catch (error) {

      if (
        attempt === RETRY_LIMIT ||
        !retryPermitted(error)
      ) {
        throw error;
      }

      await waitBeforeRetry(attempt);

    }

  }

}

/* ==================================================
   Remote file inspection
================================================== */

export async function inspectRemoteFile(
  storageId,
  path
) {

  const connection = requireConnection(storageId);

  try {

    const file = await getFile(storageId, path);

    assertSameConnection(storageId, connection);

    return file;

  } catch (error) {

    if (error?.status !== 404) {
      throw error;
    }

    assertSameConnection(storageId, connection);

    // Confirm repository access before interpreting
    // a missing file as genuinely absent.

    await listDirectory(storageId);

    assertSameConnection(storageId, connection);

    return null;

  }

}

/* ==================================================
   Remote mutations
================================================== */

async function mutate(
  storageId,
  operation,
  reconcile
) {

  const connection = requireConnection(storageId);

  for (
    let attempt = 1;
    attempt <= RETRY_LIMIT;
    attempt++
  ) {

    assertSameConnection(storageId, connection);

    let dispatched = false;

    try {

      const result = await runRemoteOperation(

        providerId(storageId),

        async ({ signal }) => {

          assertSameConnection(
            storageId,
            connection
          );

          dispatched = true;

          return operation(connection, signal);

        }

      );

      assertSameConnection(storageId, connection);

      return result;

    } catch (error) {

      if (!dispatched) {

        if (
          attempt === RETRY_LIMIT ||
          !retryPermitted(error)
        ) {
          throw error;
        }

        await waitBeforeRetry(attempt);

        continue;

      }

      const uncertain =
        INTERRUPTED_CODES.has(error?.code) ||
        error?.code === "WRITE_RESULT_UNCERTAIN" ||
        error?.code === "DELETE_RESULT_UNCERTAIN" ||
        error?.name === "AbortError" ||
        error?.name === "SyntaxError" ||
        error instanceof TypeError ||
        error?.status >= 500;

      if (!uncertain) {
        throw error;
      }

      // Never repeat a dispatched mutation blindly.

      if (
        navigator.onLine === false ||
        getConnectionMode() !== CONNECTION_MODES.AUTO
      ) {

        throw fail(
          "Результат операции требует проверки.",
          "REMOTE_OPERATION_RESULT_UNCERTAIN"
        );

      }

      await waitBeforeRetry(1);

      assertSameConnection(storageId, connection);

      const result = await reconcile();

      assertSameConnection(storageId, connection);

      return result;

    }

  }

}

/* ==================================================
   Content paths
================================================== */

function contentEndpoint(
  storage,
  path,
  includeBranch = true
) {

  const endpoint = path
    ? `/contents/${encodePath(path)}`
    : "/contents";

  return includeBranch
    ? `${endpoint}?ref=${encodeURIComponent(
        storage.branch
      )}`
    : endpoint;

}

/* ==================================================
   Repository information
================================================== */

export async function getRepositoryInfo(storageId) {

  return remote(
    storageId,
    async (connection, signal) => {

      const result = await request(
        connection,
        "",
        { signal }
      );

      return {
        id: storageId,
        fullName: result.full_name,
        private: result.private,
        sizeKB: result.size,
        defaultBranch: result.default_branch
      };

    }
  );

}

/* ==================================================
   Read files
================================================== */

export async function getFile(storageId, path) {

  const safePath = normalizePath(path);

  return remote(
    storageId,
    async (connection, signal) => {

      const result = await request(
        connection,
        contentEndpoint(
          connection.storage,
          safePath
        ),
        {
          signal,
          accept: "application/vnd.github.object+json"
        }
      );

      if (
        !result ||
        Array.isArray(result) ||
        result.type !== "file"
      ) {

        throw fail(
          "Указанный ресурс не является файлом.",
          "INVALID_FILE"
        );

      }

      return result;

    }
  );

}

export async function fileExists(storageId, path) {

  return (
    await inspectRemoteFile(storageId, path)
  ) !== null;

}


export async function readJSON(storageId, path) {

  const file = await getFile(storageId, path);

  if (
    file.encoding !== "base64" ||
    typeof file.content !== "string"
  ) {

    throw fail(
      "Неподдерживаемая кодировка файла.",
      "INVALID_ENCODING"
    );

  }

  let data;

  try {

    data = JSON.parse(
      new TextDecoder().decode(
        base64ToBytes(file.content)
      )
    );

  } catch {

    throw fail(
      "Некорректный JSON.",
      "INVALID_JSON"
    );

  }

  return {
    path: file.path,
    sha: file.sha,
    size: file.size,
    data
  };

}

/* ==================================================
   Directory listing
================================================== */

export async function listDirectory(
  storageId,
  path = ""
) {

  return remote(
    storageId,
    async (connection, signal) => {

      const result = await request(
        connection,
        contentEndpoint(
          connection.storage,
          path
        ),
        { signal }
      );

      if (!Array.isArray(result)) {

        throw fail(
          "Указанный ресурс не является папкой.",
          "INVALID_DIRECTORY"
        );

      }

      return result.map(item => ({
        name: item.name,
        path: item.path,
        type: item.type,
        size: item.size,
        sha: item.sha
      }));

    }
  );

}

/* ==================================================
   Write files
================================================== */


async function writeFile(
  storageId,
  path,
  content,
  {
    sha = null,
    message = "DUAL: save file"
  } = {}
) {

  const connection = requireConnection(storageId);

  const safePath = validateWritePath(
    connection.storage,
    path
  );

  if (
    sha !== null &&
    !/^[a-f0-9]{40}$/i.test(sha)
  ) {

    throw fail(
      "Некорректная версия файла.",
      "INVALID_REVISION"
    );

  }

  const bytes = base64ToBytes(content);

  const expectedSha =
    await calculateBlobSHA(bytes);

  assertSameConnection(storageId, connection);

  return mutate(

    storageId,

    async (active, signal) => {

      const body = {
        message,
        content,
        branch: active.storage.branch
      };

      if (sha) {
        body.sha = sha;
      }

      const result = await request(
        active,
        contentEndpoint(
          active.storage,
          safePath,
          false
        ),
        {
          method: "PUT",
          body,
          signal
        }
      );

      if (
        result?.content?.sha !== expectedSha ||
        result?.content?.size !== bytes.length
      ) {

        throw fail(
          "Результат записи требует проверки.",
          "WRITE_RESULT_UNCERTAIN"
        );

      }

      return {
        storageId,
        path: safePath,
        sha: result.content.sha,
        commitSha: result.commit?.sha || null,
        size: result.content.size,
        reconciled: false
      };

    },

    async () => {

      const current = await inspectRemoteFile(
        storageId,
        safePath
      );

      if (
        current?.sha === expectedSha &&
        current?.size === bytes.length
      ) {

        return {
          storageId,
          path: safePath,
          sha: expectedSha,
          commitSha: null,
          size: bytes.length,
          reconciled: true
        };

      }

      if (
        current &&
        current.sha !== sha
      ) {

        throw fail(
          "Обнаружено изменение удалённого файла.",
          "VERSION_CONFLICT"
        );

      }

      throw fail(
        "Запись файла не подтверждена.",
        "WRITE_RESULT_UNCERTAIN"
      );

    }

  );

}

export async function saveJSON(
  storageId,
  path,
  data,
  options = {}
) {

  const { storage } = requireConnection(storageId);

  if (
    storage.purpose !== "data" ||
    !path.toLowerCase().endsWith(".json")
  ) {

    throw fail(
      "Выберите хранилище данных и JSON-файл.",
      "INVALID_DATA_DESTINATION"
    );

  }

  const text = JSON.stringify(data, null, 2);

  if (typeof text !== "string") {

    throw fail(
      "Не удалось сериализовать данные.",
      "SERIALIZATION_FAILED"
    );

  }

  return writeFile(
    storageId,
    path,
    bytesToBase64(
      new TextEncoder().encode(`${text}\n`)
    ),
    options
  );

}

/* ==================================================
   Upload images
================================================== */

export async function uploadImage(
  storageId,
  path,
  file,
  options = {}
) {

  const { storage } = requireConnection(storageId);

  if (storage.purpose !== "media") {

    throw fail(
      "Выберите хранилище изображений.",
      "INVALID_MEDIA_DESTINATION"
    );

  }

  const extensions = {
    "image/png": /\.png$/i,
    "image/jpeg": /\.jpe?g$/i,
    "image/webp": /\.webp$/i,
    "image/gif": /\.gif$/i,
    "image/avif": /\.avif$/i
  };

  if (
    !(file instanceof Blob) ||
    !extensions[file.type] ||
    !extensions[file.type].test(path)
  ) {

    throw fail(
      "Неподдерживаемый формат изображения.",
      "INVALID_IMAGE"
    );

  }

  if (
    file.size === 0 ||
    file.size > 10 * 1024 * 1024
  ) {

    throw fail(
      "Недопустимый размер изображения.",
      "INVALID_IMAGE_SIZE"
    );

  }

  const bytes = new Uint8Array(
    await file.arrayBuffer()
  );

  return writeFile(
    storageId,
    path,
    bytesToBase64(bytes),
    options
  );

}

/* ==================================================
   Public URL
================================================== */

export function getPublicURL(storageId, path) {

  const { storage } = requireConnection(storageId);

  if (
    storage.visibility !== "public" ||
    storage.purpose !== "media"
  ) {

    throw fail(
      "Ресурс не предназначен для публикации.",
      "PRIVATE_RESOURCE"
    );

  }

  return (
    "https://raw.githubusercontent.com/" +
    `${encodeURIComponent(storage.owner)}/` +
    `${encodeURIComponent(storage.repository)}/` +
    `${encodeURIComponent(storage.branch)}/` +
    encodePath(path)
  );

}

/* ==================================================
   Public image verification
================================================== */

export async function verifyPublicImage(
  storageId,
  path,
  {
    expectedSha = null,
    expectedSize = null
  } = {}
) {

  const url = getPublicURL(storageId, path);

  return remote(
    storageId,
    async (connection, signal) => {

      const response = await fetch(url, {
        method: "GET",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal
      });

      if (!response.ok) {
        throw fail(
          "Публичное изображение недоступно.",
          "PUBLIC_IMAGE_UNAVAILABLE",
          response.status
        );
      }

      const bytes = new Uint8Array(
        await response.arrayBuffer()
      );

      const sha = await calculateBlobSHA(bytes);

      if (
        expectedSize !== null &&
        bytes.length !== expectedSize
      ) {
        throw fail(
          "Размер изображения не совпадает.",
          "PUBLIC_IMAGE_SIZE_MISMATCH"
        );
      }

      if (
        expectedSha !== null &&
        sha !== expectedSha
      ) {
        throw fail(
          "Содержимое изображения не совпадает.",
          "PUBLIC_IMAGE_CONTENT_MISMATCH"
        );
      }

      return {
        verified: true,
        storageId,
        path,
        url,
        size: bytes.length,
        sha
      };

    }
  );

}
/* ==================================================
   Optional credential persistence
================================================== */

const CREDENTIAL_KEY =
  "dual.hosting.github.credential.v1";

export function getRememberedGitHubToken() {

  try {

    return localStorage.getItem(
      CREDENTIAL_KEY
    ) || "";

  } catch {

    return "";

  }

}

export function rememberGitHubToken(token) {

  const value = String(token || "").trim();

  if (!value) return false;

  try {

    localStorage.setItem(
      CREDENTIAL_KEY,
      value
    );

    return true;

  } catch {

    return false;

  }

}

export function forgetGitHubToken() {

  try {

    localStorage.removeItem(
      CREDENTIAL_KEY
    );

    return true;

  } catch {

    return false;

  }

}

/* ==================================================
   Diagnostic file cleanup
================================================== */

export async function deleteDiagnosticFile(
  storageId,
  path,
  {
    sha,
    confirmed = false
  } = {}
) {

  const connection = requireConnection(storageId);

  const safePath = validateWritePath(
    connection.storage,
    path
  );

  const uuid =
    "[0-9a-f]{8}-[0-9a-f]{4}-" +
    "[0-9a-f]{4}-[0-9a-f]{4}-" +
    "[0-9a-f]{12}";

  const allowedPath = new RegExp(
    connection.storage.purpose === "media"
      ? `^images/_test/${uuid}\\.png$`
      : `^data/_test/${uuid}\\.json$`,
    "i"
  );

  if (!allowedPath.test(safePath)) {

    throw fail(
      "Удаление разрешено только для тестовых файлов.",
      "DIAGNOSTIC_PATH_REQUIRED"
    );

  }

  if (confirmed !== true) {

    throw fail(
      "Удаление требует подтверждения.",
      "CONFIRMATION_REQUIRED"
    );

  }

  if (
    typeof sha !== "string" ||
    !/^[a-f0-9]{40}$/i.test(sha)
  ) {

    throw fail(
      "Необходима текущая версия файла.",
      "REVISION_REQUIRED"
    );

  }


  return mutate(
    storageId,

    async (active, signal) => {

      const result = await request(
        active,
        contentEndpoint(
          active.storage,
          safePath,
          false
        ),
        {
          method: "DELETE",
          signal,
          body: {
            message:
              "DUAL: remove hosting diagnostic file",
            sha,
            branch: active.storage.branch
          }
        }
      );

      if (!result?.commit?.sha) {
        throw fail(
          "Результат удаления требует проверки.",
          "DELETE_RESULT_UNCERTAIN"
        );
      }

      return {
        storageId,
        path: safePath,
        commitSha: result.commit.sha,
        reconciled: false
      };

    },

    async () => {

      const current = await inspectRemoteFile(
        storageId,
        safePath
      );

      if (current === null) {

        return {
          storageId,
          path: safePath,
          commitSha: null,
          reconciled: true
        };

      }

      throw fail(
        "Удаление не подтверждено. Файл сохранён.",
        "DELETE_RESULT_UNCERTAIN"
      );

    }

  );

}
