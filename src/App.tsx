import { ChangeEvent, FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import type {
  DashboardData,
  User,
  UserRole,
  Work,
  WorkPhoto,
  WorkStatus,
  WorkUpdate,
} from "./types";

type Screen = "dashboard" | "works" | "users";

const TOKEN_KEY = "perficon-obras-token";
const BRAND = {
  title: "Perficon Obras",
  subtitle: "Acompanhamento de obras, equipes e prazos",
};

const emptyWorkForm = {
  code: "",
  title: "",
  clientName: "",
  buildingName: "",
  city: "",
  address: "",
  contactName: "",
  contactPhone: "",
  status: "Em vistoria" as WorkStatus,
  progress: 0,
  forecastStartDate: "",
  forecastEndDate: "",
  installationDate: "",
  team: "",
  floors: "",
  scopeSummary: "",
  notes: "",
};

const emptyUpdateForm = {
  date: new Date().toISOString().slice(0, 10),
  summary: "",
  blocker: "",
  nextStep: "",
  progress: 0,
  photos: [] as WorkPhoto[],
};

const emptyUserForm = {
  name: "",
  username: "",
  password: "",
  role: "operador" as UserRole,
};

const emptyEditUserForm = {
  name: "",
  username: "",
  role: "operador" as UserRole,
};

const emptyPasswordResetForm = {
  password: "",
  confirmPassword: "",
};

const statuses: WorkStatus[] = [
  "Em vistoria",
  "Projeto liberado",
  "Em produção",
  "Em instalação",
  "Pausada",
  "Concluída",
];

function formatDate(value: string) {
  if (!value) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(
    new Date(`${value}T00:00:00`),
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function statusTone(status: WorkStatus) {
  switch (status) {
    case "Concluída":
      return "success";
    case "Em instalação":
      return "accent";
    case "Pausada":
      return "warning";
    case "Em produção":
      return "steel";
    default:
      return "default";
  }
}

function makeId() {
  if ("randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Não foi possível ler a foto ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Não foi possível processar a imagem selecionada."));
    image.src = dataUrl;
  });
}

async function convertFileToPhoto(file: File): Promise<WorkPhoto> {
  const sourceDataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(sourceDataUrl);
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Não foi possível preparar a imagem para envio.");
  }

  context.drawImage(image, 0, 0, width, height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.82);

  return {
    id: makeId(),
    name: file.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg",
    mimeType: "image/jpeg",
    dataUrl,
    sizeInBytes: Math.round((dataUrl.length * 3) / 4),
    uploadedAt: new Date().toISOString(),
  };
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [works, setWorks] = useState<Work[]>([]);
  const [selectedWorkId, setSelectedWorkId] = useState<string | null>(null);
  const [selectedWork, setSelectedWork] = useState<Work | null>(null);
  const [selectedUpdates, setSelectedUpdates] = useState<WorkUpdate[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [workForm, setWorkForm] = useState(emptyWorkForm);
  const [updateForm, setUpdateForm] = useState(emptyUpdateForm);
  const [userForm, setUserForm] = useState(emptyUserForm);
  const [editUserForm, setEditUserForm] = useState(emptyEditUserForm);
  const [passwordResetForm, setPasswordResetForm] = useState(emptyPasswordResetForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<WorkStatus | "Todas">("Todas");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showWorkModal, setShowWorkModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [editingWorkId, setEditingWorkId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [passwordResetUser, setPasswordResetUser] = useState<User | null>(null);

  const filteredWorks = useMemo(() => {
    return works.filter((work) => {
      const matchesText =
        work.title.toLowerCase().includes(search.toLowerCase()) ||
        work.clientName.toLowerCase().includes(search.toLowerCase()) ||
        work.code.toLowerCase().includes(search.toLowerCase()) ||
        work.city.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "Todas" || work.status === statusFilter;
      return matchesText && matchesStatus;
    });
  }, [search, statusFilter, works]);

  const selectedGallery = useMemo(() => {
    return selectedUpdates.flatMap((update) =>
      update.photos.map((photo) => ({
        ...photo,
        updateDate: update.date,
        updateSummary: update.summary,
      })),
    );
  }, [selectedUpdates]);

  const nextDeadline = dashboard?.nextDeadlines[0] ?? null;
  const activeUsers = users.filter((entry) => entry.active).length || dashboard?.metrics.totalUsers || 0;
  const mostRecentUpdate = dashboard?.recentUpdates[0] ?? null;

  function showSuccess(nextMessage: string) {
    setError(null);
    setMessage(nextMessage);
  }

  function showError(nextError: string) {
    setMessage(null);
    setError(nextError);
  }

  function closeWorkModal() {
    setShowWorkModal(false);
    setEditingWorkId(null);
    setWorkForm(emptyWorkForm);
  }

  async function loadSession(currentToken: string, preferredWorkId?: string | null) {
    const [{ user: currentUser }, dashboardData, worksData] = await Promise.all([
      api.me(currentToken),
      api.dashboard(currentToken),
      api.works(currentToken),
    ]);

    setUser(currentUser);
    setDashboard(dashboardData);
    setWorks(worksData.works);

    const candidateWorkIds = [preferredWorkId, selectedWorkId, worksData.works[0]?.id].filter(
      (value): value is string => Boolean(value),
    );
    const nextWorkId =
      candidateWorkIds.find((workId) => worksData.works.some((work) => work.id === workId)) ?? null;
    setSelectedWorkId(nextWorkId);

    if (nextWorkId) {
      const details = await api.workDetails(currentToken, nextWorkId);
      setSelectedWork(details.work);
      setSelectedUpdates(details.updates);
    } else {
      setSelectedWork(null);
      setSelectedUpdates([]);
    }

    if (currentUser.role === "admin") {
      const usersData = await api.users(currentToken);
      setUsers(usersData.users);
    } else {
      setUsers([]);
    }
  }

  async function refreshEverything(currentToken = token, preferredWorkId?: string | null) {
    if (!currentToken) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await loadSession(currentToken, preferredWorkId);
    } catch (refreshError) {
      const nextError =
        refreshError instanceof Error ? refreshError.message : "Não foi possível carregar os dados.";
      showError(nextError);
      if (nextError.toLowerCase().includes("sessao") || nextError.toLowerCase().includes("token")) {
        handleLogout();
      }
    } finally {
      setLoading(false);
    }
  }

  async function selectWork(workId: string, currentToken = token) {
    if (!currentToken) {
      return;
    }

    setSelectedWorkId(workId);

    try {
      const details = await api.workDetails(currentToken, workId);
      setSelectedWork(details.work);
      setSelectedUpdates(details.updates);
    } catch (detailsError) {
      showError(detailsError instanceof Error ? detailsError.message : "Falha ao abrir a obra.");
    }
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setDashboard(null);
    setWorks([]);
    setSelectedWorkId(null);
    setSelectedWork(null);
    setSelectedUpdates([]);
    setUsers([]);
    setScreen("dashboard");
    setMessage(null);
    setError(null);
    setLoading(false);
  }

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    refreshEverything(token);
  }, [token]);

  useEffect(() => {
    if (!message) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setMessage(null);
    }, 4500);

    return () => window.clearTimeout(timeoutId);
  }, [message]);

  useEffect(() => {
    if (!error) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setError(null);
    }, 6000);

    return () => window.clearTimeout(timeoutId);
  }, [error]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await api.login(loginForm.username, loginForm.password);
      localStorage.setItem(TOKEN_KEY, response.token);
      setToken(response.token);
      showSuccess(`Bem-vindo, ${response.user.name}.`);
      setLoginForm({ username: "", password: "" });
    } catch (loginError) {
      showError(loginError instanceof Error ? loginError.message : "Não foi possível fazer login.");
      setLoading(false);
    }
  }

  function openCreateWorkModal() {
    setEditingWorkId(null);
    setWorkForm(emptyWorkForm);
    setShowWorkModal(true);
  }

  function openEditWorkModal() {
    if (!selectedWork) {
      return;
    }

    setEditingWorkId(selectedWork.id);
    setWorkForm({
      code: selectedWork.code,
      title: selectedWork.title,
      clientName: selectedWork.clientName,
      buildingName: selectedWork.buildingName,
      city: selectedWork.city,
      address: selectedWork.address,
      contactName: selectedWork.contactName,
      contactPhone: selectedWork.contactPhone,
      status: selectedWork.status,
      progress: selectedWork.progress,
      forecastStartDate: selectedWork.forecastStartDate,
      forecastEndDate: selectedWork.forecastEndDate,
      installationDate: selectedWork.installationDate,
      team: selectedWork.team,
      floors: selectedWork.floors,
      scopeSummary: selectedWork.scopeSummary,
      notes: selectedWork.notes,
    });
    setShowWorkModal(true);
  }

  async function handleSubmitWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      return;
    }

    setError(null);

    try {
      if (editingWorkId) {
        const updated = await api.updateWork(token, editingWorkId, workForm);
        closeWorkModal();
        showSuccess("Obra atualizada com sucesso.");
        await refreshEverything(token, updated.work.id);
      } else {
        const created = await api.createWork(token, workForm);
        closeWorkModal();
        showSuccess("Obra cadastrada com sucesso.");
        await refreshEverything(token, created.work.id);
      }
    } catch (submitError) {
      showError(submitError instanceof Error ? submitError.message : "Não foi possível salvar a obra.");
    }
  }

  async function handleDeleteWork() {
    if (!token || !selectedWork) {
      return;
    }

    const confirmed = window.confirm(
      `Deseja apagar a obra "${selectedWork.title}"? As atualizações e fotos dessa obra também serão removidas.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      await api.deleteWork(token, selectedWork.id);
      showSuccess("Obra apagada com sucesso.");
      const nextSelectedWorkId = works.find((work) => work.id !== selectedWork.id)?.id ?? null;
      await refreshEverything(token, nextSelectedWorkId);
    } catch (deleteError) {
      showError(deleteError instanceof Error ? deleteError.message : "Não foi possível apagar a obra.");
    }
  }

  async function handlePhotoSelection(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    if (selectedFiles.length === 0) {
      return;
    }

    setUploadingPhotos(true);
    setError(null);

    try {
      const remainingSlots = Math.max(0, 6 - updateForm.photos.length);
      const nextFiles = selectedFiles.slice(0, remainingSlots);
      const converted = await Promise.all(nextFiles.map(convertFileToPhoto));
      setUpdateForm((current) => ({
        ...current,
        photos: [...current.photos, ...converted],
      }));
      if (selectedFiles.length > remainingSlots) {
        showSuccess("Somente as primeiras 6 fotos foram adicionadas nesta atualização.");
      }
    } catch (photoError) {
      showError(
        photoError instanceof Error ? photoError.message : "Não foi possível preparar as fotos.",
      );
    } finally {
      setUploadingPhotos(false);
      event.target.value = "";
    }
  }

  function removePhoto(photoId: string) {
    setUpdateForm((current) => ({
      ...current,
      photos: current.photos.filter((photo) => photo.id !== photoId),
    }));
  }

  async function handleSubmitUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !selectedWorkId) {
      return;
    }

    setError(null);

    try {
      await api.createUpdate(token, selectedWorkId, updateForm);
      setShowUpdateModal(false);
      setUpdateForm({
        ...emptyUpdateForm,
        progress: selectedWork?.progress ?? 0,
      });
      showSuccess("Atualização registrada com sucesso.");
      await refreshEverything(token, selectedWorkId);
    } catch (submitError) {
      showError(
        submitError instanceof Error ? submitError.message : "Não foi possível registrar a atualização.",
      );
    }
  }

  async function handleSubmitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || user?.role !== "admin") {
      return;
    }

    setError(null);

    try {
      await api.createUser(token, userForm);
      setShowUserModal(false);
      setUserForm(emptyUserForm);
      showSuccess("Usuário criado com sucesso.");
      const usersResponse = await api.users(token);
      setUsers(usersResponse.users);
    } catch (submitError) {
      showError(submitError instanceof Error ? submitError.message : "Não foi possível criar o usuário.");
    }
  }

  async function toggleUser(userToToggle: User) {
    if (!token || user?.role !== "admin") {
      return;
    }

    try {
      await api.patchUser(token, userToToggle.id, { active: !userToToggle.active });
      const usersResponse = await api.users(token);
      setUsers(usersResponse.users);
      showSuccess(
        `${userToToggle.name} ${userToToggle.active ? "desativado" : "reativado"} com sucesso.`,
      );
    } catch (toggleError) {
      showError(
        toggleError instanceof Error ? toggleError.message : "Não foi possível atualizar o usuário.",
      );
    }
  }

  function openEditUserModal(targetUser: User) {
    setEditingUser(targetUser);
    setEditUserForm({
      name: targetUser.name,
      username: targetUser.username,
      role: targetUser.role,
    });
    setShowEditUserModal(true);
  }

  async function handleEditUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || user?.role !== "admin" || !editingUser) {
      return;
    }

    setError(null);

    try {
      await api.patchUser(token, editingUser.id, editUserForm);
      setShowEditUserModal(false);
      setEditingUser(null);
      setEditUserForm(emptyEditUserForm);
      showSuccess("Usuário atualizado com sucesso.");
      await refreshEverything(token, selectedWorkId);
    } catch (submitError) {
      showError(
        submitError instanceof Error ? submitError.message : "Não foi possível atualizar o usuário.",
      );
    }
  }

  function openPasswordResetModal(targetUser: User) {
    setPasswordResetUser(targetUser);
    setPasswordResetForm(emptyPasswordResetForm);
    setShowPasswordModal(true);
  }

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !passwordResetUser) {
      return;
    }

    if (passwordResetForm.password !== passwordResetForm.confirmPassword) {
      showError("A confirmação da nova senha não confere.");
      return;
    }

    try {
      await api.resetUserPassword(token, passwordResetUser.id, passwordResetForm.password);
      setShowPasswordModal(false);
      setPasswordResetUser(null);
      setPasswordResetForm(emptyPasswordResetForm);
      showSuccess(`Senha de ${passwordResetUser.name} redefinida com sucesso.`);
    } catch (resetError) {
      showError(
        resetError instanceof Error ? resetError.message : "Não foi possível redefinir a senha.",
      );
    }
  }

  async function handleDeleteUser(targetUser: User) {
    if (!token || user?.role !== "admin") {
      return;
    }

    const confirmed = window.confirm(
      `Deseja excluir o usuário "${targetUser.name}"? As obras e atualizações criadas por esse perfil serão preservadas no histórico.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      await api.deleteUser(token, targetUser.id);
      const usersResponse = await api.users(token);
      setUsers(usersResponse.users);
      showSuccess("Usuário excluído com sucesso. O histórico foi preservado.");
    } catch (deleteError) {
      showError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir o usuário.");
    }
  }

  if (!token || !user) {
    return (
      <div className="login-page">
        <section className="login-card glass">
          <div className="login-brand-panel">
            <div className="brand-mark">
              <img alt="Perficon" className="brand-logo" src="/perficon-logo.png" />
            </div>
            <div className="login-copy">
              <div className="eyebrow">{BRAND.title}</div>
              <h1>Gestão clara para obras, prazos e atualizações.</h1>
              <p>
                Acesse sua conta para acompanhar o andamento das obras, organizar equipes e manter
                os registros sempre atualizados.
              </p>
            </div>
          </div>

          <div className="login-grid">
            <div className="login-highlights">
              <article className="highlight-card">
                <strong>Obras e prazos</strong>
                <span>Visualize o que está em andamento, em produção e próximo da entrega.</span>
              </article>
              <article className="highlight-card">
                <strong>Fotos e histórico</strong>
                <span>Registre a evolução de cada obra com evidências organizadas.</span>
              </article>
              <article className="highlight-card">
                <strong>Usuários e segurança</strong>
                <span>Perfis podem ter senha redefinida sem comprometer o histórico cadastrado.</span>
              </article>
            </div>

            <form className="login-form-panel" onSubmit={handleLogin}>
              <label>
                Usuário
                <input
                  value={loginForm.username}
                  onChange={(event) =>
                    setLoginForm((current) => ({ ...current, username: event.target.value }))
                  }
                  placeholder="Seu login"
                />
              </label>
              <label>
                Senha
                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(event) =>
                    setLoginForm((current) => ({ ...current, password: event.target.value }))
                  }
                  placeholder="Digite sua senha"
                />
              </label>
              <button className="primary-button wide" disabled={loading} type="submit">
                {loading ? "Entrando..." : "Entrar"}
              </button>
              <div className="login-help">
                <span>Esqueceu a senha?</span>
                <strong>Solicite a redefinição ao administrador.</strong>
              </div>
            </form>
          </div>

          {error ? <div className="feedback error">{error}</div> : null}
        </section>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar glass">
        <div className="sidebar-brand">
          <img alt="Perficon" className="sidebar-logo" src="/perficon-logo.png" />
          <div>
            <div className="eyebrow">{BRAND.title}</div>
            <p className="sidebar-copy">{BRAND.subtitle}</p>
          </div>
        </div>

        <nav className="nav-list">
          <button
            className={screen === "dashboard" ? "nav-item active" : "nav-item"}
            onClick={() => setScreen("dashboard")}
          >
            Dashboard
          </button>
          <button
            className={screen === "works" ? "nav-item active" : "nav-item"}
            onClick={() => setScreen("works")}
          >
            Obras
          </button>
          {user.role === "admin" ? (
            <button
              className={screen === "users" ? "nav-item active" : "nav-item"}
              onClick={() => setScreen("users")}
            >
              Usuários
            </button>
          ) : null}
        </nav>

        <div className="sidebar-note">
          <strong>Resumo rápido</strong>
          <div className="summary-stack">
            <div>
              <span>Hoje</span>
              <strong>{formatDate(new Date().toISOString().slice(0, 10))}</strong>
            </div>
            <div>
              <span>Próxima entrega</span>
              <strong>{nextDeadline ? formatDate(nextDeadline.forecastEndDate) : "Sem prazo próximo"}</strong>
            </div>
            <div>
              <span>Usuários ativos</span>
              <strong>{activeUsers}</strong>
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div>
            <strong>{user.name}</strong>
            <span>
              {user.role === "admin" ? "Administrador" : "Operador"} | {user.username}
            </span>
          </div>
          <button className="ghost-button" onClick={handleLogout}>
            Sair
          </button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div>
            <div className="eyebrow">Perficon | Estado de São Paulo</div>
            <h1>
              {screen === "dashboard"
                ? "Acompanhamento geral das obras"
                : screen === "works"
                  ? "Obras e atualizações"
                  : "Usuários e acessos"}
            </h1>
          </div>
          <div className="topbar-actions">
            {screen === "works" ? (
              <>
                <button className="secondary-button" onClick={openCreateWorkModal}>
                  Nova obra
                </button>
                {selectedWork ? (
                  <>
                    <button className="ghost-button" onClick={openEditWorkModal}>
                      Editar obra
                    </button>
                    {user.role === "admin" ? (
                      <button className="danger-button" onClick={handleDeleteWork}>
                        Apagar obra
                      </button>
                    ) : null}
                    <button
                      className="primary-button"
                      onClick={() => {
                        setUpdateForm({
                          ...emptyUpdateForm,
                          progress: selectedWork.progress,
                        });
                        setShowUpdateModal(true);
                      }}
                    >
                      Nova atualização
                    </button>
                  </>
                ) : null}
              </>
            ) : null}
            {screen === "users" && user.role === "admin" ? (
              <button className="primary-button" onClick={() => setShowUserModal(true)}>
                Adicionar usuário
              </button>
            ) : null}
          </div>
        </header>

        {message ? (
          <div className="feedback success" role="status">
            <span>{message}</span>
            <button aria-label="Fechar notificação" className="feedback-close" onClick={() => setMessage(null)}>
              x
            </button>
          </div>
        ) : null}
        {error ? (
          <div className="feedback error" role="alert">
            <span>{error}</span>
            <button aria-label="Fechar notificação" className="feedback-close" onClick={() => setError(null)}>
              x
            </button>
          </div>
        ) : null}
        {loading ? <div className="panel glass">Carregando dados...</div> : null}

        {!loading && screen === "dashboard" && dashboard ? (
          <section className="dashboard-layout">
            <section className="overview-card glass">
              <div className="overview-main">
                <div className="eyebrow">Panorama atual</div>
                <h2>Informações essenciais para acompanhar a operação sem perder contexto.</h2>
                <p>
                  Veja os próximos prazos, a última movimentação registrada e a distribuição das obras
                  em andamento.
                </p>
              </div>
              <div className="overview-side">
                <InfoBadge
                  label="Última atualização"
                  value={
                    mostRecentUpdate
                      ? `${mostRecentUpdate.workTitle} em ${formatDate(mostRecentUpdate.date)}`
                      : "Nenhuma atualização recente"
                  }
                />
                <InfoBadge
                  label="Próxima entrega"
                  value={
                    nextDeadline
                      ? `${nextDeadline.title} até ${formatDate(nextDeadline.forecastEndDate)}`
                      : "Nenhum prazo próximo"
                  }
                />
                <InfoBadge label="Equipe cadastrada" value={`${dashboard.metrics.totalUsers} usuário(s)`} />
              </div>
            </section>

            <div className="stats-grid">
              <MetricCard label="Obras ativas" value={dashboard.metrics.activeWorks} />
              <MetricCard label="Produção/instalação" value={dashboard.metrics.pendingInstallations} />
              <MetricCard label="Avanço médio" value={`${dashboard.metrics.averageProgress}%`} />
              <MetricCard label="Fotos salvas" value={dashboard.metrics.totalPhotos} />
            </div>

            <div className="dashboard-columns">
              <section className="panel glass">
                <div className="section-head">
                  <h3>Status das obras</h3>
                </div>
                <div className="status-breakdown">
                  {dashboard.statusBreakdown.map((item) => (
                    <div key={item.status} className="status-row">
                      <span className={`status-pill ${statusTone(item.status)}`}>{item.status}</span>
                      <strong>{item.count}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel glass">
                <div className="section-head">
                  <h3>Próximos prazos</h3>
                </div>
                <div className="timeline-list">
                  {dashboard.nextDeadlines.map((work) => (
                    <article key={work.id} className="timeline-item">
                      <div>
                        <strong>{work.title}</strong>
                        <span>
                          {work.clientName} | {work.city}
                        </span>
                      </div>
                      <span>{formatDate(work.forecastEndDate)}</span>
                    </article>
                  ))}
                </div>
              </section>
            </div>

            <section className="panel glass">
              <div className="section-head">
                <h3>Últimas atualizações</h3>
              </div>
              <div className="timeline-list">
                {dashboard.recentUpdates.map((update) => (
                  <article key={update.id} className="timeline-item wide">
                    <div>
                      <strong>{update.workTitle}</strong>
                      <p>{update.summary}</p>
                      <span>
                        {update.authorName} | {formatDate(update.date)}
                      </span>
                    </div>
                    <div className="timeline-side">
                      <span>{update.progress}%</span>
                      <span>{update.photos.length} foto(s)</span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </section>
        ) : null}

        {!loading && screen === "works" ? (
          <section className="works-layout">
            <section className="panel glass">
              <div className="filters-row">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar por obra, cliente, código ou cidade"
                />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as WorkStatus | "Todas")}
                >
                  <option value="Todas">Todas</option>
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="work-list">
                {filteredWorks.map((work) => (
                  <button
                    key={work.id}
                    className={selectedWorkId === work.id ? "work-card active" : "work-card"}
                    onClick={() => selectWork(work.id)}
                  >
                    <div className="work-card-top">
                      <span className={`status-pill ${statusTone(work.status)}`}>{work.status}</span>
                      <strong>{work.progress}%</strong>
                    </div>
                    <h3>{work.title}</h3>
                    <p>
                      {work.clientName} | {work.city}
                    </p>
                    <div className="work-meta">
                      <span>{work.code}</span>
                      <span>{work.updateCount ?? 0} atualizações</span>
                    </div>
                    <div className="work-meta">
                      <span>{work.photoCount ?? 0} fotos</span>
                      <span>{formatDate(work.installationDate)}</span>
                    </div>
                    <div className="work-meta creator-meta">
                      <span>Cadastrada por</span>
                      <strong>{work.createdByName}</strong>
                    </div>
                    {work.lastUpdate ? (
                      <div className="last-update-box">
                        <strong>{formatDate(work.lastUpdate.date)}</strong>
                        <span>{work.lastUpdate.summary}</span>
                      </div>
                    ) : null}
                  </button>
                ))}
              </div>
            </section>

            <section className="panel glass detail-panel">
              {selectedWork ? (
                <>
                  <div className="section-head">
                    <div>
                      <div className="eyebrow">{selectedWork.code}</div>
                      <h3>{selectedWork.title}</h3>
                    </div>
                    <span className={`status-pill ${statusTone(selectedWork.status)}`}>{selectedWork.status}</span>
                  </div>

                  <div className="progress-block">
                    <div className="progress-label">
                      <span>Avanco da obra</span>
                      <strong>{selectedWork.progress}%</strong>
                    </div>
                    <div className="progress-bar">
                      <span style={{ width: `${selectedWork.progress}%` }} />
                    </div>
                  </div>

                  <div className="detail-grid">
                    <Detail label="Cliente" value={selectedWork.clientName} />
                    <Detail label="Prédio/Torre" value={selectedWork.buildingName} />
                    <Detail label="Cidade" value={selectedWork.city} />
                    <Detail label="Equipe" value={selectedWork.team} />
                    <Detail label="Contato" value={selectedWork.contactName} />
                    <Detail label="Telefone" value={selectedWork.contactPhone} />
                    <Detail label="Início previsto" value={formatDate(selectedWork.forecastStartDate)} />
                    <Detail label="Fim previsto" value={formatDate(selectedWork.forecastEndDate)} />
                    <Detail label="Instalação" value={formatDate(selectedWork.installationDate)} />
                    <Detail label="Cadastro" value={selectedWork.createdByName} />
                  </div>

                  <div className="detail-boxes">
                    <article className="note-card">
                      <h4>Escopo</h4>
                      <p>{selectedWork.scopeSummary}</p>
                    </article>
                    <article className="note-card">
                      <h4>Observacoes</h4>
                      <p>{selectedWork.notes || "Sem observações registradas."}</p>
                    </article>
                    <article className="note-card">
                      <h4>Endereco</h4>
                      <p>{selectedWork.address}</p>
                    </article>
                  </div>

                  <section className="gallery-section">
                    <div className="section-head">
                      <h3>Galeria da obra</h3>
                      <span>{selectedGallery.length} foto(s)</span>
                    </div>
                    {selectedGallery.length > 0 ? (
                      <div className="photo-grid">
                        {selectedGallery.map((photo) => (
                          <figure key={photo.id} className="photo-card">
                            <img alt={photo.name} src={photo.dataUrl} />
                            <figcaption>
                          <strong>{formatDate(photo.updateDate)}</strong>
                              <span>{photo.updateSummary}</span>
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    ) : (
                      <p className="empty-copy">Nenhuma foto enviada para esta obra ainda.</p>
                    )}
                  </section>

                  <div className="section-head">
                    <h3>Linha do tempo</h3>
                  </div>
                  <div className="timeline-list">
                    {selectedUpdates.map((update) => (
                      <article key={update.id} className="timeline-item wide">
                        <div>
                          <strong>{formatDate(update.date)}</strong>
                          <p>{update.summary}</p>
                          <span>
                            {update.createdByName} | Próximo passo: {update.nextStep}
                          </span>
                          {update.blocker ? <span>Bloqueio: {update.blocker}</span> : null}
                        </div>
                        <div className="timeline-side">
                          <span>{update.progress}%</span>
                          <span>{update.photos.length} foto(s)</span>
                        </div>
                      </article>
                    ))}
                    {selectedUpdates.length === 0 ? <p>Sem atualizações cadastradas.</p> : null}
                  </div>
                </>
              ) : (
                <div className="empty-state">
                  <h3>Nenhuma obra selecionada</h3>
                  <p>Cadastre a primeira obra ou escolha uma da lista para visualizar os detalhes.</p>
                </div>
              )}
            </section>
          </section>
        ) : null}

        {!loading && screen === "users" && user.role === "admin" ? (
          <section className="panel glass">
            <div className="section-head">
              <div>
                <h3>Usuários do sistema</h3>
                <p className="section-copy">
                  Excluir um usuário não apaga as obras nem as atualizações que ele já registrou.
                </p>
              </div>
            </div>
            <div className="user-grid">
              {users.map((listedUser) => (
                <article key={listedUser.id} className="user-card">
                  <div>
                    <strong>{listedUser.name}</strong>
                    <span>{listedUser.username}</span>
                  </div>
                  <div className="user-meta">
                    <span>{listedUser.role === "admin" ? "Administrador" : "Operador"}</span>
                    <span>{listedUser.active ? "Ativo" : "Inativo"}</span>
                  </div>
                  <div className="user-stats">
                    <div>
                      <span>Obras criadas</span>
                      <strong>{listedUser.createdWorksCount ?? 0}</strong>
                    </div>
                    <div>
                      <span>Atualizações</span>
                      <strong>{listedUser.createdUpdatesCount ?? 0}</strong>
                    </div>
                  </div>
                  <div className="user-actions">
                    <button className="secondary-button" onClick={() => openEditUserModal(listedUser)}>
                      Editar
                    </button>
                    <button className="ghost-button" onClick={() => toggleUser(listedUser)}>
                      {listedUser.active ? "Desativar" : "Reativar"}
                    </button>
                    <button className="secondary-button" onClick={() => openPasswordResetModal(listedUser)}>
                      Redefinir senha
                    </button>
                    {listedUser.id !== user.id ? (
                      <button className="danger-button" onClick={() => handleDeleteUser(listedUser)}>
                        Excluir
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      {showWorkModal ? (
        <Modal title={editingWorkId ? "Editar obra" : "Nova obra"} onClose={closeWorkModal}>
          <form className="modal-form" onSubmit={handleSubmitWork}>
            <div className="form-grid">
              <Field label="Código">
                <input
                  value={workForm.code}
                  onChange={(event) => setWorkForm((current) => ({ ...current, code: event.target.value }))}
                />
              </Field>
              <Field label="Nome da obra">
                <input
                  value={workForm.title}
                  onChange={(event) => setWorkForm((current) => ({ ...current, title: event.target.value }))}
                />
              </Field>
              <Field label="Cliente">
                <input
                  value={workForm.clientName}
                  onChange={(event) => setWorkForm((current) => ({ ...current, clientName: event.target.value }))}
                />
              </Field>
              <Field label="Prédio/Torre">
                <input
                  value={workForm.buildingName}
                  onChange={(event) => setWorkForm((current) => ({ ...current, buildingName: event.target.value }))}
                />
              </Field>
              <Field label="Cidade">
                <input
                  value={workForm.city}
                  onChange={(event) => setWorkForm((current) => ({ ...current, city: event.target.value }))}
                />
              </Field>
              <Field label="Endereço">
                <input
                  value={workForm.address}
                  onChange={(event) => setWorkForm((current) => ({ ...current, address: event.target.value }))}
                />
              </Field>
              <Field label="Contato">
                <input
                  value={workForm.contactName}
                  onChange={(event) => setWorkForm((current) => ({ ...current, contactName: event.target.value }))}
                />
              </Field>
              <Field label="Telefone">
                <input
                  value={workForm.contactPhone}
                  onChange={(event) => setWorkForm((current) => ({ ...current, contactPhone: event.target.value }))}
                />
              </Field>
              <Field label="Status">
                <select
                  value={workForm.status}
                  onChange={(event) =>
                    setWorkForm((current) => ({ ...current, status: event.target.value as WorkStatus }))
                  }
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Avanço (%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={workForm.progress}
                  onChange={(event) =>
                    setWorkForm((current) => ({ ...current, progress: Number(event.target.value) }))
                  }
                />
              </Field>
              <Field label="Início previsto">
                <input
                  type="date"
                  value={workForm.forecastStartDate}
                  onChange={(event) =>
                    setWorkForm((current) => ({ ...current, forecastStartDate: event.target.value }))
                  }
                />
              </Field>
              <Field label="Fim previsto">
                <input
                  type="date"
                  value={workForm.forecastEndDate}
                  onChange={(event) =>
                    setWorkForm((current) => ({ ...current, forecastEndDate: event.target.value }))
                  }
                />
              </Field>
              <Field label="Instalação prevista">
                <input
                  type="date"
                  value={workForm.installationDate}
                  onChange={(event) =>
                    setWorkForm((current) => ({ ...current, installationDate: event.target.value }))
                  }
                />
              </Field>
              <Field label="Equipe/Responsável">
                <input
                  value={workForm.team}
                  onChange={(event) => setWorkForm((current) => ({ ...current, team: event.target.value }))}
                />
              </Field>
              <Field label="Andares / escopo vertical">
                <input
                  value={workForm.floors}
                  onChange={(event) => setWorkForm((current) => ({ ...current, floors: event.target.value }))}
                />
              </Field>
              <Field label="Escopo">
                <textarea
                  value={workForm.scopeSummary}
                  onChange={(event) =>
                    setWorkForm((current) => ({ ...current, scopeSummary: event.target.value }))
                  }
                />
              </Field>
              <Field label="Observações">
                <textarea
                  value={workForm.notes}
                  onChange={(event) => setWorkForm((current) => ({ ...current, notes: event.target.value }))}
                />
              </Field>
            </div>
            <div className="modal-actions">
              <button className="ghost-button" type="button" onClick={closeWorkModal}>
                Cancelar
              </button>
              <button className="primary-button" type="submit">
                Salvar obra
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {showUpdateModal ? (
        <Modal title="Registrar atualização" onClose={() => setShowUpdateModal(false)}>
          <form className="modal-form" onSubmit={handleSubmitUpdate}>
            <div className="form-grid">
              <Field label="Data">
                <input
                  type="date"
                  value={updateForm.date}
                  onChange={(event) => setUpdateForm((current) => ({ ...current, date: event.target.value }))}
                />
              </Field>
              <Field label="Avanço (%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={updateForm.progress}
                  onChange={(event) =>
                    setUpdateForm((current) => ({ ...current, progress: Number(event.target.value) }))
                  }
                />
              </Field>
              <Field label="Resumo do andamento">
                <textarea
                  value={updateForm.summary}
                  onChange={(event) => setUpdateForm((current) => ({ ...current, summary: event.target.value }))}
                />
              </Field>
              <Field label="Bloqueios">
                <textarea
                  value={updateForm.blocker}
                  onChange={(event) => setUpdateForm((current) => ({ ...current, blocker: event.target.value }))}
                />
              </Field>
              <Field label="Próximo passo">
                <textarea
                  value={updateForm.nextStep}
                  onChange={(event) => setUpdateForm((current) => ({ ...current, nextStep: event.target.value }))}
                />
              </Field>
              <Field label="Fotos da visita ou instalação">
                <div className="upload-box">
                  <input accept="image/*" multiple onChange={handlePhotoSelection} type="file" />
                  <small>
                    No celular, você pode escolher câmera ou galeria. As fotos são ajustadas antes do
                    envio para caber melhor no armazenamento.
                  </small>
                </div>
              </Field>
            </div>

            {updateForm.photos.length > 0 ? (
              <div className="upload-preview-grid">
                {updateForm.photos.map((photo) => (
                  <figure key={photo.id} className="upload-preview-card">
                    <img alt={photo.name} src={photo.dataUrl} />
                    <figcaption>
                      <span>{photo.name}</span>
                      <button className="ghost-button" onClick={() => removePhoto(photo.id)} type="button">
                        Remover
                      </button>
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : null}

            <div className="modal-actions">
              <button className="ghost-button" type="button" onClick={() => setShowUpdateModal(false)}>
                Cancelar
              </button>
              <button className="primary-button" disabled={uploadingPhotos} type="submit">
                {uploadingPhotos ? "Preparando fotos..." : "Salvar atualização"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {showUserModal ? (
        <Modal title="Adicionar usuário" onClose={() => setShowUserModal(false)}>
          <form className="modal-form" onSubmit={handleSubmitUser}>
            <div className="form-grid two-columns">
              <Field label="Nome">
                <input
                  value={userForm.name}
                  onChange={(event) => setUserForm((current) => ({ ...current, name: event.target.value }))}
                />
              </Field>
              <Field label="Login">
                <input
                  value={userForm.username}
                  onChange={(event) =>
                    setUserForm((current) => ({ ...current, username: event.target.value }))
                  }
                />
              </Field>
              <Field label="Senha">
                <input
                  type="password"
                  value={userForm.password}
                  onChange={(event) =>
                    setUserForm((current) => ({ ...current, password: event.target.value }))
                  }
                />
              </Field>
              <Field label="Perfil">
                <select
                  value={userForm.role}
                  onChange={(event) =>
                    setUserForm((current) => ({ ...current, role: event.target.value as UserRole }))
                  }
                >
                  <option value="operador">Operador</option>
                  <option value="admin">Administrador</option>
                </select>
              </Field>
            </div>
            <div className="modal-actions">
              <button className="ghost-button" type="button" onClick={() => setShowUserModal(false)}>
                Cancelar
              </button>
              <button className="primary-button" type="submit">
                Criar usuário
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {showEditUserModal && editingUser ? (
        <Modal
          title={`Editar usuário: ${editingUser.name}`}
          onClose={() => {
            setShowEditUserModal(false);
            setEditingUser(null);
            setEditUserForm(emptyEditUserForm);
          }}
        >
          <form className="modal-form" onSubmit={handleEditUser}>
            <div className="form-grid two-columns">
              <Field label="Nome">
                <input
                  value={editUserForm.name}
                  onChange={(event) =>
                    setEditUserForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </Field>
              <Field label="Login">
                <input
                  value={editUserForm.username}
                  onChange={(event) =>
                    setEditUserForm((current) => ({ ...current, username: event.target.value }))
                  }
                />
              </Field>
              <Field label="Perfil">
                <select
                  value={editUserForm.role}
                  onChange={(event) =>
                    setEditUserForm((current) => ({ ...current, role: event.target.value as UserRole }))
                  }
                >
                  <option value="operador">Operador</option>
                  <option value="admin">Administrador</option>
                </select>
              </Field>
            </div>
            <div className="modal-actions">
              <button
                className="ghost-button"
                type="button"
                onClick={() => {
                  setShowEditUserModal(false);
                  setEditingUser(null);
                  setEditUserForm(emptyEditUserForm);
                }}
              >
                Cancelar
              </button>
              <button className="primary-button" type="submit">
                Salvar alterações
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {showPasswordModal && passwordResetUser ? (
        <Modal
          title={`Redefinir senha de ${passwordResetUser.name}`}
          onClose={() => {
            setShowPasswordModal(false);
            setPasswordResetUser(null);
            setPasswordResetForm(emptyPasswordResetForm);
          }}
        >
          <form className="modal-form" onSubmit={handlePasswordReset}>
            <div className="form-grid two-columns">
              <Field label="Nova senha">
                <input
                  type="password"
                  value={passwordResetForm.password}
                  onChange={(event) =>
                    setPasswordResetForm((current) => ({ ...current, password: event.target.value }))
                  }
                />
              </Field>
              <Field label="Confirmar nova senha">
                <input
                  type="password"
                  value={passwordResetForm.confirmPassword}
                  onChange={(event) =>
                    setPasswordResetForm((current) => ({
                      ...current,
                      confirmPassword: event.target.value,
                    }))
                  }
                />
              </Field>
            </div>
            <div className="modal-actions">
              <button
                className="ghost-button"
                type="button"
                onClick={() => {
                  setShowPasswordModal(false);
                  setPasswordResetUser(null);
                  setPasswordResetForm(emptyPasswordResetForm);
                }}
              >
                Cancelar
              </button>
              <button className="primary-button" type="submit">
                Confirmar redefinição
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string | number }) {
  return (
    <article className="metric-card glass">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function InfoBadge({ label, value }: { label: string; value: string }) {
  return (
    <article className="info-badge">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card glass" onClick={(event) => event.stopPropagation()}>
        <div className="section-head">
          <h3>{title}</h3>
          <button className="ghost-button" onClick={onClose}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
