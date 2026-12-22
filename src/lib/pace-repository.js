import {
  parsePaceBackup,
  readPaceData,
  readRawPaceData,
  replacePaceData,
  clearPaceData,
  writePaceData,
} from "./pace-storage.js";

function getErrorReason(error, fallback) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function createPaceRepository(options) {
  return {
    async load() {
      try {
        const result = readPaceData(options);
        if (result.status === "ready" || result.status === "missing") return { ok: true, data: result };
        return { ok: false, reason: result.reason ?? result.status, status: result.status };
      } catch (error) {
        return { ok: false, reason: getErrorReason(error, "load-failed"), status: "unavailable" };
      }
    },

    async save(data) {
      try {
        return writePaceData(data, options)
          ? { ok: true }
          : { ok: false, reason: "write-blocked" };
      } catch (error) {
        return { ok: false, reason: getErrorReason(error, "write-failed") };
      }
    },

    async exportBackup() {
      try {
        const result = readRawPaceData(options);
        if (result.status === "ready") return { ok: true, data: result.raw };
        return { ok: false, reason: result.status };
      } catch (error) {
        return { ok: false, reason: getErrorReason(error, "export-failed") };
      }
    },

    async importBackup(data) {
      try {
        const parsed = parsePaceBackup(data);
        if (!parsed.ok) return { ok: false, reason: parsed.reason };
        return replacePaceData(parsed.data, options)
          ? { ok: true, data: parsed.data }
          : { ok: false, reason: "write-blocked" };
      } catch (error) {
        return { ok: false, reason: getErrorReason(error, "import-failed") };
      }
    },

    async getStatus() {
      try {
        const result = readPaceData(options);
        return { ok: true, status: result.status, reason: result.reason ?? "" };
      } catch (error) {
        return { ok: false, reason: getErrorReason(error, "status-unavailable"), status: "unavailable" };
      }
    },

    async clear() {
      try {
        return clearPaceData(options)
          ? { ok: true }
          : { ok: false, reason: "clear-blocked" };
      } catch (error) {
        return { ok: false, reason: getErrorReason(error, "clear-failed") };
      }
    },
  };
}

export const paceRepository = createPaceRepository();
