export type UserRole = "admin" | "operador";

export type WorkStatus =
  | "Em vistoria"
  | "Projeto liberado"
  | "Em produção"
  | "Em instalação"
  | "Pausada"
  | "Concluída";

export interface User {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  createdWorksCount?: number;
  createdUpdatesCount?: number;
}

export interface WorkPhoto {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeInBytes: number;
  uploadedAt: string;
}

export interface Work {
  id: string;
  createdByUserId: string;
  createdByName: string;
  code: string;
  title: string;
  clientName: string;
  buildingName: string;
  city: string;
  address: string;
  contactName: string;
  contactPhone: string;
  status: WorkStatus;
  progress: number;
  forecastStartDate: string;
  forecastEndDate: string;
  installationDate: string;
  team: string;
  floors: string;
  scopeSummary: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  updateCount?: number;
  lastUpdate?: {
    date: string;
    summary: string;
    progress: number;
    author: string;
    photoCount: number;
  } | null;
  photoCount?: number;
}

export interface WorkUpdate {
  id: string;
  workId: string;
  createdByUserId: string;
  createdByName: string;
  date: string;
  summary: string;
  blocker: string;
  nextStep: string;
  progress: number;
  createdAt: string;
  authorName?: string;
  photos: WorkPhoto[];
}

export interface DashboardData {
  metrics: {
    activeWorks: number;
    pendingInstallations: number;
    delayedWorks: number;
    averageProgress: number;
    totalPhotos: number;
    totalUsers: number;
  };
  statusBreakdown: Array<{
    status: WorkStatus;
    count: number;
  }>;
  recentUpdates: Array<WorkUpdate & { workTitle: string; authorName: string }>;
  nextDeadlines: Work[];
}
