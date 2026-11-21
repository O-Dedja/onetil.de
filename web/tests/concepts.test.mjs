import assert from "node:assert/strict";
import { test } from "node:test";
import { ancestors, CONCEPTS, isConceptId, narrowerConcepts } from "../lib/concepts.ts";

test("concept relationships point to known terms and broader paths are acyclic", () => {
  for (const [id, concept] of Object.entries(CONCEPTS)) {
    assert.ok(concept.title && concept.meaning, id);
    assert.equal(new Set(concept.related).size, concept.related?.length ?? 0, id);
    for (const related of concept.related ?? []) {
      assert.ok(related !== id && isConceptId(related), `${id} → ${related}`);
      assert.notEqual(related, concept.broader);
      assert.notEqual(CONCEPTS[related].broader, id);
    }
    const visited = new Set([id]);
    for (let parent = concept.broader; parent; parent = CONCEPTS[parent].broader) {
      assert.ok(isConceptId(parent) && !visited.has(parent), `${id} → ${parent}`);
      visited.add(parent);
    }
  }
  assert.deepEqual(ancestors("timestral"), ["model", "forecast-model", "pretrained-model"]);
  assert.ok(narrowerConcepts("pretrained-model").includes("timestral"));
  assert.equal(isConceptId("toString"), false);
});
