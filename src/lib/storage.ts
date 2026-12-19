import { ProgramData } from '../types/dashboard';
import { getSupabaseClient } from './supabase';

const PROGRAMS_KEY = 'ttkt_hub_programs_v1';
const ACTIVE_PROGRAM_KEY = 'ttkt_hub_active_program_v1';
const LOCAL_USER_KEY = 'ttkt_hub_local_user_v1';

export function readLocalPrograms(): ProgramData[] {
  try {
    const raw = localStorage.getItem(PROGRAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalPrograms(programs: ProgramData[]): void {
  try {
    localStorage.setItem(PROGRAMS_KEY, JSON.stringify(programs));
  } catch {
    // ignore quota issues
  }
}

export function readActiveProgramId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROGRAM_KEY);
  } catch {
    return null;
  }
}

export function writeActiveProgramId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROGRAM_KEY, id);
  } catch {
    // ignore
  }
}

export function readLocalUser(): string | null {
  try {
    return localStorage.getItem(LOCAL_USER_KEY);
  } catch {
    return null;
  }
}

export function writeLocalUser(json: string | null): void {
  try {
    if (json === null) localStorage.removeItem(LOCAL_USER_KEY);
    else localStorage.setItem(LOCAL_USER_KEY, json);
  } catch {
    // ignore
  }
}

export async function loadCloudPrograms(): Promise<ProgramData[] | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('ttkt_programs')
    .select('id, data, updated_at')
    .order('updated_at', { ascending: false });

  if (error) {
    throw error;
  }
  return (data || []).map((row) => row.data as ProgramData);
}

export async function saveCloudProgram(program: ProgramData, userId?: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const payload: Record<string, unknown> = {
    id: program.config.id,
    name: program.config.name,
    code: program.config.code,
    data: program,
    updated_at: new Date().toISOString(),
  };
  if (userId && /^[0-9a-f-]{36}$/i.test(userId)) {
    payload.updated_by = userId;
  }

  const { error } = await client.from('ttkt_programs').upsert(payload, { onConflict: 'id' });
  if (error) {
    throw error;
  }
}

export async function deleteCloudProgram(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.from('ttkt_programs').delete().eq('id', id);
  if (error) {
    throw error;
  }
}

export function subscribeToCloudPrograms(
  onChange: () => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const channel = client
    .channel('ttkt_programs_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'ttkt_programs' },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
