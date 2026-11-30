export function findIntersectedActor(intersections, actors, candidates, maxDistance) {
    const actorSet = new Set(actors);
    const candidateSet = new Set(candidates);
    for (const hit of intersections) {
        if (hit.distance >= maxDistance) break;
        let actor = hit.object;
        while (actor && !actorSet.has(actor)) actor = actor.parent;
        if (candidateSet.has(actor)) return actor;
    }
    return null;
}
