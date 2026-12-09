
/* ==================================================
   DUAL.
   Hosting Engine — Media Registry
   Version 1.3.0
================================================== */

import {
  readRecord,
  write,
  list
} from "../../core/storage.js";

import {
  createMedia,
  normalizeMedia,
  renameMedia,
  transitionMedia,
  normalizeMediaOwnerScope,
  canAccessMediaFromScope,
  MEDIA_SCHEMA_VERSION
} from "./media-model.js";

import {
  getStorage
} from "./storage-registry.js";

import {
  HOSTING_METADATA_PROVIDER
} from "./metadata-storage.js";

import {
  registerMetadataGateway
} from "./metadata-migration.js";

export const MEDIA_REGISTRY_VERSION = "1.3.0";

const PREFIX = "hosting/media";

const SCOPE = "system";

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function key(id) {

  if (

    typeof id !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(id)

  ) {

    fail("Некорректный ID.", "INVALID_ID");

  }

  return `${PREFIX}/${id}`;

}

function descriptor(record) {

  if (!record) return null;

  return {

    media: normalizeMedia(record.data),

    revision: record.revision

  };

}

function validatePagination(offset, limit) {

  if (

    !Number.isSafeInteger(offset) ||

    offset < 0 ||

    !Number.isSafeInteger(limit) ||

    limit < 1 ||

    limit > 500

  ) {

    fail(

      "Некорректные параметры страницы.",

      "INVALID_PAGINATION"

    );

  }

}

export function createMediaRegistry({

  provider = "local",

  resolveStorage = getStorage,

  index = null

} = {}) {

  async function validateDestination(media) {

    if (!media.destination) return;

    const storage = await resolveStorage(

      media.destination.storageId

    );

    if (

      !storage ||

      storage.purpose !== "media" ||

      storage.visibility !== media.visibility

    ) {

      fail(

        "Хранилище не соответствует медиаобъекту.",

        "INVALID_MEDIA_STORAGE"

      );

    }

  }

  async function persist(media, expectedRevision) {

    const normalized = normalizeMedia(media);

    await validateDestination(normalized);

    const saved = await write(

      key(normalized.id),

      normalized,

      {

        scope: SCOPE,

        provider,

        visibility: "private",

        schemaVersion: MEDIA_SCHEMA_VERSION,

        expectedRevision,

        source: "hosting"

      }

    );

    return descriptor(saved);

  }

  async function registerMedia(input) {

    return persist(createMedia(input), 0);

  }

  async function getMediaRecord(id) {

    const record = await readRecord(

      key(id),

      {

        scope: SCOPE,

        provider,

        maxSchemaVersion: MEDIA_SCHEMA_VERSION

      }

    );

    const result = descriptor(record);

    if (result && result.media.id !== id) {

      fail(

        "Идентификатор записи не совпадает.",

        "MEDIA_ID_MISMATCH"

      );

    }

    return result;

  }

  async function requireRecord(id, expectedRevision) {

    if (

      !Number.isSafeInteger(expectedRevision) ||

      expectedRevision < 1

    ) {

      fail(

        "Необходима текущая ревизия.",

        "REVISION_REQUIRED"

      );

    }

    const record = await getMediaRecord(id);

    if (!record) {

      fail(

        "Медиаобъект не найден.",

        "MEDIA_NOT_FOUND"

      );

    }

    if (record.revision !== expectedRevision) {

      fail(

        "Медиаобъект изменился.",

        "MEDIA_REVISION_CONFLICT"

      );

    }

    return record;

  }

  async function renameMediaRecord(

    id,

    name,

    { expectedRevision } = {}

  ) {

    const record = await requireRecord(

      id,

      expectedRevision

    );

    return persist(

      renameMedia(record.media, name),

      expectedRevision

    );

  }

  async function transitionMediaRecord(

    id,

    status,

    {

      expectedRevision,

      processed,

      destination

    } = {}

  ) {

    const record = await requireRecord(

      id,

      expectedRevision

    );

    const updated = transitionMedia(

      record.media,

      status,

      {

        processed,

        destination

      }

    );

    return persist(updated, expectedRevision);

  }

  async function listMediaIds() {

    const keys = await list({

      scope: SCOPE,

      provider,

      prefix: PREFIX

    });

    return keys

      .filter(value =>

        value.startsWith(`${PREFIX}/`)

      )

      .map(value =>

        value.slice(PREFIX.length + 1)

      )

      .filter(id =>

        /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(id)

      )

      .sort();

  }

  /* ==============================================
     Indexed pagination
  ============================================== */

  async function listMediaRecords({

    visibility = null,

    status = null,

    ownerScope = null,

    scope = null,

    offset = 0,

    limit = 100

  } = {}) {

    validatePagination(offset, limit);

    const owner = ownerScope === null

      ? null

      : normalizeMediaOwnerScope(ownerScope);

    const accessScope = scope === null

      ? null

      : normalizeMediaOwnerScope(scope);

    function matches(record) {

      if (!record) return false;

      const media = record.media;

      return (

        (

          visibility === null ||

          media.visibility === visibility

        ) &&

        (

          status === null ||

          media.status === status

        ) &&

        (

          owner === null ||

          media.ownerScope === owner

        ) &&

        (

          accessScope === null ||

          canAccessMediaFromScope(

            media,

            accessScope

          )

        )

      );

    }

    // Keep the indexed fast path for unscoped queries.

    if (

      index?.query &&

      owner === null &&

      accessScope === null

    ) {

      const result = await index.query({

        kind: "media",

        visibility,

        status,

        offset,

        limit

      });

      return {

        ...result,

        items: result.items.map(descriptor)

      };

    }

    const items = [];

    let matched = 0;

    function collect(record) {

      if (!matches(record)) return;

      if (

        matched >= offset &&

        items.length < limit

      ) {

        items.push(record);

      }

      matched++;

    }

    if (index?.query) {

      let cursor = 0;

      while (true) {

        const page = await index.query({

          kind: "media",

          visibility,

          status,

          offset: cursor,

          limit: 500

        });

        for (const record of page.items) {

          collect(descriptor(record));

        }

        if (!page.hasMore || !page.items.length) {

          break;

        }

        cursor += page.items.length;

      }

    } else {

      const ids = await listMediaIds();

      for (const id of ids) {

        collect(await getMediaRecord(id));

      }

    }

    return {

      items,

      total: matched,

      offset,

      limit,

      hasMore: offset + items.length < matched

    };

  }
   
  /* ==============================================
     Exact content lookup
  ============================================== */

  async function findMediaByHash(

    hash,

    {

      visibility = "private",

      type = "original",

      ownerScope = null

    } = {}

  ) {

    if (

      typeof hash !== "string" ||

      !/^[a-f0-9]{64}$/i.test(hash) ||

      !["public", "private"].includes(visibility) ||

      !["original", "processed"].includes(type)

    ) {

      fail(

        "Некорректный поиск изображения.",

        "INVALID_HASH_QUERY"

      );

    }

    const owner = ownerScope === null

      ? null

      : normalizeMediaOwnerScope(ownerScope);

    const normalized = hash.toLowerCase();

    function matches(record) {

      return Boolean(

        record &&

        record.media.visibility === visibility &&

        record.media[type]?.sha256 === normalized &&

        (

          owner === null ||

          record.media.ownerScope === owner

        )

      );

    }

    if (index?.findByHash) {

      const records = await index.findByHash(

        normalized,

        { visibility, type }

      );

      return records

        .map(descriptor)

        .filter(matches);

    }

    const ids = await listMediaIds();

    const items = [];

    for (const id of ids) {

      const record = await getMediaRecord(id);

      if (matches(record)) {

        items.push(record);

      }

    }

    return items;

  }

  return Object.freeze({

    registerMedia,

    getMediaRecord,

    renameMediaRecord,

    transitionMediaRecord,

    listMediaIds,

    listMediaRecords,

    findMediaByHash

  });

}

/* ==============================================
   Production registry
============================================== */

const metadata = registerMetadataGateway();

export const mediaRegistry = createMediaRegistry({

  provider: HOSTING_METADATA_PROVIDER,

  index: metadata

});

export const {

  registerMedia,

  getMediaRecord,

  renameMediaRecord,

  transitionMediaRecord,

  listMediaIds,

  listMediaRecords,

  findMediaByHash

} = mediaRegistry;

export default mediaRegistry;
