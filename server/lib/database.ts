import fs from "fs";
import path from "path";
import { createSeedDatabase } from "./seed";
import { DatabaseSchema, User, Work, WorkPhoto, WorkUpdate } from "./types";

const dataDir = path.resolve(process.env.DATA_DIR || path.resolve(process.cwd(), "data"));
const dataFile = path.join(dataDir, "db.json");

let databaseCache: DatabaseSchema | null = null;

function normalizePhoto(rawPhoto: unknown): WorkPhoto | null {
  if (!rawPhoto || typeof rawPhoto !== "object") {
    return null;
  }

  const photo = rawPhoto as Partial<WorkPhoto>;
  if (!photo.id || !photo.name || !photo.mimeType || !photo.dataUrl || !photo.uploadedAt) {
    return null;
  }

  return {
    id: String(photo.id),
    name: String(photo.name),
    mimeType: String(photo.mimeType),
    dataUrl: String(photo.dataUrl),
    sizeInBytes: Number(photo.sizeInBytes || 0),
    uploadedAt: String(photo.uploadedAt),
  };
}

function normalizeUpdate(
  rawUpdate: unknown,
  usersById: Map<string, User>,
): WorkUpdate | null {
  if (!rawUpdate || typeof rawUpdate !== "object") {
    return null;
  }

  const update = rawUpdate as Partial<WorkUpdate>;
  if (!update.id || !update.workId || !update.createdByUserId) {
    return null;
  }

  return {
    id: String(update.id),
    workId: String(update.workId),
    createdByUserId: String(update.createdByUserId),
    createdByName:
      String(update.createdByName || usersById.get(String(update.createdByUserId))?.name || "Usuário removido"),
    date: String(update.date || ""),
    summary: String(update.summary || ""),
    blocker: String(update.blocker || ""),
    nextStep: String(update.nextStep || ""),
    progress: Number(update.progress || 0),
    createdAt: String(update.createdAt || new Date().toISOString()),
    photos: Array.isArray(update.photos) ? update.photos.map(normalizePhoto).filter(Boolean) as WorkPhoto[] : [],
  };
}

function normalizeWork(rawWork: unknown, usersById: Map<string, User>): Work | null {
  if (!rawWork || typeof rawWork !== "object") {
    return null;
  }

  const work = rawWork as Partial<Work>;
  if (!work.id || !work.code || !work.title) {
    return null;
  }

  return {
    id: String(work.id),
    createdByUserId: String(work.createdByUserId || "legacy-user"),
    createdByName:
      String(
        work.createdByName ||
          usersById.get(String(work.createdByUserId || ""))?.name ||
          "Cadastro legado",
      ),
    code: String(work.code),
    title: String(work.title),
    clientName: String(work.clientName || ""),
    buildingName: String(work.buildingName || ""),
    city: String(work.city || ""),
    address: String(work.address || ""),
    contactName: String(work.contactName || ""),
    contactPhone: String(work.contactPhone || ""),
    status: (work.status || "Em vistoria") as Work["status"],
    progress: Number(work.progress || 0),
    forecastStartDate: String(work.forecastStartDate || ""),
    forecastEndDate: String(work.forecastEndDate || ""),
    installationDate: String(work.installationDate || ""),
    team: String(work.team || ""),
    floors: String(work.floors || ""),
    scopeSummary: String(work.scopeSummary || ""),
    notes: String(work.notes || ""),
    createdAt: String(work.createdAt || new Date().toISOString()),
    updatedAt: String(work.updatedAt || new Date().toISOString()),
  };
}

function normalizeDatabase(rawDatabase: unknown): DatabaseSchema {
  const seedDatabase = createSeedDatabase();

  if (!rawDatabase || typeof rawDatabase !== "object") {
    return seedDatabase;
  }

  const parsed = rawDatabase as Partial<DatabaseSchema>;
  const users = Array.isArray(parsed.users) ? (parsed.users as User[]) : seedDatabase.users;
  const usersById = new Map(users.map((user) => [user.id, user]));

  return {
    users,
    works: Array.isArray(parsed.works)
      ? (parsed.works.map((work) => normalizeWork(work, usersById)).filter(Boolean) as Work[])
      : seedDatabase.works,
    updates: Array.isArray(parsed.updates)
      ? (parsed.updates
          .map((update) => normalizeUpdate(update, usersById))
          .filter(Boolean) as WorkUpdate[])
      : seedDatabase.updates,
  };
}

function ensureDatabaseFile() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(dataFile)) {
    const seedDatabase = createSeedDatabase();
    fs.writeFileSync(dataFile, JSON.stringify(seedDatabase, null, 2), "utf-8");
    databaseCache = seedDatabase;
    return;
  }

  if (!databaseCache) {
    const fileContents = fs.readFileSync(dataFile, "utf-8");
    databaseCache = normalizeDatabase(JSON.parse(fileContents));
    fs.writeFileSync(dataFile, JSON.stringify(databaseCache, null, 2), "utf-8");
  }
}

export function readDatabase(): DatabaseSchema {
  ensureDatabaseFile();

  return structuredClone(databaseCache!);
}

export function writeDatabase(nextDatabase: DatabaseSchema) {
  databaseCache = nextDatabase;
  fs.writeFileSync(dataFile, JSON.stringify(nextDatabase, null, 2), "utf-8");
}

export function mutateDatabase(
  mutate: (database: DatabaseSchema) => DatabaseSchema,
): DatabaseSchema {
  const currentDatabase = readDatabase();
  const nextDatabase = mutate(currentDatabase);
  writeDatabase(nextDatabase);
  return nextDatabase;
}
