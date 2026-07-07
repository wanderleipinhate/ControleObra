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
  passwordHash: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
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
  photos: WorkPhoto[];
}

export interface DatabaseSchema {
  users: User[];
  works: Work[];
  updates: WorkUpdate[];
}
