import type {
  Concept,
  JdWeights,
  ProgressMap,
  SessionConfig,
  TopicId,
} from "@/types/schema";

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function selectWith404020(
  pool: Concept[],
  progress: ProgressMap,
  count: number,
  nowMs: number
): Concept[] {
  if (pool.length <= count) {
    return shuffle(pool);
  }

  const selected: Concept[] = [];
  const selectedIds = new Set<string>();

  const add = (concept: Concept) => {
    if (!selectedIds.has(concept.concept_id) && selected.length < count) {
      selectedIds.add(concept.concept_id);
      selected.push(concept);
    }
  };

  const unseenTarget = Math.round(count * 0.4);
  const coreTarget = Math.round(count * 0.4);
  const weakTarget = Math.max(0, count - unseenTarget - coreTarget);

  // 1. 40% Unseen: concepts not in progress map
  const unseenPool = shuffle(pool.filter((c) => !progress[c.concept_id]));
  for (const c of unseenPool.slice(0, unseenTarget)) {
    add(c);
  }

  // 2. 40% Core: is_core === true and cooldown_until <= now
  const corePool = shuffle(
    pool.filter((c) => {
      if (selectedIds.has(c.concept_id) || !c.is_core) return false;
      const p = progress[c.concept_id];
      if (!p) return true;
      return new Date(p.cooldown_until).getTime() <= nowMs;
    })
  );
  for (let i = 0; i < coreTarget && i < corePool.length; i++) {
    add(corePool[i]);
  }

  // 3. 20% Weak Spots: rated missed or shaky (prioritize missed first)
  const weakPool = pool
    .filter((c) => {
      if (selectedIds.has(c.concept_id)) return false;
      const rating = progress[c.concept_id]?.last_rating;
      return rating === "missed" || rating === "shaky";
    })
    .sort((a, b) => {
      const pa = progress[a.concept_id];
      const pb = progress[b.concept_id];
      if (pa.last_rating !== pb.last_rating) {
        return pa.last_rating === "missed" ? -1 : 1;
      }
      return (
        new Date(pa.last_asked_at).getTime() -
        new Date(pb.last_asked_at).getTime()
      );
    });

  for (let i = 0; i < weakTarget && i < weakPool.length; i++) {
    add(weakPool[i]);
  }

  // 4. Backfill: unseen first, then oldest asked
  if (selected.length < count) {
    for (const c of unseenPool) {
      if (selected.length >= count) break;
      add(c);
    }
  }

  if (selected.length < count) {
    const remainingByOldest = pool
      .filter((c) => !selectedIds.has(c.concept_id))
      .sort((a, b) => {
        const ta = progress[a.concept_id]?.last_asked_at
          ? new Date(progress[a.concept_id].last_asked_at).getTime()
          : 0;
        const tb = progress[b.concept_id]?.last_asked_at
          ? new Date(progress[b.concept_id].last_asked_at).getTime()
          : 0;
        return ta - tb;
      });

    for (const c of remainingByOldest) {
      if (selected.length >= count) break;
      add(c);
    }
  }

  return selected;
}

function allocateTopicQuotas(
  jdWeights: JdWeights,
  pool: Concept[],
  totalCount: number
): Map<TopicId, number> {
  const availableByTopic = new Map<TopicId, number>();
  for (const c of pool) {
    availableByTopic.set(c.topic, (availableByTopic.get(c.topic) ?? 0) + 1);
  }

  const activeTopics = (Object.entries(jdWeights) as [TopicId, number][])
    .filter(([topic, weight]) => weight > 0 && (availableByTopic.get(topic) ?? 0) > 0);

  const quotas = new Map<TopicId, number>();
  if (activeTopics.length === 0) return quotas;

  const weightSum = activeTopics.reduce((acc, [, w]) => acc + w, 0);
  const targetTotal = Math.min(
    totalCount,
    activeTopics.reduce((acc, [t]) => acc + (availableByTopic.get(t) ?? 0), 0)
  );

  // Largest-remainder allocation
  const raw = activeTopics.map(([topic, weight]) => {
    const exact = (weight / weightSum) * targetTotal;
    const base = Math.min(Math.floor(exact), availableByTopic.get(topic) ?? 0);
    return { topic, base, remainder: exact - Math.floor(exact) };
  });

  let assigned = 0;
  for (const item of raw) {
    quotas.set(item.topic, item.base);
    assigned += item.base;
  }

  raw.sort((a, b) => b.remainder - a.remainder);
  let guard = 0;
  while (assigned < targetTotal && guard < 100) {
    guard++;
    let progressed = false;
    for (const item of raw) {
      if (assigned >= targetTotal) break;
      const current = quotas.get(item.topic) ?? 0;
      const maxAvail = availableByTopic.get(item.topic) ?? 0;
      if (current < maxAvail) {
        quotas.set(item.topic, current + 1);
        assigned += 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return quotas;
}

export function selectSessionConcepts(
  allConcepts: Concept[],
  progress: ProgressMap,
  config: SessionConfig,
  now: Date = new Date()
): Concept[] {
  const nowMs = now.getTime();

  // Multi-topic support (empty selectedTopics means All Topics)
  let pool =
    config.selectedTopics && config.selectedTopics.length > 0
      ? allConcepts.filter((c) => config.selectedTopics.includes(c.topic))
      : config.topicFilter && config.topicFilter !== "all"
      ? allConcepts.filter((c) => c.topic === config.topicFilter)
      : allConcepts;

  if (pool.length === 0) {
    pool = allConcepts;
  }

  // Difficulty filtering with safe fallback if pool is smaller than requested count
  if (config.difficulty === "core") {
    const coreDiffPool = pool.filter(
      (c) => c.difficulty === "easy" || c.is_core
    );
    if (coreDiffPool.length >= config.count) {
      pool = coreDiffPool;
    }
  } else if (config.difficulty === "advanced") {
    const advPool = pool.filter(
      (c) => c.difficulty === "hard" || c.difficulty === "medium"
    );
    if (advPool.length >= config.count) {
      pool = advPool;
    }
  }

  // Rapid 2-min revision prioritizes core concepts first if available
  if (config.mode === "rapid") {
    const coreFirst = pool.filter((c) => c.is_core);
    if (coreFirst.length >= config.count) {
      return selectWith404020(coreFirst, progress, config.count, nowMs);
    }
  }

  // JD-targeted mode using saved JD context keywords
  if (config.mode === "jd" && config.jdContext) {
    const keywords = [
      ...config.jdContext.core_skills,
      ...config.jdContext.tools_and_stack,
      ...config.jdContext.focus_areas,
    ]
      .map((k) => k.toLowerCase())
      .filter(Boolean);

    if (keywords.length > 0) {
      const scored = pool.map((c) => {
        const hay = `${c.topic} ${c.subtopic} ${c.title} ${c.key_points.join(" ")}`.toLowerCase();
        let score = 0;
        for (const kw of keywords) {
          if (hay.includes(kw)) score += 1;
        }
        return { concept: c, score };
      });
      const matched = scored
        .filter((s) => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((s) => s.concept);

      if (matched.length >= config.count) {
        return selectWith404020(matched, progress, config.count, nowMs);
      }
    }
  }

  // Fallback JD-targeted mode using topic weights
  if (config.mode === "jd" && config.jdWeights) {
    const quotas = allocateTopicQuotas(config.jdWeights, pool, config.count);
    if (quotas.size > 0) {
      const selected: Concept[] = [];
      const selectedIds = new Set<string>();

      for (const [topic, quota] of quotas.entries()) {
        if (quota <= 0) continue;
        const topicPool = pool.filter((c) => c.topic === topic);
        const picked = selectWith404020(topicPool, progress, quota, nowMs);
        for (const c of picked) {
          if (!selectedIds.has(c.concept_id)) {
            selectedIds.add(c.concept_id);
            selected.push(c);
          }
        }
      }

      if (selected.length < config.count) {
        const remaining = pool.filter((c) => !selectedIds.has(c.concept_id));
        const extra = selectWith404020(
          remaining,
          progress,
          config.count - selected.length,
          nowMs
        );
        selected.push(...extra);
      }

      return shuffle(selected);
    }
  }

  return selectWith404020(pool, progress, config.count, nowMs);
}
