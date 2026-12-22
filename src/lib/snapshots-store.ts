import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface SnapshotPoint {
  at: string;
  waitMinutes: number | null;
}

export interface SnapshotFile {
  updatedAt: string;
  hospitals: Record<string, SnapshotPoint[]>;
}

const MAX_POINTS = 24 * 21; // about 3 weeks of hourly samples
const FILE_PATH = path.join("/tmp", "qc-er-snapshots.json");

let memory: SnapshotFile = { updatedAt: "", hospitals: {} };

async function loadFile(): Promise<SnapshotFile> {
  try {
    const raw = await readFile(FILE_PATH, "utf8");
    const parsed = JSON.parse(raw) as SnapshotFile;
    if (parsed && parsed.hospitals) return parsed;
  } catch {
    // First run or ephemeral filesystem reset
  }
  return memory;
}

async function saveFile(data: SnapshotFile): Promise<void> {
  memory = data;
  try {
    await mkdir(path.dirname(FILE_PATH), { recursive: true });
    await writeFile(FILE_PATH, JSON.stringify(data), "utf8");
  } catch {
    // Keep the in-memory copy if the disk write fails
  }
}

export async function readSnapshots(): Promise<SnapshotFile> {
  const file = await loadFile();
  memory = file;
  return file;
}

export async function appendSnapshots(
  samples: Array<{ id: string; waitMinutes: number | null }>
): Promise<SnapshotFile> {
  const current = await readSnapshots();
  const at = new Date().toISOString();
  for (const sample of samples) {
    const list = current.hospitals[sample.id] ?? [];
    list.push({ at, waitMinutes: sample.waitMinutes });
    current.hospitals[sample.id] = list.slice(-MAX_POINTS);
  }
  current.updatedAt = at;
  await saveFile(current);
  return current;
}

export function summarizeHospitalHistory(points: SnapshotPoint[] | undefined): {
  status: "ready" | "accumulating";
  sampleCount: number;
  hourly: Array<number | null>;
  daily: Array<number | null>;
} {
  const sampleCount = points?.length ?? 0;
  const hourly: Array<number | null> = Array.from({ length: 24 }, () => null);
  const daily: Array<number | null> = Array.from({ length: 7 }, () => null);
  if (!points || sampleCount < 8) {
    return { status: "accumulating", sampleCount, hourly, daily };
  }

  const hourBuckets: number[][] = Array.from({ length: 24 }, () => []);
  const dayBuckets: number[][] = Array.from({ length: 7 }, () => []);
  for (const point of points) {
    if (point.waitMinutes == null) continue;
    const date = new Date(point.at);
    hourBuckets[date.getHours()].push(point.waitMinutes);
    dayBuckets[date.getDay()].push(point.waitMinutes);
  }
  const avg = (values: number[]): number | null =>
    values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

  return {
    status: "ready",
    sampleCount,
    hourly: hourBuckets.map(avg),
    daily: dayBuckets.map(avg),
  };
}
