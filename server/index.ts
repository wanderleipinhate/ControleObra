import path from "path";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { z } from "zod";
import { createToken, requireAdmin, requireAuth, type AuthenticatedRequest } from "./lib/auth";
import { mutateDatabase, readDatabase } from "./lib/database";
import type { User, UserRole, Work, WorkPhoto, WorkStatus, WorkUpdate } from "./lib/types";

const app = express();
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "0.0.0.0";

const workStatuses: WorkStatus[] = [
  "Em vistoria",
  "Projeto liberado",
  "Em produção",
  "Em instalação",
  "Pausada",
  "Concluída",
];

const workStatusSchema = z.enum(workStatuses);
const dateField = z
  .string()
  .trim()
  .regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Use uma data válida no formato AAAA-MM-DD.");

const photoSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(120),
  mimeType: z.string().trim().startsWith("image/"),
  dataUrl: z.string().trim().startsWith("data:image/").max(8_000_000),
  sizeInBytes: z.number().min(1).max(6_000_000),
  uploadedAt: z.string().trim().min(1),
});

const workSchema = z.object({
  code: z.string().trim().min(3, "Informe um código da obra."),
  title: z.string().trim().min(3, "Informe o nome da obra."),
  clientName: z.string().trim().min(3, "Informe o cliente."),
  buildingName: z.string().trim().min(2, "Informe o prédio ou torre."),
  city: z.string().trim().min(2, "Informe a cidade."),
  address: z.string().trim().min(5, "Informe o endereço."),
  contactName: z.string().trim().min(3, "Informe o contato."),
  contactPhone: z.string().trim().min(8, "Informe o telefone."),
  status: workStatusSchema,
  progress: z.number().min(0).max(100),
  forecastStartDate: dateField,
  forecastEndDate: dateField,
  installationDate: dateField,
  team: z.string().trim().min(2, "Informe a equipe ou responsável."),
  floors: z.string().trim().min(2, "Informe os andares ou escopo vertical."),
  scopeSummary: z.string().trim().min(5, "Descreva o escopo."),
  notes: z.string().trim().max(500).default(""),
});

const updateSchema = z.object({
  date: dateField.refine((value) => value.length > 0, "Informe a data da atualização."),
  summary: z.string().trim().min(8, "Descreva o andamento."),
  blocker: z.string().trim().max(300).default(""),
  nextStep: z.string().trim().min(3, "Informe o próximo passo."),
  progress: z.number().min(0).max(100),
  photos: z.array(photoSchema).max(6, "Envie até 6 fotos por atualização.").default([]),
});

const userSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome do usuário."),
  username: z
    .string()
    .trim()
    .min(3, "Informe um login com ao menos 3 caracteres.")
    .regex(/^[a-z0-9._-]+$/i, "Use apenas letras, números, ponto, traço ou underscore."),
  password: z.string().min(6, "A senha precisa ter ao menos 6 caracteres."),
  role: z.enum(["admin", "operador"] satisfies UserRole[]),
});

const passwordResetSchema = z.object({
  password: z.string().min(6, "A nova senha precisa ter ao menos 6 caracteres."),
});

app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);
app.use(express.json({ limit: "20mb" }));

function publicUser(user: User, works: Work[], updates: WorkUpdate[]) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    createdWorksCount: works.filter((work) => work.createdByUserId === user.id).length,
    createdUpdatesCount: updates.filter((update) => update.createdByUserId === user.id).length,
  };
}

function countPhotos(updates: WorkUpdate[]) {
  return updates.reduce((total, update) => total + update.photos.length, 0);
}

function enrichUpdate(update: WorkUpdate, users: User[]) {
  return {
    ...update,
    authorName: users.find((user) => user.id === update.createdByUserId)?.name ?? update.createdByName,
  };
}

function enrichWork(work: Work, updates: WorkUpdate[], users: User[]) {
  const relatedUpdates = updates
    .filter((update) => update.workId === work.id)
    .sort((left, right) => right.date.localeCompare(left.date));

  const lastUpdate = relatedUpdates[0];
  const createdByName =
    users.find((user) => user.id === work.createdByUserId)?.name ?? work.createdByName;

  return {
    ...work,
    createdByName,
    updateCount: relatedUpdates.length,
    photoCount: countPhotos(relatedUpdates),
    lastUpdate: lastUpdate
      ? {
          date: lastUpdate.date,
          summary: lastUpdate.summary,
          progress: lastUpdate.progress,
          author: users.find((user) => user.id === lastUpdate.createdByUserId)?.name ?? lastUpdate.createdByName,
          photoCount: lastUpdate.photos.length,
        }
      : null,
  };
}

function buildDashboard() {
  const database = readDatabase();
  const activeWorks = database.works.filter((work) => work.status !== "Concluída").length;
  const pendingInstallations = database.works.filter(
    (work) => work.status === "Em instalação" || work.status === "Em produção",
  ).length;
  const delayedWorks = database.works.filter((work) => {
    if (!work.forecastEndDate || work.status === "Concluída") {
      return false;
    }

    return work.forecastEndDate < new Date().toISOString().slice(0, 10);
  }).length;
  const averageProgress =
    database.works.length > 0
      ? Math.round(
          database.works.reduce((total, work) => total + work.progress, 0) / database.works.length,
        )
      : 0;
  const totalPhotos = countPhotos(database.updates);
  const totalUsers = database.users.length;

  const statusBreakdown = workStatuses.map((status) => ({
    status,
    count: database.works.filter((work) => work.status === status).length,
  }));

  const recentUpdates = database.updates
    .slice()
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 6)
    .map((update) => {
      const work = database.works.find((entry) => entry.id === update.workId);

      return {
        ...enrichUpdate(update, database.users),
        workTitle: work?.title ?? "Obra não encontrada",
      };
    });

  const nextDeadlines = database.works
    .filter((work) => work.forecastEndDate && work.status !== "Concluída")
    .sort((left, right) => left.forecastEndDate.localeCompare(right.forecastEndDate))
    .slice(0, 5)
    .map((work) => enrichWork(work, database.updates, database.users));

  return {
    metrics: {
      activeWorks,
      pendingInstallations,
      delayedWorks,
      averageProgress,
      totalPhotos,
      totalUsers,
    },
    statusBreakdown,
    recentUpdates,
    nextDeadlines,
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "perficon-obras" });
});

app.post("/api/auth/login", (req, res) => {
  const credentialsSchema = z.object({
    username: z.string().trim().min(1),
    password: z.string().min(1),
  });

  const parsed = credentialsSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: "Informe usuário e senha." });
    return;
  }

  const database = readDatabase();
  const user = database.users.find((entry) => entry.username === parsed.data.username);

  if (!user || !user.active || !bcrypt.compareSync(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ message: "Usuário ou senha inválidos." });
    return;
  }

  const token = createToken(user);
  res.json({ token, user: publicUser(user, database.works, database.updates) });
});

app.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
  const database = readDatabase();
  const user = database.users.find((entry) => entry.id === req.user?.id);

  if (!user || !user.active) {
    res.status(401).json({ message: "Usuário não encontrado ou inativo." });
    return;
  }

  res.json({ user: publicUser(user, database.works, database.updates) });
});

app.get("/api/dashboard", requireAuth, (_req, res) => {
  res.json(buildDashboard());
});

app.get("/api/works", requireAuth, (_req, res) => {
  const database = readDatabase();
  const works = database.works
    .slice()
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map((work) => enrichWork(work, database.updates, database.users));

  res.json({ works });
});

app.get("/api/works/:id", requireAuth, (req, res) => {
  const database = readDatabase();
  const work = database.works.find((entry) => entry.id === req.params.id);

  if (!work) {
    res.status(404).json({ message: "Obra não encontrada." });
    return;
  }

  const updates = database.updates
    .filter((update) => update.workId === work.id)
    .sort((left, right) => right.date.localeCompare(left.date))
    .map((update) => enrichUpdate(update, database.users));

  res.json({ work: enrichWork(work, database.updates, database.users), updates });
});

app.post("/api/works", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = workSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }

  const now = new Date().toISOString();
  const work: Work = {
    id: randomUUID(),
    createdByUserId: req.user!.id,
    createdByName: req.user!.name,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };

  mutateDatabase((database) => ({
    ...database,
    works: [work, ...database.works],
  }));

  res.status(201).json({ work });
});

app.put("/api/works/:id", requireAuth, (req, res) => {
  const parsed = workSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }

  let updatedWork: Work | undefined;

  mutateDatabase((database) => {
    const nextWorks = database.works.map((work) => {
      if (work.id !== req.params.id) {
        return work;
      }

      updatedWork = {
        ...work,
        ...parsed.data,
        updatedAt: new Date().toISOString(),
      };
      return updatedWork;
    });

    return {
      ...database,
      works: nextWorks,
    };
  });

  if (!updatedWork) {
    res.status(404).json({ message: "Obra não encontrada." });
    return;
  }

  res.json({ work: updatedWork });
});

app.delete("/api/works/:id", requireAuth, requireAdmin, (req, res) => {
  let workDeleted = false;

  mutateDatabase((database) => {
    const workExists = database.works.some((work) => work.id === req.params.id);

    if (!workExists) {
      return database;
    }

    workDeleted = true;

    return {
      ...database,
      works: database.works.filter((work) => work.id !== req.params.id),
      updates: database.updates.filter((update) => update.workId !== req.params.id),
    };
  });

  if (!workDeleted) {
    res.status(404).json({ message: "Obra não encontrada." });
    return;
  }

  res.json({ success: true });
});

app.post("/api/works/:id/updates", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = updateSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }

  const database = readDatabase();
  const work = database.works.find((entry) => entry.id === req.params.id);

  if (!work) {
    res.status(404).json({ message: "Obra não encontrada." });
    return;
  }

  const photos: WorkPhoto[] = parsed.data.photos.map((photo) => ({
    ...photo,
    id: photo.id || randomUUID(),
  }));

  const update: WorkUpdate = {
    id: randomUUID(),
    workId: work.id,
    createdByUserId: req.user!.id,
    createdByName: req.user!.name,
    createdAt: new Date().toISOString(),
    ...parsed.data,
    photos,
  };

  mutateDatabase((currentDatabase) => ({
    ...currentDatabase,
    updates: [update, ...currentDatabase.updates],
    works: currentDatabase.works.map((entry) =>
      entry.id === work.id
        ? {
            ...entry,
            progress: parsed.data.progress,
            status:
              parsed.data.progress === 100
                ? "Concluída"
                : parsed.data.progress >= 60
                  ? "Em instalação"
                  : parsed.data.progress >= 20
                    ? "Em produção"
                    : entry.status,
            updatedAt: new Date().toISOString(),
          }
        : entry,
    ),
  }));

  res.status(201).json({ update: enrichUpdate(update, database.users) });
});

app.get("/api/users", requireAuth, requireAdmin, (_req, res) => {
  const database = readDatabase();
  res.json({
    users: database.users.map((user) => publicUser(user, database.works, database.updates)),
  });
});

app.post("/api/users", requireAuth, requireAdmin, (req, res) => {
  const parsed = userSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Dados invalidos." });
    return;
  }

  const database = readDatabase();
  const usernameExists = database.users.some(
    (user) => user.username.toLowerCase() === parsed.data.username.toLowerCase(),
  );

  if (usernameExists) {
    res.status(409).json({ message: "Já existe um usuário com esse login." });
    return;
  }

  const user: User = {
    id: randomUUID(),
    name: parsed.data.name,
    username: parsed.data.username,
    passwordHash: bcrypt.hashSync(parsed.data.password, 10),
    role: parsed.data.role,
    active: true,
    createdAt: new Date().toISOString(),
  };

  mutateDatabase((currentDatabase) => ({
    ...currentDatabase,
    users: [...currentDatabase.users, user],
  }));

  res.status(201).json({ user: publicUser(user, database.works, database.updates) });
});

app.patch("/api/users/:id", requireAuth, requireAdmin, (req, res) => {
  const patchSchema = z.object({
    name: z.string().trim().min(3, "Informe o nome do usuário.").optional(),
    username: z
      .string()
      .trim()
      .min(3, "Informe um login com ao menos 3 caracteres.")
      .regex(/^[a-z0-9._-]+$/i, "Use apenas letras, números, ponto, traço ou underscore.")
      .optional(),
    active: z.boolean().optional(),
    role: z.enum(["admin", "operador"]).optional(),
  });

  const parsed = patchSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: "Dados inválidos para atualização." });
    return;
  }

  let updatedUser: User | undefined;
  const database = readDatabase();
  const targetUser = database.users.find((user) => user.id === req.params.id);

  if (!targetUser) {
    res.status(404).json({ message: "Usuário não encontrado." });
    return;
  }

  if (parsed.data.username) {
    const normalizedUsername = parsed.data.username.toLowerCase();
    const hasConflict = database.users.some(
      (user) => user.id !== req.params.id && user.username.toLowerCase() === normalizedUsername,
    );

    if (hasConflict) {
      res.status(409).json({ message: "Já existe um usuário com esse login." });
      return;
    }
  }

  mutateDatabase((currentDatabase) => ({
    ...currentDatabase,
    users: currentDatabase.users.map((user) => {
      if (user.id !== req.params.id) {
        return user;
      }

      updatedUser = {
        ...user,
        ...parsed.data,
      };
      return updatedUser;
    }),
  }));

  res.json({ user: publicUser(updatedUser ?? targetUser, database.works, database.updates) });
});

app.post("/api/users/:id/reset-password", requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const parsed = passwordResetSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }

  let passwordReset = false;

  mutateDatabase((database) => ({
    ...database,
    users: database.users.map((user) => {
      if (user.id !== req.params.id) {
        return user;
      }

      passwordReset = true;
      return {
        ...user,
        passwordHash: bcrypt.hashSync(parsed.data.password, 10),
      };
    }),
  }));

  if (!passwordReset) {
    res.status(404).json({ message: "Usuário não encontrado." });
    return;
  }

  res.json({ success: true });
});

app.delete("/api/users/:id", requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const database = readDatabase();
  const targetUser = database.users.find((user) => user.id === req.params.id);

  if (!targetUser) {
    res.status(404).json({ message: "Usuário não encontrado." });
    return;
  }

  if (targetUser.id === req.user?.id) {
    res.status(400).json({ message: "Você não pode excluir o próprio usuário." });
    return;
  }

  mutateDatabase((currentDatabase) => ({
    ...currentDatabase,
    users: currentDatabase.users.filter((user) => user.id !== req.params.id),
  }));

  res.json({ success: true });
});

const clientDistPath = path.resolve(process.cwd(), "dist", "client");
app.use(express.static(clientDistPath));

app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    next();
    return;
  }

  res.sendFile(path.join(clientDistPath, "index.html"), (error) => {
    if (error) {
      res.status(500).json({
        message: "Frontend ainda não foi compilado. Rode npm run build antes do start.",
      });
    }
  });
});

app.listen(PORT, HOST, () => {
  console.log(`Perficon Obras rodando em http://${HOST}:${PORT}`);
});
