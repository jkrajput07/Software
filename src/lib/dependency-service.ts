import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { dependencies, software, websites } from "@/db/schema";
import type {
  DependencyCreateInput,
  DependencyCriticality,
  DependencyDTO,
  ImpactResourceNode,
} from "./dependency-types";

const CRIT_RANK: Record<DependencyCriticality, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export async function listDependencies() {
  const db = getDb();
  const [depRows, siteRows, swRows] = await Promise.all([
    db.select().from(dependencies).orderBy(desc(dependencies.createdAt)),
    db.select({ id: websites.id, name: websites.name, url: websites.url }).from(websites),
    db.select({ id: software.id, name: software.name, hosting: software.hosting }).from(software),
  ]);

  const siteMap = new Map(siteRows.map((s) => [s.id, s.name]));
  const swMap = new Map(swRows.map((s) => [s.id, s.name]));

  const resolveName = (type: string, id: string) => {
    if (type === "website") return siteMap.get(id) ?? id;
    if (type === "software") return swMap.get(id) ?? id;
    return id;
  };

  const items: DependencyDTO[] = depRows.map((r) => ({
    id: r.id,
    sourceType: r.sourceType,
    sourceId: r.sourceId,
    sourceName: resolveName(r.sourceType, r.sourceId),
    targetType: r.targetType,
    targetId: r.targetId,
    targetName: resolveName(r.targetType, r.targetId),
    dependencyType: r.dependencyType,
    criticality: r.criticality,
    notes: r.notes,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  const impactMap = new Map<string, ImpactResourceNode>();
  for (const dep of items) {
    const key = `${dep.targetType}:${dep.targetId}`;
    let node = impactMap.get(key);
    if (!node) {
      node = {
        targetKey: key,
        targetType: dep.targetType,
        targetId: dep.targetId,
        targetName: dep.targetName,
        dependencyTypes: [dep.dependencyType],
        highestCriticality: dep.criticality,
        impactedCount: 0,
        impactedAssets: [],
      };
      impactMap.set(key, node);
    } else {
      if (!node.dependencyTypes.includes(dep.dependencyType)) {
        node.dependencyTypes.push(dep.dependencyType);
      }
      if (CRIT_RANK[dep.criticality] > CRIT_RANK[node.highestCriticality]) {
        node.highestCriticality = dep.criticality;
      }
    }

    node.impactedAssets.push({
      dependencyId: dep.id,
      sourceType: dep.sourceType,
      sourceId: dep.sourceId,
      sourceName: dep.sourceName,
      dependencyType: dep.dependencyType,
      criticality: dep.criticality,
      notes: dep.notes,
    });
    node.impactedCount = node.impactedAssets.length;
  }

  const impactNodes = Array.from(impactMap.values()).sort(
    (a, b) =>
      b.impactedCount - a.impactedCount ||
      CRIT_RANK[b.highestCriticality] - CRIT_RANK[a.highestCriticality],
  );

  return {
    dependencies: items,
    impactNodes,
    websites: siteRows,
    software: swRows,
  };
}

export async function createDependency(
  input: DependencyCreateInput,
): Promise<DependencyDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();

  await db.insert(dependencies).values({
    id,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    targetType: input.targetType,
    targetId: input.targetId,
    dependencyType: input.dependencyType,
    criticality: input.criticality,
    notes: input.notes?.trim() || null,
    createdAt: now,
    updatedAt: now,
  });

  const all = await listDependencies();
  const created = all.dependencies.find((d) => d.id === id);
  if (!created) throw new Error("Failed to load created dependency");
  return created;
}

export async function deleteDependency(id: string): Promise<boolean> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(dependencies)
    .where(eq(dependencies.id, id));
  if (!existing) return false;
  await db.delete(dependencies).where(eq(dependencies.id, id));
  return true;
}
